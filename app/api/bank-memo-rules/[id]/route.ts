import {
  badRequest,
  internalServerError,
  invalidIdResponse,
  invalidRequestFormat,
  jsonError,
  jsonOk,
  notFound,
  serviceUnavailable,
} from "@/lib/api/errors";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { mapBankMemoRuleRow, validateMemoRuleInput, type BankMemoRuleRow } from "@/lib/bank-notification/memo-rules";
import { readJsonObject } from "@/lib/validation/input";

// 알림 메모 바꾸기 규칙 수정(Task 57)·삭제(Task 54). 세션이 있어야 한다(proxy.ts).
// 규칙은 접수할 때만 적용하므로, 고치거나 지워도 이미 들어온 알림·거래는 바뀌지 않는다.
// 수정해도 만든 시각(created_at)은 그대로라 규칙 우선순위는 바뀌지 않는다.
const UNIQUE_VIOLATION = "23505";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function PATCH(request: Request, context: RouteContext) {
  const { id } = await context.params;

  const invalidId = invalidIdResponse(id, "규칙 식별자를 확인해 주세요.");

  if (invalidId) return invalidId;

  const body = await readJsonObject<{ keyword: unknown; memo: unknown; category?: unknown }>(request);

  if (!body) {
    return invalidRequestFormat();
  }

  const input = validateMemoRuleInput(body.keyword, body.memo, body.category);

  if (!input.ok) {
    return badRequest(input.error);
  }

  const supabase = getSupabaseAdminClient();

  if (!supabase) return serviceUnavailable();

  const { data, error } = await supabase
    .from("bank_memo_rules")
    .update({ keyword: input.keyword, memo: input.memo, category: input.category })
    .eq("id", id)
    .is("user_id", null)
    .select("id, keyword, memo, category");

  if (error?.code === UNIQUE_VIOLATION) {
    return jsonError("같은 포함 문구의 규칙이 이미 있습니다.", 409);
  }

  if (error) {
    return internalServerError("메모 바꾸기 규칙을 수정하지 못했습니다.", error);
  }

  if (!data || data.length === 0) {
    return notFound("이미 지웠거나 없는 규칙입니다.");
  }

  return jsonOk({ rule: mapBankMemoRuleRow((data as BankMemoRuleRow[])[0]) });
}

export async function DELETE(_request: Request, context: RouteContext) {
  const { id } = await context.params;

  const invalidId = invalidIdResponse(id, "규칙 식별자를 확인해 주세요.");

  if (invalidId) return invalidId;

  const supabase = getSupabaseAdminClient();

  if (!supabase) return serviceUnavailable();

  const { data, error } = await supabase
    .from("bank_memo_rules")
    .delete()
    .eq("id", id)
    .is("user_id", null)
    .select("id");

  if (error) {
    return internalServerError("메모 바꾸기 규칙을 지우지 못했습니다.", error);
  }

  if (!data || data.length === 0) {
    return notFound("이미 지웠거나 없는 규칙입니다.");
  }

  return jsonOk({ id });
}
