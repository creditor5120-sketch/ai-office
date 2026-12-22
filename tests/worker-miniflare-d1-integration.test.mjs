import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { Miniflare, createFetchMock } from 'miniflare';
import employeeDirectory from '../employees.js';

const ACCESS = 'miniflare-local-general-secret';
const REPRESENTATIVE = 'miniflare-local-representative-secret';
const TASK_ID = 'miniflare-approval-task';
let mf;
let db;
let fetchMock;

before(async () => {
  fetchMock = createFetchMock();
  fetchMock.disableNetConnect();
  const planReply = JSON.stringify({
    leadDepartment: '법무',
    specialistIds: ['LE-02'],
    collaboratingDepartments: [],
    reason: '검증용 단일 담당자 배정',
    priority: 'P3',
    approvalRequired: false,
    approvalReason: ''
  });
  const specialistReply = '사내 회의실 예약 운영 개선안\n\n현재 예약 절차를 점검하고 이용자 편의와 운영 효율을 높이는 개선안을 정리한다. '.repeat(12);
  const aiReplies = [
    planReply,
    '실행계획: 예약 현황 조사, 운영 절차 정리, 개선안 작성, 담당 팀장 검수 순서로 진행한다.',
    specialistReply,
    '검수 판정: 승인\n\n결과물의 범위와 구성, 실행 가능성을 확인했으며 핵심 누락 사항이 없어 승인한다.',
    JSON.stringify({ issues: [] }),
    JSON.stringify({
      judgment: '승인',
      revisionChecks: [],
      completedChanges: [],
      unresolvedIssues: [],
      newRisks: [],
      verificationNeeded: [],
      summary: '독립 검수 단계에서 승인 기준을 충족했다.'
    })
  ];
  const aiOrigin = fetchMock.get('https://openrouter.ai');
  for (const reply of aiReplies) {
    aiOrigin.intercept({ method: 'POST', path: '/api/v1/chat/completions' }).reply(200, JSON.stringify({
      choices: [{ message: { content: reply }, finish_reason: 'stop' }]
    }));
  }

  mf = new Miniflare({
    modules: true,
    scriptPath: new URL('../worker/SW_AI_OFFICE_Worker_v51_22_completion_audit.js', import.meta.url).pathname,
    // The bundled Miniflare workerd currently supports compatibility dates only through 2026-05-03.
    // Keep the production Worker source unchanged; this test date controls the local simulator only.
    // Raise this date when the Miniflare runtime supports the production compatibility date (2026-12-04).
    compatibilityDate: '2026-05-03',
    d1Databases: { DB: 'sw-ai-office-miniflare-test' },
    bindings: {
      OFFICE_ACCESS_TOKEN: ACCESS,
      REPRESENTATIVE_ACCESS_TOKEN: REPRESENTATIVE,
      OPENROUTER_API_KEY: 'miniflare-local-ai-key'
    },
    fetchMock,
    cf: false
  });
  await mf.ready;
  db = await mf.getD1Database('DB');
  const schemaStatements = [
    `CREATE TABLE tasks (
      task_id TEXT PRIMARY KEY,
      idempotency_key TEXT NOT NULL UNIQUE,
      task TEXT NOT NULL,
      status TEXT NOT NULL,
      current_stage TEXT,
      input_json TEXT,
      partial_result_json TEXT,
      error_message TEXT,
      attempt_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      started_at TEXT,
      completed_at TEXT,
      control_request TEXT NOT NULL DEFAULT 'NONE',
      lock_token TEXT,
      lease_expires_at TEXT,
      execution_version TEXT,
      checkpoint_stage TEXT,
      checkpoint_json TEXT
    )`,
    `CREATE TABLE task_events (
      event_id TEXT PRIMARY KEY,
      task_id TEXT NOT NULL,
      event_type TEXT NOT NULL,
      actor TEXT,
      stage TEXT,
      detail_json TEXT,
      created_at TEXT NOT NULL
    )`,
    `CREATE TABLE task_checkpoints (
      checkpoint_id TEXT PRIMARY KEY,
      task_id TEXT NOT NULL,
      stage_key TEXT NOT NULL,
      stage_name TEXT,
      checkpoint_json TEXT,
      created_at TEXT NOT NULL,
      UNIQUE(task_id, stage_key)
    )`
  ];
  for (const statement of schemaStatements) await db.prepare(statement).run();
  const report = {
    reply: 'Miniflare 실제 Worker 보고서',
    workflow: {
      status: 'COMPLETED',
      resultStatus: '승인',
      reviewGate: { finalReleaseAllowed: true }
    },
    deliverables: [{ id: 'MA-02', status: 'completed', content: '실제 D1 검증 결과물' }]
  };
  await db.prepare(`
    INSERT INTO tasks
      (task_id, idempotency_key, task, status, current_stage, input_json,
       partial_result_json, attempt_count, created_at, updated_at, completed_at)
    VALUES (?, ?, ?, 'COMPLETED', ?, '{}', ?, 1, ?, ?, ?)
  `).bind(
    TASK_ID, TASK_ID, 'Miniflare 실제 D1 승인 검증', '최종 검수',
    JSON.stringify(report),
    '2026-12-04T00:00:00.000Z',
    '2026-12-04T00:01:00.000Z',
    '2026-12-04T00:01:00.000Z'
  ).run();
  await db.prepare(`
    INSERT INTO task_events
      (event_id, task_id, event_type, actor, stage, detail_json, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).bind(
    'miniflare-seed-event', TASK_ID, 'WORKFLOW_STAGE_COMPLETED',
    '알렉스', '최종 검수',
    JSON.stringify({ outcome: 'Miniflare D1 원본 이력 확인' }),
    '2026-12-04T00:01:00.000Z'
  ).run();
});

after(async () => {
  if (mf) await mf.dispose();
});

async function callWorker(body, { representative = true } = {}) {
  const headers = {
    'Content-Type': 'application/json',
    Authorization: 'Bearer ' + ACCESS
  };
  if (representative) {
    headers['X-Representative-Authorization'] = 'Bearer ' + REPRESENTATIVE;
  }
  const response = await mf.dispatchFetch('https://worker.test/', {
    method: 'POST',
    headers,
    body: JSON.stringify(body)
  });
  return { status: response.status, body: await response.json() };
}

test('Miniflare workerd executes the actual Worker against a local D1 binding', async () => {
  const unauthorized = await callWorker(
    { action: 'get_task_history', taskId: TASK_ID },
    { representative: false }
  );
  assert.equal(unauthorized.status, 401);

  const history = await callWorker({ action: 'get_task_history', taskId: TASK_ID });
  assert.equal(history.status, 200, JSON.stringify(history.body));
  assert.equal(history.body.task.taskId, TASK_ID);
  assert.equal(history.body.task.status, 'COMPLETED');
  assert.equal(history.body.events.length, 1);
  assert.equal(history.body.events[0].detail.outcome, 'Miniflare D1 원본 이력 확인');

  const approved = await callWorker({
    action: 'representative_decision',
    taskId: TASK_ID,
    decision: 'APPROVE'
  });
  assert.equal(approved.status, 200, JSON.stringify(approved.body));
  assert.equal(approved.body.decision, 'APPROVE');
  assert.equal(approved.body.finalReleaseAllowed, true);

  const duplicate = await callWorker({
    action: 'representative_decision',
    taskId: TASK_ID,
    decision: 'APPROVE'
  });
  assert.equal(duplicate.status, 200);
  assert.equal(duplicate.body.duplicate, true);

  const conflict = await callWorker({
    action: 'representative_decision',
    taskId: TASK_ID,
    decision: 'REJECT',
    reason: '이미 승인된 결정의 덮어쓰기 차단 확인'
  });
  assert.equal(conflict.status, 409);

  const decision = await callWorker({
    action: 'get_representative_decision',
    taskId: TASK_ID
  });
  assert.equal(decision.status, 200);
  assert.equal(decision.body.decision, 'APPROVE');

  const audit = await db.prepare(`
    SELECT COUNT(*) AS total
    FROM task_events
    WHERE task_id = ? AND event_type = 'REPRESENTATIVE_DECISION'
  `).bind(TASK_ID).first();
  assert.equal(audit.total, 1);
});

test('Miniflare Worker rejects representative approval for partial work', async () => {
  const report = {
    workflow: {
      status: 'PARTIAL_COMPLETED',
      resultStatus: '부분 완료',
      reviewGate: { finalReleaseAllowed: true }
    },
    deliverables: [{ id: 'MA-02', status: 'completed' }]
  };
  await db.prepare(`
    INSERT INTO tasks
      (task_id, idempotency_key, task, status, current_stage, input_json,
       partial_result_json, attempt_count, created_at, updated_at, completed_at)
    VALUES (?, ?, ?, 'PARTIAL_COMPLETED', ?, '{}', ?, 1, ?, ?, ?)
  `).bind(
    'miniflare-partial-task', 'miniflare-partial-task', '부분 완료 승인 차단',
    '부분 완료', JSON.stringify(report),
    '2026-12-04T00:02:00.000Z',
    '2026-12-04T00:03:00.000Z',
    '2026-12-04T00:03:00.000Z'
  ).run();

  const response = await callWorker({
    action: 'representative_decision',
    taskId: 'miniflare-partial-task',
    decision: 'APPROVE'
  });
  assert.equal(response.status, 409);
  const count = await db.prepare(`
    SELECT COUNT(*) AS total FROM task_events
    WHERE task_id = 'miniflare-partial-task'
      AND event_type = 'REPRESENTATIVE_DECISION'
  `).first();
  assert.equal(count.total, 0);
});


test('the production employee directory has one team leader and at least one specialist in every department', () => {
  const departments = [...new Set(employeeDirectory
    .filter(employee => employee.position === '팀장')
    .map(employee => employee.department))];
  assert.equal(departments.length, 6);
  for (const department of departments) {
    const members = employeeDirectory.filter(employee => employee.department === department);
    assert.equal(members.filter(employee => employee.position === '팀장').length, 1, department + ' must have exactly one team leader');
    assert.ok(members.some(employee => employee.position === '전문 직원'), department + ' must have at least one specialist');
  }
  assert.equal(employeeDirectory.filter(employee => employee.id === 'COO').length, 1);
  assert.equal(employeeDirectory.find(employee => employee.id === 'LE-01')?.position, '팀장');
  assert.equal(employeeDirectory.find(employee => employee.id === 'LE-02')?.position, '전문 직원');
});

test('Miniflare completes the representative-to-Alex-to-specialist-to-team-lead workflow with local D1 checkpoints', async () => {
  const taskId = 'miniflare-full-workflow-task';
  // UI와 동일한 정식 직원 명단을 사용한다. 별도 가짜 조직도를 만들지 않는다.
  const displayNames = { COO: '알렉스', 'LE-01': '피터', 'LE-02': '앤' };
  const employees = employeeDirectory.map(employee => ({ ...employee, name: displayNames[employee.id] || employee.name }));
  const payload = {
    taskId,
    idempotencyKey: taskId,
    task: '계약서 검토 업무의 검수 절차 개선안 초안 작성',
    employee: '단테',
    employeeId: 'CEO',
    employees
  };
  let finalResponse = null;

  for (let attempt = 0; attempt < 10; attempt++) {
    const response = await mf.dispatchFetch('https://worker.test/', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + ACCESS
      },
      body: JSON.stringify(payload)
    });
    const body = await response.json();
    if (body.status === 'PROCESSING') {
      assert.equal(response.status, 202, JSON.stringify(body));
      continue;
    }
    finalResponse = { status: response.status, body };
    break;
  }

  assert.ok(finalResponse, 'the workflow should finish within the bounded resume loop');
  assert.equal(finalResponse.status, 200, JSON.stringify(finalResponse.body));
  assert.equal(finalResponse.body.taskId, taskId);
  assert.equal(finalResponse.body.workflow.status, 'completed');
  assert.equal(finalResponse.body.workflow.reviewGate.finalReleaseAllowed, true);
  assert.equal(finalResponse.body.deliverables.length, 1);
  assert.equal(finalResponse.body.deliverables[0].id, 'LE-02');
  assert.equal(finalResponse.body.deliverables[0].title, '앤');
  assert.equal(finalResponse.body.deliverables[0].teamLeader, '피터');
  assert.equal(finalResponse.body.deliverables[0].status, 'completed');
  assert.equal(finalResponse.body.finalReviewResults[0].judgment, '승인');
  assert.equal(finalResponse.body.workflow.leadDepartment, '법무');
  assert.equal(finalResponse.body.workflow.teamLeader, '피터');
  assert.equal(finalResponse.body.workflow.externalExecution, 'not_performed');
  assert.equal(finalResponse.body.workflow.executionStatus, 'ai_work_completed_external_not_performed');

  const representativeApproval = await callWorker({
    action: 'representative_decision',
    taskId,
    decision: 'APPROVE'
  });
  assert.equal(representativeApproval.status, 200, JSON.stringify(representativeApproval.body));
  assert.equal(representativeApproval.body.decision, 'APPROVE');

  const representativeReadback = await callWorker({
    action: 'get_representative_decision',
    taskId
  });
  assert.equal(representativeReadback.status, 200);
  assert.equal(representativeReadback.body.decision, 'APPROVE');

  const savedTask = await db.prepare(
    'SELECT status, current_stage, partial_result_json, lock_token FROM tasks WHERE task_id = ?'
  ).bind(taskId).first();
  assert.equal(savedTask.status, 'COMPLETED');
  assert.equal(savedTask.lock_token, null);
  const savedReport = JSON.parse(savedTask.partial_result_json);
  assert.equal(savedReport.workflow.reviewGate.finalReleaseAllowed, true);

  const checkpoints = await db.prepare(
    'SELECT stage_key FROM task_checkpoints WHERE task_id = ? ORDER BY stage_key'
  ).bind(taskId).all();
  assert.equal(checkpoints.results.length, 6);
  assert.deepEqual(checkpoints.results.map(item => item.stage_key), [
    'v51_ai_call_0',
    'v51_ai_call_1',
    'v51_ai_call_2',
    'v51_ai_call_3',
    'v51_ai_call_4',
    'v51_ai_call_5'
  ]);

  const events = await db.prepare(
    'SELECT event_type, stage FROM task_events WHERE task_id = ? ORDER BY created_at, rowid'
  ).bind(taskId).all();
  assert.ok(events.results.some(event => event.event_type === 'TASK_ACCEPTED'));
  assert.ok(events.results.some(event => event.event_type === 'TASK_COMPLETED'));
  assert.ok(events.results.some(event => event.event_type === 'WORKFLOW_STAGE_COMPLETED'));
  assert.ok(events.results.some(event => String(event.stage || '').includes('본부장 업무 분석 및 배정')));
  assert.ok(events.results.some(event => String(event.stage || '').includes('팀장 2차 최종 검수')));
});


test('contract PDF review uses the legal fast lane and preserves independent specialist and team-lead review', async () => {
  const taskId = 'miniflare-contract-fast-lane';
  const contractReply = [
    '계약서 검토 의견',
    '',
    '중요 위험: 조항 5.1의 대금 지급 조건이 검수 합격과 연결되어 있지 않아 구매자가 제품의 적합성을 확인하기 전에 대금을 지급할 위험이 있습니다.',
    '필요한 수정: 대금 지급 시점을 검수 합격 및 적법한 세금계산서 수령 이후로 정하고, 불합격 시 시정 또는 재납품 절차를 명확히 해야 합니다.',
    '검토 범위: 계약 당사자 역할, 대금 지급, 검수, 하자 처리 및 책임 제한을 중심으로 실질적인 위험을 확인했습니다.'
  ].join('\n\n').repeat(3);
  const replies = [
    contractReply,
    '검수 판정: 승인\n\n대금 지급 조건과 검수 합격의 관계를 정확히 지적했고, 수정 방향도 실무적으로 타당합니다. 중대한 누락이나 오류가 확인되지 않아 승인합니다.',
    JSON.stringify({
      judgment: '승인',
      revisionChecks: [],
      completedChanges: [],
      unresolvedIssues: [],
      newRisks: [],
      verificationNeeded: [],
      summary: '독립 검수 승인'
    })
  ];
  const aiOrigin = fetchMock.get('https://openrouter.ai');
  for (const reply of replies) {
    aiOrigin.intercept({ method: 'POST', path: '/api/v1/chat/completions' }).reply(200, JSON.stringify({
      choices: [{ message: { content: reply }, finish_reason: 'stop' }]
    }));
  }

  const displayNames = { COO: '알렉스', 'LE-01': '피터', 'LE-02': '앤' };
  const employees = employeeDirectory.map(employee => ({ ...employee, name: displayNames[employee.id] || employee.name }));
  const payload = {
    taskId,
    idempotencyKey: taskId,
    task: '첨부한 계약서 전체를 검토하고 실질적인 법률·상업상 위험과 필요한 수정 조항을 검토해 주세요.\n\n[계약서 PDF 원문: contract-fast-lane.pdf]\n총 1페이지에서 추출한 본문입니다.\n\n[페이지 1]\n조항 5.1 대금 지급 및 검수 조건',
    employee: '알렉스',
    employeeId: 'COO',
    employees
  };
  let finalResponse = null;
  for (let attempt = 0; attempt < 10; attempt++) {
    const response = await mf.dispatchFetch('https://worker.test/', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + ACCESS
      },
      body: JSON.stringify(payload)
    });
    const body = await response.json();
    if (body.status === 'PROCESSING') {
      assert.equal(response.status, 202, JSON.stringify(body));
      continue;
    }
    finalResponse = { status: response.status, body };
    break;
  }

  assert.ok(finalResponse, 'contract PDF fast lane should finish within the bounded resume loop');
  assert.equal(finalResponse.status, 200, JSON.stringify(finalResponse.body));
  assert.equal(finalResponse.body.workflow.leadDepartment, '법무');
  assert.equal(finalResponse.body.deliverables[0].id, 'LE-02');
  assert.equal(finalResponse.body.deliverables[0].teamLeader, '피터');
  assert.equal(finalResponse.body.finalReviewResults[0].judgment, '승인');
  assert.equal(finalResponse.body.workflow.reviewGate.finalReleaseAllowed, true);

  const checkpoints = await db.prepare(
    'SELECT stage_key FROM task_checkpoints WHERE task_id = ? ORDER BY stage_key'
  ).bind(taskId).all();
  assert.deepEqual(checkpoints.results.map(item => item.stage_key), [
    'v51_ai_call_0',
    'v51_ai_call_1',
    'v51_ai_call_2'
  ]);
});
