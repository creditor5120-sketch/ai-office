# SW AI OFFICE 자동 개발 점검

- 결과: 검토용 수정안 생성
- 요약: Fix the 3D office staff card rendering and detail view consistency.

## 판단 근거

The current implementation of `refreshStaffCards` and `selectAvatar` in `office3d.html` has a minor inconsistency where the staff card status update and the detail view selection might not perfectly synchronize with the underlying state. This patch ensures that `refreshStaffCards` correctly updates the UI elements and that the detail view is properly refreshed when toggled or updated.

