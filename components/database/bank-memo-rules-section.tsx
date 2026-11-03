"use client";

import { Pencil, Plus, Trash2 } from "lucide-react";
import { useEffect, useId, useState } from "react";

import { TransactionSaveCompletePopup } from "@/components/transactions/transaction-save-complete-popup";
import { ActionButton } from "@/components/ui/action-button";
import { CategoryChips } from "@/components/ui/category-chips";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { StatusMessage, type StatusMessageTone } from "@/components/ui/status-message";
import {
  MEMO_RULE_KEYWORD_MAX_LENGTH,
  type BankMemoRule,
  type BankMemoRulesResponse,
} from "@/lib/bank-notification/memo-rules";
import { MEMO_MAX_LENGTH, type SpendingCategory } from "@/types/transactions";

// 설정 탭 "알림 메모 바꾸기" (Task 54). 목록은 캐시하지 않고 화면을 열 때마다 읽는다.
// 규칙마다 카테고리를 고른다(Task 56). 기본 선택은 입력 시트 기본값과 같은 식비.
// 휴지통 옆 수정 버튼을 누르면 그 줄에서 바로 고친다(Task 57). 한 번에 한 규칙만 고친다.
// 삭제는 확인 대화상자를 거치고, 추가·수정 저장이 끝나면 "저장 완료" 팝업을 띄운다(Task 58). 화면 제목은 "customize".

type Status = { tone: StatusMessageTone; message: string } | null;
type RuleEdit = { id: string; keyword: string; memo: string; category: SpendingCategory };

const TEXT_INPUT_CLASS = "h-11 w-full min-w-0 rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-950 outline-none transition focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)]";

async function readError(response: Response, fallback: string) {
  const payload = (await response.json().catch(() => null)) as { error?: unknown } | null;

  return typeof payload?.error === "string" ? payload.error : fallback;
}

export function BankMemoRulesSection() {
  const fieldId = useId();
  const [rules, setRules] = useState<BankMemoRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [keyword, setKeyword] = useState("");
  const [memo, setMemo] = useState("");
  const [category, setCategory] = useState<SpendingCategory>("식비");
  const [adding, setAdding] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [edit, setEdit] = useState<RuleEdit | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState<BankMemoRule | null>(null);
  const [showSavedPopup, setShowSavedPopup] = useState(false);
  const rowBusy = deletingId !== null || savingEdit;
  const [status, setStatus] = useState<Status>(null);

  useEffect(() => {
    let active = true;

    fetch("/api/bank-memo-rules", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error(await readError(response, "메모 바꾸기 규칙을 불러오지 못했습니다."));
        return (await response.json()) as BankMemoRulesResponse;
      })
      .then((payload) => {
        if (active) setRules(payload.rules);
      })
      .catch((error: unknown) => {
        if (!active) return;
        const message = error instanceof Error && error.message ? error.message : "메모 바꾸기 규칙을 불러오지 못했습니다.";
        setStatus({ tone: "error", message: message === "Failed to fetch" ? "메모 바꾸기 규칙을 불러오지 못했습니다." : message });
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  async function handleAdd(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!keyword.trim() || !memo.trim()) {
      setStatus({ tone: "error", message: "포함 문구와 바꿀 메모를 모두 입력해 주세요." });
      return;
    }

    setAdding(true);
    setStatus(null);

    try {
      const response = await fetch("/api/bank-memo-rules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ keyword, memo, category }),
      });

      if (!response.ok) {
        setStatus({ tone: "error", message: await readError(response, "규칙을 저장하지 못했습니다.") });
        return;
      }

      const payload = (await response.json()) as { rule: BankMemoRule };
      setRules((current) => [...current, payload.rule]);
      setKeyword("");
      setMemo("");
      setCategory("식비");
      setShowSavedPopup(true);
    } catch {
      setStatus({ tone: "error", message: "규칙을 저장하지 못했습니다. 연결을 확인해 주세요." });
    } finally {
      setAdding(false);
    }
  }

  function startEdit(rule: BankMemoRule) {
    // 카테고리가 없는 기존 규칙은 입력 시트 기본값인 식비로 보여준다(저장하면 식비로 정해진다).
    setEdit({ id: rule.id, keyword: rule.keyword, memo: rule.memo, category: rule.category ?? "식비" });
    setStatus(null);
  }

  async function handleEditSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!edit || savingEdit) return;

    if (!edit.keyword.trim() || !edit.memo.trim()) {
      setStatus({ tone: "error", message: "포함 문구와 바꿀 메모를 모두 입력해 주세요." });
      return;
    }

    setSavingEdit(true);
    setStatus(null);

    try {
      const response = await fetch(`/api/bank-memo-rules/${edit.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ keyword: edit.keyword, memo: edit.memo, category: edit.category }),
      });

      if (response.status === 404) {
        setRules((current) => current.filter((item) => item.id !== edit.id));
        setEdit(null);
        setStatus({ tone: "error", message: await readError(response, "이미 지웠거나 없는 규칙입니다.") });
        return;
      }

      if (!response.ok) {
        setStatus({ tone: "error", message: await readError(response, "규칙을 수정하지 못했습니다.") });
        return;
      }

      const payload = (await response.json()) as { rule: BankMemoRule };
      setRules((current) => current.map((item) => (item.id === payload.rule.id ? payload.rule : item)));
      setEdit(null);
      setShowSavedPopup(true);
    } catch {
      setStatus({ tone: "error", message: "규칙을 수정하지 못했습니다. 연결을 확인해 주세요." });
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDelete(rule: BankMemoRule) {
    setDeletingId(rule.id);
    setStatus(null);

    try {
      const response = await fetch(`/api/bank-memo-rules/${rule.id}`, { method: "DELETE" });

      if (!response.ok && response.status !== 404) {
        setStatus({ tone: "error", message: await readError(response, "규칙을 지우지 못했습니다.") });
        return;
      }

      setRules((current) => current.filter((item) => item.id !== rule.id));
      setStatus({ tone: "success", message: "규칙을 지웠습니다." });
    } catch {
      setStatus({ tone: "error", message: "규칙을 지우지 못했습니다. 연결을 확인해 주세요." });
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <section
      className="space-y-3 border-t border-slate-100 pt-4"
      data-pull-refresh-draft={Boolean(keyword || memo || edit || confirmingDelete)}
      data-pull-refresh-busy={adding || rowBusy}
    >
      <p className="font-semibold text-slate-950">customize</p>

      <form className="space-y-2" onSubmit={handleAdd}>
        <div className="grid grid-cols-2 gap-2">
          <label className="block min-w-0">
            <span className="mb-1 block text-xs font-semibold text-slate-500">포함 문구</span>
            <input
              id={`${fieldId}-keyword`}
              value={keyword}
              maxLength={MEMO_RULE_KEYWORD_MAX_LENGTH}
              onChange={(event) => setKeyword(event.target.value)}
              autoCapitalize="none"
              autoCorrect="off"
              className={TEXT_INPUT_CLASS}
            />
          </label>
          <label className="block min-w-0">
            <span className="mb-1 block text-xs font-semibold text-slate-500">바꿀 메모</span>
            <input
              id={`${fieldId}-memo`}
              value={memo}
              maxLength={MEMO_MAX_LENGTH}
              onChange={(event) => setMemo(event.target.value)}
              className={TEXT_INPUT_CLASS}
            />
          </label>
        </div>
        <CategoryChips value={category} disabled={adding || loading} onChange={setCategory} />
        <ActionButton type="submit" size="md" variant="dark" disabled={adding || loading}>
          <Plus className="h-4 w-4" />
          {adding ? "추가 중" : "규칙 추가"}
        </ActionButton>
      </form>

      {status && (
        <StatusMessage role={status.tone === "error" ? "alert" : "status"} tone={status.tone} size="xs" showIcon>
          {status.message}
        </StatusMessage>
      )}

      {loading ? (
        <p role="status" className="rounded-md bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-500">규칙을 불러오고 있습니다.</p>
      ) : rules.length === 0 ? (
        <p className="rounded-md bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-500">등록된 규칙이 없습니다.</p>
      ) : (
        <ul className="space-y-2" aria-label="메모 바꾸기 규칙">
          {rules.map((rule) => (edit?.id === rule.id ? (
            <li key={rule.id} className="rounded-md border border-[var(--accent)] bg-white px-3 py-3">
              <form className="space-y-2" onSubmit={handleEditSave} aria-label={`${rule.keyword} 규칙 수정`}>
                <div className="grid grid-cols-2 gap-2">
                  <label className="block min-w-0">
                    <span className="mb-1 block text-xs font-semibold text-slate-500">포함 문구</span>
                    <input
                      value={edit.keyword}
                      maxLength={MEMO_RULE_KEYWORD_MAX_LENGTH}
                      onChange={(event) => setEdit({ ...edit, keyword: event.target.value })}
                      disabled={savingEdit}
                      autoCapitalize="none"
                      autoCorrect="off"
                      className={TEXT_INPUT_CLASS}
                    />
                  </label>
                  <label className="block min-w-0">
                    <span className="mb-1 block text-xs font-semibold text-slate-500">바꿀 메모</span>
                    <input
                      value={edit.memo}
                      maxLength={MEMO_MAX_LENGTH}
                      onChange={(event) => setEdit({ ...edit, memo: event.target.value })}
                      disabled={savingEdit}
                      className={TEXT_INPUT_CLASS}
                    />
                  </label>
                </div>
                <CategoryChips value={edit.category} disabled={savingEdit} onChange={(category) => setEdit({ ...edit, category })} />
                <div className="grid grid-cols-2 gap-2">
                  <ActionButton type="submit" size="md" variant="dark" disabled={savingEdit}>
                    {savingEdit ? "저장 중" : "수정 저장"}
                  </ActionButton>
                  <ActionButton type="button" size="md" variant="muted" disabled={savingEdit} onClick={() => setEdit(null)}>
                    취소
                  </ActionButton>
                </div>
              </form>
            </li>
          ) : (
            <li key={rule.id} className="flex items-center gap-2 rounded-md border border-slate-200 bg-white px-3 py-2">
              <p className="min-w-0 flex-1 break-words text-sm text-slate-700">
                <span className="font-medium">{rule.keyword}</span>
                <span className="mx-1.5 text-slate-400" aria-hidden="true">→</span>
                <span className="sr-only">메모로 바꿈:</span>
                <span className="font-semibold text-slate-950">{rule.memo}</span>
                {rule.category && (
                  <>
                    <span className="mx-1.5 text-slate-400" aria-hidden="true">·</span>
                    <span className="sr-only">카테고리:</span>
                    <span className="font-medium text-[var(--accent-strong)]">{rule.category}</span>
                  </>
                )}
              </p>
              <button
                type="button"
                onClick={() => startEdit(rule)}
                disabled={rowBusy}
                aria-label={`${rule.keyword} 규칙 수정`}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-slate-100 text-slate-600 disabled:text-slate-400"
              >
                <Pencil className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setConfirmingDelete(rule)}
                disabled={rowBusy}
                aria-label={`${rule.keyword} 규칙 삭제`}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-red-50 text-red-600 disabled:bg-slate-100 disabled:text-slate-400"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </li>
          )))}
        </ul>
      )}

      {confirmingDelete && (
        <ConfirmDialog
          title="이 규칙을 삭제할까요?"
          description="삭제해도 이미 들어온 알림과 저장된 거래는 바뀌지 않습니다."
          details={[
            ["포함 문구", confirmingDelete.keyword],
            ["바꿀 메모", confirmingDelete.memo],
            ...(confirmingDelete.category ? [["카테고리", confirmingDelete.category] as [string, string]] : []),
          ]}
          confirmLabel="삭제"
          onCancel={() => setConfirmingDelete(null)}
          onConfirm={() => {
            const rule = confirmingDelete;
            setConfirmingDelete(null);
            void handleDelete(rule);
          }}
        />
      )}

      {showSavedPopup && (
        <TransactionSaveCompletePopup
          title="저장 완료"
          description="규칙이 저장되었습니다. 다음에 들어오는 알림부터 적용됩니다."
          onClose={() => setShowSavedPopup(false)}
        />
      )}
    </section>
  );
}
