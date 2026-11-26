"use client";

import { useId, useState, type FormEvent, type Ref } from "react";

import { useAccountBalance, type AccountBalanceAction } from "@/components/forms/use-account-balance";
import { ActionButton } from "@/components/ui/action-button";
import { useModalDialogFocus } from "@/components/ui/use-modal-dialog-focus";
import { parseAccountBalanceAmount, resolveBalanceEdit } from "@/lib/account-balance/amount";
import { formatIntegerAmount } from "@/lib/fx/money";
import { preserveFormattedNumberCaret } from "@/lib/input/caret";

/** 계산 탭 맨 위 계좌 잔고 (Task 106). 달력에 입력한 지출('기타' 제외)만큼 서버가 차감해 보여 준다. */
export function AccountBalanceCard() {
  const { state, submit } = useAccountBalance();
  const [dialog, setDialog] = useState<"edit" | "deposit" | null>(null);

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
          configured={configured}
          initialValue={dialog === "edit" && configured ? state.balanceVnd ?? "" : ""}
          onClose={() => setDialog(null)}
          onSubmit={submit}
        />
      )}
    </section>
  );
}

type AccountBalanceDialogProps = {
  action: "edit" | "deposit";
  configured: boolean;
  initialValue: string;
  onClose: () => void;
  onSubmit: (action: AccountBalanceAction, amountVnd: string) => Promise<string | null>;
};

function AccountBalanceDialog({ action, configured, initialValue, onClose, onSubmit }: AccountBalanceDialogProps) {
  const titleId = useId();
  // 음수 잔고는 수정 입력값으로 쓰지 않는다(0 이상만 저장).
  const [initialBalance] = useState(() => (initialValue.startsWith("-") ? "" : formatIntegerAmount(initialValue)));
  const [value, setValue] = useState(initialBalance);
  const [plus, setPlus] = useState("");
  const [minus, setMinus] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { dialogRef, initialFocusRef } = useModalDialogFocus<HTMLInputElement>({ onClose, closeDisabled: saving });
  const title = action === "edit" ? "잔고 수정" : "입금";
  // 금액수정: 잔고 / + / − 중 입력한 한 칸으로 저장한다(Task 107).
  const edit = resolveBalanceEdit({ balance: value, initialBalance, plus, minus, configured });

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    const submitAction: AccountBalanceAction = action === "deposit"
      ? "deposit"
      : edit.mode === "add" ? "deposit" : edit.mode === "subtract" ? "withdraw" : "edit";
    const raw = action === "deposit" ? value : edit.mode === "add" ? plus : edit.mode === "subtract" ? minus : value;
    const amount = parseAccountBalanceAmount(raw, submitAction === "edit" ? "balance" : "deposit");
    if (amount === null) {
      setError(submitAction === "edit" ? "0 이상의 금액을 입력해 주세요." : "1 VND 이상 입력해 주세요.");
      return;
    }
    setSaving(true);
    setError(null);
    const message = await onSubmit(submitAction, amount);
    setSaving(false);
    if (message) setError(message);
    else onClose();
  }

  function change(setter: (next: string) => void) {
    return (next: string) => {
      setter(next);
      setError(null);
    };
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
          <BalanceAmountField
            label={action === "edit" ? "현재 계좌 잔고 (VND)" : "입금액 (VND)"}
            value={value}
            disabled={saving || (action === "edit" && edit.balanceDisabled)}
            inputRef={initialFocusRef}
            onChange={change(setValue)}
          />
          {action === "edit" && (
            <div className="space-y-3">
              <BalanceAmountField
                label="+ 더할 금액 (VND)"
                value={plus}
                disabled={saving || edit.plusDisabled}
                onChange={change(setPlus)}
              />
              <BalanceAmountField
                label="− 뺄 금액 (VND)"
                value={minus}
                disabled={saving || edit.minusDisabled}
                onChange={change(setMinus)}
              />
            </div>
          )}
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

type BalanceAmountFieldProps = {
  label: string;
  value: string;
  disabled: boolean;
  inputRef?: Ref<HTMLInputElement>;
  onChange: (next: string) => void;
};

function BalanceAmountField({ label, value, disabled, inputRef, onChange }: BalanceAmountFieldProps) {
  const inputId = useId();
  return (
    <div className="min-w-0 space-y-1">
      <label htmlFor={inputId} className="block text-xs text-slate-500">{label}</label>
      <div
        className={`flex items-center gap-2 rounded-md border px-3 focus-within:border-[var(--accent)] ${
          disabled ? "border-slate-200 bg-slate-100" : "border-slate-300"
        }`}
      >
        <input
          ref={inputRef}
          id={inputId}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          value={value}
          disabled={disabled}
          onChange={(event) => {
            preserveFormattedNumberCaret(event.currentTarget);
            onChange(formatIntegerAmount(event.currentTarget.value));
          }}
          className="h-12 min-w-0 flex-1 bg-transparent text-right text-lg tabular-nums outline-none disabled:text-slate-400"
        />
        <span className="shrink-0 text-sm text-slate-500">VND</span>
      </div>
    </div>
  );
}
