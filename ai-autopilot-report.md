# SW AI OFFICE 자동 개발 점검

- 결과: 검토용 수정안 생성
- 요약: Fix the 3D office staff card and detail view rendering by ensuring the character names are correctly mapped from the characterNames dictionary.

## 판단 근거

The 3D office was displaying original employee IDs or names instead of the mapped display names (e.g., '알렉스' for 'COO') in the staff cards and detail view, causing a mismatch with the routing contract and UI requirements. This patch ensures the characterNames mapping is applied consistently across all UI components.

