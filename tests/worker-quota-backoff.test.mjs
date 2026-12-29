import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const source = await readFile(new URL("../worker/SW_AI_OFFICE_Worker_v51_22_completion_audit.js", import.meta.url), "utf8");
const executable = source.replace("export default {", "const worker = {") + String.fromCharCode(10) + ";globalThis.__getResumeDelayMs = getResumeDelayMs;";
const sandbox = {};
vm.runInNewContext(executable, sandbox, { filename: "SW_AI_OFFICE_Worker_v51_22_completion_audit.js" });
const getResumeDelayMs = sandbox.__getResumeDelayMs;

test("AI quota exhaustion waits 30 seconds before resuming", () => {
  assert.equal(getResumeDelayMs("WAITING_FOR_API_QUOTA", false, false), 30000);
});

test("provider overload and timeout keep the 30-second recovery delay", () => {
  assert.equal(getResumeDelayMs("PROCESSING", true, false), 30000);
  assert.equal(getResumeDelayMs("PROCESSING", false, true), 30000);
});

test("ordinary checkpoint continuation keeps the short delay", () => {
  assert.equal(getResumeDelayMs("PROCESSING", false, false), 1200);
});
