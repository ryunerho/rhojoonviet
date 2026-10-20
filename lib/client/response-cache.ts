type ResponseCacheEntry<T> = {
  data: T;
  updatedAt: number;
};

const responseCache = new Map<string, ResponseCacheEntry<unknown>>();

export function getCachedResponse<T>(key: string) {
  return responseCache.get(key) as ResponseCacheEntry<T> | undefined;
}

export function setCachedResponse<T>(key: string, data: T) {
  responseCache.set(key, {
    data,
    updatedAt: Date.now(),
  });
}

export function isCachedResponseFresh(entry: ResponseCacheEntry<unknown>, maxAgeMs: number) {
  return Date.now() - entry.updatedAt < maxAgeMs;
}

export function deleteCachedResponses(matches: (key: string) => boolean) {
  for (const key of responseCache.keys()) {
    if (matches(key)) {
      responseCache.delete(key);
    }
  }
}

export function updateCachedResponses<T>(
  matches: (key: string) => boolean,
  update: (data: T) => T | undefined,
) {
  for (const [key, entry] of responseCache.entries()) {
    if (!matches(key)) {
      continue;
    }

    const next = update(entry.data as T);
    if (next !== undefined) {
      responseCache.set(key, { data: next, updatedAt: Date.now() });
    }
  }
}
