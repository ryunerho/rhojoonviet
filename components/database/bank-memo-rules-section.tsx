"use client";

import { AlertCircle, ChevronRight, ListChecks, LoaderCircle, Pencil, Plus, Trash2, X } from "lucide-react";
import { useEffect, useId, useRef, useState, type Dispatch, type SetStateAction } from "react";

import { TransactionSaveCompletePopup } from "@/components/transactions/transaction-save-complete-popup";
import { ActionButton } from "@/components/ui/action-button";
import { CategoryChips } from "@/components/ui/category-chips";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { StatusMessage, type StatusMessageTone } from "@/components/ui/status-message";
import { keepFocusedFieldVisible, useKeepFocusedFieldVisible } from "@/components/ui/use-keep-focused-field-visible";
import { useKeyboardViewport } from "@/components/ui/use-keyboard-viewport";
import { useModalDialogFocus } from "@/components/ui/use-modal-dialog-focus";
import {
  MEMO_RULE_KEYWORD_MAX_LENGTH,
  type BankMemoRule,
  type BankMemoRulesResponse,
} from "@/lib/bank-notification/memo-rules";
import { apiErrorMessage, jsonRequest, requestApi, type ApiPayload } from "@/lib/client/api-request";
import { MEMO_MAX_LENGTH, type SpendingCategory } from "@/types/transactions";

// 설정 탭 "알림 메모 바꾸기" (Task 54). 목록은 캐시하지 않고 화면을 열 때마다 읽는다.
// 규칙마다 카테고리를 고른다(Task 56). 기본 선택은 입력 시트 기본값과 같은 식비.
// 휴지통 옆 수정 버튼을 누르면 그 줄에서 바로 고친다(Task 57). 한 번에 한 규칙만 고친다.
// 삭제는 확인 대화상자를 거치고, 추가·수정 저장이 끝나면 "저장 완료" 팝업을 띄운다(Task 58). 화면 제목은 "Customize"(Task 63).
// 설정 탭에는 "Customize · [목록 아이콘 N개] ›" 한 줄만 두고, 누르면 아래에서 올라오는 시트에서 편집한다(Task 60, 63).
// 저장하지 않은 입력이 있으면 닫기 전에 버릴지 확인한다.

type Status = { tone: StatusMessageTone; message: string } | null;
type RuleEdit = { id: string; keyword: string; memo: string; category: SpendingCategory };

const TEXT_INPUT_CLASS = "h-11 w-full min-w-0 rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-950 outline-none transition focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)]";

const SAVED_BUT_LIST_STALE_MESSAGE = "저장했지만 목록을 새로 읽지 못했습니다. 화면을 닫았다가 다시 열어 주세요.";

/** 저장 응답 본문의 규칙. 2xx인데 본문을 못 읽었으면 null(저장은 된 것이다). */
function readSavedRule(payload: ApiPayload): BankMemoRule | null {
  const rule = payload.rule as Partial<BankMemoRule> | null | undefined;

  return rule && typeof rule === "object" && typeof rule.id === "string" && typeof rule.keyword === "string" && typeof rule.memo === "string"
    ? rule as BankMemoRule
    : null;
}

/** 저장은 됐는데 응답 본문을 못 읽었을 때 서버 목록을 다시 읽는다. 못 읽으면 null. */
async function reloadRules(): Promise<BankMemoRule[] | null> {
  const result = await requestApi("/api/bank-memo-rules", { cache: "no-store" });
  const payload = result.kind === "response" && result.ok ? result.payload as Partial<BankMemoRulesResponse> : null;

  return Array.isArray(payload?.rules) ? payload.rules : null;
}

export function BankMemoRulesSection() {
  const [rules, setRules] = useState<BankMemoRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let active = true;

    // 응답이 없거나 본문을 못 읽어도 브라우저 영어 오류 대신 화면 문구를 쓴다(Task 96).
    void requestApi("/api/bank-memo-rules", { cache: "no-store" }).then((result) => {
      if (!active) return;
      const fallback = "메모 바꾸기 규칙을 불러오지 못했습니다.";
      const payload = result.kind === "response" ? result.payload as Partial<BankMemoRulesResponse> : null;

      if (result.kind === "response" && result.ok && Array.isArray(payload?.rules)) {
        setRules(payload.rules);
      } else {
        setLoadError(result.kind === "response" && !result.ok ? apiErrorMessage(result.payload, fallback) : fallback);
      }
      setLoading(false);
    });

    return () => {
      active = false;
    };
  }, []);

  return (
    <section>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        className="flex min-h-11 w-full items-center justify-between gap-3 rounded-md text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-soft)]"
      >
        <span className="font-semibold text-slate-950">Customize</span>
        <span className="flex shrink-0 items-center gap-1.5">
          {loading ? (
            <span className="flex items-center gap-1 text-xs font-semibold text-slate-500">
              <LoaderCircle aria-hidden="true" className="h-3.5 w-3.5 animate-spin" />
              불러오는 중
            </span>
          ) : loadError ? (
            <span className="flex items-center gap-1 text-xs font-semibold text-red-600">
              <AlertCircle aria-hidden="true" className="h-3.5 w-3.5" />
              불러오지 못함
            </span>
          ) : (
            <span className="flex items-center gap-1 rounded-full bg-[var(--accent-soft)] px-2.5 py-1 text-sm font-semibold text-[var(--accent-strong)]">
              <ListChecks aria-hidden="true" className="h-4 w-4" />
              <span className="sr-only">규칙 </span>
              {rules.length}개
            </span>
          )}
          <ChevronRight aria-hidden="true" className="h-5 w-5 text-slate-400" />
        </span>
      </button>

      {open && (
        <BankMemoRulesSheet
          rules={rules}
          setRules={setRules}
          loading={loading}
          loadError={loadError}
          onClose={() => setOpen(false)}
        />
      )}
    </section>
  );
}

type BankMemoRulesSheetProps = {
  rules: BankMemoRule[];
  setRules: Dispatch<SetStateAction<BankMemoRule[]>>;
  loading: boolean;
  loadError: string | null;
  onClose: () => void;
};

function BankMemoRulesSheet({ rules, setRules, loading, loadError, onClose }: BankMemoRulesSheetProps) {
  const fieldId = useId();
  const scrollBodyRef = useRef<HTMLDivElement>(null);
  const [keyword, setKeyword] = useState("");
  const [memo, setMemo] = useState("");
  const [category, setCategory] = useState<SpendingCategory>("식비");
  const [adding, setAdding] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [edit, setEdit] = useState<RuleEdit | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState<BankMemoRule | null>(null);
  const [showSavedPopup, setShowSavedPopup] = useState(false);
  const [confirmingDiscard, setConfirmingDiscard] = useState(false);
  const rowBusy = deletingId !== null || savingEdit;
  const busy = adding || rowBusy;
  const [status, setStatus] = useState<Status>(null);
  const editingRule = edit ? rules.find((item) => item.id === edit.id) : undefined;
  const addDirty = Boolean(keyword.trim() || memo.trim());
  const editDirty = Boolean(edit && (
    !editingRule
    || edit.keyword !== editingRule.keyword
    || edit.memo !== editingRule.memo
    || edit.category !== (editingRule.category ?? "식비")
  ));

  // 저장·삭제 중에는 닫지 않는다. 저장하지 않은 입력이 있으면 버릴지 먼저 묻는다.
  function requestClose() {
    if (busy) return;
    if (addDirty || editDirty) {
      setConfirmingDiscard(true);
      return;
    }
    onClose();
  }

  const { dialogRef, initialFocusRef } = useModalDialogFocus({ closeDisabled: busy, onClose: requestClose });
  useKeepFocusedFieldVisible(scrollBodyRef);
  const { keyboardOpen, overlayStyle } = useKeyboardViewport();

  async function handleAdd(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!keyword.trim() || !memo.trim()) {
      setStatus({ tone: "error", message: "포함 문구와 바꿀 메모를 모두 입력해 주세요." });
      return;
    }

    setAdding(true);
    setStatus(null);

    try {
      const result = await requestApi("/api/bank-memo-rules", jsonRequest("POST", { keyword, memo, category }));

      if (result.kind === "noResponse") {
        setStatus({ tone: "error", message: "규칙을 저장하지 못했습니다. 연결을 확인해 주세요." });
        return;
      }

      if (!result.ok) {
        setStatus({ tone: "error", message: apiErrorMessage(result.payload, "규칙을 저장하지 못했습니다.") });
        return;
      }

      // 2xx면 저장된 것이다. 본문을 못 읽었으면 실패로 표시하지 않고 목록을 다시 읽는다.
      const savedRule = readSavedRule(result.payload);
      const reloaded = savedRule ? null : await reloadRules();

      if (savedRule) {
        setRules((current) => [...current, savedRule]);
      } else if (reloaded) {
        setRules(reloaded);
      }

      setKeyword("");
      setMemo("");
      setCategory("식비");

      if (savedRule || reloaded) {
        setShowSavedPopup(true);
      } else {
        setStatus({ tone: "error", message: SAVED_BUT_LIST_STALE_MESSAGE });
      }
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
      const result = await requestApi(
        `/api/bank-memo-rules/${edit.id}`,
        jsonRequest("PATCH", { keyword: edit.keyword, memo: edit.memo, category: edit.category }),
      );

      if (result.kind === "noResponse") {
        setStatus({ tone: "error", message: "규칙을 수정하지 못했습니다. 연결을 확인해 주세요." });
        return;
      }

      if (result.status === 404) {
        setRules((current) => current.filter((item) => item.id !== edit.id));
        setEdit(null);
        setStatus({ tone: "error", message: apiErrorMessage(result.payload, "이미 지웠거나 없는 규칙입니다.") });
        return;
      }

      if (!result.ok) {
        setStatus({ tone: "error", message: apiErrorMessage(result.payload, "규칙을 수정하지 못했습니다.") });
        return;
      }

      // 2xx면 수정된 것이다. 본문을 못 읽었으면 실패로 표시하지 않고 목록을 다시 읽는다.
      const savedRule = readSavedRule(result.payload);
      const reloaded = savedRule ? null : await reloadRules();

      if (savedRule) {
        setRules((current) => current.map((item) => (item.id === savedRule.id ? savedRule : item)));
      } else if (reloaded) {
        setRules(reloaded);
      }

      setEdit(null);

      if (savedRule || reloaded) {
        setShowSavedPopup(true);
      } else {
        setStatus({ tone: "error", message: SAVED_BUT_LIST_STALE_MESSAGE });
      }
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDelete(rule: BankMemoRule) {
    setDeletingId(rule.id);
    setStatus(null);

    try {
      const result = await requestApi(`/api/bank-memo-rules/${rule.id}`, { method: "DELETE" });

      if (result.kind === "noResponse") {
        setStatus({ tone: "error", message: "규칙을 지우지 못했습니다. 연결을 확인해 주세요." });
        return;
      }

      if (!result.ok && result.status !== 404) {
        setStatus({ tone: "error", message: apiErrorMessage(result.payload, "규칙을 지우지 못했습니다.") });
        return;
      }

      setRules((current) => current.filter((item) => item.id !== rule.id));
      setStatus({ tone: "success", message: "규칙을 지웠습니다." });
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div data-app-overlay style={overlayStyle} className="absolute inset-0 z-40 flex items-end bg-slate-950/35">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${fieldId}-title`}
        data-pull-refresh-draft={Boolean(addDirty || editDirty || confirmingDelete || confirmingDiscard)}
        data-pull-refresh-busy={busy}
        className={[
          "flex min-h-0 w-full flex-col overflow-hidden rounded-t-2xl bg-white p-4 shadow-2xl",
          // 키보드가 열려 있으면 화면 아래 안전 영역이 키보드 뒤라 여백이 필요 없다.
          keyboardOpen ? "max-h-[calc(100%-1rem)] pb-3" : "max-h-[calc(100%-2rem)] pb-[calc(1rem+env(safe-area-inset-bottom))]",
        ].join(" ")}
      >
        <div className="mb-4 flex shrink-0 items-center justify-between">
          <h2 id={`${fieldId}-title`} className="text-xl font-semibold text-slate-950">Customize</h2>
          <button
            ref={initialFocusRef}
            type="button"
            aria-label="닫기"
            disabled={busy}
            onClick={requestClose}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-md bg-slate-100 text-slate-600 disabled:opacity-50"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div
          ref={scrollBodyRef}
          onFocusCapture={(event) => keepFocusedFieldVisible(event.currentTarget, event.target)}
          className="scrollbar-hidden min-h-0 space-y-3 overflow-y-auto overscroll-contain text-sm text-slate-700"
        >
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

          {loadError && (
            <StatusMessage role="alert" tone="error" size="xs" showIcon>
              {loadError}
            </StatusMessage>
          )}

          {status && (
            <StatusMessage role={status.tone === "error" ? "alert" : "status"} tone={status.tone} size="xs" showIcon>
              {status.message}
            </StatusMessage>
          )}

          {loading ? (
            <p role="status" className="rounded-md bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-500">규칙을 불러오고 있습니다.</p>
          ) : rules.length === 0 ? (
            loadError ? null : <p className="rounded-md bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-500">등록된 규칙이 없습니다.</p>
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
        </div>
      </div>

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
          description={null}
          onClose={() => setShowSavedPopup(false)}
        />
      )}

      {confirmingDiscard && (
        <ConfirmDialog
          title="입력한 내용을 버릴까요?"
          description="저장하지 않은 입력은 사라집니다. 이미 저장한 규칙은 그대로입니다."
          details={[
            ...(addDirty ? [["추가 중인 규칙", `${keyword.trim() || "—"} → ${memo.trim() || "—"}`] as [string, string]] : []),
            ...(editDirty && edit ? [["수정 중인 규칙", editingRule?.keyword ?? edit.keyword] as [string, string]] : []),
          ]}
          confirmLabel="버리기"
          onCancel={() => setConfirmingDiscard(false)}
          onConfirm={() => {
            setConfirmingDiscard(false);
            onClose();
          }}
        />
      )}
    </div>
  );
}
