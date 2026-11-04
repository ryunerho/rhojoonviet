"use client";

import type {
  OfflineTransactionDraft,
  OfflineTransactionSyncResult,
} from "@/types/transactions";

const DATABASE_NAME = "rhojoonviet-pwa";
const DATABASE_VERSION = 1;
const OUTBOX_STORE = "transaction-outbox";

type QueueInput = Omit<OfflineTransactionDraft, "queuedAt">;

// 서버가 받지 않은 항목(400). 다시 보내도 같으므로 다음 항목 동기화를 막지 않고, 사용자가 확인한 뒤 지울 수 있게 알려 준다.
export type RejectedOutboxTransaction = {
  item: OfflineTransactionDraft;
  reason: string;
};

export type OutboxSyncResult = {
  error: string | null;
  pending: number;
  rejected: RejectedOutboxTransaction[];
  synced: number;
};

let activeSync: Promise<OutboxSyncResult> | null = null;

export function isTransactionOutboxSupported() {
  return typeof window !== "undefined"
    && "indexedDB" in window
    && typeof crypto?.randomUUID === "function";
}

export async function enqueueTransaction(input: QueueInput) {
  if (!isTransactionOutboxSupported()) {
    throw new Error("이 브라우저에서는 오프라인 저장소를 사용할 수 없습니다.");
  }

  const item: OfflineTransactionDraft = {
    ...input,
    queuedAt: new Date().toISOString(),
  };

  await runRequest("readwrite", (store) => store.put(item));
  return item;
}

export async function getPendingTransactionCount() {
  if (!isTransactionOutboxSupported()) {
    return 0;
  }

  return runRequest<number>("readonly", (store) => store.count());
}

export function syncPendingTransactions() {
  if (!activeSync) {
    activeSync = runSync().finally(() => {
      activeSync = null;
    });
  }

  return activeSync;
}

async function runSync(): Promise<OutboxSyncResult> {
  if (!isTransactionOutboxSupported()) {
    return { error: "오프라인 저장소를 사용할 수 없습니다.", pending: 0, rejected: [], synced: 0 };
  }

  const items = await getAllTransactions();
  let synced = 0;
  let error: string | null = null;
  const rejected: RejectedOutboxTransaction[] = [];

  for (const item of items) {
    try {
      const response = await fetch("/api/transactions/offline-sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(item),
      });
      const contentType = response.headers.get("content-type") ?? "";

      // 400은 이 항목 자체를 받을 수 없다는 뜻이다. 남겨 두고 다음 항목을 계속 보낸다.
      if (response.status === 400 && !response.redirected && contentType.includes("application/json")) {
        const payload = await response.json().catch(() => ({})) as { error?: string };
        rejected.push({ item, reason: payload.error || "서버가 이 항목을 받지 않았습니다." });
        continue;
      }

      if (!response.ok || !contentType.includes("application/json")) {
        error = response.status === 401 || response.redirected
          ? "로그인 상태를 확인한 뒤 다시 동기화해 주세요."
          : "대기 항목 동기화에 실패했습니다.";
        break;
      }

      const result = (await response.json()) as Partial<OfflineTransactionSyncResult>;
      const acknowledged = result.clientTransactionId === item.clientTransactionId
        && (result.status === "saved" || result.status === "already_saved");

      if (!acknowledged) {
        error = "서버의 동기화 응답을 확인하지 못했습니다.";
        break;
      }

      await deleteTransaction(item.clientTransactionId);
      synced += 1;
    } catch {
      error = "네트워크 연결을 확인한 뒤 다시 시도해 주세요.";
      break;
    }
  }

  return {
    error,
    pending: await getPendingTransactionCount(),
    rejected,
    synced,
  };
}

// 사용자가 내용을 확인하고 지우기로 한 대기 항목만 지운다.
export async function discardPendingTransaction(clientTransactionId: string) {
  await deleteTransaction(clientTransactionId);
}

async function getAllTransactions() {
  const items = await runRequest<OfflineTransactionDraft[]>("readonly", (store) => store.getAll());
  return items.sort((a, b) => a.queuedAt.localeCompare(b.queuedAt));
}

async function deleteTransaction(clientTransactionId: string) {
  await runRequest("readwrite", (store) => store.delete(clientTransactionId));
}

function runRequest<T = undefined>(
  mode: IDBTransactionMode,
  createRequest: (store: IDBObjectStore) => IDBRequest<T>,
) {
  return new Promise<T>((resolve, reject) => {
    void openDatabase().then((database) => {
      try {
        const transaction = database.transaction(OUTBOX_STORE, mode);
        const request = createRequest(transaction.objectStore(OUTBOX_STORE));
        let result: T;

        request.onsuccess = () => {
          result = request.result;
        };
        request.onerror = () => reject(request.error ?? new Error("오프라인 저장소 처리에 실패했습니다."));
        transaction.oncomplete = () => {
          database.close();
          resolve(result);
        };
        transaction.onerror = () => {
          database.close();
          reject(transaction.error ?? new Error("오프라인 저장소 처리에 실패했습니다."));
        };
        transaction.onabort = () => {
          database.close();
          reject(transaction.error ?? new Error("오프라인 저장소 처리가 취소되었습니다."));
        };
      } catch (error) {
        database.close();
        reject(error);
      }
    }, reject);
  });
}

function openDatabase() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    let blocked = false;

    request.onupgradeneeded = () => {
      const database = request.result;

      if (!database.objectStoreNames.contains(OUTBOX_STORE)) {
        database.createObjectStore(OUTBOX_STORE, { keyPath: "clientTransactionId" });
      }
    };
    request.onerror = () => reject(request.error ?? new Error("오프라인 저장소를 열지 못했습니다."));
    request.onblocked = () => {
      blocked = true;
      reject(new Error("다른 앱 창이 오프라인 저장소 업데이트를 막고 있습니다. 다른 창을 닫고 다시 시도해 주세요."));
    };
    request.onsuccess = () => {
      const database = request.result;

      if (blocked) {
        database.close();
        return;
      }

      database.onversionchange = () => database.close();
      resolve(database);
    };
  });
}
