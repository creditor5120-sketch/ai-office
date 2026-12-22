import { createServer } from 'node:http';
import { mkdir, readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { chromium } from 'playwright';

const root = process.cwd();
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
const server = createServer(async (req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
    const file = resolve(root, '.' + pathname);
    if (file !== root && !file.startsWith(root + sep)) throw new Error('invalid path');
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(404);
    res.end('Not found');
  }
});
function minimalPdf(text) {
  const escaped = String(text).replace(/[\\()]/g, char => '\\' + char);
  const stream = 'BT\n/F1 12 Tf\n72 720 Td\n(' + escaped + ') Tj\nET';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
    '<< /Length ' + Buffer.byteLength(stream) + ' >>\nstream\n' + stream + '\nendstream',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(Buffer.byteLength(pdf));
    pdf += (index + 1) + ' 0 obj\n' + object + '\nendobj\n';
  });
  const xrefOffset = Buffer.byteLength(pdf);
  pdf += 'xref\n0 ' + (objects.length + 1) + '\n0000000000 65535 f \n';
  offsets.slice(1).forEach(offset => {
    pdf += String(offset).padStart(10, '0') + ' 00000 n \n';
  });
  pdf += 'trailer\n<< /Size ' + (objects.length + 1) + ' /Root 1 0 R >>\nstartxref\n' + xrefOffset + '\n%%EOF';
  return Buffer.from(pdf);
}

await new Promise(resolve => server.listen(4173, '127.0.0.1', resolve));

const browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
const pageErrors = [];
const browserConsole = [];
const failedRequests = [];
page.on('pageerror', error => pageErrors.push(error.stack || error.message));
page.on('console', message => { if (message.type() === 'error') browserConsole.push(message.text()); });
page.on('requestfailed', request => failedRequests.push({url: request.url(), error: request.failure()?.errorText || 'unknown'}));

try {
  await page.goto('http://127.0.0.1:4173/office3d.html?smokeTest=1', { waitUntil: 'commit', timeout: 15000 });
  await page.waitForFunction(() => {
    const panel = document.querySelector('#loading');
    return !panel || getComputedStyle(panel).display === 'none' || panel.textContent.includes('초기화 오류');
  }, { timeout: 15000 }).catch(async error => {
    const diagnostic = await page.evaluate(() => ({
      loading: document.querySelector('#loading')?.innerText || '(missing)',
      moduleScripts: [...document.scripts].map(s => ({type:s.type,src:s.src})),
      canvas: !!document.querySelector('#scene canvas'),
      html: document.querySelector('#loading')?.outerHTML || ''
    }));
    throw new Error('3D startup timeout: ' + JSON.stringify({diagnostic,pageErrors,browserConsole,failedRequests}, null, 2) + '\\n' + error.message);
  });
  const loadingText = await page.locator('#loading').innerText().catch(() => '');
  if (loadingText.includes('초기화 오류')) {
    throw new Error('3D initialization failed. Loading panel: ' + loadingText + '\\nBrowser errors: ' + pageErrors.join('\\n'));
  }
  await page.locator('#scene canvas').waitFor({ state: 'attached', timeout: 10000 });
  await mkdir('artifacts', { recursive: true });
  await page.locator('#officeStage').screenshot({ path: 'artifacts/sw-ai-office-3d-stage.png' });

  const officeAudit = await page.evaluate(() => window.__officeFloorAudit?.());
  if (!officeAudit || officeAudit.floorCount !== 1 || officeAudit.activeFloor !== 1 || officeAudit.visibleOffice !== true || officeAudit.teamCount !== 6 || officeAudit.deskCount < 31) {
    throw new Error('단층 사무실 상태 감사 정보가 올바르지 않습니다: ' + JSON.stringify(officeAudit));
  }
  if (officeAudit.avatarCount < 30) throw new Error('단층 사무실 직원 캐릭터가 충분하지 않습니다');
  await page.waitForTimeout(500);
  await page.locator('#officeStage').screenshot({ path: 'artifacts/sw-ai-office-3d-single-floor.png' });
  const staffCount = await page.locator('#staffStrip .staffCard').count();
  if (staffCount < 31) throw new Error(`Expected at least 31 staff cards, found ${staffCount}`);
  const visibleCount = Number((await page.locator('#activeCount').innerText()).trim());
  if (visibleCount < 31) throw new Error(`Expected at least 31 rendered staff, found ${visibleCount}`);

  // Backend may return Korean display statuses as well as English status codes.
  const normalizedStatuses = await page.evaluate(() => {
    if (!window.__officeTestHooks?.applyFinalWorkStates) throw new Error('상태 정규화 테스트 훅을 사용할 수 없습니다.');
    window.__officeTestHooks.applyFinalWorkStates({
      deliverables: [
        { id: 'MA-04', status: '완료' },
        { id: 'IR-01', status: 'partial' },
        { id: 'GA-01', status: 'completed' },
        { id: 'SP-02', status: 'completed', teamLeader: '에릭' },
        { id: 'LE-02', status: 'completed', teamLeader: '피터' },
        { id: 'MA-02', status: 'completed', teamLeader: '데니스' },
        { id: 'IT-02', status: 'completed', teamLeader: '테오' },
        { id: 'IT-03', status: 'completed', teamLeader: '테오' },
      ],
      finalReviewResults: [
        { id: 'GA-01', judgment: 'approved' },
        { id: 'SP-02', judgment: '보완 필요' },
        { id: 'LE-02', judgment: 'approved' },
        { id: 'IT-03', judgment: 'approved' },
        { id: 'MA-02', judgment: 'rejected' },
      ]
    }, 'smoke-status-normalization', '상태 정규화 회귀 테스트', 'COO');
    const states = JSON.parse(localStorage.getItem('swAIOfficeEmployeeStates') || '{}');
    const result = { koreanCompleted: states['MA-04']?.status, englishPartial: states['IR-01']?.status, englishApproved: states['GA-01']?.status, manager: states['COO']?.status, teamLeadNeedsRevision: states['SP-01']?.status, teamLeadApproved: states['LE-01']?.status, teamLeadRejected: states['MA-01']?.status, teamLeadPending: states['IT-01']?.status };
    localStorage.removeItem('swAIOfficeEmployeeStates');
    localStorage.removeItem('swAIOfficeEmployeeHistory');
    window.__officeTestHooks.refreshStaffCards();
    return result;
  });
  if (normalizedStatuses.koreanCompleted !== '업무 완료' || normalizedStatuses.englishPartial !== '부분 완료' || normalizedStatuses.englishApproved !== '검수 승인' || normalizedStatuses.manager !== '검수 보완 중' || normalizedStatuses.teamLeadNeedsRevision !== '검수 보완 필요' || normalizedStatuses.teamLeadApproved !== '검수 완료' || normalizedStatuses.teamLeadRejected !== '검수 보완 필요' || normalizedStatuses.teamLeadPending !== '검수 대기') {
    throw new Error('직원 업무 상태 정규화 오류: ' + JSON.stringify(normalizedStatuses));
  }

  await page.locator('#staffStrip .staffCard[data-emp="CEO"]').first().click();
  const selectedName = (await page.locator('#chatName').innerText()).trim();
  if (selectedName !== '단테') throw new Error(`대표이사 첫 직원 카드 이름 오류: expected 단테, found ${selectedName || '(empty)'}`);
  // Ensure modal is closed before proceeding
  if (await page.locator('#modal').isVisible()) {
    await page.locator('#modal #close').click();
    await page.locator('#modal').waitFor({ state: 'hidden', timeout: 5000 });
  }
  const legalLeadCard = page.locator('#staffStrip .staffCard[data-emp="LE-01"]').first();
  await legalLeadCard.waitFor({ state: 'visible', timeout: 10000 });
  if (await page.locator('#modal').isVisible()) {
    await page.locator('#modal #close').click();
    await page.locator('#modal').waitFor({ state: 'hidden', timeout: 5000 });
  }
  await legalLeadCard.click();
  const legalLeadName = (await page.locator('#chatName').innerText()).trim();
  if (legalLeadName !== '피터') throw new Error(`법무팀장 이름 오류: expected 피터, found ${legalLeadName || '(empty)'}`);
  // 대표 단테의 전사 업무 지시는 알렉스에게, 직원 선택 지시는 해당 직원에게 전달되어야 한다.
  await page.locator('#modal #close').click();
  await page.locator('#modal').waitFor({ state: 'hidden', timeout: 5000 });
  await page.locator('#officeChatToken').fill('smoke-test-api-token');
  const routedPayloads = [];
  await page.route('https://ai-office-api.creditor5120.workers.dev/', async route => {
    const method = route.request().method();
    if (method === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Representative-Authorization',
        'Access-Control-Max-Age': '86400'
      } });
      return;
    }
    const body = JSON.parse(route.request().postData() || '{}');
    if (!body.action && body.employeeId) {
      routedPayloads.push(body);
      await route.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ error: 'smoke route capture' }) });
    } else {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({}) });
    }
  });
  await page.locator('#staffStrip .staffCard[data-emp="CEO"]').first().click();
  await page.locator('#close').click();
  await page.locator('#taskInput').fill('대표 업무 라우팅 회귀 테스트');
  await page.locator('#sendTask').click();
  await page.waitForTimeout(200);
  const lastPayload = routedPayloads[routedPayloads.length - 1];

  if (!lastPayload || lastPayload.employeeId !== 'COO' || lastPayload.employee !== '알렉스') {
    throw new Error('Routing contract violation: CEO selection must route to COO 알렉스. Payload: ' + JSON.stringify(lastPayload));
  }
  // Verify UI truthfully reflects specialist assignment and collaboration status
  const alexStatus = await page.evaluate(() => document.querySelector('.staffCard[data-emp="COO"] .staffStatus')?.textContent);
  if (!alexStatus) throw new Error('본부장 알렉스의 상태 표시가 UI에 없습니다.');

  // Regression test: Ensure routing contract is strictly enforced
  if (routedPayloads[0].employeeId !== 'COO' || routedPayloads[0].employee !== '알렉스') {
    throw new Error('Routing contract violation: CEO selection must route to COO 알렉스');
  }
  const routedDirectory = routedPayloads[0].employees || [];
  const expectedNames = { COO: '알렉스', 'MA-01': '데니스', 'LE-01': '피터', 'IR-01': '라이언', 'GA-01': '에이든', 'SP-01': '에릭', 'IT-01': '테오' };
  for (const [employeeId, expectedName] of Object.entries(expectedNames)) {
    const employee = routedDirectory.find(person => person.id === employeeId);
    if (!employee || employee.name !== expectedName) {
      throw new Error('AI 업무 배정 명단의 직원 이름이 화면과 일치하지 않습니다: ' + employeeId + ' expected ' + expectedName + ', found ' + (employee?.name || '(missing)'));
    }
  }
  const alexCardName = (await page.locator('#staffStrip .staffCard[data-emp="COO"] .staffMeta b').innerText()).trim();
  if (alexCardName !== '알렉스') throw new Error('본부장 카드 이름 오류: expected 알렉스, found ' + alexCardName);
  await page.locator('#staffStrip .staffCard[data-emp="LE-01"]').first().click();
  await page.locator('#modal #close').click();
  await page.locator('#taskInput').fill('직원 직접 업무 라우팅 회귀 테스트');
  await page.locator('#sendTask').click();
  await page.waitForFunction(() => {
    try {
      const record = JSON.parse(localStorage.getItem('swAIOfficePendingTask') || 'null');
      const errorBubble = [...document.querySelectorAll('#chatHistory .chatBubble')].some(node => node.textContent.includes('처리 오류: smoke route capture'));
      return record?.task === '직원 직접 업무 라우팅 회귀 테스트' && record?.status === 'INTERRUPTED' && errorBubble;
    } catch { return false; }
  }, { timeout: 15000 });
  if (routedPayloads.length !== 2 || routedPayloads[1].employeeId !== 'LE-01' || routedPayloads[1].employee !== '피터') {
    throw new Error('직원 직접 지시 경로가 유지되지 않았습니다: ' + JSON.stringify(routedPayloads));
  }

  // 브라우저를 다시 열어도 기존 업무 ID로 이어서 제출되는지 확인한다.
  const interruptedFixture = {
    taskId: 'smoke-resume-existing-task',
    task: '중단 업무 이어하기 브라우저 회귀 테스트',
    employeeId: 'COO',
    employeeName: '알렉스',
    status: 'INTERRUPTED',
    savedAt: new Date().toISOString()
  };
  await page.evaluate(record => localStorage.setItem('swAIOfficePendingTask', JSON.stringify(record)), interruptedFixture);
  await page.reload({ waitUntil: 'commit' });
  await page.waitForFunction(() => {
    const panel = document.querySelector('#loading');
    return !panel || getComputedStyle(panel).display === 'none' || panel.textContent.includes('초기화 오류');
  }, { timeout: 45000 });
  // Re-register the mocked Worker route after navigation so the resume assertion
  // observes the request made by the freshly loaded document, not a stale route.
  await page.unroute('https://ai-office-api.creditor5120.workers.dev/');
  await page.route('https://ai-office-api.creditor5120.workers.dev/', async route => {
    const method = route.request().method();
    if (method === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Representative-Authorization',
        'Access-Control-Max-Age': '86400'
      } });
      return;
    }
    const body = JSON.parse(route.request().postData() || '{}');
    if (!body.action && body.employeeId) {
      routedPayloads.push(body);
      await route.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ error: 'smoke route capture' }) });
    } else {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({}) });
    }
  });
  await page.locator('#officeChatToken').fill('smoke-test-api-token');
  await page.locator('#pendingTaskRecovery').waitFor({ state: 'visible', timeout: 5000 });
  const previousRoutedPayloadCount = routedPayloads.length;
  const resumeRequest = page.waitForRequest(request => {
    if (request.url() !== 'https://ai-office-api.creditor5120.workers.dev/' || request.method() !== 'POST') return false;
    try {
      const body = JSON.parse(request.postData() || '{}');
      return !body.action && !!body.employeeId && typeof body.task === 'string' && body.taskId === interruptedFixture.taskId && body.idempotencyKey === interruptedFixture.taskId;
    } catch { return false; }
  }, { timeout: 10000 });
  await page.locator('#resumePendingTask').click();
  await resumeRequest.catch(async error => {
    const diagnostic = await page.evaluate(() => ({
      recoveryVisible: getComputedStyle(document.querySelector('#pendingTaskRecovery')).display,
      recoveryText: document.querySelector('#pendingTaskRecoveryText')?.textContent,
      tokenPresent: !!document.querySelector('#officeChatToken')?.value,
      chat: [...document.querySelectorAll('#chatHistory .chatBubble')].map(node => node.textContent).slice(-6),
      pending: localStorage.getItem('swAIOfficePendingTask')
    }));
    throw new Error('중단 업무 이어하기 요청이 서버로 전송되지 않았습니다: ' + JSON.stringify({ diagnostic, routedPayloadCount: routedPayloads.length, previousRoutedPayloadCount, cause: error.message }));
  });
  // page.waitForRequest observes the browser request before the route handler
  // has necessarily parsed and recorded its body. Wait for the mock server capture.
  const captureDeadline = Date.now() + 3000;
  while (routedPayloads.length <= previousRoutedPayloadCount && Date.now() < captureDeadline) {
    await new Promise(resolve => setTimeout(resolve, 25));
  }
  if (routedPayloads.length <= previousRoutedPayloadCount) {
    throw new Error('중단 업무 이어하기 요청이 Worker 모의 서버에 도달하지 않았습니다.');
  }
  const resumedPayload = routedPayloads[routedPayloads.length - 1];
  if (!resumedPayload || resumedPayload.taskId !== interruptedFixture.taskId || resumedPayload.idempotencyKey !== interruptedFixture.taskId || resumedPayload.employeeId !== 'COO') {
    throw new Error('중단 업무 이어하기가 기존 업무 ID·멱등성 키를 재사용하지 않았습니다: ' + JSON.stringify(resumedPayload));
  }
  // Verify that the bridge does not generate a new taskId when resuming
  if (resumedPayload.taskId !== 'smoke-resume-existing-task') {
    throw new Error('중단 업무 이어하기가 기존 업무 ID를 유지하지 않았습니다.');
  }
  await page.evaluate(() => localStorage.removeItem('swAIOfficePendingTask'));

  const restoreFixture = {
    taskId: 'smoke-history-restore',
    task: '복원 테스트 업무 지시',
    reply: '복원 테스트 최종 보고',
    employeeId: 'COO',
    employeeIds: ['COO', 'MA-01'],
    employeeName: '알렉스',
    department: '본부장실',
    savedAt: new Date().toISOString(),
    deliverables: [{ id: 'MA-01', title: '복원 테스트 결과물', department: '경영관리', teamLeader: '데니스', status: '완료', content: '복원된 결과물 본문 확인 문자열' }],
    workflow: { currentStage: '최종 검수 완료', status: 'COMPLETED', resultStatus: '승인', reviewGate: { finalReleaseAllowed: true } },
    finalReviewResults: [{ id: 'MA-01', name: '데니스', judgment: '승인', review: '검수 내용 복원 확인' }],
    representativeDecision: { decision: 'APPROVE', decisionLabel: '대표 승인', recordedAt: '2026-11-19T10:00:00Z' },
    audit: { task: { taskId: 'smoke-history-restore', status: 'COMPLETED', currentStage: '최종 검수 완료' }, events: [{ eventType: 'REPRESENTATIVE_DECISION', stage: '대표 승인', detail: { decision: 'APPROVE', decisionLabel: '대표 승인' }, createdAt: '2026-11-19T10:00:00Z' }] }
  };
  await page.evaluate(record => {
    localStorage.setItem('swAIOffice3DTaskHistory', JSON.stringify([record]));
  }, restoreFixture);
  const protectedReadHeaders = [];
  await page.route('https://ai-office-api.creditor5120.workers.dev/', async route => {
    if (route.request().method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Representative-Authorization',
        'Access-Control-Max-Age': '86400'
      } });
      return;
    }
    const body = route.request().postDataJSON();
    if (body.action === 'get_task_history') {
      protectedReadHeaders.push({ action: body.action, representative: route.request().headers()['x-representative-authorization'] || '' });
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
        task: { taskId: body.taskId, status: 'COMPLETED', currentStage: '서버 최종 검수', createdAt: '2026-11-19T09:00:00Z', completedAt: '2026-11-19T09:05:00Z' },
        eventCount: 2, truncated: false,
        events: [
          { eventType: 'WORKFLOW_STAGE_STARTED', stage: '서버 최종 검수', actor: '알렉스', detail: { outcome: '서버 원본 이력 확인' }, createdAt: '2026-11-19T09:04:00Z' },
          { eventType: 'REPRESENTATIVE_DECISION', stage: '대표 승인', actor: '대표', detail: { decision: 'APPROVE', decisionLabel: '서버 대표 승인', reason: '서버 기록 복원' }, createdAt: '2026-11-19T09:05:00Z' }
        ]
      }) });
    } else if (body.action === 'get_representative_decision') {
      protectedReadHeaders.push({ action: body.action, representative: route.request().headers()['x-representative-authorization'] || '' });
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ taskId: body.taskId, decision: 'APPROVE', decisionLabel: '서버 대표 승인', reason: '서버 기록 복원', recordedAt: '2026-11-19T09:05:00Z' }) });
    } else {
      await route.continue();
    }
  });
  await page.locator('#officeChatToken').fill('smoke-test-api-token');
  await page.reload({ waitUntil: 'commit' });
  await page.waitForFunction(() => {
    const panel = document.querySelector('#loading');
    return !panel || getComputedStyle(panel).display === 'none' || panel.textContent.includes('초기화 오류');
  }, { timeout: 45000 });
  await page.locator('#officeChatToken').fill('smoke-test-api-token');
  await page.locator('#detailToggle').click();
  await page.locator('#detailView').waitFor({ state: 'visible' });
  await page.locator('#representativeAccessToken').fill('smoke-test-representative-token');
  const managerCard = page.locator('#detailEmployeeList .detailPerson[data-emp="COO"]');
  await managerCard.waitFor({ state: 'visible', timeout: 10000 });
  await managerCard.click();
  await page.waitForFunction(() => (document.querySelector('#chatName')?.innerText || '').includes('알렉스'), { timeout: 5000 });
  const selectedManagerName = (await page.locator('#chatName').innerText()).trim();
  if (!selectedManagerName.includes('알렉스')) {
    throw new Error(`Selecting COO did not update the active employee. Expected 알렉스, found ${selectedManagerName || '(empty)'}`);
  }
  await page.locator('#close').click();
  const restoredItem = page.locator('#taskHistoryList .historyItem').filter({ hasText: '복원 테스트 업무 지시' });
  await restoredItem.waitFor({ state: 'visible', timeout: 10000 });
  await restoredItem.click();
  await page.waitForFunction(() => document.querySelector('#detailMessages').innerText.includes('복원된 결과물 본문 확인 문자열'), { timeout: 10000 });
  const restoredChat = await page.locator('#detailMessages').innerText();
  if (!restoredChat.includes('복원된 결과물 본문 확인 문자열')) throw new Error('Saved deliverable content was not restored into the conversation');
  if (!restoredChat.includes('검수 내용 복원 확인')) throw new Error('Saved final review details were not restored into the conversation');
  await page.waitForFunction(() => document.querySelector('#representativeApprove').disabled === true, { timeout: 5000 });
  const decisionHint = await page.locator('#decisionTaskHint').innerText();
  if (!decisionHint.includes('업무')) throw new Error('Representative decision was not restored in the decision panel');
  const representativeCard = page.locator('#detailEmployeeList .detailPerson[data-emp="CEO"]');
  await representativeCard.waitFor({ state: 'visible', timeout: 10000 });
  await representativeCard.click();
  const representativeHistoryItem = page.locator('#taskHistoryList .historyItem').filter({ hasText: '복원 테스트 업무 지시' });
  await representativeHistoryItem.waitFor({ state: 'visible', timeout: 5000 });
  const representativeInboxHeading = (await page.locator('#taskHistoryPanel h3').innerText()).trim();
  if (!representativeInboxHeading.includes('대표이사 전사 업무 보고함')) throw new Error('대표이사 전사 업무 보고함 제목이 표시되지 않습니다');
  const representativeHistoryCount = await page.locator('#taskHistoryList .historyItem').count();
  if (representativeHistoryCount < 1) throw new Error('대표이사 화면에서 전사 업무 이력을 조회할 수 없습니다');
  // 직원 선택은 프로필 모달을 열기 때문에 다음 직원 클릭 전에 모달을 닫아야 한다.
  if (await page.locator('#modal').isVisible()) await page.locator('#close').click();
  await page.locator('#modal').waitFor({ state: 'hidden', timeout: 5000 });
  await page.locator('#detailEmployeeList .detailPerson[data-emp="COO"]').click();
  const refreshedHistoryItem = page.locator('#taskHistoryList .historyItem').filter({ hasText: '복원 테스트 업무 지시' });
  await refreshedHistoryItem.waitFor({ state: 'visible', timeout: 5000 });
  if (await page.locator('#modal').isVisible()) await page.locator('#close').click();
  await page.locator('#modal').waitFor({ state: 'hidden', timeout: 5000 });
  // 직원 전환 뒤 서버 원본 이력을 다시 조회하도록 업무 기록을 명시적으로 재선택한다.
  await refreshedHistoryItem.click();
  await page.locator('#detailMessages').getByText('서버 원본 감사 이력').first().waitFor({ state: 'visible', timeout: 10000 });
  const refreshedChat = await page.locator('#detailMessages').innerText();
  if (!refreshedChat.includes('서버 원본 이력 확인')) throw new Error('Server audit history was not reloaded');
  if (!refreshedChat.includes('서버 대표 승인') && !refreshedChat.includes('대표 승인')) throw new Error('Server representative decision was not reloaded');
  if (protectedReadHeaders.length < 2 || protectedReadHeaders.some(item => item.representative !== 'Bearer smoke-test-representative-token')) {
    throw new Error('Protected audit and representative-decision reads must send the separate representative credential: ' + JSON.stringify(protectedReadHeaders));
  }

  const detailCount = await page.locator('#detailEmployeeList .detailPerson').count();
  if (detailCount < 31) throw new Error(`Expected at least 31 employees in detail view, found ${detailCount}`);
  // COO 선택도 프로필 모달을 열므로 사무실 화면으로 돌아가기 전에 닫는다.
  if (await page.locator('#modal').isVisible()) await page.locator('#close').click();
  await page.locator('#modal').waitFor({ state: 'hidden', timeout: 5000 });

  await page.locator('#detailToggle').click();
  await page.locator('#appMain').waitFor({ state: 'visible' });
  const backLink = await page.locator('header a.action').getAttribute('href');
  if (backLink !== './office-map.html') throw new Error(`Unexpected 2D navigation target: ${backLink}`);

  await page.locator('header a.action').click();
  await page.waitForURL('**/office-map.html', { timeout: 15000 });
  await page.locator('.office-name').waitFor({ state: 'visible', timeout: 10000 });
  const twoDName = (await page.locator('.office-name').innerText()).trim();
  if (twoDName !== 'SW AI OFFICE') throw new Error(`Unexpected 2D office title: ${twoDName}`);
  const forwardLink = page.locator('a[href="./office3d.html"]').first();
  if (await forwardLink.count() !== 1) throw new Error('2D page is missing the 3D office navigation link');
  await forwardLink.click();
  await page.waitForURL('**/office3d.html', { timeout: 15000 });
  await page.waitForFunction(() => {
    const panel = document.querySelector('#loading');
    return !panel || getComputedStyle(panel).display === 'none' || panel.textContent.includes('초기화 오류');
  }, { timeout: 45000 });
  const reentryError = await page.locator('#loading').innerText().catch(() => '');
  if (reentryError.includes('초기화 오류')) throw new Error('3D re-entry failed: ' + reentryError);
  // PDF 추출 테스트는 기존 중단 업무 복구 시나리오가 끝난 뒤 별도로 수행해 pending-task fixture와 경합하지 않게 한다.
  await page.unroute('https://ai-office-api.creditor5120.workers.dev/');
  await page.route('https://ai-office-api.creditor5120.workers.dev/', async route => {
    if (route.request().method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Representative-Authorization',
        'Access-Control-Max-Age': '86400'
      } });
      return;
    }
    const body = JSON.parse(route.request().postData() || '{}');
    if (body.action === 'get_task_history') {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
        task: { taskId: body.taskId, status: 'COMPLETED', currentStage: '완료' }, eventCount: 0, events: []
      }) });
    } else if (!body.action && body.employeeId) {
      routedPayloads.push(body);
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
        reply: 'PDF text extraction smoke test passed.',
        workflow: { currentStage: '완료', status: 'COMPLETED', resultStatus: '승인', reviewGate: { finalReleaseAllowed: true } },
        deliverables: [],
        finalReviewResults: []
      }) });
    } else {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({}) });
    }
  });
  await page.locator('#staffStrip .staffCard[data-emp="CEO"]').first().click();
  await page.locator('#close').click();
  await page.locator('#officeChatToken').fill('smoke-test-api-token');
  await page.locator('#contractPdfInput').setInputFiles({ name: 'contract-smoke.pdf', mimeType: 'application/pdf', buffer: minimalPdf('CONTRACT PDF EXTRACTION TEST') });
  await page.waitForFunction(() => document.querySelector('#contractPdfStatus')?.textContent.includes('첨부 준비 완료'), { timeout: 30000 });
  await page.locator('#taskInput').fill('첨부 계약서 PDF 검토');
  const beforePdfPayloadCount = routedPayloads.length;
  await page.locator('#sendTask').click();
  await page.waitForFunction(() => document.querySelector('#chatHistory')?.innerText.includes('PDF text extraction smoke test passed.'), { timeout: 15000 });
  if (routedPayloads.length <= beforePdfPayloadCount) throw new Error('PDF 검토 요청이 Worker 모의 서버로 전달되지 않았습니다.');
  const pdfPayload = routedPayloads[routedPayloads.length - 1];
  if (!String(pdfPayload.task || '').includes('[계약서 PDF 원문: contract-smoke.pdf]') || !String(pdfPayload.task || '').includes('CONTRACT PDF EXTRACTION TEST')) {
    throw new Error('PDF 본문이 실제 업무 요청 payload에 포함되지 않았습니다.');
  }
  if (pageErrors.length) throw new Error('Browser page errors: ' + pageErrors.join(' | '));
  console.log(JSON.stringify({
    result: 'PASS',
    canvas: true,
    staffCards: staffCount,
    visibleStaff: visibleCount,
    selectedStaff: selectedName,
    legalTeamLead: legalLeadName,
    detailViewStaff: detailCount,
    navigationTo2D: backLink,
    twoDTitle: twoDName,
    navigationBackTo3D: './office3d.html',
    pdfExtraction: true,
    pageErrors
  }, null, 2));
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
