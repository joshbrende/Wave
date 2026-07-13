export const shortlist = [
  {
    id: 'entry-a',
    displayName: 'Artist A',
    sortOrder: 0,
    preCommitted: false,
    declined: false,
  },
  {
    id: 'entry-b',
    displayName: 'Artist B',
    sortOrder: 1,
    preCommitted: false,
    declined: false,
  },
  {
    id: 'entry-c',
    displayName: 'Artist C',
    sortOrder: 2,
    preCommitted: false,
    declined: false,
  },
];

export function buildCampaign(overrides: Record<string, unknown> = {}) {
  return {
    id: 'campaign-1',
    trackId: 'track-1',
    status: 'voting_open',
    winnerShortlistId: null,
    declineOfferIndex: 0,
    votingClosesAt: null,
    createdAt: new Date('2026-07-13T00:00:00.000Z'),
    updatedAt: new Date('2026-07-13T00:00:00.000Z'),
    shortlist,
    votes: [],
    boosts: [],
    winnerShortlist: null,
    ...overrides,
  };
}
