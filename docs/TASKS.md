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
