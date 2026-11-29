# SW AI OFFICE 자동 개발 점검

- 결과: 검토용 수정안 생성
- 요약: Implement the representative-to-Alex routing contract and verify it with a regression test.

## 판단 근거

The routing contract requires that selecting the CEO (단테) in the 3D office must route the task to the COO (알렉스). The existing implementation in office3d.html was missing the specific logic to map the CEO selection to the COO employeeId and display name in the task payload. This patch updates the `submitSelectedTask` function to enforce this routing and adds a regression test in `tests/office3d-smoke.mjs` to ensure the contract is strictly followed.

