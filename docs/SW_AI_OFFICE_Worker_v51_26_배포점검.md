# SW AI OFFICE Worker v51.26 배포 점검

## 배포 후보

- 저장소: `creditor5120-sketch/ai-office`
- 브랜치: `main`
- 소스: `worker/SW_AI_OFFICE_Worker_v51_22_completion_audit.js`
- 소스 내부 버전 표기: `v51.26`
- 운영 Worker: `ai-office-api`
- 운영 URL: `https://ai-office-api.creditor5120.workers.dev/`

## 현재 v11 연결 확인 API

v11은 업무를 생성하지 않는 다음 읽기 전용 요청을 보낸다.

```json
{"action":"get_recent_tasks","limit":1}
```

필수 헤더:
- `Authorization: Bearer <OFFICE_ACCESS_TOKEN>`
- `X-Representative-Authorization: Bearer <REPRESENTATIVE_ACCESS_TOKEN>`

현재 소스는 위 action을 명시적으로 허용하고, 두 토큰을 각각 검증한 다음 D1의 `tasks`에서 최근 업무를 조회한다. 따라서 일반 접근 인증만 성공해도 대표 전용 토큰 또는 D1 바인딩이 없으면 연결 확인은 성공하지 않는다.

## 기존 운영 설정 보존 필수

배포 전 Cloudflare 대시보드에서 현재 `ai-office-api`의 설정을 먼저 확인한다. 아래 항목을 삭제·변경하지 않는다.

- D1 바인딩 이름: `DB` (기존 `sw-ai-office-db` 연결 유지)
- 기존 Secret: `OFFICE_ACCESS_TOKEN`
- 기존 Secret: `OPENROUTER_API_KEY`
- 기존 Secret: `GEMINI_API_KEY` (사용 중인 경우 유지)
- 별도 Secret: `REPRESENTATIVE_ACCESS_TOKEN`

`OFFICE_ACCESS_TOKEN`과 `REPRESENTATIVE_ACCESS_TOKEN`은 서로 다른 값이어야 한다. 비밀값은 저장소·소스 코드·이슈·대화창에 입력하지 않는다.

## 배포 전 확인

1. 운영 Worker가 `ai-office-api`인지, 운영 URL이 위 주소와 일치하는지 확인한다.
2. 현재 D1 바인딩 `DB`가 실제 `sw-ai-office-db`를 가리키는지 확인한다.
3. 기존 Secret 이름과 설정 상태를 확인한다. 값 자체를 문서나 로그에 복사하지 않는다.
4. Worker 소스를 최신 후보 전체 내용으로 교체하되, 기존 바인딩·Secret·호환성 설정을 보존한다.
5. 배포 전후 Worker 이름과 URL이 동일한지 확인한다.

## 배포 후 읽기 전용 검증

1. v11에서 서버 연결 확인을 실행한다.
2. 정상 응답은 `tasks` 배열과 `count`를 포함해야 한다.
3. `400 업무 지시 내용이 비어 있습니다`: 운영 Worker가 최신 `get_recent_tasks` action을 인식하지 못하는 구버전일 가능성이 높다. 다른 Worker/환경에 배포했는지도 확인한다.
4. `401 접근 토큰`: `OFFICE_ACCESS_TOKEN` 불일치.
5. `401 대표 전용 토큰`: `REPRESENTATIVE_ACCESS_TOKEN` 불일치.
6. `503 대표 전용 조회 인증값`: 대표 전용 Secret 누락.
7. `503 D1 DB 바인딩`: `DB` 바인딩 누락 또는 다른 Worker 환경에 배포했는지 확인한다.

연결 확인은 조회만 수행하며 업무를 생성하지 않는다. 실제 업무 1건의 운영 E2E, 운영 D1 스키마 변경, 데이터 변경, Secret 교체는 별도 검증·승인 없이 수행하지 않는다.

## 배포 상태 원칙

GitHub의 최신 소스 및 CI 성공은 Cloudflare 운영 Worker 배포 성공을 의미하지 않는다. Cloudflare 계정 권한과 실제 운영 설정을 확인할 수 없는 상태에서는 배포 완료로 표시하지 않는다.
---

## 2026-12-22 운영 읽기 전용 점검 기록

- GitHub Actions live Worker smoke run #50961108713에서 운영 Worker의 CORS preflight가 HTTP 200으로 응답하고, GitHub Pages Origin 및 필요한 요청 헤더가 허용됨을 확인함.
- 인증정보 없이 전송한 get_recent_tasks 요청은 HTTP 401로 거부됨. 인증 경계가 동작함을 확인함.
- 동일 실행의 로그에서 인증된 D1 조회 단계는 SKIP으로 확인됨. GitHub Actions Secret 중 적어도 하나가 비어 있어 OFFICE_ACCESS_TOKEN 및 REPRESENTATIVE_ACCESS_TOKEN을 이용한 실제 D1 조회는 검증되지 않음.
- 따라서 이 실행은 Worker의 공개 접근 차단과 CORS만 확인한 것이며, 운영 D1 연결·스키마·업무 이력 조회의 성공 근거로 사용하지 않음.
- 다음 검증은 GitHub Actions Secret 설정 상태를 확인한 뒤 읽기 전용 get_recent_tasks 요청으로 수행한다. Secret 값은 저장소, 코드, 로그, 이 문서에 기록하지 않는다.