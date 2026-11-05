import { NextResponse } from "next/server";

import { passwordsMatch } from "@/lib/auth/password";
import { MEMO_RULES_MAX_COUNT, findMemoRule, type BankMemoRuleRow } from "@/lib/bank-notification/memo-rules";
import { normalizeBankNotificationText, parseBankNotification, toVietnamDate } from "@/lib/bank-notification/parse";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { readJsonObject } from "@/lib/validation/input";

// iOS 단축어가 SOL VN 알림 본문을 보내는 접수 경로 (Task 48).
// 세션 대신 전용 Bearer 토큰으로 인증한다(proxy.ts의 토큰 예외 경로).
// 거래는 만들지 않고 "분류 대기"에만 넣는다. 확정은 사용자가 앱에서 한다.

const BANK_NOTIFICATION_TOKEN_MIN_LENGTH = 32;
const RAW_TEXT_MAX_LENGTH = 1000;
const UNIQUE_VIOLATION = "23505";

type IntakeRequest = {
  text: unknown;
  receivedAt: unknown;
};

function respond(body: Record<string, unknown>, status: number) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

function readBearerToken(request: Request) {
  const match = request.headers.get("authorization")?.match(/^Bearer ([^\s]+)$/);

  return match ? match[1] : null;
}

export async function POST(request: Request) {
  const expectedToken = process.env.BANK_NOTIFICATION_TOKEN ?? "";

  // 토큰이 없거나 짧으면 모든 요청을 거부한다(fail-closed).
  if (expectedToken.length < BANK_NOTIFICATION_TOKEN_MIN_LENGTH) {
    return respond({ error: "알림 접수가 설정되지 않았습니다." }, 503);
  }

  const token = readBearerToken(request);

  if (!token || !passwordsMatch(token, expectedToken)) {
    return respond({ error: "접수 토큰을 확인해 주세요." }, 401);
  }

  const body = await readJsonObject<IntakeRequest>(request);

  if (!body) {
    return respond({ error: "요청 형식을 확인해 주세요." }, 400);
  }

  if (typeof body.text === "string" && normalizeBankNotificationText(body.text).length > RAW_TEXT_MAX_LENGTH) {
    return respond({ error: "알림 본문이 너무 깁니다." }, 400);
  }

  const result = parseBankNotification(body.text, body.receivedAt);

  if (result.status === "invalid") {
    return respond(
      { error: result.reason === "text" ? "알림 본문을 확인해 주세요." : "수신 시각을 확인해 주세요." },
      400,
    );
  }

  if (result.status === "ignored") {
    return respond({ status: "ignored", kind: result.kind }, 200);
  }

  const supabase = getSupabaseAdminClient();

  if (!supabase) {
    return respond({ error: "Supabase 환경변수가 설정되지 않았습니다." }, 503);
  }

  // 카드는 가맹점, 계좌 출금은 금액 뒤 문구로 규칙을 찾는다 (Task 77).
  // 걸리는 규칙이 없거나 규칙을 못 읽으면 원래 메모(카드는 가맹점, 계좌 출금은 빈칸)·카테고리 없음으로 저장한다(사용자가 입력 시트에서 고칠 수 있다).
  let memo = result.status === "accepted" ? result.memo : "";
  let category: string | null = null;

  if (result.status === "accepted" && result.ruleText) {
    const { data: rules, error: rulesError } = await supabase
      .from("bank_memo_rules")
      .select("keyword, memo, category")
      .is("user_id", null)
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .limit(MEMO_RULES_MAX_COUNT);

    if (rulesError) {
      console.error("메모 바꾸기 규칙을 읽지 못해 원래 가맹점 문구로 저장합니다.", rulesError);
    } else {
      const match = findMemoRule(result.ruleText, (rules ?? []) as Pick<BankMemoRuleRow, "keyword" | "memo" | "category">[]);

      if (match) {
        memo = match.memo;
        category = match.category;
      }
    }
  }

  const row = result.status === "accepted"
    ? { kind: result.kind, amount_vnd: result.amountVnd, spent_date: result.spentOn, memo, category }
    : { kind: "unparsed", amount_vnd: null, spent_date: toVietnamDate(body.receivedAt), memo: "", category: null };

  const { error } = await supabase.from("bank_notifications").insert({
    user_id: null,
    raw_text: normalizeBankNotificationText(body.text as string),
    received_at: body.receivedAt,
    ...row,
  });

  if (error?.code === UNIQUE_VIOLATION) {
    return respond({ status: "duplicate" }, 200);
  }

  if (error) {
    console.error("은행 알림을 저장하지 못했습니다.", error);
    return respond({ error: "알림을 저장하지 못했습니다." }, 500);
  }

  return respond({ status: "pending", kind: row.kind }, 201);
}
