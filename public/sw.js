const CACHE_PREFIX = "rhojoonviet-shell-";
const CACHE_VERSION = `${CACHE_PREFIX}v3`;
const STATIC_ASSETS = [
  "/manifest.webmanifest",
  "/icon-192.png",
  "/icon-512.png",
  "/apple-touch-icon.png",
];
const DATABASE_NAME = "rhojoonviet-pwa";
const DATABASE_VERSION = 1;
const OUTBOX_STORE = "transaction-outbox";
const SYNC_TAG = "rhojoonviet-sync-transactions";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION)
      .then((cache) => cache.addAll(STATIC_ASSETS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(activateServiceWorker());
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);

  if (request.method !== "GET" || url.origin !== self.location.origin) {
    return;
  }

  if (url.pathname.startsWith("/api/")) {
    event.respondWith(fetch(request));
    return;
  }

  if (request.mode === "navigate" && url.pathname === "/login") {
    event.respondWith(fetch(request));
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(networkFirstNavigation(request));
    return;
  }

  if (isNextStaticAsset(url.pathname)) {
    event.respondWith(networkFirstStaticAsset(request));
    return;
  }

  if (isStaticAsset(url.pathname)) {
    event.respondWith(staleWhileRevalidate(request));
  }
});

self.addEventListener("sync", (event) => {
  if (event.tag === SYNC_TAG) {
    event.waitUntil(syncOutbox());
  }
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "SYNC_TRANSACTIONS") {
    event.waitUntil(syncOutbox());
  }

  if (event.data?.type === "CACHE_APP_SHELL") {
    event.waitUntil(cacheAppShell(event.data.assetUrls));
  }

  if (event.data?.type === "CLEAR_APP_CACHE") {
    event.waitUntil(clearAppShellCaches());
  }
});

async function networkFirstNavigation(request) {
  try {
    const response = await fetch(request);

    if (isCacheableNavigation(request, response)) {
      const cache = await caches.open(CACHE_VERSION);
      await cache.put(request, response.clone());
      await cache.put("/", response.clone());
    }

    return response;
  } catch {
    return (await caches.match(request))
      || (await caches.match("/"))
      || Response.error();
  }
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(CACHE_VERSION);
  const cached = await cache.match(request);
  const network = fetch(request).then((response) => {
    if (response.ok && !response.redirected) {
      void cache.put(request, response.clone());
    }

    return response;
  });

  return cached || network;
}

async function cacheAppShell(assetUrls = []) {
  const response = await fetch("/", { credentials: "include", cache: "reload" });

  if (isCacheableNavigation(new Request(new URL("/", self.location.origin)), response)) {
    const cache = await caches.open(CACHE_VERSION);
    await cache.put("/", response);
    await Promise.allSettled(
      assetUrls
        .filter((url) => typeof url === "string" && url.startsWith("/_next/static/"))
        .map((url) => cache.add(url)),
    );
  }
}

function isCacheableNavigation(request, response) {
  const requestUrl = new URL(request.url);
  const responseUrl = new URL(response.url || request.url);

  return response.ok
    && !response.redirected
    && requestUrl.pathname === "/"
    && responseUrl.pathname === "/"
    && (response.headers.get("content-type") || "").includes("text/html");
}

async function networkFirstStaticAsset(request) {
  const cache = await caches.open(CACHE_VERSION);

  try {
    const response = await fetch(request, { cache: "no-cache" });

    if (response.ok && !response.redirected) {
      await cache.put(request, response.clone());
    }

    return response;
  } catch {
    return (await cache.match(request)) || Response.error();
  }
}

async function clearAppShellCaches() {
  const keys = await caches.keys();
  await Promise.all(keys.filter((key) => key.startsWith(CACHE_PREFIX)).map((key) => caches.delete(key)));
}

async function activateServiceWorker() {
  const keys = await caches.keys();
  const staleKeys = keys.filter(
    (key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_VERSION,
  );

  await Promise.all(staleKeys.map((key) => caches.delete(key)));
  await self.clients.claim();

  if (staleKeys.length > 0) {
    await broadcast({ type: "APP_SHELL_UPDATED" });
  }
}

function isNextStaticAsset(pathname) {
  return pathname.startsWith("/_next/static/");
}

function isStaticAsset(pathname) {
  return pathname === "/manifest.webmanifest"
    || pathname === "/favicon.ico"
    || pathname === "/icon.svg"
    || pathname.startsWith("/icon-")
    || pathname.startsWith("/apple-touch-icon");
}

async function syncOutbox() {
  const items = await getAllOutboxItems();
  let synced = 0;
  let rejected = 0;

  for (const item of items) {
    const response = await fetch("/api/transactions/offline-sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(item),
    });
    const contentType = response.headers.get("content-type") || "";

    // 400은 이 항목 자체를 받을 수 없다는 뜻이다. 남겨 두고(화면에서 사유를 보여 준다) 다음 항목을 계속 보낸다.
    if (response.status === 400 && !response.redirected && contentType.includes("application/json")) {
      rejected += 1;
      continue;
    }

    if (!response.ok || !contentType.includes("application/json")) {
      throw new Error(`Offline sync failed with status ${response.status}`);
    }

    const result = await response.json();
    const acknowledged = result.clientTransactionId === item.clientTransactionId
      && (result.status === "saved" || result.status === "already_saved");

    if (!acknowledged) {
      throw new Error("Offline sync acknowledgement was invalid");
    }

    await deleteOutboxItem(item.clientTransactionId);
    synced += 1;
    await broadcast({ type: "OUTBOX_UPDATED" });
  }

  if (synced > 0) {
    await broadcast({ type: "TRANSACTIONS_SYNCED", synced });
  }

  if (rejected > 0) {
    // 화면이 다시 동기화해 받지 않은 사유를 표시하게 한다. 같은 항목을 반복 재시도하지 않도록 오류로 끝내지 않는다.
    await broadcast({ type: "OUTBOX_REJECTED", rejected });
  }
}

async function getAllOutboxItems() {
  const items = await runRequest("readonly", (store) => store.getAll());
  return items.sort((a, b) => a.queuedAt.localeCompare(b.queuedAt));
}

function deleteOutboxItem(clientTransactionId) {
  return runRequest("readwrite", (store) => store.delete(clientTransactionId));
}

function runRequest(mode, createRequest) {
  return new Promise((resolve, reject) => {
    openDatabase().then((database) => {
      try {
        const transaction = database.transaction(OUTBOX_STORE, mode);
        const request = createRequest(transaction.objectStore(OUTBOX_STORE));
        let result;

        request.onsuccess = () => {
          result = request.result;
        };
        request.onerror = () => reject(request.error || new Error("IndexedDB request failed"));
        transaction.oncomplete = () => {
          database.close();
          resolve(result);
        };
        transaction.onerror = () => {
          database.close();
          reject(transaction.error || new Error("IndexedDB transaction failed"));
        };
        transaction.onabort = () => {
          database.close();
          reject(transaction.error || new Error("IndexedDB transaction aborted"));
        };
      } catch (error) {
        database.close();
        reject(error);
      }
    }, reject);
  });
}

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    let blocked = false;

    request.onupgradeneeded = () => {
      const database = request.result;

      if (!database.objectStoreNames.contains(OUTBOX_STORE)) {
        database.createObjectStore(OUTBOX_STORE, { keyPath: "clientTransactionId" });
      }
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
    request.onerror = () => reject(request.error || new Error("IndexedDB open failed"));
    request.onblocked = () => {
      blocked = true;
      reject(new Error("IndexedDB open blocked"));
    };
  });
}

async function broadcast(message) {
  const clients = await self.clients.matchAll({ includeUncontrolled: true, type: "window" });
  clients.forEach((client) => client.postMessage(message));
}
