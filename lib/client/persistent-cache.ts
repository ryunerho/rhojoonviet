type PersistedEntry<T> = {
  data: T;
  updatedAt: number;
};

const STORAGE_PREFIX = "rhojoonviet.cache.v1:";
const MAX_ENTRIES = 5;
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

function storage() {
  if (typeof window === "undefined") {
    return null;
  }

  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function storageKey(key: string) {
  return `${STORAGE_PREFIX}${key}`;
}

export function readPersistedEntry<T>(key: string): PersistedEntry<T> | null {
  const store = storage();

  if (!store) {
    return null;
  }

  try {
    const raw = store.getItem(storageKey(key));
    if (!raw) {
      return null;
    }

    const parsed = JSON.parse(raw) as Partial<PersistedEntry<T>>;
    if (!parsed || typeof parsed.updatedAt !== "number" || parsed.data === undefined) {
      return null;
    }

    if (Date.now() - parsed.updatedAt > MAX_AGE_MS) {
      store.removeItem(storageKey(key));
      return null;
    }

    return { data: parsed.data as T, updatedAt: parsed.updatedAt };
  } catch {
    return null;
  }
}

export function writePersistedEntry<T>(key: string, data: T) {
  const store = storage();

  if (!store) {
    return;
  }

  try {
    store.setItem(storageKey(key), JSON.stringify({ data, updatedAt: Date.now() } satisfies PersistedEntry<T>));
    pruneOldest(store);
  } catch {
    // 저장 공간이 가득 찼거나 사용할 수 없으면 메모리 캐시만 사용한다.
  }
}

// 저장 직후 낙관적으로 갱신할 때 사용한다. updatedAt은 그대로 두어 다음 조회에서 서버로 재검증되게 한다.
export function updatePersistedEntries<T>(matches: (key: string) => boolean, update: (data: T) => T | undefined) {
  const store = storage();

  if (!store) {
    return;
  }

  try {
    const targetKeys: string[] = [];
    for (let index = 0; index < store.length; index += 1) {
      const fullKey = store.key(index);
      if (fullKey?.startsWith(STORAGE_PREFIX) && matches(fullKey.slice(STORAGE_PREFIX.length))) {
        targetKeys.push(fullKey.slice(STORAGE_PREFIX.length));
      }
    }

    targetKeys.forEach((key) => {
      const entry = readPersistedEntry<T>(key);
      if (!entry) {
        return;
      }

      const next = update(entry.data);
      if (next !== undefined) {
        store.setItem(storageKey(key), JSON.stringify({ data: next, updatedAt: entry.updatedAt } satisfies PersistedEntry<T>));
      }
    });
  } catch {
    // 무시: 다음 조회에서 네트워크로 대체된다.
  }
}

export function deletePersistedEntries(matches: (key: string) => boolean) {
  const store = storage();

  if (!store) {
    return;
  }

  try {
    const staleKeys: string[] = [];
    for (let index = 0; index < store.length; index += 1) {
      const fullKey = store.key(index);
      if (fullKey?.startsWith(STORAGE_PREFIX) && matches(fullKey.slice(STORAGE_PREFIX.length))) {
        staleKeys.push(fullKey);
      }
    }
    staleKeys.forEach((fullKey) => store.removeItem(fullKey));
  } catch {
    // 무시: 다음 조회에서 네트워크로 대체된다.
  }
}

function pruneOldest(store: Storage) {
  const entries: { fullKey: string; updatedAt: number }[] = [];

  for (let index = 0; index < store.length; index += 1) {
    const fullKey = store.key(index);
    if (!fullKey?.startsWith(STORAGE_PREFIX)) {
      continue;
    }

    try {
      const parsed = JSON.parse(store.getItem(fullKey) ?? "") as Partial<PersistedEntry<unknown>>;
      entries.push({ fullKey, updatedAt: typeof parsed.updatedAt === "number" ? parsed.updatedAt : 0 });
    } catch {
      entries.push({ fullKey, updatedAt: 0 });
    }
  }

  if (entries.length <= MAX_ENTRIES) {
    return;
  }

  entries
    .sort((left, right) => left.updatedAt - right.updatedAt)
    .slice(0, entries.length - MAX_ENTRIES)
    .forEach((entry) => store.removeItem(entry.fullKey));
}
