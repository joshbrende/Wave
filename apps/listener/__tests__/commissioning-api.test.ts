import { canShowWinner, createCommissionApi, isVotingOpen } from '../src/api/commissioning';

const api = jest.fn();

describe('createCommissionApi', () => {
  beforeEach(() => {
    api.mockReset();
  });

  test('loads active campaigns and campaign detail', async () => {
    api.mockResolvedValueOnce([{ id: 'campaign-1', status: 'voting_open' }]);
    api.mockResolvedValueOnce({ id: 'campaign-1', status: 'voting_open', shortlist: [] });
    const commissionApi = createCommissionApi(api);

    await commissionApi.listActiveCampaigns();
    await commissionApi.getCampaign('campaign-1');

    expect(api).toHaveBeenNthCalledWith(1, '/v1/commission/campaigns/active');
    expect(api).toHaveBeenNthCalledWith(2, '/v1/commission/campaigns/campaign-1');
  });

  test('casts votes and starts boost Checkout', async () => {
    api.mockResolvedValue({});
    const commissionApi = createCommissionApi(api);

    await commissionApi.castVote('campaign-1', 'entry-a');
    await commissionApi.createBoost('campaign-1', 'entry-b', 500);

    expect(api).toHaveBeenNthCalledWith(1, '/v1/commission/campaigns/campaign-1/votes', {
      body: JSON.stringify({ shortlistEntryId: 'entry-a' }),
      method: 'POST',
    });
    expect(api).toHaveBeenNthCalledWith(2, '/v1/commission/campaigns/campaign-1/boosts', {
      body: JSON.stringify({ amountCents: 500, shortlistEntryId: 'entry-b' }),
      method: 'POST',
    });
  });

  test('only reveals winner when campaign is released', () => {
    expect(
      canShowWinner({
        status: 'artist_confirmed',
        winner: { id: 'entry-a', displayName: 'Artist A' },
      }),
    ).toBe(false);
    expect(
      canShowWinner({
        status: 'released',
        winner: { id: 'entry-a', displayName: 'Artist A' },
      }),
    ).toBe(true);
    expect(isVotingOpen({ status: 'voting_open' })).toBe(true);
    expect(isVotingOpen({ status: 'released' })).toBe(false);
  });
});
