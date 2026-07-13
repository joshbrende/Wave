import {
  claimTrack,
  formatCommissionBadgeLabel,
  getCreatorInbox,
  getCreatorTracks,
  getMe,
  publishTrack,
  upsertCreatorProfile,
} from '../src/api/creator';

describe('creator API helpers', () => {
  test('loads the current user profile', async () => {
    const api = jest.fn().mockResolvedValue({
      id: 'user_1',
      displayName: 'Creator One',
      creatorProfile: null,
    });

    await expect(getMe(api)).resolves.toMatchObject({
      id: 'user_1',
      creatorProfile: null,
    });
    expect(api).toHaveBeenCalledWith('/v1/me');
  });

  test('upserts creator profile day-job story', async () => {
    const api = jest.fn().mockResolvedValue({
      id: 'profile_1',
      bio: 'Synth maker',
      dayJob: 'Night bus mechanic',
    });

    await expect(
      upsertCreatorProfile(api, {
        bio: 'Synth maker',
        dayJob: 'Night bus mechanic',
      }),
    ).resolves.toMatchObject({
      bio: 'Synth maker',
      dayJob: 'Night bus mechanic',
    });
    expect(api).toHaveBeenCalledWith('/v1/me/creator-profile', {
      method: 'POST',
      body: JSON.stringify({
        bio: 'Synth maker',
        dayJob: 'Night bus mechanic',
      }),
    });
  });

  test('loads library and inbox tracks', async () => {
    const api = jest
      .fn()
      .mockResolvedValueOnce([{ id: 'track-1', title: 'Neon Pulse' }])
      .mockResolvedValueOnce([{ id: 'track-2', title: 'Warehouse Dawn' }]);

    await expect(getCreatorTracks(api)).resolves.toEqual([
      expect.objectContaining({ id: 'track-1' }),
    ]);
    await expect(getCreatorInbox(api)).resolves.toEqual([
      expect.objectContaining({ id: 'track-2' }),
    ]);
    expect(api).toHaveBeenNthCalledWith(1, '/v1/creator/tracks');
    expect(api).toHaveBeenNthCalledWith(2, '/v1/creator/inbox');
  });

  test('formats commission badge labels without leaking pre-release winners', () => {
    expect(
      formatCommissionBadgeLabel({
        campaignId: 'campaign-1',
        status: 'voting_open',
        badge: 'voting',
      }),
    ).toBe('Commission voting');
    expect(
      formatCommissionBadgeLabel({
        campaignId: 'campaign-1',
        status: 'artist_confirmed',
        badge: 'commissioned_tba',
      }),
    ).toBe('Commissioned (artist TBA)');
    expect(
      formatCommissionBadgeLabel({
        campaignId: 'campaign-2',
        status: 'released',
        badge: 'released',
        winnerDisplayName: 'Artist B',
      }),
    ).toBe('Released · Artist B');
  });

  test('claims and publishes tracks', async () => {
    const api = jest
      .fn()
      .mockResolvedValueOnce({ status: 'verified', trackId: 'track-1' })
      .mockResolvedValueOnce({ id: 'track-1', status: 'PUBLISHED' });

    await expect(claimTrack(api, 'track-1')).resolves.toMatchObject({
      status: 'verified',
    });
    await expect(publishTrack(api, 'track-1')).resolves.toMatchObject({
      status: 'PUBLISHED',
    });
    expect(api).toHaveBeenNthCalledWith(1, '/v1/claims', {
      method: 'POST',
      body: JSON.stringify({ trackId: 'track-1' }),
    });
    expect(api).toHaveBeenNthCalledWith(2, '/v1/catalog/tracks/track-1/publish', {
      method: 'POST',
    });
  });
});
