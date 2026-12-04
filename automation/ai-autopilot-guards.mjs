export const REPRESENTATIVE_ROUTING_EXPRESSION = "selectedPerson?.id==='CEO'?staff.find(person=>person.id==='COO'):selectedPerson";

export function hasCompletedRepresentativeRoutingEvidence(officeSource, regressionTest) {
  return typeof officeSource === "string" &&
    typeof regressionTest === "string" &&
    officeSource.includes(REPRESENTATIVE_ROUTING_EXPRESSION) &&
    regressionTest.includes(REPRESENTATIVE_ROUTING_EXPRESSION);
}

export function suppressDuplicateCompletedProposal({ patch, summary = "", rationale = "", officeSource = "", regressionTest = "" }) {
  const evidence = hasCompletedRepresentativeRoutingEvidence(officeSource, regressionTest);
  const touchesRouting = typeof patch === "string" && (
    patch.includes(REPRESENTATIVE_ROUTING_EXPRESSION) ||
    /^(?:\\+|-).*?(?:selectedPerson|employeeId|employeeName|CEO|COO|단테|알렉스).*?(?:selectedPerson|employeeId|employeeName|CEO|COO|단테|알렉스)/m.test(patch)
  );
  if (!evidence || !touchesRouting) {
    return { patch, rejected: false, reason: "" };
  }

  const proposal = [summary, rationale].join("\\n");
  const label = /대표|단테|알렉스|CEO|COO|representative|director/i.test(proposal)
    ? "완료된 대표 단테 → 본부장 알렉스 라우팅"
    : "완료된 대표 라우팅";
  return {
    patch: "",
    rejected: true,
    reason: "현재 office3d.html과 회귀 테스트에서 " + label + " 구현이 확인되어 중복 수정안을 거부했습니다."
  };
}
