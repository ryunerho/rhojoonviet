"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import {
  discardPendingTransaction,
  enqueueTransaction,
  getPendingTransactionCount,
  isTransactionOutboxSupported,
  syncPendingTransactions,
  type RejectedOutboxTransaction,
} from "@/lib/pwa/transaction-outbox";
import { invalidateMonthlyTransactionsCache } from "@/lib/client/transaction-cache";
import type { OfflineTransactionDraft } from "@/types/transactions";

const INSTALLED_KEY = "rhojoonviet:pwa-installed";
const INSTALL_DISMISSED_UNTIL_KEY = "rhojoonviet:pwa-install-dismissed-until";
const INSTALL_DISMISS_MS = 30 * 24 * 60 * 60 * 1000;
const TRANSACTIONS_SYNCED_EVENT = "rhojoonviet:transactions-synced";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

type QueueInput = Omit<OfflineTransactionDraft, "queuedAt">;

export type PwaContextValue = {
  // 사용자가 내용을 확인하고 지우기로 한 저장 불가 항목을 대기열에서 지운다.
  discardRejectedTransaction: (clientTransactionId: string) => Promise<void>;
  error: string | null;
  isOnline: boolean;
  outboxSupported: boolean;
  pendingCount: number;
  queueTransaction: (input: QueueInput) => Promise<void>;
  // 서버가 받지 않아(400) 기기에 남아 있는 항목. 다른 항목의 동기화는 막지 않는다.
  rejectedTransactions: RejectedOutboxTransaction[];
  retryPending: () => Promise<void>;
  syncing: boolean;
};

export const PwaContext = createContext<PwaContextValue | null>(null);

// 사파리 개인정보 보호 모드·저장소 차단 환경에서는 localStorage 접근이 예외를 던진다.
// 설치 안내 표시 여부만 다루는 값이므로 실패하면 없는 것으로 보고 앱은 계속 동작한다.
function readLocalFlag(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeLocalFlag(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // 저장하지 못해도 화면 동작에는 영향이 없다.
  }
}

function removeLocalFlag(key: string) {
  try {
    localStorage.removeItem(key);
  } catch {
    // 지우지 못해도 화면 동작에는 영향이 없다.
  }
}

export function PwaProvider({ children }: { children: ReactNode }) {
  const [isOnline, setIsOnline] = useState(true);
  const [outboxSupported, setOutboxSupported] = useState(false);
  const [pendingCount, setPendingCount] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rejectedTransactions, setRejectedTransactions] = useState<RejectedOutboxTransaction[]>([]);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showInstallPrompt, setShowInstallPrompt] = useState(false);
  const syncingRef = useRef(false);

  const refreshPendingCount = useCallback(async () => {
    const count = await getPendingTransactionCount();
    setPendingCount(count);
    return count;
  }, []);

  const retryPending = useCallback(async () => {
    if (syncingRef.current || !navigator.onLine) {
      return;
    }

    syncingRef.current = true;
    setSyncing(true);
    setError(null);

    try {
      const result = await syncPendingTransactions();
      setPendingCount(result.pending);
      setError(result.error);
      setRejectedTransactions(result.rejected);

      if (result.synced > 0) {
        invalidateMonthlyTransactionsCache();
        window.dispatchEvent(new CustomEvent(TRANSACTIONS_SYNCED_EVENT));
      }
    } catch {
      setError("대기 항목을 확인하지 못했습니다. 다시 시도해 주세요.");
      await refreshPendingCount().catch(() => undefined);
    } finally {
      syncingRef.current = false;
      setSyncing(false);
    }
  }, [refreshPendingCount]);

  const discardRejectedTransaction = useCallback(async (clientTransactionId: string) => {
    try {
      await discardPendingTransaction(clientTransactionId);
      setRejectedTransactions((current) => current.filter((entry) => entry.item.clientTransactionId !== clientTransactionId));
      await refreshPendingCount();
    } catch {
      setError("대기 항목을 지우지 못했습니다. 다시 시도해 주세요.");
    }
  }, [refreshPendingCount]);

  const queueTransaction = useCallback(async (input: QueueInput) => {
    await enqueueTransaction(input);
    setError(null);
    await refreshPendingCount();

    if ("serviceWorker" in navigator) {
      void navigator.serviceWorker.ready.then((registration) => {
        const syncManager = (registration as ServiceWorkerRegistration & {
          sync?: { register: (tag: string) => Promise<void> };
        }).sync;

        return syncManager?.register("rhojoonviet-sync-transactions");
      }).catch(() => undefined);
    }
  }, [refreshPendingCount]);

  useEffect(() => {
    let cancelled = false;

    void Promise.resolve().then(async () => {
      if (cancelled) {
        return;
      }

      const supported = isTransactionOutboxSupported();
      setOutboxSupported(supported);
      setIsOnline(navigator.onLine);

      if (supported) {
        await refreshPendingCount().then((count) => {
          if (count > 0 && navigator.onLine) {
            void retryPending();
          }
        }).catch(() => setError("오프라인 저장소를 확인하지 못했습니다."));
      }
    });

    const handleOnline = () => {
      setIsOnline(true);
      void retryPending();
    };
    const handleOffline = () => setIsOnline(false);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      cancelled = true;
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [refreshPendingCount, retryPending]);

  useEffect(() => {
    if (!("serviceWorker" in navigator) || process.env.NODE_ENV !== "production") {
      return;
    }

    const hadController = Boolean(navigator.serviceWorker.controller);
    let reloadingForUpdate = false;
    const reloadForAppUpdate = () => {
      if (reloadingForUpdate) {
        return;
      }

      reloadingForUpdate = true;
      window.location.reload();
    };
    const handleControllerChange = () => {
      if (hadController) {
        reloadForAppUpdate();
      }
    };
    const handleMessage = (event: MessageEvent<{ type?: string }>) => {
      if (event.data?.type === "APP_SHELL_UPDATED") {
        reloadForAppUpdate();
        return;
      }

      if (event.data?.type === "OUTBOX_UPDATED") {
        void refreshPendingCount().catch(() => {
          setError("오프라인 저장소를 확인하지 못했습니다. 다시 시도해 주세요.");
        });
      }

      if (event.data?.type === "OUTBOX_REJECTED") {
        // 서비스 워커가 받지 않은 항목을 만났다. 화면에서 다시 동기화해 사유를 받아 표시한다.
        void retryPending();
      }

      if (event.data?.type === "TRANSACTIONS_SYNCED") {
        invalidateMonthlyTransactionsCache();
        void refreshPendingCount().catch(() => {
          setError("오프라인 저장소를 확인하지 못했습니다. 다시 시도해 주세요.");
        });
        window.dispatchEvent(new CustomEvent(TRANSACTIONS_SYNCED_EVENT));
      }
    };

    navigator.serviceWorker.addEventListener("controllerchange", handleControllerChange);
    navigator.serviceWorker.addEventListener("message", handleMessage);

    void navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" })
      .then(() => navigator.serviceWorker.ready)
      .then((registration) => {
        const assetUrls = performance
          .getEntriesByType("resource")
          .map((entry) => new URL(entry.name))
          .filter((url) => url.origin === window.location.origin && url.pathname.startsWith("/_next/static/"))
          .map((url) => `${url.pathname}${url.search}`);

        registration.active?.postMessage({ type: "CACHE_APP_SHELL", assetUrls });
      })
      .catch(() => {
        setError("오프라인 기능을 준비하지 못했습니다. 앱을 새로고침해 주세요.");
      });

    return () => {
      navigator.serviceWorker.removeEventListener("controllerchange", handleControllerChange);
      navigator.serviceWorker.removeEventListener("message", handleMessage);
    };
  }, [refreshPendingCount, retryPending]);

  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)").matches
      || Boolean((navigator as Navigator & { standalone?: boolean }).standalone);

    if (standalone) {
      writeLocalFlag(INSTALLED_KEY, "true");
    }

    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();

      const installed = standalone || readLocalFlag(INSTALLED_KEY) === "true";
      const dismissedUntil = Number(readLocalFlag(INSTALL_DISMISSED_UNTIL_KEY) ?? "0");

      if (!installed && Date.now() >= dismissedUntil) {
        setInstallPrompt(event as BeforeInstallPromptEvent);
        setShowInstallPrompt(true);
      }
    };

    const handleInstalled = () => {
      writeLocalFlag(INSTALLED_KEY, "true");
      removeLocalFlag(INSTALL_DISMISSED_UNTIL_KEY);
      setShowInstallPrompt(false);
      setInstallPrompt(null);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleInstalled);

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, []);

  const value = useMemo<PwaContextValue>(() => ({
    discardRejectedTransaction,
    error,
    isOnline,
    outboxSupported,
    pendingCount,
    queueTransaction,
    rejectedTransactions,
    retryPending,
    syncing,
  }), [discardRejectedTransaction, error, isOnline, outboxSupported, pendingCount, queueTransaction, rejectedTransactions, retryPending, syncing]);

  async function handleInstall() {
    if (!installPrompt) {
      return;
    }

    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    setShowInstallPrompt(false);
    setInstallPrompt(null);

    if (choice.outcome === "dismissed") {
      writeLocalFlag(INSTALL_DISMISSED_UNTIL_KEY, String(Date.now() + INSTALL_DISMISS_MS));
    }
  }

  function dismissInstallPrompt() {
    writeLocalFlag(INSTALL_DISMISSED_UNTIL_KEY, String(Date.now() + INSTALL_DISMISS_MS));
    setShowInstallPrompt(false);
    setInstallPrompt(null);
  }

  return (
    <PwaContext.Provider value={value}>
      {children}
      {showInstallPrompt && installPrompt ? (
        <div className="fixed inset-0 z-[100] flex items-end justify-center bg-[var(--overlay)] p-4 sm:items-center">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="pwa-install-title"
            className="w-full max-w-sm rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)] p-5 shadow-2xl"
          >
            <p className="text-xs font-semibold text-[var(--accent-strong)]">Windows 앱처럼 사용하기</p>
            <h2 id="pwa-install-title" className="mt-1 text-xl font-semibold text-[var(--foreground)]">
              rhojoonviet 설치
            </h2>
            <p className="mt-2 text-sm leading-6 text-[var(--text-secondary)]">
              Chrome 주소창 없이 별도 창과 작업 표시줄 아이콘으로 사용할 수 있습니다.
            </p>
            <div className="mt-5 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={dismissInstallPrompt}
                className="h-11 rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] text-sm font-semibold text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
              >
                나중에
              </button>
              <button
                type="button"
                onClick={() => void handleInstall()}
                className="h-11 rounded-md bg-[var(--accent)] text-sm font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
              >
                설치
              </button>
            </div>
          </section>
        </div>
      ) : null}
    </PwaContext.Provider>
  );
}

export function usePwa() {
  const context = useContext(PwaContext);

  if (!context) {
    throw new Error("usePwa는 PwaProvider 안에서 사용해야 합니다.");
  }

  return context;
}

export { TRANSACTIONS_SYNCED_EVENT };
