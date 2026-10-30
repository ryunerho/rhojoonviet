# CLAUDE.md — rhojoonviet

베트남 생활비를 VND/KRW로 기록·분석하는 모바일 우선 가계부.
Next.js 16.3.8 (App Router) · TypeScript · React 19.2.4 · Tailwind 4 · Supabase · Vercel.

이 파일은 진입점이다. **규칙 원문은 `AGENTS.md`** 이며, 충돌하면 `AGENTS.md`가 우선한다.
현재 상태·함정·남은 작업은 저장소 밖 `../HANDOFF-CLAUDE-CODE.md`에 있다 (Claude Code 첫 세션에서 함께 읽는다).

## 코드를 쓰기 전에

1. `AGENTS.md` — 절대 규칙
2. `../HANDOFF-CLAUDE-CODE.md` — 현재 HEAD, 확정 결정, 함정, 작업 흐름
3. 작업 성격에 맞는 `docs/` 문서
   - 화면·동작 → `PRODUCT_SPEC.md`, `UX_SPEC.md`
   - 구조 → `ARCHITECTURE.md`, `DATABASE_SCHEMA.md`
   - 이력·결정 → `TASKS.md`, `DECISIONS.md`

`docs/DECISIONS.md`의 결정과 충돌하는 구현이 필요하면 **멈추고 사용자에게 확인**한다.

## 절대 규칙

- **한 번에 task 하나.** `docs/TASKS.md` 형식으로 항목을 추가하고 완료 기준을 검증한 뒤 넘어간다.
- 요청 없는 기능·대규모 리팩토링·무관한 파일 변경 금지. 기존 사용자 변경을 되돌리지 않는다.
- **하단 탭 5개 고정**: 달력 / 분석 / 계산 / 전기 / DB. 이름·개수·순서 변경 금지.
- 모바일 우선. 데스크톱은 중앙 정렬 컨테이너 **390~430px**, 내부 구조는 모바일과 동일. 데스크톱 전용 사이드바 금지.
- 금액 계산은 `lib/`의 도메인 함수로 분리. VND·KRW 정수, 저장 시점 `vnd_to_krw`를 거래에 함께 저장, **과거 거래 재계산 금지**.
- Supabase 쓰기는 서버 API/서버 액션만. service role 키를 클라이언트에 노출하지 않고 RLS 유지.
- **`main` push = 운영 배포.** 같은 SHA를 `vercel --prod`로 중복 배포하지 않는다.
- **커밋·push·배포·DB 변경은 사용자 명시 승인 후에만.** 이전 승인은 다음 작업의 근거가 아니다.
- `.env.local`, `artifacts/`, `Backups/`, 로그, 사용자 데이터는 커밋 금지.
- 날짜가 붙은 과거 기록(`docs/HANDOFF*.md`, `docs/TASKS.md` 지난 항목, `docs/OPERATIONS.md` 날짜별 문단)은 **수정하지 않는다**.

## 검증

```bash
npm run verify:isolated   # 표준. 운영 키를 비운 자식 프로세스에서 lint + npm test
npm run lint
npm run test:domain       # 금액·환율·전기·캐시 병합 54개
npx tsc --noEmit
npm run dev               # http://127.0.0.1:3000 (loopback 고정)
```

`npm test`를 직접 실행하면 격리가 적용되지 않는다(운영 `.env.local`을 읽는다). 반드시 `npm`을 통해 `verify:isolated`로 검증한다.

## 함정

- **로컬 dev는 운영 DB에 쓴다.** `proxy.ts`가 dev에서 비밀번호 검사를 건너뛴다. 넣은 테스트 데이터는 지운다.
- `/api/settings`가 가장 느린 경로(0.45~3.3초). 비동기 값을 UI state로 복사하지 말고 파생값(`useMemo`)으로 둔다.
- 환율은 **화면을 열 때마다 최신 조회**한다. 저장값은 실패·`EXCHANGE_RATE_HEDGE_MS`(2500ms) 초과 시 폴백 전용.
- localStorage에 가계부 캐시가 남는다(`rhojoonviet.cache.v1:`). 캐시를 늘리면 `logout-button.tsx`의 삭제 경로도 함께 본다.
- 실기기(iPhone Safari / 설치형 PWA / VoiceOver)는 **미검증**이다. 완료로 표시하지 않는다.

## 작업 흐름

1. `docs/TASKS.md`에 항목 추가 → 2. 코드 수정 → 3. `npm run verify:isolated` → 4. TASKS에 결과·검증·미실행 기록 → 5. **승인 요청** → 6. 커밋 → push → CI·Vercel SHA 확인

커밋 메시지: `feat:` / `fix:` / `perf:` / `chore:` / `docs:`. 앱 변경과 기록(docs) 커밋은 분리한다.

## 사용자 작업 방식

- **수동 화면 QA를 요구하지 않는다.** 검증은 자동 테스트·빌드로 끝내고, 화면 확인이 필요해 보이면 절차서 대신 자동 테스트를 추가한다.
- 인프라 용어를 그대로 쓰지 말고 "무엇을 왜 하는지"를 먼저 설명한다. 설계 판단에는 실측 근거를 붙인다.
- 성능보다 **데이터 정확성·최신성** 우선. 한국어로, 결론 → 근거 → 남은 위험 순으로 짧게 답한다.
