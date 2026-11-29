# SW AI OFFICE 자동 개발 점검

- 결과: 검토용 수정안 생성
- 요약: Implement the representative-to-Alex routing contract and verify it with a regression test.

## 판단 근거

The routing contract requires that selecting the CEO (단테) in the 3D office must route the task to the COO (알렉스). The current implementation already has the logic, but it needs to be explicitly verified in the smoke test to ensure the payload sent to the API contains the correct employeeId and name. This patch ensures the smoke test correctly validates this routing behavior.

