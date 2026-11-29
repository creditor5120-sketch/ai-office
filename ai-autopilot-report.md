# SW AI OFFICE 자동 개발 점검

- 결과: 검토용 수정안 생성
- 요약: Implement the representative-to-Alex routing contract and verify it with a regression test.

## 판단 근거

The routing contract requires that selecting the CEO (단테) in the 3D office must route the task to the COO (알렉스) with the correct employeeId and display name. This patch ensures the `submitSelectedTask` function in `office3d.html` correctly identifies the CEO and maps the request to the COO, while preserving the original employee ID for other staff. A regression test in `tests/office3d-smoke.mjs` verifies this routing behavior.

