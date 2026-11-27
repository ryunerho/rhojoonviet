import {
  badRequest,
  internalServerError,
  invalidIdResponse,
  invalidRequestFormat,
  jsonError,
  jsonOk,
  serviceUnavailable,
} from "@/lib/api/errors";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import {
  BANK_NOTIFICATION_NOT_PENDING,
  BANK_NOTIFICATION_NOT_PENDING_MESSAGE,
} from "@/lib/bank-notification/pending";
import { readJsonObject } from "@/lib/validation/input";

// 분류 대기 알림 "무시" (Task 49). 대기 상태일 때만 dismissed로 바꾼다.
// 등록(registered)은 거래 저장 트리거만 한다. 이 경로로는 바꾸지 않는다.

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function PATCH(request: Request, context: RouteContext) {
  const { id } = await context.params;

  const invalidId = invalidIdResponse(id, "알림 식별자를 확인해 주세요.");

  if (invalidId) return invalidId;

  const body = await readJsonObject<{ status?: unknown }>(request);

  if (!body) {
    return invalidRequestFormat();
  }

  if (body.status !== "dismissed") {
    return badRequest("알림 상태를 확인해 주세요.");
  }

  const supabase = getSupabaseAdminClient();

  if (!supabase) return serviceUnavailable();

  const { data, error } = await supabase
    .from("bank_notifications")
    .update({ status: "dismissed" })
    .eq("id", id)
    .is("user_id", null)
    .eq("status", "pending")
    .select("id");

  if (error) {
    return internalServerError("알림을 처리하지 못했습니다.", error);
  }

  if (!data || data.length === 0) {
    return jsonError(BANK_NOTIFICATION_NOT_PENDING_MESSAGE, 409, { code: BANK_NOTIFICATION_NOT_PENDING });
  }

  return jsonOk({ id, status: "dismissed" });
}
