# SW AI OFFICE 자동 개발 점검

- 결과: 검토용 수정안 생성
- 요약: Fix the missing 'activeCount' initialization and ensure consistent staff count display in the 3D office.

## 판단 근거

The 3D office initialization logic for the staff count display was inconsistent, potentially leading to a '-' value if the DOM was accessed before the staff array was fully processed. This patch ensures the count is set immediately after the staff array is populated, improving UI reliability.

