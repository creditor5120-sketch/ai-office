# SW AI OFFICE 자동 개발 점검

- 결과: 검토용 수정안 생성
- 요약: Fix the 3D office initialization error by correcting the `officeTeams` and `officeDeskSlots` data structure mismatch.

## 판단 근거

The `officeDeskSlots` was being populated from `officeTeams.flatMap(t => t.slots)`, but the `officeTeams` array contained 6 teams with varying slot counts (6, 5, 5, 5, 5, 5), totaling 31 slots. The previous implementation had a logic error where it attempted to slice `businessTeams` (which was empty) and then redefined `officeTeams` with different data, causing a mismatch between the expected desk count (31) and the actual rendered desk count. This patch cleans up the redundant `businessTeams` logic and ensures `officeDeskSlots` correctly reflects the 31 desks defined in the `officeTeams` array, satisfying the smoke test requirement.

