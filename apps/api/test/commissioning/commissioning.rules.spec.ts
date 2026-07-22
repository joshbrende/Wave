import { describe, expect, it } from 'vitest';
import {
  MAX_BOOST_CENTS,
  MAX_BOOST_WEIGHT_PER_USER,
  MIN_BOOST_CENTS,
  SUBSCRIBER_VOTE_WEIGHT,
  assertBoostAmountCents,
  boostStatusesCountingTowardCap,
  cappedBoostAdd,
  nextDeclineIndex,
  pickWinnerEntryId,
  publicCampaignDto,
  sumBoostWeightTowardCap,
  voteWeight,
} from '../../src/commissioning/commissioning.rules';

describe('voteWeight', () => {
  it('returns 1 for free listeners and 3 for subscribers', () => {
    expect(voteWeight(false)).toBe(1);
    expect(voteWeight(true)).toBe(SUBSCRIBER_VOTE_WEIGHT);
  });
});

describe('cappedBoostAdd', () => {
  it('limits requested boost weight to the remaining cap', () => {
    expect(cappedBoostAdd(4, 2, MAX_BOOST_WEIGHT_PER_USER)).toBe(3);
    expect(cappedBoostAdd(10, 5, MAX_BOOST_WEIGHT_PER_USER)).toBe(0);
    expect(cappedBoostAdd(2, 0, MAX_BOOST_WEIGHT_PER_USER)).toBe(2);
  });
});

describe('assertBoostAmountCents', () => {
  it('rejects amounts below min and above max', () => {
    expect(() => assertBoostAmountCents(50)).toThrow();
    expect(() => assertBoostAmountCents(6000)).toThrow();
    expect(assertBoostAmountCents(100)).toBe(100);
    expect(MIN_BOOST_CENTS).toBe(100);
    expect(MAX_BOOST_CENTS).toBe(5000);
  });
});

describe('sumBoostWeightTowardCap', () => {
  it('counts recorded and pending_payment toward cap, ignores canceled', () => {
    expect(boostStatusesCountingTowardCap).toEqual(
      expect.arrayContaining(['recorded', 'pending_payment']),
    );
    const used = sumBoostWeightTowardCap([
      { weightAdd: 2, status: 'recorded' },
      { weightAdd: 2, status: 'pending_payment' },
      { weightAdd: 5, status: 'canceled' },
    ]);
    expect(used).toBe(4);
  });
});

describe('publicCampaignDto', () => {
  const baseCampaign = {
    id: 'campaign-1',
    trackId: 'track-1',
    status: 'voting_open',
    winnerShortlistId: 'artist-secret',
    declineOfferIndex: 0,
    votingClosesAt: null,
    createdAt: new Date('2026-07-13T00:00:00.000Z'),
    updatedAt: new Date('2026-07-13T00:00:00.000Z'),
    shortlist: [
      {
        id: 'artist-a',
        displayName: 'Artist A',
        sortOrder: 0,
        preCommitted: false,
        declined: false,
      },
      {
        id: 'artist-secret',
        displayName: 'Secret Winner',
        sortOrder: 1,
        preCommitted: false,
        declined: false,
      },
    ],
    votes: [{ shortlistEntryId: 'artist-secret', weight: 5 }],
    boosts: [],
    winnerShortlist: {
      id: 'artist-secret',
      displayName: 'Secret Winner',
    },
  };

  it('never exposes winnerShortlistId and hides winner pre-release', () => {
    const dto = publicCampaignDto(baseCampaign, { includeWinner: false });

    expect(dto).not.toHaveProperty('winnerShortlistId');
    expect(dto.winner).toBeUndefined();
    expect(dto.tallies).toEqual({
      'artist-a': 0,
      'artist-secret': 5,
    });
  });

  it('includes winner display name only when released', () => {
    const dto = publicCampaignDto(
      { ...baseCampaign, status: 'released' },
      { includeWinner: true },
    );

    expect(dto.winner).toEqual({
      id: 'artist-secret',
      displayName: 'Secret Winner',
    });
  });
});

describe('nextDeclineIndex', () => {
  it('returns the next offer index or voided when exhausted', () => {
    expect(nextDeclineIndex(0, 3)).toBe(1);
    expect(nextDeclineIndex(1, 3)).toBe(2);
    expect(nextDeclineIndex(2, 3)).toBe('voided');
  });
});

describe('pickWinnerEntryId', () => {
  it('picks the highest tally and ignores declined entries', () => {
    const shortlist = [
      {
        id: 'artist-a',
        displayName: 'Artist A',
        sortOrder: 0,
        preCommitted: false,
        declined: true,
      },
      {
        id: 'artist-b',
        displayName: 'Artist B',
        sortOrder: 1,
        preCommitted: false,
        declined: false,
      },
    ];

    expect(
      pickWinnerEntryId(shortlist, [{ shortlistEntryId: 'artist-a', weight: 9 }], []),
    ).toBe('artist-b');
    expect(
      pickWinnerEntryId(
        shortlist,
        [
          { shortlistEntryId: 'artist-a', weight: 1 },
          { shortlistEntryId: 'artist-b', weight: 4 },
        ],
        [],
      ),
    ).toBe('artist-b');
  });
});
