import { badRequest, internalServerError, jsonOk, notFound, serviceUnavailable } from "@/lib/api/errors";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/validation/input";

// 알림 메모 바꾸기 규칙 삭제 (Task 54). 이미 들어온 알림·거래의 메모는 바뀌지 않는다.

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function DELETE(_request: Request, context: RouteContext) {
  const { id } = await context.params;

  if (!isUuid(id)) {
    return badRequest("규칙 식별자를 확인해 주세요.");
  }

  const supabase = getSupabaseAdminClient();

  if (!supabase) {
    return serviceUnavailable();
  }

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
