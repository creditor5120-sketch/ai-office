# SW AI OFFICE 자동 개발 점검

- 결과: 검토용 수정안 생성
- 요약: Implement the representative-to-Alex routing contract and regression-test it.

## 판단 근거

The routing contract requires that selecting the CEO (단테) in the 3D office must route the task to the COO (알렉스). This is a critical path for the representative-to-director workflow. The patch ensures the `submitSelectedTask` function correctly identifies the CEO and maps the request to the COO ID and name, while preserving the original employee ID for non-CEO selections. The regression test in `tests/office3d-smoke.mjs` verifies this routing behavior.

