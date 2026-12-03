"use client";

import { AlertCircle, ChevronRight, ListChecks, LoaderCircle, Pencil, Plus, Trash2 } from "lucide-react";
import { useEffect, useId, useRef, useState, type Dispatch, type SetStateAction } from "react";

import { TransactionSaveCompletePopup } from "@/components/transactions/transaction-save-complete-popup";
import { ActionButton } from "@/components/ui/action-button";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { CategoryChips } from "@/components/ui/category-chips";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { StatusMessage, type StatusMessageTone } from "@/components/ui/status-message";
import { keepFocusedFieldVisible, useKeepFocusedFieldVisible } from "@/components/ui/use-keep-focused-field-visible";
import { useModalDialogFocus } from "@/components/ui/use-modal-dialog-focus";
import {
  MEMO_RULE_KEYWORD_MAX_LENGTH,
  type BankMemoRule,
  type BankMemoRulesResponse,
} from "@/lib/bank-notification/memo-rules";
import { apiErrorMessage, jsonRequest, okPayloadOrThrow, requestApi, type ApiPayload } from "@/lib/client/api-request";
import { MEMO_MAX_LENGTH, type SpendingCategory } from "@/types/transactions";

// 설정 탭 "알림 메모 바꾸기" (Task 54). 목록은 캐시하지 않고 화면을 열 때마다 읽는다.
// 규칙마다 카테고리를 고른다(Task 56). 기본 선택은 입력 시트 기본값과 같은 식비.
// 휴지통 옆 수정 버튼을 누르면 그 줄에서 바로 고친다(Task 57). 한 번에 한 규칙만 고친다.
// 삭제는 확인 대화상자를 거치고, 추가·수정 저장이 끝나면 "저장 완료" 배너를 띄운다(Task 58, 119). 화면 제목은 "알림 자동 분류 규칙".
// 설정 탭에는 "알림 자동 분류 규칙 · [목록 아이콘 N개] ›" 한 줄만 두고, 누르면 아래에서 올라오는 시트에서 편집한다(Task 60, 63).
// 저장하지 않은 입력이 있으면 닫기 전에 버릴지 확인한다.

type Status = { tone: StatusMessageTone; message: string } | null;
type RuleEdit = { id: string; keyword: string; memo: string; category: SpendingCategory };

const TEXT_INPUT_CLASS = "h-11 w-full min-w-0 appearance-none rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-sm text-[var(--foreground)] placeholder:text-[var(--text-muted)] outline-none transition focus:border-[var(--accent)] focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]";

const SAVED_BUT_LIST_STALE_MESSAGE = "저장했지만 목록을 새로 읽지 못했습니다. 화면을 닫았다가 다시 열어 주세요.";

/** 저장 응답 본문의 규칙. 2xx인데 본문을 못 읽었으면 null(저장은 된 것이다). */
function readSavedRule(payload: ApiPayload): BankMemoRule | null {
  const rule = payload.rule as Partial<BankMemoRule> | null | undefined;

  return rule && typeof rule === "object" && typeof rule.id === "string" && typeof rule.keyword === "string" && typeof rule.memo === "string"
    ? rule as BankMemoRule
    : null;
}

const LOAD_ERROR_MESSAGE = "메모 바꾸기 규칙을 불러오지 못했습니다.";

/** 서버 규칙 목록을 읽는다. 응답이 없거나 실패·목록 없음이면 화면에 보일 문구로 예외를 던진다. */
async function fetchRules(): Promise<BankMemoRule[]> {
  const result = await requestApi("/api/bank-memo-rules", { cache: "no-store" });
  const payload = okPayloadOrThrow(result, LOAD_ERROR_MESSAGE) as Partial<BankMemoRulesResponse>;
  if (!Array.isArray(payload.rules)) throw new Error(LOAD_ERROR_MESSAGE);
  return payload.rules;
}

/** 저장은 됐는데 응답 본문을 못 읽었을 때 서버 목록을 다시 읽는다. 못 읽으면 null. */
function reloadRules(): Promise<BankMemoRule[] | null> {
  return fetchRules().catch(() => null);
}

/**
 * 2xx 저장 뒤 목록을 맞춘다. 응답 본문의 규칙이 있으면 merge로 넣고, 없으면 서버 목록을 다시 읽는다.
 * 목록을 맞췄으면 true, 다시 읽지도 못했으면 false(저장은 된 것이다).
 */
async function applySavedRule(
  payload: ApiPayload,
  setRules: Dispatch<SetStateAction<BankMemoRule[]>>,
  merge: (current: BankMemoRule[], savedRule: BankMemoRule) => BankMemoRule[],
): Promise<boolean> {
  const savedRule = readSavedRule(payload);

  if (savedRule) {
    setRules((current) => merge(current, savedRule));
    return true;
  }

  const reloaded = await reloadRules();
  if (reloaded) setRules(reloaded);
  return reloaded !== null;
}

export function BankMemoRulesSection() {
  const [rules, setRules] = useState<BankMemoRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let active = true;

    // 응답이 없거나 본문을 못 읽어도 브라우저 영어 오류 대신 화면 문구를 쓴다(Task 96).
    void fetchRules().then((loaded) => {
      if (!active) return;
      setRules(loaded);
      setLoading(false);
    }, (error: Error) => {
      if (!active) return;
      setLoadError(error.message);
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
        className="flex min-h-11 w-full items-center justify-between gap-3 rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
      >
        <span className="font-semibold text-[var(--foreground)]">알림 자동 분류 규칙</span>
        <span className="flex shrink-0 items-center gap-1.5">
          {loading ? (
            <span className="flex items-center gap-1 text-xs font-semibold text-[var(--text-muted)]">
              <LoaderCircle aria-hidden="true" className="h-3.5 w-3.5 animate-spin" />
              불러오는 중
            </span>
          ) : loadError ? (
            <span className="flex items-center gap-1 text-xs font-semibold text-[var(--danger-fg)]">
              <AlertCircle aria-hidden="true" className="h-3.5 w-3.5" />
              불러오지 못함
            </span>
          ) : (
            <span className="flex items-center gap-1 rounded-full bg-[var(--accent-soft)] px-2.5 py-1 text-sm font-semibold tabular-nums text-[var(--accent-strong)]">
              <ListChecks aria-hidden="true" className="h-4 w-4" />
              <span className="sr-only">규칙 </span>
              {rules.length}개
            </span>
          )}
          <ChevronRight aria-hidden="true" className="h-5 w-5 text-[var(--text-muted)]" />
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

  // 추가·수정 저장이 끝나면 같은 "저장 완료" 팝업을 띄운다. 목록을 새로 읽지 못했으면 안내 문구를 보인다.
  function showSaveResult(listUpdated: boolean) {
    if (listUpdated) {
      setShowSavedPopup(true);
    } else {
      setStatus({ tone: "error", message: SAVED_BUT_LIST_STALE_MESSAGE });
    }
  }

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
      const listUpdated = await applySavedRule(result.payload, setRules, (current, savedRule) => [...current, savedRule]);

      setKeyword("");
      setMemo("");
      setCategory("식비");
      showSaveResult(listUpdated);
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
      const listUpdated = await applySavedRule(
        result.payload,
        setRules,
        (current, savedRule) => current.map((item) => (item.id === savedRule.id ? savedRule : item)),
      );

      setEdit(null);
      showSaveResult(listUpdated);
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
    <BottomSheet
      dialogRef={dialogRef}
      closeButtonRef={initialFocusRef}
      scrollBodyRef={scrollBodyRef}
      titleId={`${fieldId}-title`}
      title="알림 자동 분류 규칙"
      draft={Boolean(addDirty || editDirty || confirmingDelete || confirmingDiscard)}
      busy={busy}
      closeDisabled={busy}
      onClose={requestClose}
      overlay={(
        <>
          {confirmingDelete && (
            <ConfirmDialog
              title="이 규칙을 삭제할까요?"
              description="삭제해도 이미 들어온 알림과 저장된 거래 기록은 바뀌지 않습니다."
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
        </>
      )}
    >
        <div
          ref={scrollBodyRef}
          onFocusCapture={(event) => keepFocusedFieldVisible(event.currentTarget, event.target)}
          className="scrollbar-hidden -mx-1 min-h-0 space-y-3 overflow-y-auto overscroll-contain px-1 py-1 text-sm text-[var(--text-secondary)]"
        >
          <form className="space-y-2" onSubmit={handleAdd}>
            <div className="grid grid-cols-2 gap-2">
              <label className="block min-w-0">
                <span className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">포함 문구</span>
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
                <span className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">바꿀 메모</span>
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
            <p role="status" className="rounded-md bg-[var(--surface-subtle)] px-3 py-2 text-xs font-semibold text-[var(--text-muted)]">규칙을 불러오고 있습니다.</p>
          ) : rules.length === 0 ? (
            loadError ? null : <p className="rounded-md bg-[var(--surface-subtle)] px-3 py-2 text-xs font-semibold text-[var(--text-muted)]">등록된 규칙이 없습니다.</p>
          ) : (
            <ul className="space-y-2" aria-label="알림 자동 분류 규칙">
              {rules.map((rule) => (edit?.id === rule.id ? (
                <li key={rule.id} className="rounded-md border border-[var(--accent)] bg-[var(--surface)] px-3 py-3">
                  <form className="space-y-2" onSubmit={handleEditSave} aria-label={`${rule.keyword} 규칙 수정`}>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="block min-w-0">
                        <span className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">포함 문구</span>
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
                        <span className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">바꿀 메모</span>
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
                      <ActionButton type="button" size="md" variant="muted" disabled={savingEdit} onClick={() => setEdit(null)}>
                        취소
                      </ActionButton>
                      <ActionButton type="submit" size="md" variant="dark" disabled={savingEdit}>
                        {savingEdit ? "저장 중" : "수정 저장"}
                      </ActionButton>
                    </div>
                  </form>
                </li>
              ) : (
                <li key={rule.id} className="flex items-center gap-3 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-2">
                  <p className="min-w-0 flex-1 break-words text-sm text-[var(--text-secondary)]">
                    <span className="font-medium">{rule.keyword}</span>
                    <span className="mx-1.5 text-[var(--text-muted)]" aria-hidden="true">→</span>
                    <span className="sr-only">메모로 바꿈:</span>
                    <span className="font-semibold text-[var(--foreground)]">{rule.memo}</span>
                    {rule.category && (
                      <>
                        <span className="mx-1.5 text-[var(--text-muted)]" aria-hidden="true">·</span>
                        <span className="sr-only">카테고리:</span>
                        <span className="font-medium text-[var(--accent-strong)]">{rule.category}</span>
                      </>
                    )}
                  </p>
                  <div className="flex shrink-0 items-center gap-3">
                    <button
                      type="button"
                      onClick={() => startEdit(rule)}
                      disabled={rowBusy}
                      aria-label={`${rule.keyword} 규칙 수정`}
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-[var(--surface-subtle)] text-[var(--text-secondary)] transition hover:text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] disabled:text-[var(--text-muted)] disabled:opacity-60"
                    >
                      <Pencil aria-hidden="true" className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmingDelete(rule)}
                      disabled={rowBusy}
                      aria-label={`${rule.keyword} 규칙 삭제`}
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-[var(--danger-bg)] text-[var(--danger-fg)] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] disabled:bg-[var(--surface-subtle)] disabled:text-[var(--text-muted)] disabled:opacity-60"
                    >
                      <Trash2 aria-hidden="true" className="h-4 w-4" />
                    </button>
                  </div>
                </li>
              )))}
            </ul>
          )}
        </div>
    </BottomSheet>
  );
}
