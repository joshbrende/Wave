import { clearSwrCacheForTests, getOrRevalidate } from '../src/api/swr';

describe('getOrRevalidate', () => {
  beforeEach(() => {
    clearSwrCacheForTests();
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-07-24T12:00:00.000Z'));
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  test('awaits fetcher on cache miss and returns its value', async () => {
    const fetcher = jest.fn().mockResolvedValue('fresh');

    await expect(getOrRevalidate('k', fetcher)).resolves.toBe('fresh');
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  test('returns soft-fresh cache without refetching', async () => {
    const fetcher = jest.fn().mockResolvedValue('v1');
    await getOrRevalidate('k', fetcher, { softTtlMs: 30_000, hardTtlMs: 120_000 });

    fetcher.mockResolvedValue('v2');
    jest.setSystemTime(new Date('2026-07-24T12:00:20.000Z'));

    await expect(getOrRevalidate('k', fetcher, { softTtlMs: 30_000, hardTtlMs: 120_000 })).resolves.toBe(
      'v1',
    );
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  test('soft-expired hard-valid returns stale and revalidates in background', async () => {
    let resolveFetch!: (value: string) => void;
    const fetcher = jest
      .fn()
      .mockResolvedValueOnce('v1')
      .mockImplementationOnce(
        () =>
          new Promise<string>((resolve) => {
            resolveFetch = resolve;
          }),
      );

    await getOrRevalidate('k', fetcher, { softTtlMs: 30_000, hardTtlMs: 120_000 });
    jest.setSystemTime(new Date('2026-07-24T12:00:45.000Z'));

    const stale = await getOrRevalidate('k', fetcher, { softTtlMs: 30_000, hardTtlMs: 120_000 });
    expect(stale).toBe('v1');
    expect(fetcher).toHaveBeenCalledTimes(2);

    resolveFetch('v2');
    await Promise.resolve();
    await Promise.resolve();

    await expect(getOrRevalidate('k', fetcher, { softTtlMs: 30_000, hardTtlMs: 120_000 })).resolves.toBe(
      'v2',
    );
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  test('hard-expired awaits a new fetch', async () => {
    const fetcher = jest.fn().mockResolvedValueOnce('v1').mockResolvedValueOnce('v2');
    await getOrRevalidate('k', fetcher, { softTtlMs: 30_000, hardTtlMs: 120_000 });

    jest.setSystemTime(new Date('2026-07-24T12:03:00.000Z'));

    await expect(getOrRevalidate('k', fetcher, { softTtlMs: 30_000, hardTtlMs: 120_000 })).resolves.toBe(
      'v2',
    );
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  test('force always awaits fetcher even within soft TTL', async () => {
    const fetcher = jest.fn().mockResolvedValueOnce('v1').mockResolvedValueOnce('v2');
    await getOrRevalidate('k', fetcher, { softTtlMs: 30_000, hardTtlMs: 120_000 });

    await expect(
      getOrRevalidate('k', fetcher, { softTtlMs: 30_000, hardTtlMs: 120_000, force: true }),
    ).resolves.toBe('v2');
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  test('dedupes concurrent inflight fetches for the same key', async () => {
    let resolveFetch!: (value: string) => void;
    const fetcher = jest.fn(
      () =>
        new Promise<string>((resolve) => {
          resolveFetch = resolve;
        }),
    );

    const a = getOrRevalidate('k', fetcher);
    const b = getOrRevalidate('k', fetcher);
    expect(fetcher).toHaveBeenCalledTimes(1);

    resolveFetch('shared');
    await expect(Promise.all([a, b])).resolves.toEqual(['shared', 'shared']);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});
