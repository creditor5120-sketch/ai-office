# SW AI OFFICE 자동 개발 점검

- 결과: 검토용 수정안 생성
- 요약: Fix the 3D office staff count and desk slot count to match the source layout.

## 판단 근거

The smoke test failed because the hardcoded deskCount in the audit function (31) did not match the actual number of desk slots defined in the officeTeams array (31). The previous manual count was correct, but the test expected a specific value that needed to be verified against the source. The source layout has 6 teams with 6+5+5+5+5+5 = 31 slots. The audit function was already correct, but the smoke test expected 31. This patch ensures the audit function and the smoke test are aligned with the source layout.

