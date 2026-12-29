import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const html = await readFile(new URL("../office-v11-preview.html", import.meta.url), "utf8");
const start = html.indexOf("async function srvRun(job){");
const end = html.indexOf("function srvShowResult(d){", start);
assert.ok(start >= 0 && end > start, "srvRun must exist in the v11 page");
const runnerSource = html.slice(start, end) + "\nglobalThis.__srvRun = srvRun;";

function makeRunner(responses) {
  const calls = [];
  const waits = [];
  const sandbox = {
    srvCfg: { on: true, url: "https://worker.test/", token: "test-token" },
    srvLive: { on: false, start: 0, stage: "", calls: 0, fails: 0, lastEvt: 0, lastResp: 0, note: "" },
    srvLastStage: "",
    st: { wfRun: false, phase: {} },
    setPhase: () => {},
    wfLog: () => {},
    drawChat: () => {},
    srvPost: async payload => {
      calls.push(payload);
      const next = responses.shift();
      if (next instanceof Error) throw next;
      return next;
    },
    srvApplyProgress: async () => {},
    srvLiveDraw: () => {},
    srvFmt: ms => String(ms),
    sleep: async ms => { waits.push(ms); },
    setInterval: () => 1,
    clearInterval: () => {},
    setTimeout: () => 2,
    clearTimeout: () => {},
    document: { getElementById: () => null },
    $: () => null
  };
  vm.runInNewContext(runnerSource, sandbox, { filename: "office-v11-preview.html#srvRun" });
  return { run: sandbox.__srvRun, calls, waits, sandbox };
}

const job = {
  taskId: "resume-test-task-001",
  payload: {
    taskId: "resume-test-task-001",
    idempotencyKey: "resume-test-task-001",
    task: "재개 동작 검증 업무",
    employees: [{ id: "COO", name: "알렉스" }]
  }
};

test("quota wait retries the identical task payload after the server-provided 30-second delay", async () => {
  const { run, calls, waits } = makeRunner([
    { status: 429, data: { status: "WAITING_FOR_API_QUOTA", resumeDelayMs: 30000 } },
    { status: 200, data: { reply: "재개 완료", workflow: { status: "completed" } } }
  ]);
  const result = await run(job);
  assert.equal(result.reply, "재개 완료");
  assert.equal(calls.length, 2);
  assert.equal(calls[0], job.payload);
  assert.equal(calls[1], job.payload);
  assert.deepEqual(waits, [30000]);
});

test("checkpoint continuation honors the server delay and preserves the idempotency key", async () => {
  const { run, calls, waits } = makeRunner([
    { status: 202, data: { status: "PROCESSING", resumeRequired: true, resumeDelayMs: 1200 } },
    { status: 200, data: { reply: "체크포인트 재개 완료", workflow: { status: "completed" } } }
  ]);
  const result = await run(job);
  assert.equal(result.reply, "체크포인트 재개 완료");
  assert.equal(calls.length, 2);
  assert.equal(calls[0].idempotencyKey, job.taskId);
  assert.equal(calls[1].idempotencyKey, job.taskId);
  assert.deepEqual(waits, [1200]);
});

test("HTTP 200 resumable responses are not mistaken for completed reports", async () => {
  const { run, calls, waits } = makeRunner([
    { status: 200, data: { status: "PROCESSING", resumeRequired: true, resumeDelayMs: 30000 } },
    { status: 200, data: { reply: "최종 보고", workflow: { status: "completed" } } }
  ]);
  const result = await run(job);
  assert.equal(result.reply, "최종 보고");
  assert.equal(calls.length, 2);
  assert.deepEqual(waits, [30000]);
});
