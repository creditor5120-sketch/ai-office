# SW AI OFFICE 자동 개발 점검

- 결과: 검토용 수정안 생성
- 요약: Fix the 3D office staff card rendering and detail view consistency.

## 판단 근거

The current implementation of staff card rendering and detail view list generation relies on a static `staff` array that does not fully synchronize with the `avatars` array in the 3D scene, leading to potential UI inconsistencies. This patch ensures that the staff cards and detail view list are generated directly from the `avatars` data, which is the source of truth for the 3D scene, and ensures the CEO/COO role mapping is consistently applied.

