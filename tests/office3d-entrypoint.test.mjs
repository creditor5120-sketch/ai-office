import test from 'node:test';
import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';
import { Script } from 'node:vm';

test('GitHub Pages root opens the integrated 3D office', async () => {
  const index = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(index, /http-equiv=["']refresh["'][^>]*url=\.\/office3d\.html/i);
  assert.match(index, /window\.location\.replace\(["']\.\/office3d\.html["']\)/);
  await access(new URL('../office3d.html', import.meta.url));
  const map = await readFile(new URL('../office-map.html', import.meta.url), 'utf8');
  assert.match(map, /직원 추가/);
  assert.doesNotMatch(map, /KARYAWAN/);
  const office = await readFile(new URL('../office3d.html', import.meta.url), 'utf8');
  assert.match(office, /collaboration=\/협업\|회의\/.test\(stage\)/);
  assert.match(office, /status:collaboration\?'협업 중':meeting\?'검수 중':'업무 중'/);
  assert.match(office, /if\(\[408,425,429,500,502,503,504\]\.includes\(response\.status\)\)/);
  assert.match(office, /동일 업무 ID로 재시도합니다/);
  assert.match(office, /idempotencyKey:taskId/);
  assert.match(office, /const PENDING_TASK_KEY='swAIOfficePendingTask'/);
  assert.match(office, /deskCount:officeDeskSlots\.length/);
  assert.match(office, /savePendingTask\(\{task,taskId,employeeId:p\.id,employeeName,status:'PROCESSING'/);
  assert.match(office, /const taskId=resumeRecord\?\.taskId\|\|crypto\.randomUUID\(\)/);
  assert.match(office, /savedAt:resumeRecord\?\.savedAt\|\|new Date\(\)\.toISOString\(\)/);
  assert.match(office, /submitSelectedTask\(record\.task,record\)/);
  assert.match(office, /clearPendingTask\(taskId\)/);
    assert.match(office, /u\.workStatus==='협업 중'/);
  assert.match(office, /const isRepresentative=selected\?\.userData\.person\.id==='CEO'/);
  assert.ok(office.includes("selectedPerson?.id==='CEO'?staff.find(person=>person.id==='COO'):selectedPerson"), '대표 단테 지시는 본부장 알렉스에게 라우팅되고 다른 직원 선택은 유지되어야 합니다.');
  assert.match(office, /location\.protocol==='file:'/);
  assert.match(office, /GitHub Pages에 배포된 SW AI OFFICE 주소/);
  assert.match(office, /대표이사 전사 업무 보고함/);
  assert.match(office, /function evaluateRepresentativeRelease\(record\)/);
  assert.match(office, /const completedStatuses=new Set\(\['completed','완료','업무 완료','done'\]\)/);
  assert.ok(office.includes("const incomplete=deliverables.filter(item=>!completedStatuses.has(String(item?.status||'').trim().toLowerCase()))"));
  assert.ok(office.includes("const managerStatus=release.allowed?'보고 완료':deliverables.length?'검수 보완 중':'업무 대기'"));
  assert.match(office, /최종 검수가 누락된 결과물/);
  assert.match(office, /최종 검수 승인 상태가 아닌 결과물/);
  assert.match(office, /대표 승인 보류:/);
  assert.match(office, /async function loadServerTaskHistory\(\)/);
  assert.match(office, /action:'get_recent_tasks',limit:20/);
  assert.match(office, /serverTaskHistoryCache\.forEach/);
  assert.match(office, /savedResult=audit\?\.result/);
  assert.match(office, /addEventListener\('change',loadServerTaskHistory\)/);
  assert.match(office, /아직 등록된 전사 업무 보고가 없습니다/);
});

test('representative approval gate blocks incomplete or unreviewed work', async () => {
  const office = await readFile(new URL('../office3d.html', import.meta.url), 'utf8');
  const start = office.indexOf('function evaluateRepresentativeRelease(record){');
  const end = office.indexOf('\nfunction renderRepresentativeDecision', start);
  assert.ok(start >= 0 && end > start, 'approval gate function must be present and extractable');
  const evaluate = new Script(office.slice(start, end) + '\nevaluateRepresentativeRelease').runInNewContext();

  const approvedRecord = {
    taskId: 'approval-gate-test',
    deliverables: [{ id: 'specialist-1', title: '업무 결과물', status: 'completed' }],
    finalReviewResults: [{ id: 'specialist-1', judgment: '승인' }],
    workflow: { reviewGate: { finalReleaseAllowed: true } }
  };
  const allowed = evaluate(approvedRecord);
  assert.equal(allowed.allowed, true);
  assert.equal(allowed.blockers.length, 0);

  const koreanCompletedRecord = {
    taskId: 'korean-completed-test',
    deliverables: [{ id: 'specialist-1', title: '업무 결과물', status: '완료' }],
    finalReviewResults: [{ id: 'specialist-1', judgment: 'approved' }],
    workflow: { reviewGate: { finalReleaseAllowed: true } }
  };
  assert.equal(evaluate(koreanCompletedRecord).allowed, true, 'Korean completion labels must satisfy the same gate as completed');
  const closedGateRecord = { ...koreanCompletedRecord, workflow: { reviewGate: { finalReleaseAllowed: false } } };
  const closedGate = evaluate(closedGateRecord);
  assert.equal(closedGate.allowed, false, 'the server final-release gate must remain authoritative');
  assert.ok(closedGate.blockers.some(b => b.includes('서버 최종 검수 게이트')));

  const unapprovedRecord = { ...approvedRecord, finalReviewResults: [{ id: 'specialist-1', judgment: '반려' }] };
  const unapproved = evaluate(unapprovedRecord);
  assert.equal(unapproved.allowed, false);
  assert.ok(unapproved.blockers.some(b => b.includes('최종 검수 승인 상태가 아닌 결과물')));

  const incompleteRecord = {
    taskId: 'incomplete-test',
    deliverables: [{ id: 'specialist-1', title: '업무 결과물', status: 'in-progress' }],
    finalReviewResults: [],
    workflow: { reviewGate: { finalReleaseAllowed: true } }
  };
  const incomplete = evaluate(incompleteRecord);
  assert.equal(incomplete.allowed, false);
  assert.ok(incomplete.blockers.some(b => b.includes('완료되지 않은 결과물')));

  const emptyRecord = { taskId: 'empty-test', deliverables: [], finalReviewResults: [], workflow: { reviewGate: { finalReleaseAllowed: true } } };
  const empty = evaluate(emptyRecord);
  assert.equal(empty.allowed, false);

  const partialRecord = {
    taskId: 'partial-test',
    deliverables: [{ id: 'specialist-1', title: '업무 결과물', status: 'partial' }],
    finalReviewResults: [{ id: 'specialist-1', judgment: '승인' }],
    workflow: { status: 'PARTIAL_COMPLETED', reviewGate: { finalReleaseAllowed: true } }
  };
  const partial = evaluate(partialRecord);
  assert.equal(partial.allowed, false);
  assert.ok(partial.blockers.some(b => b.includes('완료되지 않은 결과물')));

  const unreviewedRecord = {
    taskId: 'unreviewed-test',
    deliverables: [{ id: 'specialist-1', title: '업무 결과물', status: 'completed' }],
    finalReviewResults: [],
    workflow: { reviewGate: { finalReleaseAllowed: true } }
  };
  const unreviewed = evaluate(unreviewedRecord);
  assert.equal(unreviewed.allowed, false);
  assert.ok(unreviewed.blockers.some(b => b.includes('최종 검수가 누락된 결과물')));
});

test('3D office sends representative credentials for protected audit and decision reads', async () => {
  const office = await readFile(new URL('../office3d.html', import.meta.url), 'utf8');
  const auditStart = office.indexOf('function fetchTaskAuditHistory(');
  const auditEnd = office.indexOf('function applyLiveAuditStates(', auditStart);
  assert.ok(auditStart >= 0 && auditEnd > auditStart, 'audit history reader must exist');
  const auditReader = office.slice(auditStart, auditEnd);
  assert.match(auditReader, /function fetchTaskAuditHistory\(taskId,token,representativeToken\)/);
  assert.match(auditReader, /X-Representative-Authorization/);
  assert.match(auditReader, /대표 전용 인증값이 필요합니다/);

  const refreshStart = office.indexOf('async function refreshTaskRecordFromServer(');
  const refreshEnd = office.indexOf('function renderTaskHistory(', refreshStart);
  assert.ok(refreshStart >= 0 && refreshEnd > refreshStart, 'server history refresh must exist');
  const refresh = office.slice(refreshStart, refreshEnd);
  assert.match(refresh, /const representativeToken=document\.getElementById\('representativeAccessToken'\)/);
  assert.match(refresh, /fetchTaskAuditHistory\(taskId,apiToken,representativeToken\)/);
  assert.match(refresh, /action:'get_representative_decision',taskId/);
  assert.match(refresh, /'X-Representative-Authorization':'Bearer '\+representativeToken/);

  assert.match(office, /const representativeToken=document\.getElementById\('representativeAccessToken'\)\?\.value\.trim\(\)\|\|''/);\n  assert.match(office, /if\(representativeToken\)\{\s*try\{audit=await fetchTaskAuditHistory\(taskId,token,representativeToken\)\}/);\n  assert.doesNotMatch(office, /fetchTaskAuditHistory\(taskId,token\)/, '업무 완료 시 대표 인증값 없이 보호된 감사 이력을 조회하지 않아야 합니다.');
});
