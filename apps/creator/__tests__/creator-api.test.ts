import { getMe, upsertCreatorProfile } from '../src/api/creator';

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
});
