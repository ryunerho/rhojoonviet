/* eslint-disable @typescript-eslint/no-require-imports */

const {
  assert,
  fs,
  path,
  vm,
  rootDir,
  test,
  requireProject,
  invokeWithSupabase,
  BANK_ID,
  CLIENT_TX_ID,
  bankDraft,
  postTransaction,
  withExchangeRates,
  patchTransaction,
} = require("./harness.cjs");

test("memo rules replace a card merchant by the first matching keyword, ignoring case and spacing", () => {
  const { findMemoRule, validateMemoRuleInput } = requireProject("lib/bank-notification/memo-rules.ts");
  const rules = [
    { keyword: "shopee", memo: "쇼피", category: "생활" },
    { keyword: "Shopee  Food", memo: "쇼피 음식", category: "식비" },
    { keyword: "GRAB", memo: "그랩", category: null },
    { keyword: "metro", memo: "메트로", category: "없는분류" },
  ];
  assert.deepEqual(findMemoRule("Shopee", rules), { memo: "쇼피", category: "생활" });
  assert.deepEqual(findMemoRule("SHOPEEPAY*HCM", rules), { memo: "쇼피", category: "생활" });
  assert.deepEqual(findMemoRule("Shopee Food", rules), { memo: "쇼피", category: "생활" }, "the first created rule wins");
  assert.deepEqual(findMemoRule("grab*ride", rules), { memo: "그랩", category: null }, "a rule without a category keeps the sheet default");
  assert.deepEqual(findMemoRule("METRO LINE", rules), { memo: "메트로", category: null }, "an unknown stored category is ignored");
  // 걸리는 규칙이 없으면 null. 접수 route가 원래 가맹점 문구를 그대로 저장한다(아래 intake 테스트).
  assert.equal(findMemoRule("Shopee", []), null);
  assert.deepEqual(findMemoRule("SAMPLE USER  shopee TRANSFER", rules), { memo: "쇼피", category: "생활" });
  assert.equal(findMemoRule("LOTTE MART", rules), null);
  assert.equal(findMemoRule("", rules), null);
  assert.equal(findMemoRule("   ", [{ keyword: " ", memo: "빈칸" }]), null);
  // Task 81: 띄어쓰기 무시 — "King Food" 규칙이 붙여 쓴 문구에 걸린다.
  const kingRules = [{ keyword: "King Food", memo: "킹푸드", category: "식비" }];
  assert.deepEqual(findMemoRule("KINGFOODMA", kingRules), { memo: "킹푸드", category: "식비" });
  assert.deepEqual(findMemoRule("king food ho chi minh", kingRules), { memo: "킹푸드", category: "식비" });
  assert.equal(findMemoRule("KING FDOOD", kingRules), null);

  assert.deepEqual(validateMemoRuleInput("  shopee   pay ", " 쇼피 "), { ok: true, keyword: "shopee pay", memo: "쇼피", category: null });
  assert.deepEqual(validateMemoRuleInput("shopee", "쇼피", "생활"), { ok: true, keyword: "shopee", memo: "쇼피", category: "생활" });
  assert.deepEqual(validateMemoRuleInput("shopee", "쇼피", null), { ok: true, keyword: "shopee", memo: "쇼피", category: null });
  for (const category of ["", "교통", 1, ["생활"]]) {
    assert.equal(validateMemoRuleInput("shopee", "쇼피", category).ok, false, JSON.stringify(category));
  }
  for (const [keyword, memo] of [["", "쇼피"], ["   ", "쇼피"], ["shopee", ""], ["shopee", "  "], [1, "쇼피"], ["shopee", null], ["a".repeat(101), "쇼피"], ["shopee", "가".repeat(201)]]) {
    assert.equal(validateMemoRuleInput(keyword, memo).ok, false, JSON.stringify([keyword, memo]));
  }
});

async function postIntake(body) {
  const { POST } = requireProject("app/api/bank-notifications/intake/route.ts");
  const token = "t".repeat(40);
  const previous = process.env.BANK_NOTIFICATION_TOKEN;
  process.env.BANK_NOTIFICATION_TOKEN = token;
  try {
    return await POST(new Request("http://localhost/api/bank-notifications/intake", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    }));
  } finally {
    if (previous === undefined) delete process.env.BANK_NOTIFICATION_TOKEN;
    else process.env.BANK_NOTIFICATION_TOKEN = previous;
  }
}

test("intake stores the rule memo for a matching card approval and keeps the raw notification text", async () => {
  const card = "Debit정상승인 SAMPLE USER님(**02) 03-11-2026/15:55/22,000/Shopee,출금가능금액 1,000(VND)";
  const receivedAt = "2026-11-03T15:55:27+07:00";

  const replaced = await invokeWithSupabase([
    { data: [{ keyword: "shopee", memo: "쇼피", category: "생활" }], error: null },
    { data: null, error: null },
  ], () => postIntake({ text: card, receivedAt }));
  assert.equal(replaced.status, 201);
  assert.equal(replaced.calls[0].table, "bank_memo_rules");
  assert.ok(replaced.calls[0].ops.some(([op, column, options]) => op === "order" && column === "created_at" && options.ascending === true));
  const insert = replaced.calls[1].ops.find(([op]) => op === "insert")[1];
  assert.equal(replaced.calls[1].table, "bank_notifications");
  assert.equal(insert.memo, "쇼피");
  assert.equal(insert.category, "생활", "the rule category is stored with the notification");
  assert.ok(replaced.calls[0].ops.some(([op, columns]) => op === "select" && /category/.test(columns)));
  assert.equal(insert.raw_text, card);
  assert.equal(insert.amount_vnd, "22000");

  const unmatched = await invokeWithSupabase([
    { data: [{ keyword: "grab", memo: "그랩" }], error: null },
    { data: null, error: null },
  ], () => postIntake({ text: card, receivedAt }));
  assert.equal(unmatched.calls[1].ops.find(([op]) => op === "insert")[1].memo, "Shopee");
  assert.equal(unmatched.calls[1].ops.find(([op]) => op === "insert")[1].category, null, "no match leaves the category to the sheet default");

  const rulesFailed = await invokeWithSupabase([
    { data: null, error: { code: "42P01", message: "relation does not exist" } },
    { data: null, error: null },
  ], () => postIntake({ text: card, receivedAt }));
  assert.equal(rulesFailed.status, 201, "a rule lookup failure must not lose the notification");
  assert.equal(rulesFailed.calls[1].ops.find(([op]) => op === "insert")[1].memo, "Shopee");
  assert.equal(rulesFailed.calls[1].ops.find(([op]) => op === "insert")[1].category, null);

  // 계좌 출금 (Task 77): 금액 뒤 문구가 없으면 규칙을 읽지 않는다.
  const bareWithdrawal = await invokeWithSupabase([{ data: null, error: null }], () => postIntake({
    text: "계좌번호 **1234 출금- VND 100,000. 사용 가능한 잔액. VND 200,000.",
    receivedAt,
  }));
  assert.equal(bareWithdrawal.status, 201);
  assert.deepEqual(bareWithdrawal.calls.map((call) => call.table), ["bank_notifications"], "a withdrawal without trailing text has nothing to match");
  assert.equal(bareWithdrawal.calls[0].ops.find(([op]) => op === "insert")[1].memo, "");
  assert.equal(bareWithdrawal.calls[0].ops.find(([op]) => op === "insert")[1].category, null);

  const transferText = "계좌번호 **1234 출금- VND 100,000. 사용 가능한 잔액. VND 1,500,000. SAMPLE USER TRANSFER";
  const transferRules = { data: [{ keyword: "grab", memo: "그랩", category: null }, { keyword: "user transfer", memo: "집세", category: "주거" }], error: null };
  const matchedWithdrawal = await invokeWithSupabase([transferRules, { data: null, error: null }], () => postIntake({ text: transferText, receivedAt }));
  assert.equal(matchedWithdrawal.status, 201);
  assert.deepEqual(matchedWithdrawal.calls.map((call) => call.table), ["bank_memo_rules", "bank_notifications"]);
  const matchedInsert = matchedWithdrawal.calls[1].ops.find(([op]) => op === "insert")[1];
  assert.equal(matchedInsert.kind, "account_withdrawal");
  assert.equal(matchedInsert.amount_vnd, "100000");
  assert.equal(matchedInsert.memo, "집세");
  assert.equal(matchedInsert.category, "주거");
  assert.equal(matchedInsert.raw_text, transferText);

  const unmatchedWithdrawal = await invokeWithSupabase([
    { data: [{ keyword: "shopee", memo: "쇼피", category: "생활" }], error: null },
    { data: null, error: null },
  ], () => postIntake({ text: transferText, receivedAt }));
  const unmatchedInsert = unmatchedWithdrawal.calls[1].ops.find(([op]) => op === "insert")[1];
  assert.equal(unmatchedInsert.memo, "", "an unmatched withdrawal keeps the memo empty (Task 76)");
  assert.equal(unmatchedInsert.category, null);

  // 잔액 숫자·안내 문구에는 규칙이 걸리지 않는다.
  const balanceOnly = await invokeWithSupabase([
    { data: [{ keyword: "1,875", memo: "잔액", category: "기타" }, { keyword: "사용 가능한 잔액", memo: "안내", category: "기타" }], error: null },
    { data: null, error: null },
  ], () => postIntake({ text: transferText, receivedAt }));
  assert.equal(balanceOnly.calls[1].ops.find(([op]) => op === "insert")[1].memo, "");

  const withdrawalRulesFailed = await invokeWithSupabase([
    { data: null, error: { code: "42P01", message: "relation does not exist" } },
    { data: null, error: null },
  ], () => postIntake({ text: transferText, receivedAt }));
  assert.equal(withdrawalRulesFailed.status, 201, "a rule lookup failure must not lose the withdrawal");
  assert.equal(withdrawalRulesFailed.calls[1].ops.find(([op]) => op === "insert")[1].memo, "");
  assert.equal(withdrawalRulesFailed.calls[1].ops.find(([op]) => op === "insert")[1].category, null);
});

test("memo rule API validates input, maps duplicates to 409 and deletes by id", async () => {
  const { GET, POST } = requireProject("app/api/bank-memo-rules/route.ts");
  const { DELETE } = requireProject("app/api/bank-memo-rules/[id]/route.ts");
  const post = (body) => POST(new Request("http://localhost/api/bank-memo-rules", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  }));
  const remove = (id) => DELETE(new Request(`http://localhost/api/bank-memo-rules/${id}`, { method: "DELETE" }), { params: Promise.resolve({ id }) });

  const listed = await invokeWithSupabase([{ data: [
    { id: BANK_ID, keyword: "shopee", memo: "쇼피", category: "생활" },
    { id: CLIENT_TX_ID, keyword: "grab", memo: "그랩", category: null },
  ], error: null }], () => GET());
  assert.equal(listed.status, 200);
  assert.deepEqual(listed.payload.rules, [
    { id: BANK_ID, keyword: "shopee", memo: "쇼피", category: "생활" },
    { id: CLIENT_TX_ID, keyword: "grab", memo: "그랩", category: null },
  ]);
  assert.ok(listed.calls[0].ops.some(([op, column]) => op === "order" && column === "created_at"));

  const created = await invokeWithSupabase([
    { count: 0, data: null, error: null },
    { data: { id: BANK_ID, keyword: "shopee pay", memo: "쇼피", category: "생활" }, error: null },
  ], () => post({ keyword: " shopee  pay ", memo: "쇼피 ", category: "생활" }));
  assert.equal(created.status, 201);
  assert.deepEqual(created.calls[1].ops.find(([op]) => op === "insert")[1], { user_id: null, keyword: "shopee pay", memo: "쇼피", category: "생활" });
  assert.deepEqual(created.payload.rule, { id: BANK_ID, keyword: "shopee pay", memo: "쇼피", category: "생활" });

  const withoutCategory = await invokeWithSupabase([
    { count: 0, data: null, error: null },
    { data: { id: BANK_ID, keyword: "grab", memo: "그랩", category: null }, error: null },
  ], () => post({ keyword: "grab", memo: "그랩" }));
  assert.equal(withoutCategory.status, 201);
  assert.equal(withoutCategory.calls[1].ops.find(([op]) => op === "insert")[1].category, null);

  const duplicate = await invokeWithSupabase([
    { count: 1, data: null, error: null },
    { data: null, error: { code: "23505", message: "duplicate key" } },
  ], () => post({ keyword: "SHOPEE", memo: "쇼피" }));
  assert.equal(duplicate.status, 409);

  const full = await invokeWithSupabase([{ count: 100, data: null, error: null }], () => post({ keyword: "grab", memo: "그랩" }));
  assert.equal(full.status, 400);
  assert.equal(full.calls.length, 1);

  for (const body of ["{broken", { keyword: "", memo: "쇼피" }, { keyword: "shopee", memo: "" }, { keyword: 1, memo: "쇼피" }, { keyword: "shopee", memo: "쇼피", category: "교통" }]) {
    const rejected = await invokeWithSupabase([], () => post(body));
    assert.equal(rejected.status, 400, JSON.stringify(body));
    assert.equal(rejected.calls.length, 0);
  }

  const deleted = await invokeWithSupabase([{ data: [{ id: BANK_ID }], error: null }], () => remove(BANK_ID));
  assert.equal(deleted.status, 200);
  assert.ok(deleted.calls[0].ops.some(([op]) => op === "delete"));
  assert.ok(deleted.calls[0].ops.some(([op, column, value]) => op === "eq" && column === "id" && value === BANK_ID));
  const missing = await invokeWithSupabase([{ data: [], error: null }], () => remove(BANK_ID));
  assert.equal(missing.status, 404);
  const badId = await invokeWithSupabase([], () => remove("bad-id"));
  assert.equal(badId.status, 400);
  assert.equal(badId.calls.length, 0);
});

test("settings tab shows memo rules from an uncached request without touching /api/settings", () => {
  const view = fs.readFileSync(path.join(rootDir, "components/database/database-view.tsx"), "utf8");
  const section = fs.readFileSync(path.join(rootDir, "components/database/bank-memo-rules-section.tsx"), "utf8");
  assert.match(view, /<BankMemoRulesSection \/>/);
  assert.match(section, /requestApi\("\/api\/bank-memo-rules", \{ cache: "no-store" \}\)/);
  assert.doesNotMatch(section, /localStorage|persistent-cache|response-cache|\/api\/settings/);
  // 시트 겉모양(BottomSheet)이 draft 값을 data-pull-refresh-draft로 그린다.
  assert.match(section, /draft=\{Boolean\(addDirty \|\| editDirty \|\| confirmingDelete \|\| confirmingDiscard\)\}/);
  assert.match(fs.readFileSync(path.join(rootDir, "components/ui/bottom-sheet.tsx"), "utf8"), /data-pull-refresh-draft=\{draft\}/);
  // 규칙마다 카테고리를 고른다. 기본 선택은 입력 시트 기본값과 같은 식비.
  assert.match(section, /useState<SpendingCategory>\("식비"\)/);
  assert.match(section, /<CategoryChips value=\{category\}/);
  assert.match(section, /jsonRequest\("POST", \{ keyword, memo, category \}\)/);
});

test("currency selection lives at the bottom of the calculator tab, not in the settings tab", () => {
  const calculator = fs.readFileSync(path.join(rootDir, "components/forms/exchange-calculator.tsx"), "utf8");
  const view = fs.readFileSync(path.join(rootDir, "components/database/database-view.tsx"), "utf8");
  const section = fs.readFileSync(path.join(rootDir, "components/settings/currency-selection-section.tsx"), "utf8");
  // 계산 탭 루트의 마지막 요소가 통화 선택 칸이다.
  assert.match(calculator, /<CurrencySelectionSection \/>\s*<\/div>\s*\);\s*\}/);
  const exchangeComponent = calculator.slice(calculator.indexOf("export function ExchangeCalculator"), calculator.indexOf("\n}\n", calculator.indexOf("export function ExchangeCalculator")));
  assert.ok(exchangeComponent.lastIndexOf("</section>") < exchangeComponent.indexOf("<CurrencySelectionSection />"), "currency selection comes after the gain/loss section");
  assert.match(section, />통화 선택</);
  assert.match(section, /updateSelectedCurrency\(currencyDraft\)/);
  assert.match(section, /aria-label="통화 검색"/);
  // 편집 중일 때만 입력이 있는 것으로 본다. 설정이 늦게 도착해 draft와 저장 통화가 잠깐 달라도 확인창을 띄우지 않는다(Task 104).
  assert.match(section, /data-pull-refresh-draft=\{editingCurrency\}/);
  assert.match(section, /data-pull-refresh-busy=\{currencySaving\}/);
  // 설정 탭에는 통화 선택 칸이 없고, 통화가 바뀌면 이전 통화 기준의 미리보기·검색 결과를 비운다.
  assert.doesNotMatch(view, /통화 선택|CurrencySelectionSection|updateSelectedCurrency|통화 검색/);
  // 통화가 바뀌면 미리보기·검색 결과를 비우는 동작은 controller hook 동작 테스트(Task 93)가 확인한다.
});

test("memo rule PATCH validates input, keeps the rule order and maps duplicates and missing rules", async () => {
  const { PATCH } = requireProject("app/api/bank-memo-rules/[id]/route.ts");
  const patch = (id, body) => PATCH(new Request(`http://localhost/api/bank-memo-rules/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  }), { params: Promise.resolve({ id }) });

  const updated = await invokeWithSupabase([
    { data: [{ id: BANK_ID, keyword: "shopee food", memo: "쇼피 음식", category: "식비" }], error: null },
  ], () => patch(BANK_ID, { keyword: " shopee  food ", memo: " 쇼피 음식", category: "식비" }));
  assert.equal(updated.status, 200);
  assert.deepEqual(updated.payload.rule, { id: BANK_ID, keyword: "shopee food", memo: "쇼피 음식", category: "식비" });
  const ops = updated.calls[0].ops;
  assert.equal(updated.calls[0].table, "bank_memo_rules");
  assert.deepEqual(ops.find(([op]) => op === "update")[1], { keyword: "shopee food", memo: "쇼피 음식", category: "식비" }, "created_at is not touched, so the rule order stays");
  assert.ok(ops.some(([op, column, value]) => op === "eq" && column === "id" && value === BANK_ID));
  assert.ok(ops.some(([op, column, value]) => op === "is" && column === "user_id" && value === null));

  const duplicate = await invokeWithSupabase([{ data: null, error: { code: "23505", message: "duplicate key" } }], () => patch(BANK_ID, { keyword: "GRAB", memo: "그랩", category: "생활" }));
  assert.equal(duplicate.status, 409);
  const missing = await invokeWithSupabase([{ data: [], error: null }], () => patch(BANK_ID, { keyword: "grab", memo: "그랩", category: "생활" }));
  assert.equal(missing.status, 404);

  for (const [id, body] of [
    ["bad-id", { keyword: "grab", memo: "그랩" }],
    [BANK_ID, "{broken"],
    [BANK_ID, { keyword: " ", memo: "그랩" }],
    [BANK_ID, { keyword: "grab", memo: "" }],
    [BANK_ID, { keyword: "grab", memo: "그랩", category: "교통" }],
  ]) {
    const rejected = await invokeWithSupabase([], () => patch(id, body));
    assert.equal(rejected.status, 400, JSON.stringify([id, body]));
    assert.equal(rejected.calls.length, 0);
  }
});

test("settings rule rows edit in place from a pencil button next to the trash button", () => {
  const section = fs.readFileSync(path.join(rootDir, "components/database/bank-memo-rules-section.tsx"), "utf8");
  // 닫기 X 아이콘은 공통 시트 겉모양(BottomSheet)이 가져온다.
  assert.match(section, /import \{ AlertCircle, ChevronRight, ListChecks, LoaderCircle, Pencil, Plus, Trash2 \} from "lucide-react"/);
  assert.match(fs.readFileSync(path.join(rootDir, "components/ui/bottom-sheet.tsx"), "utf8"), /import \{ X \} from "lucide-react";/);
  // 수정 버튼이 휴지통 버튼 바로 앞(옆)에 있다.
  assert.match(section, /aria-label=\{`\$\{rule\.keyword\} 규칙 수정`\}[\s\S]*?<Pencil[\s\S]*?<\/button>\s*<button[\s\S]*?aria-label=\{`\$\{rule\.keyword\} 규칙 삭제`\}[\s\S]*?<Trash2/);
  assert.match(section, /requestApi\(\s*`\/api\/bank-memo-rules\/\$\{edit\.id\}`,\s*jsonRequest\("PATCH"/);
  assert.match(section, /category: rule\.category \?\? "식비"/);
  assert.match(section, /<CategoryChips value=\{edit\.category\}/);
  assert.match(section, /수정 저장/);
  assert.match(section, /const busy = adding \|\| rowBusy;/);
  assert.match(section, /<BottomSheet[\s\S]*?busy=\{busy\}/);
  assert.match(fs.readFileSync(path.join(rootDir, "components/ui/bottom-sheet.tsx"), "utf8"), /data-pull-refresh-busy=\{busy\}/);
});

test("settings rules confirm before deleting, show a save-complete popup after adding or editing, and are titled 알림 자동 분류 규칙", () => {
  const section = fs.readFileSync(path.join(rootDir, "components/database/bank-memo-rules-section.tsx"), "utf8");
  assert.match(section, /<span className="font-semibold text-\[var\(--foreground\)\]">알림 자동 분류 규칙<\/span>/);
  assert.doesNotMatch(section, />customize</i);
  // 시트 제목은 BottomSheet가 <h2 id={titleId}>로 그린다(위 작은 글씨 없음).
  assert.match(section, /titleId=\{`\$\{fieldId\}-title`\}\s*title="알림 자동 분류 규칙"/);
  assert.match(fs.readFileSync(path.join(rootDir, "components/ui/bottom-sheet.tsx"), "utf8"), /const heading = <h2 id=\{titleId\} className="text-xl font-semibold text-\[var\(--foreground\)\]">\{title\}<\/h2>;/);
  assert.doesNotMatch(section, />알림 메모 바꾸기</);
  // 휴지통은 바로 지우지 않고 확인 대화상자를 연다. 삭제는 대화상자의 확인에서만 한다.
  assert.match(section, /onClick=\{\(\) => setConfirmingDelete\(rule\)\}/);
  assert.doesNotMatch(section, /onClick=\{\(\) => void handleDelete/);
  assert.match(section, /<ConfirmDialog[\s\S]*?title="이 규칙을 삭제할까요\?"[\s\S]*?onConfirm=\{\(\) => \{[\s\S]*?void handleDelete\(rule\);/);
  assert.equal((section.match(/handleDelete\(/g) ?? []).length, 2, "handleDelete is declared once and called only from the dialog");
  // 추가와 수정 저장이 같은 "저장 완료" 팝업을 띄운다.
  assert.equal((section.match(/setShowSavedPopup\(true\)/g) ?? []).length, 1, "only showSaveResult opens the popup");
  assert.match(section, /function showSaveResult\(listUpdated: boolean\) \{\s*if \(listUpdated\) \{\s*setShowSavedPopup\(true\);/);
  assert.equal((section.match(/showSaveResult\(listUpdated\);/g) ?? []).length, 2, "adding and editing both finish through showSaveResult");
  assert.match(section, /<TransactionSaveCompletePopup\s+title="저장 완료"/);
  assert.doesNotMatch(section, /규칙을 추가했습니다|규칙을 수정했습니다/);
  // 저장 팝업은 제목만 보인다(Task 61). 설명을 null로 주면 팝업이 설명 줄을 그리지 않는다.
  assert.doesNotMatch(section, /다음에 들어오는 알림부터 적용됩니다/);
  assert.match(section, /<TransactionSaveCompletePopup\s+title="저장 완료"\s+description=\{null\}/);
  const popup = fs.readFileSync(path.join(rootDir, "components/transactions/transaction-save-complete-popup.tsx"), "utf8");
  assert.match(popup, /description\?: string \| null;/);
  assert.match(popup, /\{description && \(/);
  assert.match(popup, /description = "소비 내역이 기록되었습니다\."/);
  // 설정 탭 첫 칸이 알림 자동 분류 규칙이고, 화면 모드 선택 다음이 메모 검색이다.
  const view = fs.readFileSync(path.join(rootDir, "components/database/database-view.tsx"), "utf8");
  assert.match(view, /data-pull-refresh-busy=\{[^}]*\}>\s*<BankMemoRulesSection \/>\s*<ThemeSelectionSection \/>\s*<section className="space-y-3 border-t border-\[var\(--border\)\] pt-4">\s*<div>\s*<label htmlFor=\{`\$\{fieldId\}-search`\}/);
  assert.match(section, /return \(\s*<section>\s*<button/);
});

test("settings tab shows customize as one row with the rule count and edits rules in a sheet", () => {
  const section = fs.readFileSync(path.join(rootDir, "components/database/bank-memo-rules-section.tsx"), "utf8");
  const parent = section.slice(section.indexOf("export function BankMemoRulesSection"), section.indexOf("function BankMemoRulesSheet"));
  const sheet = section.slice(section.indexOf("function BankMemoRulesSheet"));
  // 설정 탭에는 한 줄 버튼만: 제목, 규칙 개수(불러오는 중·불러오지 못함), 누르면 시트.
  // 처음 조회와 저장 뒤 다시 읽기는 같은 fetchRules 하나로 서버 목록을 읽는다.
  assert.match(parent, /void fetchRules\(\)\.then\(/);
  assert.equal(section.match(/requestApi\("\/api\/bank-memo-rules", \{ cache: "no-store" \}\)/g)?.length, 1, "one GET path");
  assert.match(section, /async function fetchRules\(\): Promise<BankMemoRule\[\]> \{\s*const result = await requestApi\("\/api\/bank-memo-rules", \{ cache: "no-store" \}\);/);
  assert.match(section, /function reloadRules\(\): Promise<BankMemoRule\[\] \| null> \{\s*return fetchRules\(\)\.catch\(\(\) => null\);\s*\}/);
  // 규칙 개수는 목록 아이콘 배지로 보이고, 화면 낭독기는 "규칙 N개"로 읽는다(Task 63).
  assert.match(parent, /\{loading \? \([\s\S]*?<LoaderCircle aria-hidden="true"[\s\S]*?불러오는 중[\s\S]*?\) : loadError \? \([\s\S]*?<AlertCircle aria-hidden="true"[\s\S]*?불러오지 못함[\s\S]*?\) : \([\s\S]*?rounded-full bg-\[var\(--accent-soft\)\][\s\S]*?<ListChecks aria-hidden="true"[\s\S]*?<span className="sr-only">규칙 <\/span>\s*\{rules\.length\}개/);
  assert.match(parent, /<ChevronRight aria-hidden="true" className="h-5 w-5 text-\[var\(--text-muted\)\]" \/>/);
  assert.doesNotMatch(parent, /const summary/);
  assert.match(parent, /onClick=\{\(\) => setOpen\(true\)\}[\s\S]*?aria-haspopup="dialog"/);
  assert.match(parent, /\{open && \(\s*<BankMemoRulesSheet/);
  assert.doesNotMatch(parent, /<form|<CategoryChips|<ConfirmDialog|<TransactionSaveCompletePopup/);
  // 시트는 소비 수정 시트와 같은 방식(포커스 가두기, 키보드 영역 맞춤, 시트 안 스크롤)이다.
  // 오버레이·대화상자·키보드 영역 맞춤은 공통 시트 겉모양(BottomSheet)이 맡는다.
  const bottomSheet = fs.readFileSync(path.join(rootDir, "components/ui/bottom-sheet.tsx"), "utf8");
  assert.match(sheet, /<BottomSheet\s+dialogRef=\{dialogRef\}\s+closeButtonRef=\{initialFocusRef\}/);
  assert.match(bottomSheet, /<div\s+data-app-overlay\s+style=\{overlayStyle\}[\s\S]*?className="absolute inset-0 z-40 flex items-end bg-\[var\(--overlay\)\]"[\s\S]*?>/);
  assert.match(bottomSheet, /role="dialog"\s+aria-modal="true"\s+aria-labelledby=\{titleId\}/);
  assert.match(sheet, /useModalDialogFocus\(\{ closeDisabled: busy, onClose: requestClose \}\)/);
  assert.match(sheet, /useKeepFocusedFieldVisible\(scrollBodyRef\)/);
  assert.match(bottomSheet, /const \{ keyboardOpen, overlayStyle \} = useKeyboardViewport\(\);/);
  assert.match(bottomSheet, /keyboardOpen \? "max-h-\[calc\(100%-1rem\)\] pb-3" : "max-h-\[calc\(100%-2rem\)\] pb-\[calc\(1rem\+env\(safe-area-inset-bottom\)\)\]"/);
  assert.match(bottomSheet, /aria-label="닫기"[\s\S]*?className="grid h-11 w-11 shrink-0 place-items-center rounded-md bg-\[var\(--surface-subtle\)\] text-\[var\(--text-secondary\)\] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-\[var\(--focus-ring\)\] disabled:opacity-50"/);
  // 세 입력 시트가 모두 같은 겉모양을 쓰고, 화면에서 키보드 영역을 따로 계산하지 않는다.
  const quickAdd = fs.readFileSync(path.join(rootDir, "components/calendar/calendar-quick-add-sheet.tsx"), "utf8");
  const editSheet = fs.readFileSync(path.join(rootDir, "components/transactions/transaction-edit-sheet.tsx"), "utf8");
  for (const source of [sheet, quickAdd, editSheet]) {
    assert.match(source, /<BottomSheet\b/);
    assert.doesNotMatch(source, /useKeyboardViewport|data-app-overlay/);
  }
  // 입력 시트는 금액 칸, 수정 시트는 닫기 버튼에 처음 포커스를 둔다. 입력 시트는 뒤늦은 클릭을 막는다.
  assert.match(quickAdd, /<input\s+ref=\{initialFocusRef\}\s+data-quick-add-amount/);
  assert.doesNotMatch(quickAdd, /closeButtonRef/);
  assert.match(quickAdd, /onMouseDownCapture=\{blockEarlyInteraction\}\s+onClickCapture=\{blockEarlyInteraction\}/);
  assert.match(editSheet, /closeButtonRef=\{initialFocusRef\}/);
  assert.match(bottomSheet, /onMouseDownCapture=\{onMouseDownCapture\}\s+onClickCapture=\{onClickCapture\}/);
  assert.match(sheet, /<form className="space-y-2" onSubmit=\{handleAdd\}>/);
  assert.match(sheet, /<ul className="space-y-2" aria-label="알림 자동 분류 규칙">/);
  // 닫기: 저장·삭제 중에는 닫지 않고, 저장하지 않은 입력이 있으면 버릴지 확인한다.
  assert.match(sheet, /function requestClose\(\) \{\s*if \(busy\) return;\s*if \(addDirty \|\| editDirty\) \{\s*setConfirmingDiscard\(true\);\s*return;\s*\}\s*onClose\(\);\s*\}/);
  assert.match(sheet, /closeDisabled=\{busy\}\s+onClose=\{requestClose\}/);
  assert.match(bottomSheet, /aria-label="닫기"\s+disabled=\{closeDisabled\}\s+onClick=\{onClose\}/);
  assert.match(sheet, /const addDirty = Boolean\(keyword\.trim\(\) \|\| memo\.trim\(\)\);/);
  assert.match(sheet, /edit\.category !== \(editingRule\.category \?\? "식비"\)/);
  assert.match(sheet, /<ConfirmDialog[\s\S]*?title="입력한 내용을 버릴까요\?"[\s\S]*?confirmLabel="버리기"[\s\S]*?onConfirm=\{\(\) => \{\s*setConfirmingDiscard\(false\);\s*onClose\(\);/);
  // 삭제 확인·저장 완료·버림 확인은 시트 대화상자 밖(오버레이 안)에 떠서 시트 위에 보인다.
  // 세 창은 BottomSheet의 overlay로 넘기고, BottomSheet는 overlay를 대화상자를 닫은 뒤 오버레이 안에 그린다.
  const overlayStart = sheet.indexOf("      overlay={(\n        <>\n");
  const overlayEnd = sheet.indexOf("        </>\n      )}\n    >\n");
  assert.ok(overlayStart > 0 && overlayEnd > overlayStart, "dialogs are passed as the sheet overlay");
  for (const marker of ["{confirmingDelete && (", "{showSavedPopup && (", "{confirmingDiscard && ("]) {
    const at = sheet.indexOf(marker);
    assert.ok(at > overlayStart && at < overlayEnd, marker);
  }
  assert.match(bottomSheet, /\{children\}\n      <\/div>\n\n      \{overlay\}\n    <\/div>/);
});

test("every date input can shrink on iPhone so side-by-side date fields do not overlap", () => {
  // iPhone Safari의 기본 날짜 칸은 appearance-none·min-w-0가 없으면 칸보다 넓어져 옆 칸과 겹친다(Task 62).
  const files = [
    "components/database/database-view.tsx",
    "components/electric/electric-reading-form.tsx",
    "components/electric/electric-reading-history.tsx",
    "components/calendar/calendar-quick-add-sheet.tsx",
    "components/transactions/transaction-edit-sheet.tsx",
  ];
  let count = 0;
  for (const file of files) {
    const source = fs.readFileSync(path.join(rootDir, file), "utf8");
    for (const match of source.matchAll(/<input\s[^>]*?type="date"[\s\S]*?className="([^"]+)"/g)) {
      count += 1;
      assert.match(match[1], /(^|\s)appearance-none(\s|$)/, file);
      assert.match(match[1], /(^|\s)w-full(\s|$)/, file);
    }
  }
  assert.equal(count, 6, "all six date inputs are checked");
  const view = fs.readFileSync(path.join(rootDir, "components/database/database-view.tsx"), "utf8");
  assert.match(view, /<div className="grid grid-cols-\[minmax\(0,1fr\)_minmax\(0,1fr\)\] gap-3">\s*<label className="block min-w-0">\s*<span[^>]*>시작일<\/span>/);
  assert.match(view, /<label className="block min-w-0">\s*<span[^>]*>종료일<\/span>/);
  assert.equal((view.match(/type="date"[\s\S]*?className="h-11 w-full min-w-0 appearance-none /g) ?? []).length, 2);
});

test("a pending notification with a rule category opens the quick-add sheet on that category", () => {
  const sheet = fs.readFileSync(path.join(rootDir, "components/calendar/calendar-quick-add-sheet.tsx"), "utf8");
  const form = fs.readFileSync(path.join(rootDir, "components/forms/use-spending-form.ts"), "utf8");
  assert.match(sheet, /\.\.\.\(bankNotification\.category \? \{ initialCategory: bankNotification\.category \} : \{\}\)/);
  assert.match(form, /initialCategory = "식비"/);
  assert.match(form, /useState<SpendingCategory>\(initialCategory\)/);

  const { mapBankNotificationRow } = requireProject("lib/bank-notification/pending.ts");
  const base = { id: BANK_ID, kind: "card_approval", amount_vnd: "22000", spent_date: "2026-11-03", memo: "쇼피", received_at: "2026-11-03T08:55:27+00:00", raw_text: "Debit정상승인 …" };
  assert.equal(mapBankNotificationRow({ ...base, category: "생활" }).category, "생활");
  assert.equal(mapBankNotificationRow({ ...base, category: null }).category, null);
  assert.equal(mapBankNotificationRow({ ...base, category: "없는분류" }).category, null);
});

function patchSettings(body) {
  const { PATCH } = requireProject("app/api/settings/route.ts");
  return PATCH(new Request("http://localhost/api/settings", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }));
}

test("Task 64: the electricity rate saves in zero-decimal and decimal currencies", async () => {
  const rates = { KRW: "1.00000000", VND: "0.05500000", USD: "1400.00000000", JPY: "9.20000000" };
  for (const [currency, amount, rejected] of [["VND", "4400", "44.5"], ["JPY", "30", "30.5"], ["USD", "0.25", "0.255"]]) {
    const saved = await withExchangeRates(rates, () => invokeWithSupabase(
      [{ data: { selected_currency: currency }, error: null }, { data: { id: true }, error: null }],
      () => patchSettings({ electricityRateAmount: amount, electricityRateCurrency: currency }),
    ));
    assert.equal(saved.status, 200, `${currency} ${amount} must save`);
    assert.equal(saved.payload.electricityRateAmount, amount);
    const update = saved.calls[1].ops.find(([op]) => op === "update")[1];
    assert.equal(update.electricity_rate_amount, amount);
    assert.equal(update.electricity_rate_currency, currency);

    const bad = await withExchangeRates(rates, () => invokeWithSupabase(
      [{ data: { selected_currency: currency }, error: null }],
      () => patchSettings({ electricityRateAmount: rejected, electricityRateCurrency: currency }),
    ));
    assert.equal(bad.status, 400, `${currency} ${rejected} has too many decimals`);
  }
  const settings = fs.readFileSync(path.join(rootDir, "app/api/settings/route.ts"), "utf8");
  assert.doesNotMatch(settings, /\/\^\\\\d/, "a regex literal must not escape \\d twice");
});

test("Task 64: editing a transaction keeps the stored rate and currency", async () => {
  const stored = { vnd_to_krw: "0.055", input_currency: "VND", input_to_krw: "0.055" };
  const edit = (extra = {}) => ({ spentDate: "2026-11-03", category: "식비", amountVnd: "22000", amountKrw: "1210", inputCurrency: "VND", inputAmount: "22000", memo: "Shopee", ...extra });

  // 요청에 다른 환율이 와도 저장된 환율로 검증·저장한다.
  const kept = await invokeWithSupabase([{ data: stored, error: null }, { data: { id: CLIENT_TX_ID }, error: null }], () => patchTransaction(edit({ inputToKrw: "0.06" })));
  assert.equal(kept.status, 200);
  assert.equal(kept.calls[1].ops.find(([op]) => op === "update")[1].input_to_krw, "0.055");

  const recalculated = await invokeWithSupabase([{ data: stored, error: null }], () => patchTransaction(edit({ amountKrw: "1320", inputToKrw: "0.06" })));
  assert.equal(recalculated.status, 400, "amounts computed with a different rate must be rejected");
  assert.equal(recalculated.calls.length, 1, "no update after a rejected edit");

  const otherCurrency = await invokeWithSupabase([{ data: stored, error: null }], () => patchTransaction(edit({ inputCurrency: "KRW", inputAmount: "1210", amountVnd: "22000" })));
  assert.equal(otherCurrency.status, 400);
  assert.match(otherCurrency.payload.error, /입력 통화는 수정할 수 없습니다/);

  // 옛 VND 거래(input_to_krw 없음)는 저장된 vnd_to_krw를 쓴다.
  const legacy = await invokeWithSupabase([{ data: { ...stored, input_to_krw: null }, error: null }, { data: { id: CLIENT_TX_ID }, error: null }], () => patchTransaction(edit()));
  assert.equal(legacy.status, 200);
  assert.equal(legacy.calls[1].ops.find(([op]) => op === "update")[1].input_to_krw, "0.055");

  const hook = fs.readFileSync(path.join(rootDir, "components/transactions/use-transaction-edit.ts"), "utf8");
  assert.doesNotMatch(hook, /inputToKrw: editingTransaction\.inputToKrw/, "the client no longer sends a rate on edit");
});

test("Task 64: a resend whose existence check fails is not reported as saved", async () => {
  const failed = await invokeWithSupabase(
    [{ data: null, error: { code: "23505", message: "duplicate key value violates unique constraint \"transactions_pkey\"" } }, { data: null, error: { message: "network" } }],
    () => postTransaction(bankDraft({ bankNotificationId: undefined })),
  );
  assert.equal(failed.status, 500);
  assert.equal(failed.payload.transaction, undefined);

  const resent = await invokeWithSupabase(
    [{ data: null, error: { code: "23505", message: "duplicate key value violates unique constraint \"transactions_pkey\"" } }, { data: { id: CLIENT_TX_ID }, error: null }],
    () => postTransaction(bankDraft({ bankNotificationId: undefined })),
  );
  assert.equal(resent.status, 200);
  assert.equal(resent.payload.transaction.id, CLIENT_TX_ID);
});

function searchMemo(query) {
  const { GET } = requireProject("app/api/transactions/search/route.ts");
  return GET(new Request(`http://localhost/api/transactions/search?${new URLSearchParams(query).toString()}`));
}

test("Task 64: memo search matches special characters literally and ignores the input currency", async () => {
  const { toMemoLikePattern, memoMatchesKeyword } = requireProject("lib/transactions/memo-search.ts");
  assert.equal(toMemoLikePattern("50%"), "50\\%");
  assert.equal(toMemoLikePattern("a_b"), "a\\_b");
  assert.equal(toMemoLikePattern("c\\d"), "c\\\\d");
  assert.equal(toMemoLikePattern("x*y"), "x_y");
  assert.equal(memoMatchesKeyword("Grab*Food", "grab*food"), true);
  assert.equal(memoMatchesKeyword("GrabXFood", "grab*food"), false);
  assert.equal(memoMatchesKeyword(null, "a"), false);

  const row = (id, memo, input_currency) => ({ id, spent_date: "2026-11-03", category: "식비", amount_vnd: "22000", amount_krw: "1210", input_currency, input_amount: "22000", input_to_krw: "0.055", vnd_to_krw: "0.055", memo });
  const plain = await invokeWithSupabase([{ data: [row("a", "할인 50%", "VND"), row("b", "할인 50%", "USD")], error: null }], () => searchMemo({ memo: "50%", currency: "VND" }));
  assert.equal(plain.status, 200);
  assert.deepEqual(plain.payload.transactions.map((t) => t.inputCurrency), ["VND", "USD"]);
  const ops = plain.calls[0].ops;
  assert.deepEqual(ops.find(([op]) => op === "ilike"), ["ilike", "memo", "%50\\%%"]);
  assert.equal(ops.some(([op, column]) => op === "eq" && column === "input_currency"), false, "search must not filter by currency");

  const star = await invokeWithSupabase([{ data: [row("a", "Grab*Food", "VND"), row("b", "GrabXFood", "VND")], error: null }], () => searchMemo({ memo: "Grab*Food" }));
  assert.deepEqual(star.payload.transactions.map((t) => t.id), ["a"]);
  assert.deepEqual(star.calls[0].ops.find(([op]) => op === "ilike"), ["ilike", "memo", "%Grab_Food%"]);

  // 검색 요청(memo 파라미터)·늦게 도착한 응답 무시·빈 검색어 비우기는 controller hook 동작 테스트(Task 93)가 확인한다.
});

test("Task 65: clearing the memo search drops results and Enter saves the electricity rate", () => {
  const view = fs.readFileSync(path.join(rootDir, "components/database/database-view.tsx"), "utf8");
  const searchHook = fs.readFileSync(path.join(rootDir, "components/database/use-transaction-search.ts"), "utf8");
  const clear = searchHook.match(/function clearSearch\(\) \{([\s\S]*?)\n  \}/);
  assert.ok(clear, "clearSearch exists");
  assert.match(clear[1], /searchRequestSeq\.current \+= 1/);
  assert.match(clear[1], /setSearchResults\(\[\]\)/);
  assert.match(clear[1], /setSearchSubmitted\(false\)/);
  assert.match(clear[1], /setSearching\(false\)/);
  assert.match(view, /type="search"[\s\S]*?if \(!nextQuery\) \{\s*clearSearch\(\);\s*return;/, "emptying the search box (x button) clears results");

  const electric = fs.readFileSync(path.join(rootDir, "components/electric/electric-rate-form.tsx"), "utf8");
  const rateForm = electric.match(/<form\s+className="flex min-w-0 items-center gap-2"([\s\S]*?)<\/form>/);
  assert.ok(rateForm, "rate input sits in its own form");
  assert.match(rateForm[1], /event\.preventDefault\(\);\s*if \(rateSaving \|\| !isEditingRate\) return;\s*void saveElectricityRate\(\);/);
  assert.match(rateForm[1], /aria-label="kWh당 전기 요금"/);
  assert.match(rateForm[1], /enterKeyHint="done"/);
  assert.match(rateForm[1], /isComposing/);
  assert.match(rateForm[1], /type="submit"\s+disabled=\{rateSaving \|\| !isEditingRate\}/);
  assert.match(rateForm[1], /type="button"[\s\S]*?수정/, "the edit button does not submit");
  assert.equal((rateForm[1].match(/type="submit"/g) ?? []).length, 1);
});

test("Task 84: the rate keeper refreshes on open, reuses rates under 60s for saving and refetches older ones", async () => {
  const { createRateKeeper, RATE_REFRESH_AFTER_MS } = requireProject("lib/client/rate-keeper.ts");
  assert.equal(RATE_REFRESH_AFTER_MS, 60_000);
  let clock = 1_000_000;
  let fetches = 0;
  let nextRate = "0.0056";
  let fail = false;
  const pending = [];
  const states = [];
  const keeper = createRateKeeper({
    now: () => clock,
    onChange: (state) => states.push(state),
    fetchRates: () => { fetches += 1; return new Promise((resolve, reject) => pending.push(() => (fail ? reject(new Error("offline")) : resolve({ ratesToKrw: { VND: nextRate, KRW: "1" }, status: "정상", stale: false })))); },
  });
  const settle = async () => { pending.splice(0).forEach((run) => run()); await new Promise((resolve) => setImmediate(resolve)); };

  // 첫 조회 전 열기는 첫 조회를 기다린다(중복 조회 없음). 첫 조회 중 저장은 그 결과를 쓴다.
  keeper.refreshOnOpen();
  assert.equal(fetches, 0);
  const first = keeper.refresh();
  keeper.refreshOnOpen();
  const savingDuringFirst = keeper.ratesForSaving();
  assert.equal(fetches, 1, "in-flight request is shared");
  assert.equal(states.at(-1).refreshing, true);
  await settle();
  assert.equal((await first).ratesToKrw.VND, "0.0056");
  assert.equal((await savingDuringFirst).ratesToKrw.VND, "0.0056");
  assert.equal(states.at(-1).refreshing, false);

  // 60초 이내 저장: 다시 받지 않는다.
  clock += RATE_REFRESH_AFTER_MS - 1;
  assert.equal((await keeper.ratesForSaving()).ratesToKrw.VND, "0.0056");
  assert.equal(fetches, 1);
  keeper.refreshIfOld();
  assert.equal(fetches, 1, "resume within 60s does not refetch");

  // 열기는 60초와 상관없이 조회한다.
  nextRate = "0.0057";
  keeper.refreshOnOpen();
  assert.equal(fetches, 2);
  await settle();

  // 60초를 넘긴 저장: 새로 받은 환율을 돌려준다.
  clock += RATE_REFRESH_AFTER_MS;
  nextRate = "0.0058";
  const saving = keeper.ratesForSaving();
  assert.equal(fetches, 3);
  await settle();
  assert.equal((await saving).ratesToKrw.VND, "0.0058");

  // 오래된 환율에서 조회 실패: 옛 환율로 저장하지 않고 null.
  clock += RATE_REFRESH_AFTER_MS;
  fail = true;
  const failed = keeper.ratesForSaving();
  await settle();
  assert.equal(await failed, null);
  assert.equal(states.at(-1).snapshot.ratesToKrw.VND, "0.0058", "kept rates stay for display");

  // 화면 연결: 입력 시트·전기 탭은 열 때 조회하고, 저장은 ratesForSaving()의 환율로 한다.
  const form = fs.readFileSync(path.join(rootDir, "components/forms/use-spending-form.ts"), "utf8");
  assert.match(form, /useEffect\(\(\) => \{\s*refreshRatesOnOpen\(\);\s*\}, \[refreshRatesOnOpen\]\);/);
  assert.match(form, /const rates = await ratesForSaving\(\);/);
  assert.match(form, /inputToKrw: saveInputToKrw,\s*vndToKrw: saveVndToKrw,/);
  assert.doesNotMatch(form, /!ratePending && Boolean/, "the save button is not blocked while rates refresh");
  // 오프라인 저장은 환율을 쓰지 않으므로 환율 조회보다 앞에 있다.
  assert.ok(form.indexOf("await saveToOutbox();\n      } catch") < form.indexOf("await ratesForSaving()"));
  const provider = fs.readFileSync(path.join(rootDir, "components/settings/app-settings-provider.tsx"), "utf8");
  assert.match(provider, /document\.visibilityState === "visible"\) rateKeeper\.refreshIfOld\(\);/);
});

test("Task 67: emptied month inputs keep the current month", () => {
  // 달력·분석은 같은 월 이동 줄(MonthNav)을 쓰고, 월 입력 칸은 값이 올바를 때만 달을 바꾼다.
  const nav = fs.readFileSync(path.join(rootDir, "components/ui/month-nav.tsx"), "utf8");
  const monthInput = nav.match(/type="month"[\s\S]*?onChange=\{\(event\) => \{([\s\S]*?)\n          \}\}/);
  assert.ok(monthInput, "month-nav month input");
  assert.match(monthInput[1], /if \(!isMonthValue\(event\.target\.value\)\) return;/, "month-nav checks the value");
  assert.ok(monthInput[1].indexOf("isMonthValue") < monthInput[1].indexOf("onBeforeChange?.()"), "month-nav checks before side effects");
  assert.ok(monthInput[1].indexOf("isMonthValue") < monthInput[1].indexOf("setMonth("), "month-nav checks before setting");
  assert.match(nav, /aria-label="이전 월"[\s\S]*?onBeforeChange\?\.\(\);\s*setMonth\(\(current\) => addMonths\(current, -1\)\);/);
  assert.match(nav, /aria-label="다음 월"[\s\S]*?onBeforeChange\?\.\(\);\s*setMonth\(\(current\) => addMonths\(current, 1\)\);/);
  assert.match(nav, /<span className="sr-only">\{label\}<\/span>/);
  const calendarView = fs.readFileSync(path.join(rootDir, "components/calendar/calendar-view.tsx"), "utf8");
  const analyticsView = fs.readFileSync(path.join(rootDir, "components/analytics/analytics-view.tsx"), "utf8");
  // 달력은 달이 바뀌면 선택한 날짜를 지운다.
  assert.match(calendarView, /<MonthNav month=\{month\} setMonth=\{setMonth\} label="달력 조회 월" onBeforeChange=\{\(\) => setSelectedDate\(null\)\} \/>/);
  assert.match(analyticsView, /<MonthNav month=\{month\} setMonth=\{setMonth\} label="분석 조회 월" \/>/);
  for (const source of [calendarView, analyticsView]) assert.doesNotMatch(source, /type="month"/);
  const { isMonthValue } = requireProject("lib/calendar/date.ts");
  assert.equal(isMonthValue(""), false);
  assert.equal(isMonthValue("2026-11"), true);
});

test("Task 67: the calendar refreshes today and the month after resuming", () => {
  const { buildCalendarDays, getTodayDateValue } = requireProject("lib/calendar/date.ts");
  assert.equal(getTodayDateValue(new Date(2026, 10, 4, 23, 59)), "2026-11-04");
  const days = buildCalendarDays("2026-11", "2026-11-05");
  assert.deepEqual(days.filter((day) => day.isToday).map((day) => day.date), ["2026-11-05"]);
  assert.equal(buildCalendarDays("2026-10", "2026-11-05").filter((day) => day.isToday && day.isCurrentMonth).length, 0);

  const view = fs.readFileSync(path.join(rootDir, "components/calendar/calendar-view.tsx"), "utf8");
  assert.match(view, /const days = useMemo\(\(\) => buildCalendarDays\(month, today\), \[month, today\]\);/);
  const resume = view.match(/const handleVisibilityChange = \(\) => \{([\s\S]*?)\n    \};/);
  assert.ok(resume, "visibility handler");
  assert.match(resume[1], /if \(nextToday !== today\) \{\s*setToday\(nextToday\);/);
  assert.match(resume[1], /if \(selectedDate === today\) setSelectedDate\(nextToday\);/);
  assert.match(resume[1], /if \(month === today\.slice\(0, 7\) && nextToday\.slice\(0, 7\) !== month\) \{\s*setMonth\(nextToday\.slice\(0, 7\)\);/);
  assert.match(resume[1], /if \(hiddenFor >= RESUME_RELOAD_AFTER_MS\) void reloadMonth\(\);/);
  assert.match(view, /const RESUME_RELOAD_AFTER_MS = 60_000;/);
});

test("Task 67: offline sync answers 503 for a missing rate and 400 for an amount it cannot convert", async () => {
  const fxModule = requireProject("lib/fx/server-exchange-rate.ts");
  const original = fxModule.getCurrentExchangeRates;
  const { POST } = requireProject("app/api/transactions/offline-sync/route.ts");
  const draft = (extra = {}) => ({
    clientTransactionId: "2e5c5470-a194-4a70-98cf-9a38d253c2c3",
    spentDate: "2026-11-04",
    category: "식비",
    inputCurrency: "VND",
    inputAmount: "100000",
    memo: null,
    queuedAt: "2026-11-04T10:00:00.000Z",
    ...extra,
  });
  const sync = (body) => POST(new Request("http://localhost/api/transactions/offline-sync", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }));
  try {
    fxModule.getCurrentExchangeRates = async () => ({ vndToKrw: "0.055", ratesToKrw: { VND: "0.055", KRW: "1" }, status: "정상" });
    const missing = await invokeWithSupabase([{ data: null, error: null }], () => sync(draft({ inputCurrency: "USD", inputAmount: "10" })));
    assert.equal(missing.status, 503);
    assert.equal(missing.calls.some((call) => call.ops.some(([op]) => op === "insert")), false);

    const tiny = await invokeWithSupabase([{ data: null, error: null }], () => sync(draft({ inputAmount: "1" })));
    assert.equal(tiny.status, 400, "1 VND rounds to 0 KRW and cannot be stored");
    assert.match(tiny.payload.error, /환산할 수 없어/);
    assert.equal(tiny.calls.some((call) => call.ops.some(([op]) => op === "insert")), false);

    const saved = await invokeWithSupabase([{ data: null, error: null }, { data: null, error: null }], () => sync(draft()));
    assert.equal(saved.status, 201);
    const insert = saved.calls[1].ops.find(([op]) => op === "insert")[1];
    assert.equal(insert.amount_vnd, "100000");
    assert.equal(insert.amount_krw, "5500");
  } finally {
    fxModule.getCurrentExchangeRates = original;
  }
});

test("Task 67: a rejected offline item does not block the items after it", async () => {
  const source = fs.readFileSync(path.join(rootDir, "public/sw.js"), "utf8");
  const listeners = new Map();
  const messages = [];
  const store = new Map([
    ["a", { clientTransactionId: "a", queuedAt: "2026-11-04T01:00:00.000Z" }],
    ["b", { clientTransactionId: "b", queuedAt: "2026-11-04T02:00:00.000Z" }],
    ["c", { clientTransactionId: "c", queuedAt: "2026-11-04T03:00:00.000Z" }],
  ]);
  const fakeIndexedDb = {
    open() {
      const request = {};
      setTimeout(() => {
        request.result = {
          close() {},
          transaction() {
            const transaction = {
              objectStore: () => ({
                getAll: () => respond(transaction, () => [...store.values()]),
                delete: (key) => respond(transaction, () => { store.delete(key); }),
              }),
            };
            return transaction;
          },
        };
        request.onsuccess();
      });
      return request;
    },
  };
  function respond(transaction, compute) {
    const request = {};
    setTimeout(() => {
      request.result = compute();
      request.onsuccess?.();
      transaction.oncomplete?.();
    });
    return request;
  }
  const posted = [];
  vm.runInNewContext(source, {
    Request,
    Response,
    URL,
    caches: {},
    fetch: async (_url, options) => {
      const item = JSON.parse(options.body);
      posted.push(item.clientTransactionId);
      if (item.clientTransactionId === "a") {
        return Response.json({ error: "금액을 원화·동으로 환산할 수 없어 저장하지 못했습니다." }, { status: 400 });
      }
      return Response.json({ clientTransactionId: item.clientTransactionId, status: "saved" }, { status: 201 });
    },
    indexedDB: fakeIndexedDb,
    self: {
      addEventListener: (type, listener) => listeners.set(type, listener),
      clients: { matchAll: async () => [{ postMessage: (message) => messages.push(message) }] },
      location: { origin: "https://example.test" },
    },
  });

  let done;
  listeners.get("sync")({ tag: "rhojoonviet-sync-transactions", waitUntil: (promise) => { done = promise; } });
  await done;
  assert.deepEqual(posted, ["a", "b", "c"]);
  assert.deepEqual([...store.keys()], ["a"], "the rejected item stays for the user to review");
  assert.ok(messages.some((message) => message.type === "TRANSACTIONS_SYNCED" && message.synced === 2));
  assert.ok(messages.some((message) => message.type === "OUTBOX_REJECTED" && message.rejected === 1));

  const outbox = fs.readFileSync(path.join(rootDir, "lib/pwa/transaction-outbox.ts"), "utf8");
  assert.match(outbox, /if \(response\.status === 400 && !response\.redirected && contentType\.includes\("application\/json"\)\) \{[\s\S]*?rejected\.push\(\{ item, reason:[\s\S]*?continue;\s*\}/);
  assert.match(outbox, /export async function discardPendingTransaction\(clientTransactionId: string\)/);

  const provider = fs.readFileSync(path.join(rootDir, "components/pwa/pwa-provider.tsx"), "utf8");
  assert.match(provider, /setRejectedTransactions\(result\.rejected\);/);
  assert.match(provider, /event\.data\?\.type === "OUTBOX_REJECTED"\) \{[\s\S]*?void retryPending\(\);/);

  const banner = fs.readFileSync(path.join(rootDir, "components/pwa/pwa-status-banner.tsx"), "utf8");
  assert.match(banner, /<ConfirmDialog[\s\S]*?onConfirm=\{\(\) => \{[\s\S]*?void discardRejectedTransaction\(targetId\);/, "items are removed only after confirmation");
  assert.match(banner, /\{entry\.reason\}/, "the server's reason is shown");
});

test("account balance amounts accept VND integers only (Task 106)", () => {
  const { parseAccountBalanceAmount, formatAccountBalance, toAccountBalanceString } = requireProject("lib/account-balance/amount.ts");
  assert.equal(parseAccountBalanceAmount("3,500,000", "balance"), "3500000");
  assert.equal(parseAccountBalanceAmount("  0012 ", "balance"), "12");
  assert.equal(parseAccountBalanceAmount("0", "balance"), "0", "a zero balance can be set");
  assert.equal(parseAccountBalanceAmount("0", "deposit"), null, "a zero deposit is rejected");
  assert.equal(parseAccountBalanceAmount("000", "deposit"), null);
  assert.equal(parseAccountBalanceAmount("-1000", "balance"), null);
  assert.equal(parseAccountBalanceAmount("1000.5", "deposit"), null);
  assert.equal(parseAccountBalanceAmount("", "balance"), null);
  assert.equal(parseAccountBalanceAmount("1e5", "balance"), null);
  assert.equal(parseAccountBalanceAmount(1000, "balance"), null, "numbers are rejected to avoid float loss");
  assert.equal(parseAccountBalanceAmount("1".repeat(19), "balance"), null);
  assert.equal(formatAccountBalance("3500000"), "3,500,000 VND");
  assert.equal(formatAccountBalance("-250000"), "-250,000 VND", "spending above the balance shows a negative value");
  assert.equal(toAccountBalanceString("3500000"), "3500000");
  assert.equal(toAccountBalanceString("-1200.0"), "-1200");
  assert.equal(toAccountBalanceString(500), "500");
  assert.equal(toAccountBalanceString(null), null);
  assert.equal(toAccountBalanceString("abc"), null);
});

test("balance edit uses exactly one of balance / + / − fields (Task 107)", () => {
  const { resolveBalanceEdit, subtractAccountBalance } = requireProject("lib/account-balance/amount.ts");
  const base = { balance: "2,475,101", initialBalance: "2,475,101", plus: "", minus: "", configured: true };
  assert.deepEqual(resolveBalanceEdit(base), { mode: "set", balanceDisabled: false, plusDisabled: false, minusDisabled: false });
  assert.deepEqual(resolveBalanceEdit({ ...base, plus: "100,000" }), { mode: "add", balanceDisabled: true, plusDisabled: false, minusDisabled: true });
  assert.deepEqual(resolveBalanceEdit({ ...base, minus: "50,000" }), { mode: "subtract", balanceDisabled: true, plusDisabled: true, minusDisabled: false });
  assert.deepEqual(resolveBalanceEdit({ ...base, balance: "3,000,000" }), { mode: "set", balanceDisabled: false, plusDisabled: true, minusDisabled: true });
  assert.deepEqual(resolveBalanceEdit({ ...base, plus: "1", minus: "" }).mode, "add");
  const unset = resolveBalanceEdit({ balance: "", initialBalance: "", plus: "", minus: "", configured: false });
  assert.equal(unset.plusDisabled, true, "+ needs an existing balance");
  assert.equal(unset.minusDisabled, true, "− needs an existing balance");
  assert.equal(subtractAccountBalance("2475101", "475101"), "2000000");
  assert.equal(subtractAccountBalance("1000", "1000"), "0");
  assert.equal(subtractAccountBalance("1000", "1001"), null, "the base balance cannot go negative");
  assert.equal(subtractAccountBalance("-500", "1"), null);
  assert.equal(subtractAccountBalance("999999999999999999", "1"), "999999999999999998", "BigInt keeps large values exact");

  const card = fs.readFileSync(path.join(rootDir, "components/forms/account-balance-card.tsx"), "utf8");
  assert.doesNotMatch(card, /동/, "the balance card shows VND instead of 동");
  assert.match(card, /direction|submitAction/);
  // Task 108: [입금] 버튼을 없애고 [수정] 하나로 잔고 / 더할 금액 / 뺄 금액을 고친다.
  assert.doesNotMatch(card, />\s*입금\s*</, "the separate deposit button is gone");
  assert.doesNotMatch(card, /금액수정/);
  assert.match(card, />\s*수정\s*</);
  assert.match(card, /label="더할 금액"/);
  assert.match(card, /label="뺄 금액"/);
  assert.match(card, /<div className="grid grid-cols-2 gap-2">\s*<BalanceAmountField\s+label="더할 금액"/, "더할 금액 and 뺄 금액 sit side by side");
});

test("Excel import rows are excluded from the account balance (Task 106)", () => {
  const migration = fs.readFileSync(path.join(rootDir, "supabase/migrations/20261126000000_account_balance.sql"), "utf8");
  assert.match(migration, /exchange_rate_status, memo, excluded_from_balance/);
  assert.match(migration, /incoming\.exchange_rate_status, incoming\.memo, true/);
  assert.match(migration, /t\.category <> '기타'/);
  assert.match(migration, /not t\.excluded_from_balance/);
  assert.match(migration, /revoke all privileges on table public\.account_deposits from public, anon, authenticated/);
});
