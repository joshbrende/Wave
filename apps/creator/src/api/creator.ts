export type ApiClient = <T>(path: string, init?: RequestInit) => Promise<T>;

export type CreatorProfile = {
  id: string;
  userId: string;
  bio: string | null;
  dayJob: string | null;
  verified: boolean;
};

export type CurrentUser = {
  id: string;
  displayName: string | null;
  email: string | null;
  creatorProfile: CreatorProfile | null;
};

export type CreatorProfilePayload = {
  bio?: string;
  dayJob?: string;
};

export type TrackStatus =
  | 'INGESTED'
  | 'UNCLAIMED'
  | 'ATTRIBUTED'
  | 'PUBLISHED'
  | 'CONTESTED'
  | 'COMMISSION_ELIGIBLE'
  | 'COMMISSIONED'
  | 'COMMISSION_RELEASED';

export type CreatorCommissionBadge = 'voting' | 'commissioned_tba' | 'released';

export type CreatorCommissionSummary = {
  campaignId: string;
  status: string;
  badge: CreatorCommissionBadge;
  winnerDisplayName?: string;
};

export type CreatorTrack = {
  id: string;
  title: string;
  status: TrackStatus;
  aiOrigin: boolean;
  createdAt?: string;
  partner?: {
    id?: string;
    name: string;
    brandingName?: string | null;
    slug?: string;
  } | null;
  commission?: CreatorCommissionSummary | null;
};

export type ClaimTrackResult =
  | { status: 'contested' }
  | { status: 'partner_attributed' }
  | { status: 'verified'; trackId: string; claimId?: string };

export type CreatorStats = {
  plays7d: number;
  trackCount: number;
  publishedCount: number;
};

export type LedgerStatus = 'PENDING' | 'PAYABLE' | 'PAID' | 'HELD' | 'REFUNDED';

export type CreatorPayouts = {
  totals: Record<LedgerStatus, number>;
};

export function getMe(api: ApiClient) {
  return api<CurrentUser>('/v1/me');
}

export function upsertCreatorProfile(api: ApiClient, payload: CreatorProfilePayload) {
  return api<CreatorProfile>('/v1/me/creator-profile', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateCreatorProfile(api: ApiClient, payload: CreatorProfilePayload) {
  return api<CreatorProfile>('/v1/me/creator-profile', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function getCreatorTracks(api: ApiClient) {
  return api<CreatorTrack[]>('/v1/creator/tracks');
}

export function getCreatorInbox(api: ApiClient) {
  return api<CreatorTrack[]>('/v1/creator/inbox');
}

export function getCreatorStats(api: ApiClient) {
  return api<CreatorStats>('/v1/creator/stats');
}

export function getCreatorPayouts(api: ApiClient) {
  return api<CreatorPayouts>('/v1/creator/payouts');
}

export function claimTrack(api: ApiClient, trackId: string) {
  return api<ClaimTrackResult>('/v1/claims', {
    method: 'POST',
    body: JSON.stringify({ trackId }),
  });
}

export function publishTrack(api: ApiClient, trackId: string) {
  return api<Pick<CreatorTrack, 'id' | 'status' | 'aiOrigin'>>(
    `/v1/catalog/tracks/${encodeURIComponent(trackId)}/publish`,
    {
      method: 'POST',
    },
  );
}

export function formatCommissionBadgeLabel(commission?: CreatorCommissionSummary | null) {
  if (!commission) {
    return null;
  }

  if (commission.badge === 'voting') {
    return 'Commission voting';
  }

  if (commission.badge === 'commissioned_tba') {
    return 'Commissioned (artist TBA)';
  }

  if (commission.badge === 'released') {
    return commission.winnerDisplayName
      ? `Released · ${commission.winnerDisplayName}`
      : 'Released';
  }

  return null;
}
