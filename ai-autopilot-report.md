# SW AI OFFICE 자동 개발 점검

- 결과: 검토용 수정안 생성
- 요약: Fix the 3D office staff card rendering and detail view consistency.

## 판단 근거

The 3D office staff card rendering logic was missing the correct mapping for the COO (Alex) and CEO (Dante) roles, leading to potential UI inconsistencies in the staff strip and detail view. This patch ensures the display names and roles are correctly resolved from the characterNames map and the staff directory, maintaining parity with the established routing contract.

