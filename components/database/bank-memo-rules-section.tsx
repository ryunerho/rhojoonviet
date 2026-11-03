"use client";

import { Plus, Trash2 } from "lucide-react";
import { useEffect, useId, useState } from "react";

import { ActionButton } from "@/components/ui/action-button";
import { StatusMessage, type StatusMessageTone } from "@/components/ui/status-message";
import {
  MEMO_RULE_KEYWORD_MAX_LENGTH,
  type BankMemoRule,
  type BankMemoRulesResponse,
} from "@/lib/bank-notification/memo-rules";
import { MEMO_MAX_LENGTH } from "@/types/transactions";

// 설정 탭 "알림 메모 바꾸기" (Task 54). 목록은 캐시하지 않고 화면을 열 때마다 읽는다.

type Status = { tone: StatusMessageTone; message: string } | null;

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
  const [adding, setAdding] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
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
        body: JSON.stringify({ keyword, memo }),
      });

      if (!response.ok) {
        setStatus({ tone: "error", message: await readError(response, "규칙을 저장하지 못했습니다.") });
        return;
      }

      const payload = (await response.json()) as { rule: BankMemoRule };
      setRules((current) => [...current, payload.rule]);
      setKeyword("");
      setMemo("");
      setStatus({ tone: "success", message: "규칙을 추가했습니다. 다음에 들어오는 알림부터 적용됩니다." });
    } catch {
      setStatus({ tone: "error", message: "규칙을 저장하지 못했습니다. 연결을 확인해 주세요." });
    } finally {
      setAdding(false);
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
      data-pull-refresh-draft={Boolean(keyword || memo)}
      data-pull-refresh-busy={adding || deletingId !== null}
    >
      <div>
        <p className="font-semibold text-slate-950">알림 메모 바꾸기</p>
        <p className="mt-1 text-xs leading-5 text-slate-500">
          카드 결제 알림의 가맹점 이름에 포함 문구가 있으면 지정한 메모로 넣습니다. 대소문자는 구분하지 않고, 여러 규칙이 맞으면 위에 있는 규칙을 씁니다. 이미 들어온 알림과 저장된 소비 내역은 바뀌지 않습니다.
        </p>
      </div>

      <form className="space-y-2" onSubmit={handleAdd}>
        <div className="grid grid-cols-2 gap-2">
          <label className="block min-w-0">
            <span className="mb-1 block text-xs font-semibold text-slate-500">포함 문구</span>
            <input
              id={`${fieldId}-keyword`}
              value={keyword}
              maxLength={MEMO_RULE_KEYWORD_MAX_LENGTH}
              onChange={(event) => setKeyword(event.target.value)}
              placeholder="예: shopee"
              autoCapitalize="none"
              autoCorrect="off"
              className="h-11 w-full min-w-0 rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-950 outline-none transition focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)]"
            />
          </label>
          <label className="block min-w-0">
            <span className="mb-1 block text-xs font-semibold text-slate-500">바꿀 메모</span>
            <input
              id={`${fieldId}-memo`}
              value={memo}
              maxLength={MEMO_MAX_LENGTH}
              onChange={(event) => setMemo(event.target.value)}
              placeholder="예: 쇼피"
              className="h-11 w-full min-w-0 rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-950 outline-none transition focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)]"
            />
          </label>
        </div>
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
          {rules.map((rule) => (
            <li key={rule.id} className="flex items-center gap-2 rounded-md border border-slate-200 bg-white px-3 py-2">
              <p className="min-w-0 flex-1 break-words text-sm text-slate-700">
                <span className="font-medium">{rule.keyword}</span>
                <span className="mx-1.5 text-slate-400" aria-hidden="true">→</span>
                <span className="sr-only">메모로 바꿈:</span>
                <span className="font-semibold text-slate-950">{rule.memo}</span>
              </p>
              <button
                type="button"
                onClick={() => void handleDelete(rule)}
                disabled={deletingId !== null}
                aria-label={`${rule.keyword} 규칙 삭제`}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-red-50 text-red-600 disabled:bg-slate-100 disabled:text-slate-400"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
