import test from "node:test";
import assert from "node:assert/strict";
import {
  REPRESENTATIVE_ROUTING_EXPRESSION,
  hasCompletedRepresentativeRoutingEvidence,
  suppressDuplicateCompletedProposal
} from "../automation/ai-autopilot-guards.mjs";

const officeSource = `const p=resumeRecord?staff.find(person=>person.id===resumeRecord.employeeId):(selectedPerson?.id==='CEO'?staff.find(person=>person.id==='COO'):selectedPerson);`;
const regressionTest = `assert.ok(office.includes("${REPRESENTATIVE_ROUTING_EXPRESSION}"));`;

test("completed representative-to-Alex routing requires implementation and regression evidence", () => {
  assert.equal(hasCompletedRepresentativeRoutingEvidence(officeSource, regressionTest), true);
  assert.equal(hasCompletedRepresentativeRoutingEvidence(officeSource, ""), false);
  assert.equal(hasCompletedRepresentativeRoutingEvidence("", regressionTest), false);
});

test("rejects a duplicate proposal that tries to re-add completed representative routing", () => {
  const result = suppressDuplicateCompletedProposal({
    patch: `diff --git a/office3d.html b/office3d.html
--- a/office3d.html
+++ b/office3d.html
@@ -1 +1 @@
-const p=selectedPerson;
+const p=selectedPerson?.id==='CEO'?staff.find(person=>person.id==='COO'):selectedPerson;`,
    summary: "Implement representative-to-Alex routing",
    rationale: "CEO instructions should route to COO.",
    officeSource,
    regressionTest
  });
  assert.equal(result.rejected, true);
  assert.equal(result.patch, "");
  assert.match(result.reason, /중복 수정안을 거부/);
});

test("keeps unrelated proposals and does not suppress when routing evidence is incomplete", () => {
  const unrelatedPatch = "diff --git a/office3d.html b/office3d.html\\n--- a/office3d.html\\n+++ b/office3d.html\\n@@ -1 +1 @@\\n-old\\n+new";
  const unrelated = suppressDuplicateCompletedProposal({
    patch: unrelatedPatch,
    summary: "Improve tablet layout",
    officeSource,
    regressionTest
  });
  assert.equal(unrelated.rejected, false);
  assert.equal(unrelated.patch, unrelatedPatch);

  const unverified = suppressDuplicateCompletedProposal({
    patch: `+const p=selectedPerson?.id==='CEO'?staff.find(person=>person.id==='COO'):selectedPerson;`,
    summary: "Restore CEO routing",
    officeSource,
    regressionTest: ""
  });
  assert.equal(unverified.rejected, false);
});
