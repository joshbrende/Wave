export const DEFAULT_VOTE_WEIGHT = 1;
export const SUBSCRIBER_VOTE_WEIGHT = 3;
export const MAX_BOOST_WEIGHT_PER_USER = 5;
export const MIN_BOOST_CENTS = 100;
export const MAX_BOOST_CENTS = 5000;
export const boostStatusesCountingTowardCap = ['recorded', 'pending_payment'] as const;

export type ShortlistEntryRecord = {
  id: string;
  displayName: string;
  sortOrder: number;
  preCommitted: boolean;
  declined: boolean;
  invitedAt?: Date | null;
};

export type VoteRecord = {
  shortlistEntryId: string;
  weight: number;
};

export type BoostRecord = {
  shortlistEntryId: string;
  weightAdd: number;
  status: string;
};

export type CampaignRecord = {
  id: string;
  trackId: string;
  status: string;
  winnerShortlistId?: string | null;
  declineOfferIndex: number;
  votingClosesAt?: Date | null;
  createdAt: Date;
  updatedAt?: Date;
  shortlist: ShortlistEntryRecord[];
  votes?: VoteRecord[];
  boosts?: BoostRecord[];
  winnerShortlist?: { id: string; displayName: string } | null;
};

export type PublicCampaignDto = {
  id: string;
  trackId: string;
  status: string;
  declineOfferIndex: number;
  votingClosesAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  shortlist: ShortlistEntryRecord[];
  tallies: Record<string, number>;
  winner?: { id: string; displayName: string };
};

export function voteWeight(isSubscriber: boolean): number {
  return isSubscriber ? SUBSCRIBER_VOTE_WEIGHT : DEFAULT_VOTE_WEIGHT;
}

export function assertBoostAmountCents(amountCents: number): number {
  if (!Number.isInteger(amountCents) || amountCents < MIN_BOOST_CENTS) {
    throw new Error(`Boost amount must be at least ${MIN_BOOST_CENTS} cents`);
  }

  if (amountCents > MAX_BOOST_CENTS) {
    throw new Error(`Boost amount must be at most ${MAX_BOOST_CENTS} cents`);
  }

  return amountCents;
}

export function boostWeightFromAmount(amountCents: number): number {
  if (amountCents <= 0) {
    return 0;
  }

  return Math.max(1, Math.floor(amountCents / 100));
}

export function sumBoostWeightTowardCap(
  boosts: Array<{ weightAdd: number; status: string }>,
): number {
  return boosts
    .filter((boost) =>
      (boostStatusesCountingTowardCap as readonly string[]).includes(boost.status),
    )
    .reduce((sum, boost) => sum + boost.weightAdd, 0);
}

export function cappedBoostAdd(
  requested: number,
  alreadyUsed: number,
  cap: number = MAX_BOOST_WEIGHT_PER_USER,
): number {
  const remaining = cap - alreadyUsed;
  if (remaining <= 0) {
    return 0;
  }

  return Math.min(requested, remaining);
}

export function computeTallies(
  shortlist: ShortlistEntryRecord[],
  votes: VoteRecord[] = [],
  boosts: BoostRecord[] = [],
): Record<string, number> {
  const tallies: Record<string, number> = {};

  for (const entry of shortlist) {
    tallies[entry.id] = 0;
  }

  for (const vote of votes) {
    if (tallies[vote.shortlistEntryId] === undefined) {
      continue;
    }

    tallies[vote.shortlistEntryId] += vote.weight;
  }

  for (const boost of boosts) {
    if (boost.status !== 'recorded') {
      continue;
    }

    if (tallies[boost.shortlistEntryId] === undefined) {
      continue;
    }

    tallies[boost.shortlistEntryId] += boost.weightAdd;
  }

  return tallies;
}

export function pickWinnerEntryId(
  shortlist: ShortlistEntryRecord[],
  votes: VoteRecord[] = [],
  boosts: BoostRecord[] = [],
): string | null {
  const eligible = shortlist.filter((entry) => !entry.declined);
  if (!eligible.length) {
    return null;
  }

  const tallies = computeTallies(eligible, votes, boosts);
  const sorted = [...eligible].sort((left, right) => {
    const tallyDiff = (tallies[right.id] ?? 0) - (tallies[left.id] ?? 0);
    if (tallyDiff !== 0) {
      return tallyDiff;
    }

    return left.sortOrder - right.sortOrder;
  });

  return sorted[0]?.id ?? null;
}

export function publicCampaignDto(
  campaign: CampaignRecord,
  options: { includeWinner: boolean },
): PublicCampaignDto {
  const tallies = computeTallies(
    campaign.shortlist,
    campaign.votes ?? [],
    campaign.boosts ?? [],
  );

  const dto: PublicCampaignDto = {
    id: campaign.id,
    trackId: campaign.trackId,
    status: campaign.status,
    declineOfferIndex: campaign.declineOfferIndex,
    votingClosesAt: campaign.votingClosesAt ?? null,
    createdAt: campaign.createdAt,
    updatedAt: campaign.updatedAt ?? campaign.createdAt,
    shortlist: campaign.shortlist.map((entry) => ({
      id: entry.id,
      displayName: entry.displayName,
      sortOrder: entry.sortOrder,
      preCommitted: entry.preCommitted,
      declined: entry.declined,
      invitedAt: entry.invitedAt ?? null,
    })),
    tallies,
  };

  if (options.includeWinner && campaign.winnerShortlist) {
    dto.winner = {
      id: campaign.winnerShortlist.id,
      displayName: campaign.winnerShortlist.displayName,
    };
  }

  return dto;
}

export function nextDeclineIndex(
  current: number,
  shortlistLength: number,
): number | 'voided' {
  const next = current + 1;
  if (next >= shortlistLength) {
    return 'voided';
  }

  return next;
}
