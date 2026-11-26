"use client";

import { useId, useState, type FormEvent } from "react";

import { useAccountBalance, type AccountBalanceAction } from "@/components/forms/use-account-balance";
import { ActionButton } from "@/components/ui/action-button";
import { useModalDialogFocus } from "@/components/ui/use-modal-dialog-focus";
import { parseAccountBalanceAmount } from "@/lib/account-balance/amount";
import { formatIntegerAmount } from "@/lib/fx/money";
import { preserveFormattedNumberCaret } from "@/lib/input/caret";

/** 계산 탭 맨 위 계좌 잔고 (Task 106). 달력에 입력한 지출('기타' 제외)만큼 서버가 차감해 보여 준다. */
export function AccountBalanceCard() {
  const { state, submit } = useAccountBalance();
  const [dialog, setDialog] = useState<AccountBalanceAction | null>(null);

  const balanceText = state.status === "loading"
    ? "불러오는 중"
    : state.status === "error"
      ? "불러오기 실패"
      : state.configured ? state.formatted ?? "" : "미설정";
  const ready = state.status === "ready";
  const configured = ready && state.configured;

  return (
    <section aria-label="계좌 잔고" className="space-y-3 rounded-md border border-slate-200 bg-white p-3">
      <p className="flex min-w-0 flex-wrap items-baseline gap-x-2 text-sm font-semibold text-slate-900">
        <span className="shrink-0">계좌 잔고:</span>
        <span
          className={`min-w-0 break-all text-lg tabular-nums ${state.status === "error" ? "text-red-700" : "text-slate-950"}`}
          aria-live="polite"
        >
          {balanceText}
        </span>
      </p>
      <div className="grid grid-cols-2 gap-2">
        <ActionButton size="md" variant="outline" disabled={!ready} onClick={() => setDialog("edit")}>
          금액수정
        </ActionButton>
        <ActionButton size="md" disabled={!configured} onClick={() => setDialog("deposit")}>
          입금
        </ActionButton>
      </div>
      {dialog && (
        <AccountBalanceDialog
          action={dialog}
          initialValue={dialog === "edit" && configured ? state.balanceVnd ?? "" : ""}
          onClose={() => setDialog(null)}
          onSubmit={(amount) => submit(dialog, amount)}
        />
      )}
    </section>
  );
}

type AccountBalanceDialogProps = {
  action: AccountBalanceAction;
  initialValue: string;
  onClose: () => void;
  onSubmit: (amountVnd: string) => Promise<string | null>;
};

function AccountBalanceDialog({ action, initialValue, onClose, onSubmit }: AccountBalanceDialogProps) {
  const titleId = useId();
  const inputId = useId();
  // 음수 잔고는 수정 입력값으로 쓰지 않는다(0 이상만 저장).
  const [value, setValue] = useState(() => (initialValue.startsWith("-") ? "" : formatIntegerAmount(initialValue)));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { dialogRef, initialFocusRef } = useModalDialogFocus<HTMLInputElement>({ onClose, closeDisabled: saving });
  const title = action === "edit" ? "잔고 수정" : "입금";
  const amount = parseAccountBalanceAmount(value, action === "edit" ? "balance" : "deposit");

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    if (amount === null) {
      setError(action === "edit" ? "0 이상의 금액을 입력해 주세요." : "1동 이상 입력해 주세요.");
      return;
    }
    setSaving(true);
    setError(null);
    const message = await onSubmit(amount);
    setSaving(false);
    if (message) setError(message);
    else onClose();
  }

  return (
    <div data-app-overlay className="absolute inset-0 z-50 grid place-items-center bg-slate-950/35 px-6">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="max-h-[90%] w-full overflow-y-auto rounded-3xl bg-white p-5 shadow-2xl"
      >
        <h2 id={titleId} className="text-center text-lg font-semibold text-slate-950">{title}</h2>
        <form onSubmit={(event) => void handleSubmit(event)} className="mt-4 space-y-3">
          <label htmlFor={inputId} className="block text-xs text-slate-500">
            {action === "edit" ? "현재 계좌 잔고 (동)" : "입금액 (동)"}
          </label>
          <div className="flex items-center gap-2 rounded-md border border-slate-300 px-3 focus-within:border-[var(--accent)]">
            <input
              ref={initialFocusRef}
              id={inputId}
              type="text"
              inputMode="numeric"
              autoComplete="off"
              value={value}
              disabled={saving}
              onChange={(event) => {
                preserveFormattedNumberCaret(event.currentTarget);
                setValue(formatIntegerAmount(event.currentTarget.value));
                setError(null);
              }}
              className="h-12 min-w-0 flex-1 bg-transparent text-right text-lg tabular-nums outline-none"
            />
            <span className="shrink-0 text-sm text-slate-500">동</span>
          </div>
          <p role="alert" className={error ? "text-sm text-red-700" : "sr-only"}>{error ?? ""}</p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="h-11 rounded-md bg-slate-100 px-3 text-sm font-semibold text-slate-700 disabled:text-slate-400"
            >
              취소
            </button>
            <ActionButton type="submit" size="md" disabled={saving}>
              {saving ? "저장 중" : "저장"}
            </ActionButton>
          </div>
        </form>
      </div>
    </div>
  );
}
