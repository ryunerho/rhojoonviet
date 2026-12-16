/* eslint-disable @typescript-eslint/no-require-imports */

const {
  assert,
  fs,
  path,
  vm,
  rootDir,
  test,
  requireProject,
  createLoginNextModule,
  invokeWithSupabase,
  BANK_ID,
  CLIENT_TX_ID,
  bankDraft,
  postTransaction,
  loadSaveGatewayModule,
  NETWORK_FAILURE,
  respondWith,
  jsonResponse,
  htmlResponse,
  withExchangeRates,
  patchTransaction,
  createQuickRegisterHarness,
  quickNotification,
  runTranspiledInContext,
} = require("./harness.cjs");

test("proxy checks mutation origins before public paths and development auth bypass", async () => {
  for (const env of [{ NODE_ENV: "production" }, { NODE_ENV: "development" }]) {
    const handler = createLoginNextModule("proxy.ts", {
      "next/server": { NextResponse: { next: () => ({ kind: "next" }), json: (body, options) => ({ body, ...options }) } },
      "@/lib/auth/session": { SESSION_COOKIE_NAME: "synthetic", validateSessionToken: async () => { throw new Error("Origin rejection must precede session validation"); } },
    }, { process: { env } });
    for (const path of ["/api/login", "/api/logout", "/api/transactions", "/api/probe.js"]) {
      const url = `https://app.example${path}`;
      const response = await handler.proxy({ method: "POST", url, headers: new Headers({ Origin: "https://foreign.example" }), nextUrl: new URL(url) });
      assert.equal(response.status, 403);
      assert.equal(response.headers["Cache-Control"], "no-store");
    }
  }
});

test("mutation origin boundary preserves same-origin and origin-less callers", () => {
  const { isAllowedRequestOrigin } = requireProject("lib/auth/request-origin.ts");
  for (const method of ["POST", "PUT", "PATCH", "DELETE", "CUSTOM"]) {
    for (const headers of [{}, { Origin: "https://app.example.com" }, { Origin: "https://app.example.com", "Sec-Fetch-Site": "same-origin" }, { "Sec-Fetch-Site": "none" }]) {
      assert.equal(isAllowedRequestOrigin({ method, url: "https://app.example.com/api/logout", headers: new Headers(headers) }), true);
    }
    for (const site of ["cross-site", "same-site"]) {
      for (const origin of [null, "https://app.example.com"]) {
        const headers = new Headers({ "Sec-Fetch-Site": site });
        if (origin) headers.set("Origin", origin);
        assert.equal(isAllowedRequestOrigin({ method, url: "https://app.example.com/api/login", headers }), false);
      }
    }
  }
});

test("mutation origin boundary rejects foreign and malformed origins", () => {
  const { isAllowedRequestOrigin } = requireProject("lib/auth/request-origin.ts");
  for (const origin of ["null", "", "https://evil.example.com", "https://app.example.com.evil.test", "http://app.example.com", "https://app.example.com:444", "https://app.example.com/", "https://app.example.com/path", "https://user@app.example.com", "https://app.example.com?x=1", "https://app.example.com#hash", "https://app.example.com https://evil.test", "file:///app.example.com", "https://app.example.com\\evil"]) {
    assert.equal(isAllowedRequestOrigin({ method: "POST", url: "https://app.example.com/api/login", headers: new Headers({ Origin: origin }) }), false, origin);
  }
});

test("mutation origin boundary uses Host and runtime URL protocol without reading forwarded headers", () => {
  const { isAllowedRequestOrigin } = requireProject("lib/auth/request-origin.ts");
  const check = (origin, host, extra = {}, url = "https://internal.example.com/api/login") => isAllowedRequestOrigin({ method: "POST", url, headers: new Headers({ Origin: origin, Host: host, ...extra }) });
  assert.equal(check("https://app.example.com", "app.example.com"), true);
  assert.equal(check("https://app.example.com", "APP.EXAMPLE.COM:443"), true);
  assert.equal(check("https://app.example.com", "internal.example.com", { "X-Forwarded-Host": "app.example.com" }), false);
  assert.equal(check("https://app.example.com", "app.example.com", { "X-Forwarded-Proto": "https" }, "http://internal.example.com/api/login"), false);
  assert.equal(check("http://localhost:3210", "localhost:3210", {}, "http://127.0.0.1:3210/api/login"), true);
  assert.equal(check("http://[::1]:3210", "[::1]:3210", {}, "http://127.0.0.1:3210/api/login"), true);
  for (const host of ["", "app.example.com/", "user@app.example.com", "app.example.com,evil.test", "app.example.com?x=1", "app.example.com#hash", "app.example.com\\evil", "app.example.com:bad"]) {
    assert.equal(check("https://app.example.com", host), false, host);
  }
});

test("safe methods retain authentication policy independently of origin metadata", () => {
  const { isAllowedRequestOrigin } = requireProject("lib/auth/request-origin.ts");
  for (const method of ["GET", "HEAD", "OPTIONS"]) {
    assert.equal(isAllowedRequestOrigin({ method, url: "https://app.example.com/api/search", headers: new Headers({ Origin: "https://evil.test", "Sec-Fetch-Site": "cross-site" }) }), true);
  }
});

test("pull refresh separates horizontal/upward movement and requires a deliberate release distance", () => {
  const { measureRefreshPull, PULL_REFRESH_THRESHOLD } = requireProject("lib/pwa/pull-refresh.ts");
  assert.equal(measureRefreshPull(0, 5).distance, 0);
  assert.equal(measureRefreshPull(0, 9).distance, 0);
  assert.equal(measureRefreshPull(50, 30).cancelled, true);
  assert.equal(measureRefreshPull(0, -20).cancelled, true);
  assert.ok(measureRefreshPull(3, 100).distance < PULL_REFRESH_THRESHOLD);
  assert.ok(measureRefreshPull(3, 150).distance >= PULL_REFRESH_THRESHOLD);
  const longPull = measureRefreshPull(0, 1000).distance;
  assert.ok(longPull > 110 && longPull <= 120);
  assert.ok(measureRefreshPull(0, 200).distance > measureRefreshPull(0, 150).distance);
  assert.ok(measureRefreshPull(0, 200).distance - measureRefreshPull(0, 150).distance
    > measureRefreshPull(0, 1000).distance - measureRefreshPull(0, 950).distance);
});

test("pull refresh keeps Safari tabs native while standalone and other browsers use the guarded app gesture", () => {
  const { getPullRefreshMode } = requireProject("lib/pwa/pull-refresh.ts");
  const safari = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1";
  assert.equal(getPullRefreshMode(safari, 5, false), "native-safari");
  assert.equal(getPullRefreshMode(safari, 5, true), "custom");
  assert.equal(getPullRefreshMode(safari.replace("Version/18.0", "CriOS/130"), 5, false), "custom");
  assert.equal(getPullRefreshMode("Macintosh AppleWebKit Version/18 Safari", 5, false), "native-safari");
  assert.equal(getPullRefreshMode("Macintosh AppleWebKit Version/18 Safari", 0, false), "custom");
  assert.equal(getPullRefreshMode("Android Chrome Safari", 5, false), "custom");
});

test("pull refresh keeps screen and drafts on offline, busy, failed and cancelled refreshes", async () => {
  const { refreshPageSafely } = requireProject("lib/pwa/pull-refresh.ts");
  let probes = 0, reloads = 0, confirms = 0;
  const deps = { online: () => true, busy: () => false, dirty: () => false, confirmDiscard: () => { confirms++; return false; }, probe: async () => { probes++; return true; }, reload: () => { reloads++; } };
  assert.equal(await refreshPageSafely({ ...deps, online: () => false }), "offline");
  assert.equal(await refreshPageSafely({ ...deps, busy: () => true }), "busy");
  assert.equal(probes, 0);
  assert.equal(await refreshPageSafely({ ...deps, probe: async () => false }), "error");
  assert.equal(await refreshPageSafely({ ...deps, probe: async () => { throw new Error("network"); } }), "error");
  assert.equal(await refreshPageSafely({ ...deps, dirty: () => true }), "cancelled");
  assert.equal(reloads, 0); assert.equal(confirms, 1);
  assert.equal(await refreshPageSafely(deps), "reloading");
  assert.equal(reloads, 1);
  assert.equal(await refreshPageSafely({ ...deps, dirty: () => true, confirmDiscard: () => true }), "reloading");
  assert.equal(reloads, 2);
});

test("pull refresh rechecks edits, saving and connectivity begun during its network probe", async () => {
  const { refreshPageSafely } = requireProject("lib/pwa/pull-refresh.ts");
  let reloads = 0;
  for (const next of ["offline", "busy", "dirty"]) {
    let checked = false;
    const outcome = await refreshPageSafely({ online: () => !(checked && next === "offline"), busy: () => checked && next === "busy", dirty: () => checked && next === "dirty", confirmDiscard: () => false, probe: async () => { checked = true; return true; }, reload: () => { reloads++; } });
    assert.equal(outcome, next === "dirty" ? "cancelled" : next);
  }
  assert.equal(reloads, 0);
});

test("bank notification fills amount, date and memo for SOL VN card approvals and withdrawals", () => {
  const { parseBankNotification } = requireProject("lib/bank-notification/parse.ts");
  const at = "2026-11-03T13:20:00+07:00";
  const card = (text, amountVnd, memo) =>
    assert.deepEqual(parseBankNotification(text, at), { status: "accepted", kind: "card_approval", amountVnd, spentOn: "2026-11-03", memo, ruleText: memo });
  // 계좌 출금 ruleText: 금액 뒤 문구에서 잔액 안내를 뺀 부분 (Task 77)
  const withdrawal = (text, amountVnd, ruleText) =>
    assert.deepEqual(parseBankNotification(text, at), { status: "accepted", kind: "account_withdrawal", amountVnd, spentOn: "2026-11-03", memo: "", ruleText });

  card("Debit정상승인 SAMPLE USER님(**01) 03-11-2026/09:04/120,000/SAMPLE COFFEE SHOP,출금가능금액 700,000(VND)", "120000", "SAMPLE COFFEE SHOP");
  card("Debit정상승인 SAMPLE USER님(**01) 02-11-2026/11:47/136,400/VNPAY*SAMPLEMART,출금가능금액 400,000(VND)", "136400", "VNPAY*SAMPLEMART");
  card("Debit정상승인 SAMPLE USER님(**02) 02-11-2026/01:42/6,000/METRO LINE,출금가능금액 5,000,000(VND)", "6000", "METRO LINE");
  card("Debit정상승인 SAMPLE USER님(**01) 03-11-2026/13:08/80,000/SAMPLE PET CLINIC,출금가능금액 600,000(VND)", "80000", "SAMPLE PET CLINIC");
  card("Debit정상승인 SAMPLE USER님(**01) 03-11-2026/13:17/154,800/SAMPLE FOOD MARKET,출금가능금액 450,000(VND)", "154800", "SAMPLE FOOD MARKET");
  withdrawal("계좌번호 **1234 출금- VND 92,000. 사용 가능한 잔액. VND 4,900,000. SAMPLETXREF000000001", "92000", "SAMPLETXREF000000001");
  withdrawal("계좌번호 **1234 출금- VND 259,500. 사용 가능한 잔액. VND 2,000,000.\n  REF001", "259500", "REF001");

  // 줄바꿈·연속 공백, 참조코드 없음, 가맹점 이름 안의 쉼표·슬래시
  card("  Debit정상승인 SAMPLE USER님(**01)\n03-11-2026/13:17/154,800/SAMPLE  FOOD\nMARKET,출금가능금액\n450,000(VND)  ", "154800", "SAMPLE FOOD MARKET");
  withdrawal("계좌번호 **1234 출금- VND 1,000,000. 사용 가능한 잔액. VND 5,000.", "1000000", "");
  // 이체 설명이 여러 단어여도 앞부분 금액만 읽고 메모는 비운다 (Task 76)
  withdrawal("계좌번호 **1234 출금- VND 100,000. 사용 가능한 잔액. VND 1,500,000. SAMPLE USER TRANSFER", "100000", "SAMPLE USER TRANSFER");
  withdrawal("계좌번호 **1234 출금- VND 50,000. 사용 가능한 잔액. VND 1,000. 월세 11월분 (집주인)", "50000", "월세 11월분 (집주인)");
  withdrawal("계좌번호 **1234 출금- VND 25,000.", "25000", "");
  // 잔액 안내가 없거나 다른 순서면 금액 뒤 문구 전체가 대상이다
  withdrawal("계좌번호 **1234 출금- VND 30,000. SAMPLE USER TRANSFER", "30000", "SAMPLE USER TRANSFER");
  card("Debit정상승인 SAMPLE USER님(**01) 03-11-2026/13:17/50,000/A/B, C,출금가능금액 1,000(VND)", "50000", "A/B, C");
});

// 2026-11-26부터 카드 승인 알림이 "금액 …", "가게/가맹점명 …" 항목 형식으로 온다 (Task 105, Task 124).
test("bank notification reads the labeled SOL VN card approval format", () => {
  const { parseBankNotification } = requireProject("lib/bank-notification/parse.ts");
  const at = "2026-11-26T15:33:30+07:00";
  const card = (text, amountVnd, memo) =>
    assert.deepEqual(parseBankNotification(text, at), { status: "accepted", kind: "card_approval", amountVnd, spentOn: "2026-11-26", memo, ruleText: memo }, text);

  // 항목 형식 알림(시각 항목 이름이 "tlrks"로 온다)
  card("Debit정상승인 SAMPLE USER님(**01) tlrks 26-11-2026 15:33 금액 22,000 가게 .op*sample ride 출금가능금액 3,400,000(VND)", "22000", ".op*sample ride");
  // 줄마다 끊겨 오는 경우, 시각 항목 이름이 고쳐지거나 없는 경우, 가게 이름 뒤 쉼표
  card("Debit정상승인 SAMPLE USER님(**01)\ntlrks 26-11-2026 15:33\n금액 22,000\n가게 .op*sample ride\n출금가능금액 3,400,000(VND)", "22000", ".op*sample ride");
  card("Debit정상승인 SAMPLE USER님(**01) 시간 26-11-2026 15:33 금액 1,154,800 가게 SAMPLE FOOD MARKET 출금가능금액 1,000(VND)", "1154800", "SAMPLE FOOD MARKET");
  card("Debit정상승인 SAMPLE USER님(**02) 26-11-2026 09:04 금액 6,000 가게 METRO LINE,출금가능금액 1,000(VND)", "6000", "METRO LINE");
  // 2026-12-15부터 가맹점 라벨이 "가맹점명"으로 변경됨, 날짜/시각 "/" 구분자도 허용 (Task 124)
  card("Debit정상승인 SAMPLE USER님(**01) 시간 16-12-2026 13:16 금액 231,300 가맹점명 SAMPLE RIDE* A-0001 출금가능금액 1,500,000(VND)", "231300", "SAMPLE RIDE* A-0001");
  card("Debit정상승인 SAMPLE USER님(**01)\n시간 15-12-2026 16:20\n금액 328,100\n가맹점명 VNPAY*SAMPLEMART\n출금가능금액 1,800,000(VND)", "328100", "VNPAY*SAMPLEMART");
  card("Debit정상승인 SAMPLE USER님(**01) 시간 15-12-2026 16:20 금액 50,000 가맹점 SAMPLE SHOP 출금가능금액 1,000(VND)", "50000", "SAMPLE SHOP");
  card("Debit정상승인 SAMPLE USER님(**01) 시간 26-11-2026/12:30 금액 19,000 가게 .OP*Sample Ride 출금가능금액 2,300,000(VND)", "19000", ".OP*Sample Ride");

  for (const text of [
    "Debit정상승인 SAMPLE USER님(**01) tlrks 26-11-2026 15:33 금액 0 가게 SHOP 출금가능금액 1,000(VND)",
    "Debit정상승인 SAMPLE USER님(**01) tlrks 26-11-2026 15:33 금액 15,48,00 가게 SHOP 출금가능금액 1,000(VND)",
    "Debit정상승인 SAMPLE USER님(**01) tlrks 26-11-2026 15:33 금액 22,000 가게 출금가능금액 1,000(VND)",
    "Debit정상승인 SAMPLE USER님(**01) 시간 16-12-2026 13:16 금액 22,000 가맹점명 출금가능금액 1,000(VND)",
    "Debit정상승인 SAMPLE USER님(**01) tlrks 26-11-2026 15:33 금액 22,000 가게 SHOP 출금가능금액 1,000(USD)",
    "Debit정상승인 SAMPLE USER님(**01) tlrks 26-11-2026 15:33 금액 22,000 SHOP 출금가능금액 1,000(VND)",
    "Debit정상승인 SAMPLE USER님(**01) 시간 16-12-2026 13:16 금액 22,000 SAMPLE SHOP 출금가능금액 1,000(VND)",
  ]) {
    assert.deepEqual(parseBankNotification(text, at), { status: "unparsed" }, text);
  }
});

test("bank notification ignores cancellations and deposits and never guesses unknown amounts", () => {
  const { parseBankNotification } = requireProject("lib/bank-notification/parse.ts");
  const at = "2026-11-03T13:20:00+07:00";

  assert.deepEqual(parseBankNotification("Debit승인취소 SAMPLE USER님(**01) 02-11-2026/12:26/31,000/.OP*Sample Ride,계좌잔액 350,000(VND)", at), { status: "ignored", kind: "card_cancellation" });
  assert.deepEqual(parseBankNotification("계좌번호 **1234 입금 + VND 600,000. 사용 가능한 잔액. VND 800,000.", at), { status: "ignored", kind: "account_deposit" });

  for (const text of [
    "Debit정상승인 SAMPLE USER님(**01) 03-11-2026/13:17/0/SHOP,출금가능금액 1,000(VND)",
    "Debit정상승인 SAMPLE USER님(**01) 03-11-2026/13:17/15,48,00/SHOP,출금가능금액 1,000(VND)",
    "Debit정상승인 SAMPLE USER님(**01) 03-11-2026/13:17/154800.5/SHOP,출금가능금액 1,000(VND)",
    "Debit정상승인 SAMPLE USER님(**01) 03-11-2026/13:17/154,800/ ,출금가능금액 1,000(VND)",
    "Debit정상승인 SAMPLE USER님(**01) 03-11-2026/13:17/154,800/SHOP,출금가능금액 1,000(USD)",
    "계좌번호 **1234 출금- VND 0. 사용 가능한 잔액. VND 1,000.",
    "계좌번호 **1234 출금- USD 92. 사용 가능한 잔액. USD 1,000.",
    "계좌번호 **1234 출금- VND 100,0000. 사용 가능한 잔액. VND 1,000.",
    "계좌번호 **1234 출금- VND 100,000 SAMPLE USER TRANSFER",
    "계좌번호 **1234 출금- VND 100,000.5. 사용 가능한 잔액. VND 1,000.",
    "[SOL] 이벤트 안내: 지금 가입하면 10,000 VND 적립!",
    "Credit Notice VND 600,000",
  ]) {
    assert.deepEqual(parseBankNotification(text, at), { status: "unparsed" }, text);
  }
});

test("bank notification spending date follows the received time in Vietnam and rejects bad input", () => {
  const { parseBankNotification, toVietnamDate } = requireProject("lib/bank-notification/parse.ts");
  const text = "계좌번호 **1234 출금- VND 92,000. 사용 가능한 잔액. VND 4,900,000.";

  // 카드 본문의 날짜(02-11)가 아니라 수신 시각 기준
  assert.equal(parseBankNotification("Debit정상승인 SAMPLE USER님(**02) 02-11-2026/23:59/6,000/METRO LINE,출금가능금액 1,000(VND)", "2026-11-03T00:01:00+07:00").spentOn, "2026-11-03");
  assert.equal(toVietnamDate("2026-11-02T16:59:59Z"), "2026-11-02");
  assert.equal(toVietnamDate("2026-11-02T17:00:00Z"), "2026-11-03");
  assert.equal(toVietnamDate("2026-11-03T08:30:00+09:00"), "2026-11-03");
  assert.equal(toVietnamDate("2026-12-31T23:30:00+07:00"), "2026-12-31");
  assert.equal(toVietnamDate("2026-11-03T13:20:00.123+07:00"), "2026-11-03");

  for (const receivedAt of [undefined, null, 1762150800000, "", "2026-11-03", "2026-11-03T13:20:00", "2026-02-31T10:00:00+07:00", "2026-11-03T24:00:00+07:00", "03-11-2026 13:20"]) {
    assert.deepEqual(parseBankNotification(text, receivedAt), { status: "invalid", reason: "received_at" }, String(receivedAt));
  }

  for (const body of [undefined, null, 42, "", "   \n "]) {
    assert.deepEqual(parseBankNotification(body, "2026-11-03T13:20:00+07:00"), { status: "invalid", reason: "text" });
  }
});

test("saving a transaction from a bank notification links it and maps a non-pending notification to 409", async () => {
  const savedRow = { id: CLIENT_TX_ID, spent_date: "2026-11-03" };
  const saved = await invokeWithSupabase([{ data: savedRow, error: null }], () => postTransaction(bankDraft()));
  assert.equal(saved.status, 201);
  const insert = saved.calls[0].ops.find(([op]) => op === "insert")[1];
  assert.equal(insert.bank_notification_id, BANK_ID);
  assert.equal(insert.input_currency, "VND");
  assert.equal(insert.amount_vnd, "22000");

  const plain = await invokeWithSupabase([{ data: savedRow, error: null }], () => postTransaction(bankDraft({ bankNotificationId: undefined })));
  assert.equal(plain.status, 201);
  assert.equal("bank_notification_id" in plain.calls[0].ops.find(([op]) => op === "insert")[1], false, "ordinary saves must not touch the link column");

  const notPending = await invokeWithSupabase(
    [{ data: null, error: { code: "P0001", message: "Bank notification is not pending" } }],
    () => postTransaction(bankDraft()),
  );
  assert.equal(notPending.status, 409);
  assert.equal(notPending.payload.code, "BANK_NOTIFICATION_NOT_PENDING");

  const missing = await invokeWithSupabase(
    [{ data: null, error: { code: "23503", message: "insert or update on table \"transactions\" violates foreign key constraint \"transactions_bank_notification_id_fkey\"" } }],
    () => postTransaction(bankDraft()),
  );
  assert.equal(missing.status, 409);

  // 다른 거래가 이미 이 알림에 연결됨: 같은 ID 거래가 없으므로 성공으로 꾸미지 않는다.
  const linkedElsewhere = await invokeWithSupabase(
    [{ data: null, error: { code: "23505", message: "duplicate key value violates unique constraint \"transactions_bank_notification_id_key\"" } }, { data: null, error: null }],
    () => postTransaction(bankDraft()),
  );
  assert.equal(linkedElsewhere.status, 409);
  assert.equal(linkedElsewhere.payload.code, "BANK_NOTIFICATION_NOT_PENDING");

  // 같은 요청의 재전송: 이미 저장된 같은 ID 거래를 돌려준다.
  const retried = await invokeWithSupabase(
    [{ data: null, error: { code: "23505", message: "duplicate key value violates unique constraint \"transactions_pkey\"" } }, { data: savedRow, error: null }],
    () => postTransaction(bankDraft()),
  );
  assert.equal(retried.status, 200);
  assert.equal(retried.payload.transaction.id, CLIENT_TX_ID);

  const otherTrigger = await invokeWithSupabase(
    [{ data: null, error: { code: "P0001", message: "Something else" } }],
    () => postTransaction(bankDraft()),
  );
  assert.equal(otherTrigger.status, 500, "unrelated database errors stay server errors");

  const badId = await invokeWithSupabase([], () => postTransaction(bankDraft({ bankNotificationId: "not-a-uuid" })));
  assert.equal(badId.status, 400);
  assert.equal(badId.payload.error, "알림 식별자를 확인해 주세요.");
  assert.equal(badId.calls.length, 0);
});

function postOfflineSync(body) {
  const { POST } = requireProject("app/api/transactions/offline-sync/route.ts");
  return POST(new Request("http://localhost/api/transactions/offline-sync", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }));
}

test("Task 86: transaction save, edit and offline-sync APIs use the transaction record rules", async () => {
  const {
    TRANSACTION_RECORD_SELECT,
    buildTransactionRecordAmounts,
    toTransactionInsertRow,
  } = requireProject("lib/transactions/transaction-record.ts");
  const plainDraft = bankDraft({ bankNotificationId: undefined });

  // 저장(POST): insert 행과 select가 module과 같다.
  const saved = await invokeWithSupabase([{ data: { id: CLIENT_TX_ID }, error: null }], () => postTransaction(plainDraft));
  assert.equal(saved.status, 201);
  const savedOps = saved.calls[0].ops;
  assert.deepEqual(savedOps.find(([op]) => op === "insert")[1], toTransactionInsertRow(plainDraft));
  assert.equal(savedOps.find(([op]) => op === "select")[1], TRANSACTION_RECORD_SELECT);

  // 결정 1: 정수 금액은 18자리까지, 앞자리 0 불허. DB에 닿기 전에 400.
  const postRejects = [
    [{ amountVnd: "1".repeat(19) }, "VND 금액을 확인해 주세요."],
    [{ amountVnd: "022000" }, "VND 금액을 확인해 주세요."],
    [{ amountKrw: "1".repeat(19) }, "KRW 금액을 확인해 주세요."],
    // 결정 2: 반올림해 0원이 되는 금액은 저장하지 않는다(module은 null, 서버는 400).
    [{ amountVnd: "1", amountKrw: "0", inputAmount: "1" }, "KRW 금액을 확인해 주세요."],
    // 결정 3: 환율은 공백 불허·소수 8자리까지.
    [{ inputToKrw: " 0.055" }, "입력 통화 환율을 확인해 주세요."],
    [{ vndToKrw: "0.123456789" }, "환율을 확인해 주세요."],
  ];
  for (const [extra, message] of postRejects) {
    const rejected = await invokeWithSupabase([], () => postTransaction(bankDraft({ bankNotificationId: undefined, ...extra })));
    assert.equal(rejected.status, 400, JSON.stringify(extra));
    assert.equal(rejected.payload.error, message, JSON.stringify(extra));
    assert.equal(rejected.calls.length, 0, "rejected before the database");
  }
  assert.equal(buildTransactionRecordAmounts({ inputCurrency: "VND", inputAmount: "1", inputToKrw: "0.055", vndToKrw: "0.055" }), null);

  // 수정(PATCH): 옛 VND 거래는 resolveStoredInputToKrw 대체값(vnd_to_krw)을 저장한다.
  const editBody = { spentDate: "2026-11-03", category: "식비", amountVnd: "22000", amountKrw: "1210", inputCurrency: "VND", inputAmount: "22000", memo: null };
  const edited = await invokeWithSupabase(
    [{ data: { vnd_to_krw: "0.055", input_currency: null, input_to_krw: null }, error: null }, { data: { id: CLIENT_TX_ID }, error: null }],
    () => patchTransaction(editBody),
  );
  assert.equal(edited.status, 200);
  const editOps = edited.calls[1].ops;
  assert.equal(editOps.find(([op]) => op === "update")[1].input_to_krw, "0.055");
  assert.equal(editOps.find(([op]) => op === "select")[1], TRANSACTION_RECORD_SELECT);

  const editTooLong = await invokeWithSupabase([], () => patchTransaction({ ...editBody, amountVnd: "1".repeat(19) }));
  assert.equal(editTooLong.status, 400);
  assert.equal(editTooLong.payload.error, "VND 금액을 확인해 주세요.");
  assert.equal(editTooLong.calls.length, 0);

  // 오프라인 동기화: insert 행이 module 변환 결과와 같고, 0원 금액은 400.
  const rates = { VND: "0.05463", USD: "1400" };
  const queued = {
    clientTransactionId: "2e5c5470-a194-4a70-98cf-9a38d253c2c3",
    spentDate: "2026-07-11", category: "식비", inputCurrency: "USD", inputAmount: "10.5", memo: null, queuedAt: "2026-07-11T10:00:00.000Z",
  };
  const synced = await withExchangeRates(rates, () => invokeWithSupabase([{ data: null, error: null }, { data: null, error: null }], () => postOfflineSync(queued)));
  assert.equal(synced.status, 201);
  assert.deepEqual(synced.calls[1].ops.find(([op]) => op === "insert")[1], {
    id: queued.clientTransactionId, user_id: null, spent_date: "2026-07-11", category: "식비",
    amount_vnd: "269083", amount_krw: "14700", input_currency: "USD", input_amount: "10.5",
    input_to_krw: "1400", vnd_to_krw: "0.05463", exchange_rate_status: "정상", memo: null,
  });

  const tooSmall = await withExchangeRates({ VND: "0.0001", USD: "1400" }, () => invokeWithSupabase(
    [{ data: null, error: null }],
    () => postOfflineSync({ ...queued, inputCurrency: "VND", inputAmount: "1" }),
  ));
  assert.equal(tooSmall.status, 400);
  assert.equal(tooSmall.calls.length, 1, "only the existing-row lookup, no insert");
});

function createTransactionEditHarness({ fetchResponse }) {
  const hooks = [];
  let index = 0;
  const cache = { applied: [], invalidated: 0 };
  const requests = [];
  const gateway = loadSaveGatewayModule({
    cache,
    fetch: async (url, init) => { requests.push({ url, method: init.method, body: init.body ? JSON.parse(init.body) : undefined }); return fetchResponse(requests.length); },
  });
  const context = vm.createContext({
    exports: {},
    require: (request) => {
      if (request.includes("transaction-save-gateway")) return gateway;
      if (request === "react") {
        return {
          useState: (initial) => {
            const slot = index++;
            if (!(slot in hooks)) hooks[slot] = initial;
            return [hooks[slot], (value) => { hooks[slot] = typeof value === "function" ? value(hooks[slot]) : value; }];
          },
        };
      }
      if (request.includes("transaction-cache")) {
        return {
          applyTransactionToCache: (row) => cache.applied.push(row),
          invalidateMonthlyTransactionsCache: () => { cache.invalidated += 1; },
          invalidateMemoSuggestionsCache: () => { cache.memoInvalidated = (cache.memoInvalidated ?? 0) + 1; },
          recordMemoSuggestionInCache: (memo, spentDate, category) => { (cache.recordedMemos ??= []).push({ memo, spentDate, category }); },
        };
      }
      return requireProject(request.slice(2));
    },
  });
  runTranspiledInContext("components/transactions/use-transaction-edit.ts", context);
  const messages = [];
  const options = { onMessage: (message) => messages.push(message), onSaved: () => messages.push("saved"), onDeleted: () => messages.push("deleted") };
  return {
    cache,
    messages,
    requests,
    render: () => { index = 0; return context.exports.useTransactionEdit(options); },
  };
}

test("Task 87: client saves, quick register and edits use the transaction record rules and keep the cache equal to the DB", async () => {
  const { resolveStoredInputToKrw } = requireProject("lib/transactions/transaction-record.ts");
  const { buildQuickRegisterDraft } = requireProject("lib/bank-notification/quick-register.ts");

  // 수정 후 캐시의 입력 통화 환율 = 수정 API가 DB에 저장하는 값(resolveStoredInputToKrw).
  const base = { id: CLIENT_TX_ID, spentDate: "2026-11-05", category: "식비", amountVnd: "22000", amountKrw: "1210", inputAmount: "22000", vndToKrw: "0.055", memo: null };
  const cases = [
    [{ ...base, inputCurrency: "VND", inputToKrw: null }, "0.055", "old VND row uses vnd_to_krw"],
    [{ ...base, inputCurrency: "KRW", inputAmount: "1210", inputToKrw: undefined }, "1", "old KRW row uses 1"],
    [{ ...base, inputCurrency: "USD", inputAmount: "0.05", amountKrw: "70", inputToKrw: null }, null, "old other-currency row stays empty"],
    [{ ...base, inputCurrency: "VND", inputToKrw: "0.0551" }, "0.0551", "a stored rate is kept"],
  ];
  for (const [transaction, expected, label] of cases) {
    const harness = createTransactionEditHarness({ fetchResponse: () => ({ ok: true, json: async () => ({ transaction: { id: transaction.id } }) }) });
    harness.render().openEdit(transaction);
    await harness.render().saveEdit({
      spentDate: "2026-11-06", category: "생활", inputAmount: transaction.inputAmount, activeCurrency: transaction.inputCurrency,
      memo: "", amountVnd: transaction.amountVnd, amountKrw: transaction.amountKrw,
    });
    assert.equal(harness.requests.length, 1, label);
    assert.equal(harness.requests[0].body.inputToKrw, undefined, "the client still sends no rate on edit");
    assert.equal(harness.cache.applied.length, 1, label);
    assert.equal(harness.cache.applied[0].inputToKrw, expected, label);
    assert.equal(harness.cache.applied[0].inputToKrw, resolveStoredInputToKrw(transaction), label);
  }

  // 알림 바로 등록: 반올림해 0원이 되는 금액은 draft를 만들지 않는다(서버 400 대신 저장하지 않음).
  const tiny = { ...quickNotification, amountVnd: "1" };
  assert.equal(buildQuickRegisterDraft(tiny, { vndToKrw: "0.0056", rateStatus: "정상" }), null);
  assert.equal(buildQuickRegisterDraft(quickNotification, { vndToKrw: "abc", rateStatus: "정상" }), null, "an unusable rate builds no draft");

  // 입력 시트·수정 시트는 module로 금액을 만들고 자체 환율 검사 복사본이 없다.
  const form = fs.readFileSync(path.join(rootDir, "components/forms/use-spending-form.ts"), "utf8");
  assert.match(form, /const amounts = buildTransactionRecordAmounts\(\{/);
  assert.match(form, /if \(!amounts\) \{\s*setSaveState\(\{ type: "error", message: "입력 금액을 확인해 주세요\." \}\);/);
  assert.doesNotMatch(form, /calculateTransactionAmounts/);
  const sheet = fs.readFileSync(path.join(rootDir, "components/transactions/transaction-edit-sheet.tsx"), "utf8");
  assert.doesNotMatch(sheet, /isUsableRate|calculateTransactionAmounts/);
  assert.match(sheet, /resolveStoredInputToKrw\(transaction\)/);
  assert.match(sheet, /buildTransactionRecordAmounts\(\{/);
});

function createSpendingFormHarness({ fetchResponse, online = true, outboxSupported = true, bankNotificationId, savingRates }) {
  const hooks = [];
  let index = 0;
  const pendingEffects = [];
  const sameDeps = (left, right) => left && right && left.length === right.length && left.every((value, offset) => value === right[offset]);
  const requests = [];
  const cache = { applied: [], invalidated: 0 };
  const queued = [];
  const events = [];
  const settings = {
    selectedCurrency: "VND", ratesToKrw: { VND: "0.0056", USD: "1400" }, rateStatus: "정상", loadingSettings: false, refreshingRates: false,
    refreshRatesOnOpen: () => {},
    ratesForSaving: async () => (savingRates === undefined ? { ratesToKrw: settings.ratesToKrw, status: "정상", stale: false } : savingRates),
  };
  const pwa = { isOnline: online, outboxSupported, queueTransaction: async (draft) => { queued.push(draft); } };
  const gateway = loadSaveGatewayModule({
    cache,
    fetch: async (url, init) => { requests.push({ url, body: JSON.parse(init.body) }); return fetchResponse(requests.length); },
  });
  const react = {
    useState: (initial) => {
      const slot = index++;
      if (!(slot in hooks)) hooks[slot] = typeof initial === "function" ? initial() : initial;
      return [hooks[slot], (value) => { hooks[slot] = typeof value === "function" ? value(hooks[slot]) : value; }];
    },
    useRef: (initial) => { const slot = index++; if (!(slot in hooks)) hooks[slot] = { current: initial }; return hooks[slot]; },
    useMemo: (callback) => { index++; return callback(); },
    useEffect: (callback, deps) => {
      const slot = index++;
      if (deps === undefined || !sameDeps(hooks[slot]?.deps, deps)) {
        hooks[slot] = { deps };
        pendingEffects.push(callback);
      }
    },
  };
  const context = vm.createContext({
    exports: {}, crypto: { randomUUID: () => "22222222-2222-4222-8222-222222222222" },
    navigator: { onLine: online },
    require: (request) => {
      if (request.includes("transaction-save-gateway")) return gateway;
      if (request === "react") return react;
      if (request.includes("pwa-provider")) return { usePwa: () => pwa };
      if (request.includes("app-settings-provider")) return { useAppSettings: () => settings };
      return requireProject(request.slice(2));
    },
  });
  runTranspiledInContext("components/forms/use-spending-form.ts", context);
  const options = {
    initialSpentDate: "2026-11-06",
    ...(bankNotificationId ? { bankNotificationId, fixedInputCurrency: "VND" } : {}),
    onSaved: (date) => events.push(["saved", date]),
    onQueued: (date) => events.push(["queued", date]),
    onBankNotificationUnavailable: (message) => events.push(["unavailable", message]),
  };
  const render = () => {
    index = 0;
    const value = context.exports.useSpendingForm(options);
    pendingEffects.splice(0).forEach((effect) => effect());
    return value;
  };
  const submit = async (amount) => {
    let form = render();
    form.handleInputChange(amount);
    form = render();
    await form.handleSubmit({ preventDefault() {} });
    return render();
  };
  return { cache, events, queued, requests, submit };
}

test("Task 90: the sheet, quick register and edit save through one gateway (success, 409, no response, server error)", async () => {
  const UUID = "22222222-2222-4222-8222-222222222222";

  // 입력 시트 — 성공: 서버 id로 캐시에 반영하고 입력값을 비운다.
  let harness = createSpendingFormHarness({ fetchResponse: respondWith(jsonResponse(201, { transaction: { id: "t-1" } })) });
  let form = await harness.submit("22000");
  assert.equal(harness.requests.length, 1);
  assert.equal(harness.requests[0].url, "/api/transactions");
  assert.equal(harness.requests[0].body.clientTransactionId, UUID);
  assert.equal(harness.requests[0].body.amountKrw, "123");
  assert.equal(harness.cache.applied.length, 1);
  assert.equal(harness.cache.applied[0].id, "t-1");
  assert.equal(harness.cache.applied[0].inputToKrw, "0.0056");
  assert.deepEqual(harness.events, [["saved", "2026-11-06"]]);
  assert.equal(form.showSavedPopup, true);
  assert.equal(form.formattedInput, "", "the amount is cleared");

  // 성공(2xx)인데 본문을 읽지 못함 → 저장된 것으로 본다(사용자 결정). 앱이 만든 id로 캐시에 넣어, 다시 눌러 중복 저장하지 않게 한다.
  harness = createSpendingFormHarness({ fetchResponse: respondWith(htmlResponse(201)) });
  form = await harness.submit("22000");
  assert.equal(harness.cache.applied[0].id, UUID);
  assert.deepEqual(harness.events, [["saved", "2026-11-06"]]);
  assert.equal(form.saveState.type, "idle");

  // 응답 없음 → 같은 clientTransactionId로 오프라인 보관함(서버가 이미 저장했어도 동기화에서 중복되지 않는다).
  harness = createSpendingFormHarness({ fetchResponse: respondWith(NETWORK_FAILURE) });
  form = await harness.submit("22000");
  assert.equal(harness.queued.length, 1);
  assert.equal(harness.queued[0].clientTransactionId, harness.requests[0].body.clientTransactionId);
  assert.equal(harness.queued[0].inputAmount, "22000");
  assert.deepEqual(harness.events, [["queued", "2026-11-06"]]);
  assert.equal(form.saveState.type, "success");
  assert.equal(harness.cache.applied.length, 0);

  // 저장 직전 환율을 받지 못함 → 저장 요청 없이 보관함.
  harness = createSpendingFormHarness({ savingRates: null, fetchResponse: respondWith(jsonResponse(201, {})) });
  await harness.submit("22000");
  assert.equal(harness.requests.length, 0);
  assert.equal(harness.queued.length, 1);

  // 응답 없음인데 보관함을 못 씀 → 한국어 문구(사용자 결정, 이전에는 브라우저 영어 오류).
  harness = createSpendingFormHarness({ outboxSupported: false, fetchResponse: respondWith(NETWORK_FAILURE) });
  form = await harness.submit("22000");
  assert.deepEqual({ ...form.saveState }, { type: "error", message: "저장에 실패했습니다." });

  // 서버 오류: 서버 문구를 보여주고 보관함에 넣지 않는다. 본문이 JSON이 아니면 기본 문구.
  for (const [response, message] of [
    [jsonResponse(503, { error: "환율 정보를 확인해 주세요." }), "환율 정보를 확인해 주세요."],
    [htmlResponse(502), "저장에 실패했습니다."],
  ]) {
    harness = createSpendingFormHarness({ fetchResponse: respondWith(response) });
    form = await harness.submit("22000");
    assert.deepEqual({ ...form.saveState }, { type: "error", message });
    assert.equal(harness.queued.length, 0, "a server answer is never queued");
    assert.equal(harness.cache.applied.length + harness.cache.invalidated, 0);
    assert.deepEqual(harness.events, []);
  }

  // 알림으로 연 입력 시트: 409 → 알림 처리 경로, 응답 없음 → 보관함 없이 한국어 문구.
  const BANK = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  harness = createSpendingFormHarness({ bankNotificationId: BANK, fetchResponse: respondWith(jsonResponse(409, { code: "BANK_NOTIFICATION_NOT_PENDING", error: "이미 등록했거나 무시한 알림입니다." })) });
  form = await harness.submit("22000");
  assert.equal(harness.requests[0].body.bankNotificationId, BANK);
  assert.deepEqual(harness.events, [["unavailable", "이미 등록했거나 무시한 알림입니다."]]);
  assert.equal(form.saveState.type, "idle");
  harness = createSpendingFormHarness({ bankNotificationId: BANK, fetchResponse: respondWith(NETWORK_FAILURE) });
  form = await harness.submit("22000");
  assert.equal(harness.queued.length, 0, "notification saves are never queued");
  assert.deepEqual({ ...form.saveState }, { type: "error", message: "저장에 실패했습니다." });

  // 알림 바로 등록: 2xx 본문 없음도 등록 처리(앱 id로 캐시).
  const quick = createQuickRegisterHarness({ fetchResponse: respondWith(htmlResponse(201)) });
  await quick.render().register(quickNotification);
  assert.deepEqual(quick.events, [["registered", quickNotification.id, "2026-11-05"]]);
  assert.equal(quick.cache.applied[0].id, "11111111-1111-4111-8111-111111111111");

  // 수정: 실패는 한국어 문구·시트 유지, 2xx 본문 없음은 저장 처리, 월이 바뀌면 캐시를 비운다.
  const original = { id: CLIENT_TX_ID, spentDate: "2026-11-05", category: "식비", amountVnd: "22000", amountKrw: "1210", inputCurrency: "VND", inputAmount: "22000", inputToKrw: "0.055", vndToKrw: "0.055", memo: null };
  const edit = (spentDate = "2026-11-06") => ({ spentDate, category: "생활", inputAmount: "22000", activeCurrency: "VND", memo: " 점심 ", amountVnd: "22000", amountKrw: "1210" });
  for (const [response, message] of [
    [NETWORK_FAILURE, "수정에 실패했습니다."],
    [htmlResponse(502), "수정에 실패했습니다."],
    [jsonResponse(400, { error: "입력 통화는 수정할 수 없습니다." }), "입력 통화는 수정할 수 없습니다."],
  ]) {
    const editing = createTransactionEditHarness({ fetchResponse: respondWith(response) });
    editing.render().openEdit(original);
    await editing.render().saveEdit(edit());
    assert.deepEqual(editing.messages.filter(Boolean), [message]);
    assert.equal(editing.render().editingTransaction, original, "the sheet stays open");
    assert.equal(editing.cache.applied.length + editing.cache.invalidated, 0);
  }
  let editing = createTransactionEditHarness({ fetchResponse: respondWith(htmlResponse(200)) });
  editing.render().openEdit(original);
  await editing.render().saveEdit(edit());
  assert.equal(editing.requests[0].method, "PATCH");
  assert.equal(editing.requests[0].url, `/api/transactions/${CLIENT_TX_ID}`);
  assert.equal(editing.requests[0].body.memo, "점심");
  assert.deepEqual(editing.messages.filter(Boolean), ["saved"]);
  assert.equal(editing.cache.applied[0].id, CLIENT_TX_ID);
  assert.equal(editing.render().editingTransaction, null);
  editing = createTransactionEditHarness({ fetchResponse: respondWith(jsonResponse(200, { transaction: { id: CLIENT_TX_ID } })) });
  editing.render().openEdit(original);
  await editing.render().saveEdit(edit("2026-12-01"));
  assert.deepEqual([editing.cache.applied.length, editing.cache.invalidated], [0, 1], "a month change clears the cache");

  // 삭제: 성공은 캐시 비우기, 실패는 서버 문구 또는 한국어 문구.
  for (const [response, expected, invalidated] of [
    [jsonResponse(200, { ok: true }), "deleted", 1],
    [jsonResponse(404, { error: "거래를 찾을 수 없습니다." }), "거래를 찾을 수 없습니다.", 0],
    [NETWORK_FAILURE, "삭제에 실패했습니다.", 0],
    [htmlResponse(500), "삭제에 실패했습니다.", 0],
  ]) {
    editing = createTransactionEditHarness({ fetchResponse: respondWith(response) });
    editing.render().openEdit(original);
    await editing.render().deleteEdit();
    assert.equal(editing.requests[0].method, "DELETE");
    assert.deepEqual(editing.messages.filter(Boolean), [expected]);
    assert.equal(editing.cache.invalidated, invalidated);
  }

  // 세 화면에는 API 호출·응답 해석·캐시 반영 복사본이 없다.
  for (const file of ["components/forms/use-spending-form.ts", "components/calendar/use-bank-notification-quick-register.ts", "components/transactions/use-transaction-edit.ts"]) {
    const source = fs.readFileSync(path.join(rootDir, file), "utf8");
    assert.doesNotMatch(source, /\bfetch\(|transaction-cache|BANK_NOTIFICATION_NOT_PENDING|response\.json/, file);
  }
});
