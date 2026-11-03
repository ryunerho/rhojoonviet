import { badRequest, internalServerError, jsonCreated, jsonError, jsonOk, serviceUnavailable } from "@/lib/api/errors";
import {
  MEMO_RULES_MAX_COUNT,
  mapBankMemoRuleRow,
  validateMemoRuleInput,
  type BankMemoRuleRow,
  type BankMemoRulesResponse,
} from "@/lib/bank-notification/memo-rules";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { readJsonObject } from "@/lib/validation/input";

// 알림 메모 바꾸기 규칙 목록·추가 (Task 54). 세션이 있어야 한다(proxy.ts).
const UNIQUE_VIOLATION = "23505";

export async function GET() {
  const supabase = getSupabaseAdminClient();

  if (!supabase) {
    return jsonOk<BankMemoRulesResponse>({ rules: [], supabaseConfigured: false }, { headers: { "Cache-Control": "no-store" } });
  }

  const { data, error } = await supabase
    .from("bank_memo_rules")
    .select("id, keyword, memo, category")
    .is("user_id", null)
    .order("created_at", { ascending: true })
    .order("id", { ascending: true })
    .limit(MEMO_RULES_MAX_COUNT);

  if (error) {
    return internalServerError("메모 바꾸기 규칙을 불러오지 못했습니다.", error);
  }

  return jsonOk<BankMemoRulesResponse>(
    { rules: ((data ?? []) as BankMemoRuleRow[]).map(mapBankMemoRuleRow), supabaseConfigured: true },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: Request) {
  const body = await readJsonObject<{ keyword: unknown; memo: unknown; category?: unknown }>(request);

  if (!body) {
    return badRequest("요청 형식을 확인해 주세요.");
  }

  const input = validateMemoRuleInput(body.keyword, body.memo, body.category);

  if (!input.ok) {
    return badRequest(input.error);
  }

  const supabase = getSupabaseAdminClient();

  if (!supabase) {
    return serviceUnavailable();
  }

  const { count, error: countError } = await supabase
    .from("bank_memo_rules")
    .select("id", { count: "exact", head: true })
    .is("user_id", null);

  if (countError) {
    return internalServerError("메모 바꾸기 규칙을 저장하지 못했습니다.", countError);
  }

  if ((count ?? 0) >= MEMO_RULES_MAX_COUNT) {
    return badRequest(`규칙은 ${MEMO_RULES_MAX_COUNT}개까지 만들 수 있습니다.`);
  }

  const { data, error } = await supabase
    .from("bank_memo_rules")
    .insert({ user_id: null, keyword: input.keyword, memo: input.memo, category: input.category })
    .select("id, keyword, memo, category")
    .single();

  if (error?.code === UNIQUE_VIOLATION) {
    return jsonError("같은 포함 문구의 규칙이 이미 있습니다.", 409);
  }

  if (error || !data) {
    return internalServerError("메모 바꾸기 규칙을 저장하지 못했습니다.", error);
  }

  return jsonCreated({ rule: mapBankMemoRuleRow(data as BankMemoRuleRow) });
}
