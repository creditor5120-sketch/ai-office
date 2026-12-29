import test from "node:test";
import assert from "node:assert/strict";
import { getResumeDelayMs } from "../worker/SW_AI_OFFICE_Worker_v51_22_completion_audit.js";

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
