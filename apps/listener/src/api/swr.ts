export type SwrOptions = {
  softTtlMs?: number; // default 30_000
  hardTtlMs?: number; // default 120_000
  force?: boolean;
};

type CacheEntry<T> = {
  data: T;
  fetchedAt: number;
};

const DEFAULT_SOFT_TTL_MS = 30_000;
const DEFAULT_HARD_TTL_MS = 120_000;

const cache = new Map<string, CacheEntry<unknown>>();
const inflight = new Map<string, Promise<unknown>>();

export function clearSwrCacheForTests(): void {
  cache.clear();
  inflight.clear();
}

export function getOrRevalidate<T>(
  key: string,
  fetcher: () => Promise<T>,
  opts?: SwrOptions,
): Promise<T> {
  const softTtlMs = opts?.softTtlMs ?? DEFAULT_SOFT_TTL_MS;
  const hardTtlMs = opts?.hardTtlMs ?? DEFAULT_HARD_TTL_MS;
  const force = opts?.force === true;
  const now = Date.now();
  const entry = cache.get(key) as CacheEntry<T> | undefined;

  if (!force && entry && now <= entry.fetchedAt + softTtlMs) {
    return Promise.resolve(entry.data);
  }

  if (!force && entry && now <= entry.fetchedAt + hardTtlMs) {
    if (!inflight.has(key)) {
      const refresh = runFetcher(key, fetcher);
      void refresh.catch(() => undefined);
    }
    return Promise.resolve(entry.data);
  }

  const existing = inflight.get(key) as Promise<T> | undefined;
  if (existing) {
    return existing;
  }

  return runFetcher(key, fetcher);
}

function runFetcher<T>(key: string, fetcher: () => Promise<T>): Promise<T> {
  const promise = fetcher()
    .then((data) => {
      cache.set(key, { data, fetchedAt: Date.now() });
      return data;
    })
    .finally(() => {
      if (inflight.get(key) === promise) {
        inflight.delete(key);
      }
    });

  inflight.set(key, promise);
  return promise;
}
