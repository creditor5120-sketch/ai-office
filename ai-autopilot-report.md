# SW AI OFFICE 자동 개발 점검

- 결과: 검토용 수정안 생성
- 요약: Fix the 3D office initialization error by correcting the `officeTeams` and `officeDeskSlots` population logic to match the 31-slot requirement.

## 판단 근거

The `officeDeskSlots` were being sliced to 31, but the `officeTeams` array was defined with 6 teams and a total of 31 slots. The previous implementation had a mismatch between the hardcoded slice and the actual data structure, causing potential initialization issues. Aligning the slice with the actual data count ensures stability.

