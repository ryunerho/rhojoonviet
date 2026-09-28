# 작업 목록

이 문서는 운영 중인 앱의 현재 작업 단위를 관리한다. 한 번에 하나의 task만 구현하고 완료 기준을 검증한 뒤 다음 task로 이동한다.

## 완료

### Task 1: 운영 데이터 백업

- 운영 3개 테이블 JSON 백업
- 행 수와 SHA-256 manifest 생성
- service role 조회 결과와 행 수 대조

### Task 2: Supabase public 접근 차단

- RLS 활성화
- `PUBLIC`, `anon`, `authenticated` 권한 제거
- service role 접근과 익명 차단 스모크 테스트

### Task 3: 의존성 보안 업데이트

- Next.js 16.3.0 업데이트
- 호환 가능한 전이 의존성 패치
- 운영 의존성 감사 0건 확인

### Task 4: 앱 비밀번호 인증 강화

- 운영 환경 fail-closed
- API JSON 인증 오류
- timing-safe 비교와 로그인 횟수 제한
- 인증 설정 누락 스모크 테스트

## 완료된 개선 작업

### Task 5: 문서 현행화

- 탭 순서와 계산 탭 반영
- 달력 소비 입력·수정 흐름 반영
- 운영 인증·Supabase 권한 정책 반영

완료 기준:

- 문서에 과거 `소비` 탭, USD 미사용, RLS 생략, 접근 제어 보류 문구가 남지 않는다.

### Task 6: Excel 업로드 정합성

- 미리보기 결과를 서명 토큰으로 commit에 결합
- 파일 크기·행 수 제한
- 금액·통화·환율 수학적 정합성 검증
- 반영 성공 뒤 조회 캐시 무효화

완료 기준:

- 수정된 commit payload를 거부한다.
- 오류가 있는 파일은 DB를 변경하지 않는다.
- 미리보기와 동일한 기간·행만 원자적으로 반영한다.

### Task 7: 환율 캐시와 로그 보강

- 동시 refresh 요청 병합
- fresh cache 우선 사용
- USD/KRW fallback 로그 보존
- 로그 보존 기간 또는 최대 개수 정책 적용

완료 기준:

- 동시 조회가 외부 제공자와 로그를 중복 호출하지 않는다.
- 외부 제공자 실패 시 유효한 캐시가 일관되게 반환된다.

### Task 8: 전기 계량기 원자성

- 같은 날짜 upsert와 인접 날짜 단조 증가 검증을 DB 원자 작업으로 통합
- 수정·삭제 후 월 요약 정합성 확인

완료 기준:

- 경쟁 요청에서도 날짜 중복이나 계량기 역전이 저장되지 않는다.

### Task 9: PWA·오프라인 안전성

- 로그인 경로 캐시 제외
- 로그아웃 시 앱 셸 캐시 정리
- IndexedDB 오류 처리와 재시도 안내
- Excel 반영 뒤 캐시 무효화

완료 기준:

- 로그아웃 뒤 캐시된 앱 화면이 노출되지 않는다.
- 저장소 오류가 미처리 Promise로 남지 않는다.

### Task 10: 접근성

- 달력 날짜 셀 Enter/Space 입력 지원
- 입력·수정 시트 포커스 진입과 닫은 뒤 복귀
- 상태 메시지의 스크린리더 전달 확인

### Task 11: 회귀 테스트와 CI

- Excel preview/commit 변조 테스트
- 환율 cache/fallback 테스트
- 전기 저장 경계 테스트
- GitHub Actions에 lint, test, audit 추가

완료 기준:

- 로컬 및 CI에서 `npm run lint`, `npm test`, `npm run build`, `npm audit --omit=dev`가 통과한다.

### Task 12: 계산 탭 자동 계산 금액 복사

- 자동 계산 금액의 수정 제한을 유지하며 더블클릭·더블탭 복사 지원
- VND·USD·KRW 표시 금액과 천 단위 구분자·소수점 보존
- 복사 결과 안내와 스크롤·다중 터치 오인 방지

### Task 13: 소비 입력·수정의 금액 → 메모 Tab 이동

- 소비 입력과 소비 수정의 VND/KRW 필드에서 Tab을 누르면 메모에 바로 포커스
- 카테고리·소비일자 직접 선택과 Shift+Tab 역방향 이동 유지

### Task 16: 전기·달력 수정 저장 완료 팝업 통일 (2026-09-28, 완료)

- 전기 신규 저장·수정 저장 및 달력 소비 수정 저장에 기존 달력 신규 저장과 동일한 완료 팝업을 사용한다.
- 신규/수정 및 소비/계량기에 맞는 제목·본문을 표시한다. 오류와 삭제 안내, 저장 데이터 처리 방식은 유지한다.
- 완료 검증: 운영 키를 제외한 `npm run verify:isolated`(lint/test/build) 통과. 모의 API 브라우저 검증에서 모바일 390px·데스크톱의 성공·실패·닫기·재저장·월 변경·스크롤 후 팝업 표시를 확인했다.

### Task 17: 의존성 보안 감사 보완 (2026-09-28, 완료)

- Next.js·eslint-config-next를 16.3.0 → 16.3.6으로 맞추고, sharp 0.35.3 → 0.35.5와 개발 도구의 js-yaml 4.3.1 → 4.3.2를 lockfile에 반영했다. 새 override 없이 기존 버전 계열의 공식 수정판을 사용한다.
- 기존 UI/UX·기능·운영 데이터·미커밋 인수인계 및 로컬 검증 설정을 보존한다.
- 완료 검증: `npm audit --omit=dev`와 개발 의존성을 포함한 `npm audit` 모두 취약점 0건. `npm run verify:isolated`(lint/test/build), 모의 API 모바일·데스크톱 저장 팝업 검증, 앱 아이콘 PNG 응답 검증 통과. 아이콘 검증의 첫 네트워크 제한 오류는 네트워크 허용 재실행으로 해소했다.
- [Next.js 16.3.6 보안 릴리스](https://github.com/vercel/next.js/releases/tag/v16.3.6), [sharp 수정 공지](https://github.com/lovell/sharp/security/advisories/GHSA-rgj7-g3m4-5g8c), [js-yaml 수정 공지](https://github.com/advisories/GHSA-2883-xcg3-v3hh)를 확인했다.
