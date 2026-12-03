"use client";

import { useId, useState, type FormEvent, type Ref } from "react";

import { useAccountBalance, type AccountBalanceAction } from "@/components/forms/use-account-balance";
import { ActionButton } from "@/components/ui/action-button";
import { ModalCard } from "@/components/ui/modal-card";
import { useModalDialogFocus } from "@/components/ui/use-modal-dialog-focus";
import { parseAccountBalanceAmount, resolveBalanceEdit } from "@/lib/account-balance/amount";
import { formatIntegerAmount } from "@/lib/fx/money";
import { preserveFormattedNumberCaret } from "@/lib/input/caret";

/**
 * 계산 탭 맨 위 계좌 잔고 (Task 106). 달력에 입력한 지출('기타' 제외)만큼 서버가 차감해 보여 준다.
 * [수정] 한 버튼으로 잔고 / 더할 금액 / 뺄 금액을 고친다(Task 108: 따로 있던 [입금]은 '더할 금액'과 겹쳐 없앴다).
 */
export function AccountBalanceCard() {
  const { state, submit } = useAccountBalance();
  const [open, setOpen] = useState(false);

  const balanceText = state.status === "loading"
    ? "불러오는 중"
    : state.status === "error"
      ? "불러오기 실패"
      : state.configured ? state.formatted ?? "" : "미설정";
  const ready = state.status === "ready";
  const configured = ready && state.configured;

  return (
    <section aria-label="계좌 잔고" className="flex items-center gap-3 rounded-md border border-[var(--border)] bg-[var(--surface)] p-3">
      <p className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 text-sm font-semibold text-[var(--foreground)]">
        <span className="shrink-0">계좌 잔고:</span>
        <span
          className={`min-w-0 break-all text-lg tabular-nums ${state.status === "error" ? "text-[var(--danger-fg)]" : "text-[var(--foreground)]"}`}
          aria-live="polite"
        >
          {balanceText}
        </span>
      </p>
      <ActionButton
        size="md"
        variant="outline"
        disabled={!ready}
        fullWidth={false}
        onClick={() => setOpen(true)}
        className="shrink-0 px-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
      >
        수정
      </ActionButton>
      {open && (
        <AccountBalanceDialog
          configured={configured}
          initialValue={configured ? state.balanceVnd ?? "" : ""}
          onClose={() => setOpen(false)}
          onSubmit={submit}
        />
      )}
    </section>
  );
}

type AccountBalanceDialogProps = {
  configured: boolean;
  initialValue: string;
  onClose: () => void;
  onSubmit: (action: AccountBalanceAction, amountVnd: string) => Promise<string | null>;
};

function AccountBalanceDialog({ configured, initialValue, onClose, onSubmit }: AccountBalanceDialogProps) {
  const titleId = useId();
  // 음수 잔고는 수정 입력값으로 쓰지 않는다(0 이상만 저장).
  const [initialBalance] = useState(() => (initialValue.startsWith("-") ? "" : formatIntegerAmount(initialValue)));
  const [value, setValue] = useState(initialBalance);
  const [plus, setPlus] = useState("");
  const [minus, setMinus] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { dialogRef, initialFocusRef } = useModalDialogFocus<HTMLInputElement>({ onClose, closeDisabled: saving });
  // 잔고 / 더할 금액 / 뺄 금액 중 입력한 한 칸으로 저장한다(Task 107).
  const edit = resolveBalanceEdit({ balance: value, initialBalance, plus, minus, configured });

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    const submitAction: AccountBalanceAction = edit.mode === "add" ? "deposit" : edit.mode === "subtract" ? "withdraw" : "edit";
    const raw = edit.mode === "add" ? plus : edit.mode === "subtract" ? minus : value;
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
    <ModalCard dialogRef={dialogRef} role="dialog" labelledBy={titleId} ringClassName="ring-1 ring-[var(--border)]">
      <form onSubmit={(event) => void handleSubmit(event)} className="space-y-3">
        <BalanceAmountField
          label="계좌 잔고"
          labelId={titleId}
          labelClassName="block text-center text-lg font-semibold text-[var(--foreground)]"
          value={value}
          disabled={saving || edit.balanceDisabled}
          inputRef={initialFocusRef}
          onChange={change(setValue)}
        />
        <div className="grid grid-cols-2 gap-2">
          <BalanceAmountField
            label="더할 금액"
            compact
            value={plus}
            disabled={saving || edit.plusDisabled}
            onChange={change(setPlus)}
          />
          <BalanceAmountField
            label="뺄 금액"
            compact
            value={minus}
            disabled={saving || edit.minusDisabled}
            onChange={change(setMinus)}
          />
        </div>
        <p role="alert" className={error ? "text-sm text-[var(--danger-fg)]" : "sr-only"}>{error ?? ""}</p>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="h-11 rounded-md bg-[var(--surface-subtle)] px-3 text-sm font-semibold text-[var(--foreground)] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] disabled:text-[var(--text-muted)] disabled:opacity-70"
          >
            취소
          </button>
          <ActionButton
            type="submit"
            size="md"
            disabled={saving}
            className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
          >
            {saving ? "저장 중" : "저장"}
          </ActionButton>
        </div>
      </form>
    </ModalCard>
  );
}

type BalanceAmountFieldProps = {
  label: string;
  labelId?: string;
  labelClassName?: string;
  /** 두 칸을 나란히 둘 때: 좁은 폭에서도 큰 금액이 들어가게 글자·여백을 줄인다. */
  compact?: boolean;
  value: string;
  disabled: boolean;
  inputRef?: Ref<HTMLInputElement>;
  onChange: (next: string) => void;
};

function BalanceAmountField({ label, labelId, labelClassName, compact = false, value, disabled, inputRef, onChange }: BalanceAmountFieldProps) {
  const inputId = useId();
  return (
    <div className="min-w-0 space-y-1">
      <label id={labelId} htmlFor={inputId} className={labelClassName ?? "block text-xs font-medium text-[var(--text-secondary)]"}>{label}</label>
      <div
        className={`flex items-center rounded-md border transition focus-within:border-[var(--accent)] focus-within:ring-2 focus-within:ring-[var(--focus-ring)] ${
          compact ? "gap-1 px-2" : "gap-2 px-3"
        } ${disabled ? "border-[var(--border)] bg-[var(--surface-subtle)]" : "border-[var(--border-strong)] bg-[var(--surface)]"}`}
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
          className={`h-12 w-full min-w-0 flex-1 bg-transparent text-right tabular-nums text-[var(--foreground)] placeholder:text-[var(--text-muted)] outline-none disabled:text-[var(--text-muted)] ${
            compact ? "text-base" : "text-lg"
          }`}
        />
        <span className={`shrink-0 text-[var(--text-secondary)] ${compact ? "text-xs" : "text-sm"}`}>VND</span>
      </div>
    </div>
  );
}
