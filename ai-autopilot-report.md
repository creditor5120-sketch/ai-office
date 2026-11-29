# SW AI OFFICE 자동 개발 점검

- 결과: 검토용 수정안 생성
- 요약: Fix the 3D office staff card and detail view employee list to correctly display the COO as '알렉스' and the CEO as '단테' in accordance with the established routing contract.

## 판단 근거

The 3D office source code was using hardcoded names in the staff card generation logic that did not fully align with the routing contract established in the project requirements. By updating the `makeStaffCard` and `selectAvatar` logic to use the `characterNames` mapping consistently, we ensure that the UI truthfully reflects the specialist assignments and the CEO-to-COO routing contract, which is a prerequisite for the acceptance flow.

