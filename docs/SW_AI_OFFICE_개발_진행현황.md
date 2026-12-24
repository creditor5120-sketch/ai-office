# SW AI OFFICE 개발 진행 현황

기준일: 2026-11-21
개발 브랜치: `work/v315-office-workflow-bridge`
현재 브랜치 HEAD: [개발 브랜치에서 확인](https://github.com/creditor5120-sketch/ai-office/tree/work/v315-office-workflow-bridge)
PR: [#5 SW AI OFFICE v3.15 업무처리 기능 분리 연동](https://github.com/creditor5120-sketch/ai-office/pull/5) — Open / Draft / 미병합

## 1. 현재 기준 화면

- 최신 업로드 파일: `SW_AI_Office_Latest.html`
- 최신 파일 Blob SHA: `ca0414fb73ee27069fe45dfc75d2522d02d0639b`
- 실행 진입점: `office-v315-integrated.html`
- 통합 화면 iframe은 `SW_AI_Office_Latest.html`을 불러온다.
- 기존 승인 원본 `SW_AI_Office_v3_15.html`은 별도 보존하며 변경하지 않는다.
- 최신 화면의 조직 기준: 대표이사 피터, 본부장 알렉스, 경영관리팀장 데니스, 법무팀장 렉스, IR팀장 라이언, 총무팀장 에이든, 전략기획팀장 에릭, 기술·IT팀장 테오.

## 2. 완료 및 검증된 항목

- 최신 업로드 HTML을 별도 파일로 저장하고 통합 화면 연결 대상을 최신 파일로 변경.
- 최신 HTML의 조직 명칭을 기존 확정 조직 기준에 맞게 반영.
- 기존 승인 원본의 Blob 무결성 검사를 자동화.
- 업무 엔진 브리지의 DOM 연결 지점(`aiCfgBtn`, `gl`, `stage`, `chat`, `msgs`) 회귀 검사 추가.
- 최신 HTML의 중복 ID 회귀 검사 추가.
- 업무 지시·직원 명단 전달·진행 표시·실패 기록·직원 개인 대화 유지 테스트 통과.
- Worker 인증·대표 승인·감사 이력 계약 테스트 통과.
- Chromium 브라우저에서 최신 사무실 렌더링 및 업무 엔진 패널 열기/닫기 검증 통과.
- D1 사전 점검 SQL이 읽기 전용인지, 필수 테이블·컬럼·UNIQUE 제약을 검사하는 자동 테스트 추가.
- Worker CORS에 GitHub Pages 운영 도메인과 승인된 Cloudflare Pages 미리보기 도메인만 허용하는 명시적 allowlist 및 미허용 Origin 차단 테스트 추가.
- 데스크톱 및 iPad 폭 화면 캡처 아티팩트 업로드 통과.
- 기존 업무 브리지의 구조적 충돌을 확인함: 최신 HTML의 `runDirective()`는 알렉스의 계획 JSON·전문 직원 실행·팀장 검수·최종 보고를 위해 여러 차례 `callConfiguredLLM`을 호출하므로, 이 함수를 Worker 최종 보고로 대체하면 계획 단계의 JSON 계약이 깨질 수 있음.
- 이를 해결하기 위해 최신 HTML의 원본 코드를 수정하지 않고 `workflow-bridge-latest.js`를 추가. 전송 버튼 클릭 및 Enter 키 이벤트 중 알렉스가 선택된 경우에만 Worker로 최초 지시를 전달하고, 다른 직원의 개인 대화는 기존 AI 연결을 그대로 사용하도록 변경.
- 새 어댑터는 최신 HTML의 `EMP` 직원 명단을 Worker 입력 형식으로 변환하고 대표이사 피터를 `COO`로 전달. 업무 ID·멱등성 키 저장, 동일 지시 재개, 진행 단계 표시, 실제 오류 노출을 처리.
- 실행 래퍼 `office-v315-integrated.html`은 계속 `SW_AI_Office_Latest.html`을 iframe으로 불러오며, 주입하는 어댑터만 `workflow-bridge-latest.js`로 변경. 승인 원본 `SW_AI_Office_v3_15.html`의 Blob SHA 검증은 유지.
- 최신 브리지 런타임 테스트 3개 추가: 알렉스 지시의 Worker 전달·COO/6개 팀장 명단 확인, 서버 오류 시 미완료 표시 및 재개 데이터 보존, 다른 직원 대화 비가로채기. [GitHub Actions #44858251878](https://github.com/creditor5120-sketch/ai-office/actions/runs/44858251878) — 24개 브리지 테스트, Worker 계약 테스트, D1 사전 점검, Chromium 통합 화면 검증 전체 성공.
- 직원 명단 사전검증에서 오류가 발생해도 알렉스 대화창에 실제 실패 사유가 표시되도록 보강. 최종 코드 커밋 `35a1a50`의 [GitHub Actions #44858441937](https://github.com/creditor5120-sketch/ai-office/actions/runs/44858441937) — 전체 성공.
- 알렉스 업무 시작 상태 문구를 실제 진행 상태 목록과 일치시키도록 최종 조정. 커밋 `d9caaf7`의 [GitHub Actions #44858574943](https://github.com/creditor5120-sketch/ai-office/actions/runs/44858574943) — Worker 계약·브리지 24개 테스트·D1 사전 점검·Chromium 렌더링 및 화면 캡처 전체 성공.
- Worker 업무 요청 입력 검증 강화: 지시문·직원 수·직원 필드·업무 ID·멱등성 키 길이를 제한하고, D1 접수 전에 형식 오류를 거부하며 실행에 필요한 필드만 입력 스냅샷에 저장. 관련 회귀 테스트 추가.
- 추가 방어: 인증 후 JSON 파싱 전에 요청 본문 스트림의 실제 크기를 최대 1,500,000바이트로 제한하고 Content-Length도 선검사. 본문 크기 초과 회귀 테스트 추가.
- 조회·대표 결정 API 입력 검증 보강: 업무 ID를 문자열·128자 이내로 제한하고, 대표 결정 및 반려 사유의 자료형을 검사하며 반려 사유는 4,000자 이내로 제한. 관련 회귀 테스트 통과.
- 최신 HTML·브리지·D1 사전 점검·Worker CORS allowlist·Chromium 데스크톱/iPad 검증 실행: [GitHub Actions #44850603793](https://github.com/creditor5120-sketch/ai-office/actions/runs/44850603793) — 전체 성공.
- 재개 경로 추가 점검에서 AI 체크포인트 키(v51_ai_call_숫자)를 판독하는 정규식의 이스케이프 오류를 발견해 수정. 정상 저장된 체크포인트가 재개 시 손상 데이터로 오인될 수 있던 문제이며, 숫자 인덱스 0·27 및 비숫자 키 거부를 확인하는 회귀 테스트를 추가함. 수정 커밋: `c2296ed`, 회귀 테스트 커밋: `18b8ba2`. 이후 브랜치 HEAD `56848c6`에서 CI 실행 #44852487862가 성공해 해당 변경분의 자동 검증을 확인함.
- 2026-11-21 커밋 `6c1988c`의 CI에서 Worker 입력 검증 테스트 48개 중 1개가 실패함. 원인은 빈 직원 ID 검증보다 필수 COO 존재 검사가 먼저 실행되어 테스트가 기대한 오류와 다른 오류를 반환한 순서 문제. 검증 순서를 바로잡은 후 브랜치 HEAD `56848c6`의 CI 실행 #44852487862에서 전체 작업 성공을 확인함. 이는 과거 커밋의 테스트 실패이며 운영 Worker 장애를 의미하지 않음.

- 2026-11-22 코드 검증 기준 커밋 `570d95a7cb0c555c6283276c57f69e326c319886`에서 프로젝트 전용 Cloudflare Pages 미리보기 도메인 허용 규칙과 미허용 Origin 차단 테스트를 확인함. GitHub Actions 실행 [#44985255918](https://github.com/creditor5120-sketch/ai-office/actions/runs/44985255918)은 Worker 인증·승인 계약, 최신 브리지 테스트, 읽기 전용 D1 사전 점검, Chromium 사무실 렌더링, 데스크톱/iPad 화면 캡처까지 전체 성공. 브라우저 자동 검증은 성공했으나 운영 Worker·D1·AI API Secret을 이용한 실제 업무 1건의 end-to-end 실행은 아직 검증하지 않음.

## 3. 아직 완료로 판정하지 않은 항목

- 실제 운영 Cloudflare Worker 버전 및 Secret 설정 확인.
- 실제 운영 D1의 테이블·컬럼·인덱스 호환성 확인.
- 운영 D1 Time Travel 지원 여부 및 백업 상태 확인.
- 별도 검증용 D1에 백업을 복원하고 무결성·행 수·감사 이력을 대조하는 시험.
- 인증된 실제 환경에서 대표 지시부터 직원 수행·검수·대표 승인까지 업무 1건 end-to-end 실행.
- GitHub Pages 및 Worker 운영 배포.

위 항목은 저장소의 코드 테스트만으로 완료 판정할 수 없다. Cloudflare 계정 접근·Secret·D1 상태가 확인되지 않은 상태에서 운영 구성을 추측하거나 변경하지 않는다.

## 4. 다음 실행 순서

1. 최신 CI 성공 상태와 브랜치 HEAD를 다시 확인한다.
2. 실제 운영 Worker·D1을 변경하지 않는 범위에서 현재 배포 버전과 읽기 전용 스키마 사전 점검 방법을 확인한다.
3. Cloudflare 계정 연결 또는 운영자 실행이 필요한 항목을 구분하고, 가능한 읽기 전용 검증을 먼저 완료한다.
4. 검증용 D1이 확보되면 백업 복원 및 테스트 업무 실행을 수행한다.
5. 실서비스 end-to-end 검증 전까지 PR은 Draft로 유지하고 병합·운영 배포하지 않는다.

## 5. 변경 금지 경계

- 운영 D1 데이터 삭제·수정·스키마 변경 금지.
- 운영 Worker 배포 및 Secret 변경 금지.
- GitHub Pages 공개 배포 및 PR 병합 금지.
- 기존 승인 원본 HTML 덮어쓰기 금지.
---

## 6. 2026-12-22 재점검 결과

### 확인된 최신 상태

- main HEAD: 74fc462f83f5e7766e35cb0e0e0cb52eff44872d (2026-12-18).
- PR #5는 2026-11-22 병합 완료. 업무 연동 브리지 코드가 main에 반영됨.
- Cloudflare Pages 미리보기 배포는 PR #5 병합 당시 성공 기록이 있음. 다만 이번 재점검에서는 미리보기 URL의 현재 접속 가능 여부를 별도로 확인하지 못함.
- 실제 진입 화면 office3d.html에는 대표 승인 프런트엔드 검증이 이미 반영되어 있음. 결과물 ID, 완료 상태, 부분 완료 상태, 최종 검수 누락 및 최종 검수 승인 여부를 확인하며, 관련 정적 회귀 테스트가 존재함.
- 과거 PR #22는 main에 이미 반영된 더 엄격한 승인 게이트와 중복되고 main보다 493개 커밋 뒤처져 있어 2026-12-22 중복 변경으로 종료함. 병합하지 않음.
- Miniflare 통합 테스트는 실제 Worker 소스를 로컬 D1 바인딩으로 실행하고, 모의 AI 응답을 이용해 대표→알렉스→전문 직원→팀장 검수→대표 승인까지 전체 업무 흐름을 검증하도록 main에 포함되어 있음. 운영 환경의 실제 AI 호출을 검증한 것은 아님.

### 운영 Worker 읽기 전용 점검

- GitHub Actions live Worker smoke run #50961108713 성공.
- CORS preflight: HTTP 200. GitHub Pages Origin 허용 확인.
- 인증정보 없이 보낸 get_recent_tasks 요청: HTTP 401. 보호된 API가 인증 없는 요청을 거부함.
- 중요: 같은 실행의 로그를 확인한 결과, 인증 토큰과 대표 전용 토큰을 이용한 D1 조회 검증은 SKIP 처리됨. GitHub Actions Secret 중 적어도 하나가 비어 있어 실제 인증된 운영 D1 조회는 아직 확인되지 않음.
- 따라서 해당 smoke run의 성공은 CORS와 인증 경계의 기본 동작 확인이며, 운영 D1 연결·스키마·데이터 조회 성공을 의미하지 않음.

### 자동 개발 작업

- 2026-12-22 자동 개발 run #50995911617 성공.
- 이번 회차는 코드 수정안이 없어 전체 회귀 테스트 및 브라우저 테스트는 실행하지 않았고, 핵심 정적 진입점 테스트만 통과함. 자동 점검 성공과 개발 완료를 구분함.

### 현재 완료 판정

- 화면 및 조직 구성: 구현됨.
- Worker 업무 처리 로직: 로컬 Miniflare + 모의 AI + 로컬 D1 기준 전체 흐름 테스트가 존재함.
- 대표 승인 게이트: 프런트엔드와 Worker 양쪽에 차단 로직이 구현되고 회귀 테스트가 존재함.
- 운영 Worker: CORS 및 비인증 요청 차단 확인. 인증된 운영 D1 조회는 미검증.
- 운영 AI 제공자 호출을 포함한 실제 E2E 업무 1건: 미검증.
- 운영 D1 백업·복구, 스키마 호환성 및 데이터 무결성: 미검증.
- GitHub Pages 운영 주소의 최신 배포 상태: 미확인.

**결론: SW AI OFFICE는 코드 및 로컬 통합 테스트 단계까지 진척됐으나, 운영 환경에서 실제 업무를 완료하는 서비스로는 아직 최종 완성 판정할 수 없음.**

### 다음 작업 우선순위

1. 인증된 운영 D1 조회가 SKIP되지 않도록 GitHub Actions Secret 설정 상태를 확인한다. Secret 값 자체를 저장소·코드·로그에 노출하지 않는다.
2. 인증된 읽기 전용 조회가 통과하면 운영 D1 스키마와 백업·복구 상태를 검증한다.
3. 운영 데이터를 건드리지 않는 별도 테스트 D1을 준비하고, 실제 AI 제공자 연결을 포함한 전체 업무 E2E를 검증한다.
4. GitHub Pages 운영 주소 및 Cloudflare Pages 미리보기의 최신 배포·진입 경로를 대조한다.
5. 모든 검증이 통과한 뒤에만 운영 배포 여부를 판단한다.

운영 Worker 배포, Secret 교체, 운영 D1 데이터·스키마 변경은 별도 안전 검증 없이 수행하지 않는다.

## 7. 2026-12-24 개발 재개 및 서버 업무 이력 복원

### 이번 회차 반영
- 대표이사 단테 화면에서 기존 브라우저의 localStorage에 없는 업무도 Worker의 `get_recent_tasks` API를 통해 D1 저장 목록에서 조회하도록 연결함.
- 서버 업무 목록은 일반 API 인증값과 대표 전용 조회 인증값을 모두 입력한 경우에만 요청함. 인증값은 브라우저 메모리 입력값으로만 사용하며 localStorage에 저장하지 않음.
- 서버 목록에서 업무를 선택하면 `get_task_history`로 저장된 최종 보고서·전문 직원 결과물·최종 검수 결과·감사 이력을 복원하고, `get_representative_decision`으로 대표 결정 이력을 다시 조회함.
- 기존 로컬 업무 기록과 서버 업무 목록은 taskId 기준으로 중복 표시하지 않음. Worker 및 D1의 데이터·스키마는 변경하지 않음.
- 관련 정적 회귀 검사를 `tests/office3d-entrypoint.test.mjs`에 추가함.

### 검증 결과
- GitHub Actions Worker/v11 계약 테스트: [실행 #51521550173](https://github.com/creditor5120-sketch/ai-office/actions/runs/51521550173) — 성공.
- 3D 사무실 브라우저 통합 테스트: [실행 #51521550106](https://github.com/creditor5120-sketch/ai-office/actions/runs/51521550106) — 성공.
- GitHub Pages 빌드 및 배포: [실행 #51521548454](https://github.com/creditor5120-sketch/ai-office/actions/runs/51521548454) — 성공.
- D1 서버 전용 업무 목록·최종 보고서·결과물·검수 의견 복원 브라우저 회귀 테스트: [실행 #51523452423](https://github.com/creditor5120-sketch/ai-office/actions/runs/51523452423) — 성공.
- 해당 테스트 코드가 포함된 GitHub Pages 빌드 및 배포: [실행 #51523450166](https://github.com/creditor5120-sketch/ai-office/actions/runs/51523450166) — 성공.
- 자동 개발 에이전트 재실행 [#51482092294](https://github.com/creditor5120-sketch/ai-office/actions/runs/51482092294) — 성공했으나 해당 회차는 추가 코드 수정안을 생성하지 않음.

### 남은 완성 판정 조건
- 대표 화면에서 실제 운영 Worker 인증을 거쳐 D1 업무 목록과 상세 결과물을 조회하는 실환경 확인.
- 운영 AI 제공자 호출을 포함한 대표 지시 → 알렉스 분석·배정 → 전문 직원 수행 → 팀장 최종 검수 → 대표 승인/반려의 실제 E2E 1건 확인.
- 위 실환경 검증 전까지 운영 Worker·Secret·D1 변경은 하지 않으며, 코드 테스트 성공만으로 서비스 최종 완성을 선언하지 않음.
