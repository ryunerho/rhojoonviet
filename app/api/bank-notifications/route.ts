import { internalServerError, jsonOk } from "@/lib/api/errors";
import {
  mapBankNotificationRow,
  type BankNotificationRow,
  type PendingBankNotificationsResponse,
} from "@/lib/bank-notification/pending";
import { getSupabaseAdminClient } from "@/lib/supabase/server";

// 달력 탭 "분류 대기" 목록 (Task 49). 세션이 있어야 한다(proxy.ts).
// 대기 알림은 사용자가 처리하면 사라지므로 많지 않다. 그래도 한 번에 읽는 양을 제한한다.
const PENDING_LIMIT = 200;

export async function GET() {
  const supabase = getSupabaseAdminClient();

  if (!supabase) {
    return jsonOk<PendingBankNotificationsResponse>(
      { notifications: [], supabaseConfigured: false },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  const { data, error } = await supabase
    .from("bank_notifications")
    .select("id, kind, amount_vnd, spent_date, memo, category, received_at, raw_text")
    .is("user_id", null)
    .eq("status", "pending")
    .order("received_at", { ascending: true })
    .order("id", { ascending: true })
    .limit(PENDING_LIMIT);

  if (error) {
    return internalServerError("분류 대기 알림을 불러오지 못했습니다.", error);
  }

  return jsonOk<PendingBankNotificationsResponse>(
    {
      notifications: ((data ?? []) as BankNotificationRow[]).map(mapBankNotificationRow),
      supabaseConfigured: true,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
