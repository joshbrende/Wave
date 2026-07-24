import { auth } from '@clerk/nextjs/server';
import { ApiUnavailableError } from '@/src/lib/api-errors';
import type { Category, GenerationPlatformRef, TrackOutputClass } from '@/src/lib/api';

export type MeUser = {
  id: string;
  clerkUserId: string;
  email: string | null;
  displayName: string | null;
  roles: string[];
  creatorProfile?: {
    bio: string | null;
    dayJob: string | null;
  } | null;
};

type ApiErrorBody = {
  message?: string | string[];
  error?: string;
};

function normalizeBaseUrl(baseUrl: string) {
  return baseUrl.replace(/\/$/, '');
}

function parseErrorMessage(body: string, fallback: string) {
  if (!body) return fallback;
  try {
    const parsed = JSON.parse(body) as ApiErrorBody;
    if (Array.isArray(parsed.message)) return parsed.message.join(', ');
    return parsed.message || parsed.error || body;
  } catch {
    return body;
  }
}

export function getApiBaseUrl() {
  return process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000';
}

// Rate limits key by Clerk user when Authorization is forwarded.
// Do not strip the bearer token — BFF shares one server IP and must not rely on IP buckets for authed users.
export async function createServerApiClient() {
  const { getToken } = await auth();

  return async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
    const token = await getToken();
    const headers = new Headers(init.headers);

    if (!headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }

    let res: Response;
    try {
      res = await fetch(`${normalizeBaseUrl(getApiBaseUrl())}${path}`, {
        ...init,
        headers,
        cache: 'no-store',
      });
    } catch {
      throw new ApiUnavailableError(
        `Could not reach Wave API at ${normalizeBaseUrl(getApiBaseUrl())}`,
        'offline',
      );
    }

    if (!res.ok) {
      const body = await res.text();
      const message = parseErrorMessage(body, res.statusText);
      if (res.status === 429) {
        throw new Error(message || 'Rate limit exceeded. Try again shortly.');
      }
      throw new Error(message);
    }

    if (res.status === 204) {
      return undefined as T;
    }

    return res.json() as Promise<T>;
  };
}

export type PlaybackSession = {
  sessionId: string;
  trackId: string;
  signedUrl: string;
  expiresAt: string;
};

export async function fetchMe() {
  const api = await createServerApiClient();
  return api<MeUser>('/v1/me');
}

export async function createPlaybackSession(trackId: string) {
  const api = await createServerApiClient();
  return api<PlaybackSession>('/v1/playback/sessions', {
    method: 'POST',
    body: JSON.stringify({ trackId }),
  });
}

export async function recordPlaybackEvent(input: {
  trackId: string;
  sessionId: string;
  progressMs: number;
}) {
  const api = await createServerApiClient();
  return api<{ id: string; counted: boolean; progressMs: number }>('/v1/playback/events', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export type BoostCheckoutResponse = {
  boostId: string;
  checkoutUrl: string;
  amountCents: number;
  weightAdd: number;
  status: string;
};

export async function castVote(campaignId: string, shortlistEntryId: string) {
  const api = await createServerApiClient();
  return api<unknown>(
    `/v1/commission/campaigns/${encodeURIComponent(campaignId)}/votes`,
    {
      method: 'POST',
      body: JSON.stringify({ shortlistEntryId }),
    },
  );
}

export async function createBoost(
  campaignId: string,
  shortlistEntryId: string,
  amountCents: number,
) {
  const api = await createServerApiClient();
  return api<BoostCheckoutResponse>(
    `/v1/commission/campaigns/${encodeURIComponent(campaignId)}/boosts`,
    {
      method: 'POST',
      body: JSON.stringify({ shortlistEntryId, amountCents }),
    },
  );
}

export type SaveRecord = {
  id: string;
  trackId: string;
  createdAt: string;
  track: import('./api').CatalogTrack | null;
};

export type FollowRecord = {
  id: string;
  creatorProfileId: string;
  createdAt: string;
  creator: {
    id: string;
    displayName: string | null;
    email: string | null;
    verified: boolean;
    bio: string | null;
  } | null;
};

export type BoostRecord = {
  id: string;
  status: string;
  campaignId: string;
  amountCents: number;
};

export type ClaimInboxTrack = {
  id: string;
  title: string;
  status: string;
  aiOrigin: boolean;
  createdAt: string;
  partner: {
    id: string;
    name: string;
    brandingName: string | null;
    slug: string;
  } | null;
};

export type SubmitClaimResult =
  | { status: 'contested' }
  | { status: 'partner_attributed' }
  | { status: 'verified'; trackId: string; claimId: string };

export async function listSaves() {
  const api = await createServerApiClient();
  return api<SaveRecord[]>('/v1/listener/saves');
}

export async function toggleSave(trackId: string) {
  const api = await createServerApiClient();
  return api<{ trackId: string; saved: boolean }>('/v1/listener/saves', {
    method: 'POST',
    body: JSON.stringify({ trackId }),
  });
}

export async function listFollows() {
  const api = await createServerApiClient();
  return api<FollowRecord[]>('/v1/listener/follows');
}

export async function toggleFollow(creatorProfileId: string) {
  const api = await createServerApiClient();
  return api<{ creatorProfileId: string; following: boolean }>('/v1/listener/follows', {
    method: 'POST',
    body: JSON.stringify({ creatorProfileId }),
  });
}

export async function rateTrack(trackId: string, score: number) {
  const api = await createServerApiClient();
  return api<{ trackId: string; score: number }>('/v1/listener/ratings', {
    method: 'POST',
    body: JSON.stringify({ trackId, score }),
  });
}

export async function recordTrackShare(trackId: string, channel: 'copy' | 'system') {
  const api = await createServerApiClient();
  return api<{ id: string; trackId: string; channel: string }>('/v1/listener/shares', {
    method: 'POST',
    body: JSON.stringify({ trackId, channel }),
  });
}

export async function fetchBoost(boostId: string) {
  const api = await createServerApiClient();
  return api<BoostRecord>(`/v1/commission/boosts/${encodeURIComponent(boostId)}`);
}

export async function listCreatorInbox() {
  const api = await createServerApiClient();
  return api<ClaimInboxTrack[]>('/v1/creator/inbox');
}

export type MyClaim = {
  id: string;
  status: string;
  createdAt: string;
  resolvedAt: string | null;
  track: {
    id: string;
    title: string;
    status: string;
  };
};

export async function listMyClaims() {
  const api = await createServerApiClient();
  return api<MyClaim[]>('/v1/creator/claims');
}

export async function submitClaim(trackId: string) {
  const api = await createServerApiClient();
  return api<SubmitClaimResult>('/v1/claims', {
    method: 'POST',
    body: JSON.stringify({ trackId }),
  });
}

export type CreatorCommissionSummary = {
  campaignId: string;
  status: string;
  badge: 'voting' | 'commissioned_tba' | 'released';
  winnerDisplayName?: string;
};

export type CreatorTrack = {
  id: string;
  title: string;
  status: string;
  aiOrigin: boolean;
  outputClass?: TrackOutputClass | null;
  generationPlatform?: GenerationPlatformRef | null;
  createdAt?: string;
  lyrics?: string | null;
  releaseYear?: number | null;
  artworkUrl?: string | null;
  categories: Pick<Category, 'id' | 'slug' | 'name'>[];
  audioProfile: AudioProfile | null;
  partner?: {
    id?: string;
    name: string;
    brandingName?: string | null;
    slug?: string;
  } | null;
  commission?: CreatorCommissionSummary | null;
};

export type AudioProfile = {
  status: string;
  format: string | null;
  durationMs: number | null;
  sampleRate: number | null;
  channels: number | null;
  bitrate: number | null;
  integratedLoudnessLufs: number | null;
  truePeakDbtp: number | null;
  clippingRatio: number | null;
  dynamicRangeDb: number | null;
  bpmEstimated: number | null;
  keyEstimated: string | null;
  uniquenessStatus: string;
  possibleMatchTrackId: string | null;
  mixReadiness: string;
  mixNotesJson: unknown;
  errorMessage: string | null;
  analyzedAt: string | null;
};

export type UploadIntent = {
  trackId: string;
  uploadUrl: string;
  objectKey: string;
  expiresAt: string;
  maxBytes: number;
  accept: string[];
};

export type CreatorStats = {
  plays7d: number;
  trackCount: number;
  publishedCount: number;
  totalStreams: number;
  totalVotes: number;
  monthlyListeners: number;
};

export type CreatorPayouts = {
  totals: Record<string, number>;
};

export async function listCreatorTracks() {
  const api = await createServerApiClient();
  return api<CreatorTrack[]>('/v1/creator/tracks');
}

export async function getCreatorTrack(trackId: string) {
  const api = await createServerApiClient();
  return api<CreatorTrack>(`/v1/creator/tracks/${encodeURIComponent(trackId)}`);
}

export async function createUploadIntent(input: { contentType: string; byteSize?: number }) {
  const api = await createServerApiClient();
  return api<UploadIntent>('/v1/catalog/tracks/upload-intent', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function confirmUpload(trackId: string, title: string) {
  const api = await createServerApiClient();
  return api<CreatorTrack>(`/v1/catalog/tracks/${encodeURIComponent(trackId)}/confirm-upload`, {
    method: 'POST',
    body: JSON.stringify({ title }),
  });
}

export async function setCategories(trackId: string, categorySlugs: string[]) {
  const api = await createServerApiClient();
  return api<{ id: string; categories: Array<Pick<Category, 'slug' | 'name'>> }>(
    `/v1/catalog/tracks/${encodeURIComponent(trackId)}/categories`,
    {
      method: 'PUT',
      body: JSON.stringify({ categorySlugs }),
    },
  );
}

export async function updateTrackCharacteristics(
  trackId: string,
  input: { outputClass: TrackOutputClass; generationPlatform: string },
) {
  const api = await createServerApiClient();
  return api<Pick<CreatorTrack, 'id' | 'outputClass' | 'generationPlatform'>>(
    `/v1/catalog/tracks/${encodeURIComponent(trackId)}/characteristics`,
    {
      method: 'PATCH',
      body: JSON.stringify(input),
    },
  );
}

export async function updateTrackMetadata(
  trackId: string,
  input: { title?: string; lyrics?: string | null; releaseYear?: number | null },
) {
  const api = await createServerApiClient();
  return api<{ id: string; title: string; lyrics: string | null; releaseYear: number | null }>(
    `/v1/catalog/tracks/${encodeURIComponent(trackId)}/metadata`,
    {
      method: 'PATCH',
      body: JSON.stringify(input),
    },
  );
}

export async function createArtworkIntent(
  trackId: string,
  input: { contentType: string; byteSize?: number },
) {
  const api = await createServerApiClient();
  return api<UploadIntent>(
    `/v1/catalog/tracks/${encodeURIComponent(trackId)}/artwork-intent`,
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
  );
}

export async function confirmArtwork(trackId: string) {
  const api = await createServerApiClient();
  return api<{ id: string; artworkObjectKey: string | null; status: string }>(
    `/v1/catalog/tracks/${encodeURIComponent(trackId)}/confirm-artwork`,
    { method: 'POST' },
  );
}

export async function getCreatorStats(trackId?: string) {
  const api = await createServerApiClient();
  const query = trackId ? `?trackId=${encodeURIComponent(trackId)}` : '';
  return api<CreatorStats>(`/v1/creator/stats${query}`);
}

export async function getCreatorPayouts() {
  const api = await createServerApiClient();
  return api<CreatorPayouts>('/v1/creator/payouts');
}

export async function publishCreatorTrack(trackId: string) {
  const api = await createServerApiClient();
  return api<{ id: string; status: string; aiOrigin: boolean }>(
    `/v1/catalog/tracks/${encodeURIComponent(trackId)}/publish`,
    { method: 'POST' },
  );
}
