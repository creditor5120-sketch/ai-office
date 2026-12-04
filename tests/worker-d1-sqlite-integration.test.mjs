import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { webcrypto } from 'node:crypto';
import initSqlJs from 'sql.js';

const source = await readFile(new URL('../worker/SW_AI_OFFICE_Worker_v51_22_completion_audit.js', import.meta.url), 'utf8');
const SQL = await initSqlJs();

class SQLiteD1Statement {
  constructor(database, sql) { this.database = database; this.sql = sql; this.values = []; }
  bind(...values) { this.values = values; return this; }
  first() {
    const statement = this.database.sqlite.prepare(this.sql);
    try {
      statement.bind(this.values);
      return statement.step() ? statement.getAsObject() : null;
    } finally { statement.free(); }
  }
  all() {
    const statement = this.database.sqlite.prepare(this.sql);
    const results = [];
    try {
      statement.bind(this.values);
      while (statement.step()) results.push(statement.getAsObject());
      return { results, success: true };
    } finally { statement.free(); }
  }
  run() {
    this.database.sqlite.run(this.sql, this.values);
    return { success: true, meta: { changes: this.database.sqlite.getRowsModified() } };
  }
}

class SQLiteD1 {
  constructor(sqlite) { this.sqlite = sqlite; }
  prepare(sql) { return new SQLiteD1Statement(this, sql); }
  batch(statements) {
    this.sqlite.run('BEGIN');
    try {
      const results = statements.map(statement => statement.run());
      this.sqlite.run('COMMIT');
      return results;
    } catch (error) {
      this.sqlite.run('ROLLBACK');
      throw error;
    }
  }
}

function createSchema(sqlite) {
  sqlite.run(`
    CREATE TABLE tasks (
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
    );
    CREATE TABLE task_events (
      event_id TEXT PRIMARY KEY,
      task_id TEXT NOT NULL,
      event_type TEXT NOT NULL,
      actor TEXT,
      stage TEXT,
      detail_json TEXT,
      created_at TEXT NOT NULL
    );
    CREATE TABLE task_checkpoints (
      checkpoint_id TEXT PRIMARY KEY,
      task_id TEXT NOT NULL,
      stage_key TEXT NOT NULL,
      stage_name TEXT,
      checkpoint_json TEXT,
      created_at TEXT NOT NULL,
      UNIQUE(task_id, stage_key)
    );
  `);
}

let aiCalls = 0;
const planResponse = {
  leadDepartment: '경영관리팀',
  specialistIds: ['MA-02'],
  collaboratingDepartments: [],
  reason: '검증용 단일 담당자 배정',
  priority: 'P3',
  approvalRequired: false,
  approvalReason: ''
};
const sandbox = {
  crypto: webcrypto, Request, Response, Headers, URL, console,
  TextEncoder, TextDecoder, AbortSignal, setTimeout, clearTimeout,
  fetch: async (_url, options) => {
    aiCalls++;
    const request = JSON.parse(options.body);
    const isJson = Boolean(request.response_format);
    const answer = isJson ? JSON.stringify(planResponse) : '검증용 실행계획입니다. 실제 외부 실행은 수행하지 않습니다.';
    return new Response(JSON.stringify({
      choices: [{ message: { content: answer }, finish_reason: 'stop' }]
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }
};
vm.runInNewContext(source.replace('export default {', 'const worker = {') + '\n;globalThis.__worker = worker;', sandbox, {
  filename: 'SW_AI_OFFICE_Worker_v51_22_completion_audit.js'
});
const worker = sandbox.__worker;

const ACCESS = 'local-integration-general-secret';
const REPRESENTATIVE = 'local-integration-representative-secret';
const employees = [
  { id: 'COO', name: '알렉스', department: '본부장실', position: '본부장', instruction: '업무를 분석하고 배정한다.' },
  { id: 'MA-01', name: '데니스', department: '경영관리팀', position: '경영관리팀장', instruction: '결과물을 검수한다.' },
  { id: 'MA-02', name: '경영관리 담당자', department: '경영관리팀', position: '담당자', instruction: '업무 결과물을 작성한다.' }
];

async function invoke(db, body, { representative = true } = {}) {
  const headers = {
    'Content-Type': 'application/json',
    Authorization: 'Bearer ' + ACCESS
  };
  if (representative) headers['X-Representative-Authorization'] = 'Bearer ' + REPRESENTATIVE;
  const response = await worker.fetch(new Request('https://worker.test/', {
    method: 'POST', headers, body: JSON.stringify(body)
  }), {
    OFFICE_ACCESS_TOKEN: ACCESS,
    REPRESENTATIVE_ACCESS_TOKEN: REPRESENTATIVE,
    OPENROUTER_API_KEY: 'local-mock-key',
    DB: db
  });
  return { status: response.status, body: await response.json() };
}

test('real SQLite-backed Worker accepts a task, checkpoints Alex routing, and resumes idempotently', async () => {
  aiCalls = 0;
  const sqlite = new SQL.Database();
  createSchema(sqlite);
  const db = new SQLiteD1(sqlite);
  const payload = {
    taskId: 'sqlite-e2e-task-001',
    idempotencyKey: 'sqlite-e2e-task-001',
    task: 'SW AI OFFICE 검증용 업무 흐름 테스트',
    employee: '단테',
    employeeId: 'CEO',
    employees
  };

  const first = await invoke(db, payload);
  assert.equal(first.status, 200, JSON.stringify(first.body));
  assert.equal(first.body.status, 'PROCESSING');
  assert.equal(first.body.taskId, payload.taskId);

  const saved = db.prepare('SELECT status, attempt_count, lock_token FROM tasks WHERE task_id = ?').bind(payload.taskId).first();
  assert.equal(saved.status, 'PROCESSING');
  assert.equal(saved.attempt_count, 1);
  assert.equal(saved.lock_token, null, 'the request must release its lease after yielding');

  const firstCheckpoint = db.prepare('SELECT stage_key, checkpoint_json FROM task_checkpoints WHERE task_id = ?').bind(payload.taskId).all();
  assert.equal(firstCheckpoint.results.length, 1);
  assert.equal(firstCheckpoint.results[0].stage_key, 'v51_ai_call_0');
  const checkpoint = JSON.parse(firstCheckpoint.results[0].checkpoint_json);
  assert.equal(checkpoint.value, JSON.stringify(planResponse));

  const firstEvents = db.prepare('SELECT event_type, stage FROM task_events WHERE task_id = ? ORDER BY rowid').bind(payload.taskId).all().results;
  assert.ok(firstEvents.some(event => event.event_type === 'TASK_ACCEPTED'));
  assert.ok(firstEvents.some(event => event.event_type === 'AI_CALL_CHECKPOINT_SAVED'));
  assert.ok(firstEvents.some(event => event.event_type === 'TASK_YIELDED_FOR_NEXT_REQUEST'));

  const second = await invoke(db, payload);
  assert.equal(second.status, 200, JSON.stringify(second.body));
  assert.equal(second.body.status, 'PROCESSING');
  assert.equal(aiCalls, 2, 'the first AI result must be replayed from D1; only the next stage may call the provider');

  const afterResume = db.prepare('SELECT attempt_count, lock_token FROM tasks WHERE task_id = ?').bind(payload.taskId).first();
  assert.equal(afterResume.attempt_count, 2);
  assert.equal(afterResume.lock_token, null);
  const checkpointsAfterResume = db.prepare('SELECT stage_key FROM task_checkpoints WHERE task_id = ? ORDER BY stage_key').bind(payload.taskId).all().results;
  assert.deepEqual(checkpointsAfterResume.map(row => row.stage_key), ['v51_ai_call_0', 'v51_ai_call_1']);

  const history = await invoke(db, { action: 'get_task_history', taskId: payload.taskId });
  assert.equal(history.status, 200);
  assert.ok(history.body.events.some(event => event.eventType === 'AI_CALL_CHECKPOINT_SAVED'));
  assert.equal(history.body.task.status, 'PROCESSING');
  sqlite.close();
});

test('real SQLite-backed representative approval is gated, immutable, and readable', async () => {
  const sqlite = new SQL.Database();
  createSchema(sqlite);
  const db = new SQLiteD1(sqlite);
  const report = {
    taskId: 'sqlite-approval-task',
    reply: '검수 완료된 검증 보고서',
    deliverables: [{ id: 'MA-02', status: 'completed', content: '검증 결과물' }],
    workflow: { status: 'completed', resultStatus: '완료', reviewGate: { finalReleaseAllowed: true } }
  };
  db.prepare(`INSERT INTO tasks
    (task_id, idempotency_key, task, status, current_stage, input_json, partial_result_json, attempt_count, created_at, updated_at, completed_at)
    VALUES (?, ?, ?, 'COMPLETED', ?, '{}', ?, 1, ?, ?, ?)`)
    .bind('sqlite-approval-task', 'sqlite-approval-task', '검증 승인 업무', '최종 검수', JSON.stringify(report),
      '2026-12-04T00:00:00.000Z', '2026-12-04T00:01:00.000Z', '2026-12-04T00:01:00.000Z').run();

  const denied = await invoke(db, { action: 'representative_decision', taskId: 'sqlite-approval-task', decision: 'APPROVE' }, { representative: false });
  assert.equal(denied.status, 401);

  const approved = await invoke(db, { action: 'representative_decision', taskId: 'sqlite-approval-task', decision: 'APPROVE' });
  assert.equal(approved.status, 200, JSON.stringify(approved.body));
  assert.equal(approved.body.decision, 'APPROVE');

  const duplicate = await invoke(db, { action: 'representative_decision', taskId: 'sqlite-approval-task', decision: 'APPROVE' });
  assert.equal(duplicate.status, 200);
  assert.equal(duplicate.body.duplicate, true);

  const conflict = await invoke(db, { action: 'representative_decision', taskId: 'sqlite-approval-task', decision: 'REJECT', reason: '변경 불가 확인' });
  assert.equal(conflict.status, 409);

  const readback = await invoke(db, { action: 'get_representative_decision', taskId: 'sqlite-approval-task' });
  assert.equal(readback.status, 200);
  assert.equal(readback.body.decision, 'APPROVE');
  const decisions = db.prepare("SELECT COUNT(*) AS total FROM task_events WHERE task_id = ? AND event_type = 'REPRESENTATIVE_DECISION'")
    .bind('sqlite-approval-task').first();
  assert.equal(decisions.total, 1);
  sqlite.close();
});
