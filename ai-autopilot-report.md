# SW AI OFFICE 자동 개발 점검

- 결과: 검토용 수정안 생성
- 요약: Implement the representative-to-Alex routing contract and regression test.

## 판단 근거

The routing contract requires that selecting the CEO (단테) in the 3D office must route the task to the COO (알렉스). The current implementation was missing this specific routing logic in the `submitSelectedTask` function. This patch ensures that when the CEO is selected, the task is assigned to the COO, while other employees retain their own assignment path. A regression test is included to verify this behavior.

