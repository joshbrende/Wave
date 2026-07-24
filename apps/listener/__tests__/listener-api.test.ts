import {
  createListenerApi,
  makePlaybackEventBody,
  shouldShowCommissionBadge,
} from '../src/api/listener';
import { clearSwrCacheForTests } from '../src/api/swr';

const api = jest.fn();

describe('createListenerApi', () => {
  beforeEach(() => {
    api.mockReset();
    clearSwrCacheForTests();
  });

  test('fetches browse catalog with selected category and search query', async () => {
    api.mockResolvedValueOnce([{ id: 'track-1' }]);
    const listenerApi = createListenerApi(api);

    await listenerApi.listCatalogTracks({ category: 'neon-soul', q: 'dream pop' });

    expect(api).toHaveBeenCalledWith('/v1/catalog/tracks?category=neon-soul&q=dream+pop');
  });

  test('creates a system share with its track id', async () => {
    api.mockResolvedValue({});
    const listenerApi = createListenerApi(api);

    await listenerApi.createShare({ trackId: 'track-1', channel: 'system' });

    expect(api).toHaveBeenCalledWith('/v1/listener/shares', {
      body: JSON.stringify({ trackId: 'track-1', channel: 'system' }),
      method: 'POST',
    });
  });

  test('requests playback sessions, progress events, saves, ratings, and follows', async () => {
    api.mockResolvedValue({});
    const listenerApi = createListenerApi(api);

    await listenerApi.createPlaybackSession('track-1');
    await listenerApi.recordPlaybackEvent(makePlaybackEventBody('track-1', 'session-1', 3210, 'device-1'));
    await listenerApi.toggleSave('track-1');
    await listenerApi.rateTrack('track-1', 5);
    await listenerApi.toggleFollow('creator-1');
    await listenerApi.listFollows();

    expect(api).toHaveBeenNthCalledWith(1, '/v1/playback/sessions', {
      body: JSON.stringify({ trackId: 'track-1' }),
      method: 'POST',
    });
    expect(api).toHaveBeenNthCalledWith(2, '/v1/playback/events', {
      body: JSON.stringify({
        trackId: 'track-1',
        sessionId: 'session-1',
        progressMs: 3210,
        deviceHash: 'device-1',
      }),
      method: 'POST',
    });
    expect(api).toHaveBeenNthCalledWith(3, '/v1/listener/saves', {
      body: JSON.stringify({ trackId: 'track-1' }),
      method: 'POST',
    });
    expect(api).toHaveBeenNthCalledWith(4, '/v1/listener/ratings', {
      body: JSON.stringify({ score: 5, trackId: 'track-1' }),
      method: 'POST',
    });
    expect(api).toHaveBeenNthCalledWith(5, '/v1/listener/follows', {
      body: JSON.stringify({ creatorProfileId: 'creator-1' }),
      method: 'POST',
    });
    expect(api).toHaveBeenNthCalledWith(6, '/v1/listener/follows');
  });

  test('fetches and casts votes for a catalog track', async () => {
    api.mockResolvedValue({ voteCount: 3, hasVoted: true });
    const listenerApi = createListenerApi(api);

    await listenerApi.getTrackVotes('track-1');
    await listenerApi.castTrackVote('track-1');

    expect(api).toHaveBeenNthCalledWith(1, '/v1/listener/tracks/track-1/votes');
    expect(api).toHaveBeenNthCalledWith(2, '/v1/listener/tracks/track-1/votes', {
      body: JSON.stringify({}),
      method: 'POST',
    });
  });

  test('identifies commission badge statuses', () => {
    expect(shouldShowCommissionBadge('COMMISSION_ELIGIBLE')).toBe(true);
    expect(shouldShowCommissionBadge('COMMISSIONED')).toBe(true);
    expect(shouldShowCommissionBadge('PUBLISHED')).toBe(false);
  });
});
