# SW AI OFFICE Cloudflare Worker 배포

이 저장소의 Worker 소스 변경은 Cloudflare 운영 Worker에 자동 반영되지 않는다. 운영 배포는 GitHub Actions의 수동 워크플로로 수행한다.

## 최초 1회 설정

GitHub 저장소 `Settings → Secrets and variables → Actions → New repository secret`에서 다음 두 값을 등록한다.

- `CLOUDFLARE_ACCOUNT_ID`: Cloudflare 계정 ID
- `CLOUDFLARE_API_TOKEN`: 해당 계정의 API 토큰

API 토큰에는 최소한 다음 권한이 필요하다.

- Workers Scripts: Read
- Workers Scripts: Write

토큰은 채팅이나 저장소 파일에 입력하지 않는다.

## 배포

1. GitHub 저장소의 `Actions`로 이동한다.
2. `Deploy SW AI OFFICE Worker (manual)`을 선택한다.
3. 브랜치는 반드시 `main`을 선택한다.
4. `confirm_production_deploy`를 체크하고 실행한다.

## 보호 사항

워크플로는 배포 직전에 운영 Worker의 현재 설정을 읽는다. 기존 D1의 `DB` 바인딩, 호환성 날짜·플래그, 관측 설정, 기타 비밀이 아닌 바인딩을 메타데이터에 유지한다. `secret_text` 바인딩 값은 읽거나 출력하지 않고 Cloudflare의 `keep_bindings` 기능으로 보존한다.

배포 후 D1 바인딩 ID, 비밀 바인딩 이름, 호환성 날짜가 배포 전과 동일한지 비교한다. 마지막으로 CORS 사전 요청과 인증 없는 요청의 차단을 확인한다.

이 워크플로는 D1 스키마·데이터를 변경하지 않는다. 인증 토큰이 없어 인증된 D1 조회는 수행하지 않는다.
