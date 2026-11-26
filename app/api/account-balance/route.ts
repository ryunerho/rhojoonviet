// 계좌 잔고 (Task 106). 잔고는 저장하지 않고 get_account_balance()가 매번 계산한다.
// GET: 현재 잔고 / PUT: 금액수정(기준 잔고·기준 시각 다시 정함) / POST: 입금 1건 추가
import { formatAccountBalance, parseAccountBalanceAmount, toAccountBalanceString } from "@/lib/account-balance/amount";
import { badRequest, internalServerError, jsonOk, serviceUnavailable } from "@/lib/api/errors";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { readJsonObject } from "@/lib/validation/input";

export const dynamic = "force-dynamic";

type SupabaseAdmin = NonNullable<ReturnType<typeof getSupabaseAdminClient>>;

type BalanceResult =
  | { ok: true; body: { configured: boolean; balanceVnd: string | null; formatted: string | null } }
  | { ok: false; error: unknown };

async function readBalance(supabase: SupabaseAdmin): Promise<BalanceResult> {
  const { data, error } = await supabase.rpc("get_account_balance");
  if (error) return { ok: false, error };
  const row = Array.isArray(data) ? data[0] as { balance_vnd?: unknown } | undefined : undefined;
  const balanceVnd = row ? toAccountBalanceString(row.balance_vnd) : null;
  if (row && balanceVnd === null) return { ok: false, error: new Error("Invalid balance value") };
  return {
    ok: true,
    body: { configured: balanceVnd !== null, balanceVnd, formatted: balanceVnd === null ? null : formatAccountBalance(balanceVnd) },
  };
}

function balanceResponse(result: BalanceResult) {
  if (!result.ok) return internalServerError("계좌 잔고를 불러오지 못했습니다.", result.error);
  return jsonOk(result.body, { headers: { "Cache-Control": "no-store" } });
}

export async function GET() {
  const supabase = getSupabaseAdminClient();
  if (!supabase) return serviceUnavailable();
  try {
    return balanceResponse(await readBalance(supabase));
  } catch (error) {
    return internalServerError("계좌 잔고를 불러오지 못했습니다.", error);
  }
}

export async function PUT(request: Request) {
  const body = await readJsonObject<{ amountVnd: unknown }>(request);
  if (!body) return badRequest("잔고 형식을 확인해 주세요.");
  const amountVnd = parseAccountBalanceAmount(body.amountVnd, "balance");
  if (amountVnd === null) return badRequest("잔고는 0 이상의 정수(동)로 입력해 주세요.");
  const supabase = getSupabaseAdminClient();
  if (!supabase) return serviceUnavailable();

  try {
    // base_set_at을 지금으로 다시 정한다 → 이 시각 뒤에 입력된 거래·입금만 반영된다.
    const { error } = await supabase.rpc("set_account_balance", { p_amount_vnd: amountVnd });
    if (error) return internalServerError("잔고를 저장하지 못했습니다.", error);
    return balanceResponse(await readBalance(supabase));
  } catch (error) {
    return internalServerError("잔고를 저장하지 못했습니다.", error);
  }
}

export async function POST(request: Request) {
  const body = await readJsonObject<{ amountVnd: unknown }>(request);
  if (!body) return badRequest("입금 형식을 확인해 주세요.");
  const amountVnd = parseAccountBalanceAmount(body.amountVnd, "deposit");
  if (amountVnd === null) return badRequest("입금액은 1 이상의 정수(동)로 입력해 주세요.");
  const supabase = getSupabaseAdminClient();
  if (!supabase) return serviceUnavailable();

  try {
    const current = await readBalance(supabase);
    if (!current.ok) return balanceResponse(current);
    if (!current.body.configured) return badRequest("먼저 [금액수정]으로 현재 잔고를 입력해 주세요.");
    const { error } = await supabase.from("account_deposits").insert({ amount_vnd: amountVnd });
    if (error) return internalServerError("입금을 저장하지 못했습니다.", error);
    return balanceResponse(await readBalance(supabase));
  } catch (error) {
    return internalServerError("입금을 저장하지 못했습니다.", error);
  }
}
