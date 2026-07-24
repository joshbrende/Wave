import { useAuth } from '@clerk/clerk-expo';
import { useMemo } from 'react';

import { createApiClient } from './client';
import { getOrRevalidate } from './swr';

export type Api = ReturnType<typeof createApiClient>;

export type CatalogCategory = {
  id: string;
  name: string;
  slug: string;
  source?: string;
};

export type TrackOutputClass =
  | 'FULL_SONG'
  | 'INSTRUMENTAL'
  | 'DAW_ASSISTED'
  | 'OPEN_SOURCE';

export type GenerationPlatformRef = {
  slug: string;
  name: string;
  logoUrl?: string | null;
};

export type CatalogTrack = {
  id: string;
  title: string;
  status: string;
  aiOrigin: boolean;
  outputClass: TrackOutputClass;
  durationMs?: number | null;
  artworkUrl?: string | null;
  lyrics?: string | null;
  releaseYear?: number | null;
  voteCount?: number;
  generationPlatform: GenerationPlatformRef;
  partner: {
    id: string;
    name: string;
    slug: string;
  } | null;
  creator: {
    id: string;
    displayName: string | null;
    verified: boolean;
  } | null;
  categories?: CatalogCategory[];
};

export type ChartTrack = Pick<CatalogTrack, 'id' | 'status' | 'title'> & Partial<CatalogTrack>;

export type ChartEntry = {
  id: string;
  rank: number;
  score: number;
  track: ChartTrack;
};

export type ChartResponse = {
  chart: {
    id: string;
    name: string;
    slug: string;
    windowDays: number;
  };
  snapshot: {
    id: string;
    computedAt: string;
    entries: ChartEntry[];
  };
};

export type PlaybackSession = {
  sessionId: string;
  trackId: string;
  signedUrl: string;
  expiresAt: string;
};

export type ListenerSave = {
  id: string;
  trackId: string;
  createdAt: string;
  track: CatalogTrack | null;
};

export type ListenerFollow = {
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

export type ListenerProfile = {
  id: string;
  email: string | null;
  displayName: string | null;
  roles: string[];
  creatorProfile?: {
    id: string;
    bio: string | null;
    dayJob: string | null;
  } | null;
};

export type PlaybackEventBody = {
  trackId: string;
  sessionId: string;
  progressMs: number;
  deviceHash: string;
};

export type TrackVoteStatus = {
  voteCount: number;
  hasVoted: boolean;
};

export type CatalogTracksQuery = {
  category?: string | null;
  q?: string;
  limit?: number;
};

export function useListenerApi() {
  const { getToken } = useAuth();
  const baseUrl = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';

  return useMemo(() => createListenerApi(createApiClient({ baseUrl, getToken })), [baseUrl, getToken]);
}

export function createListenerApi(api: Api) {
  return {
    getMe: () => api<ListenerProfile | null>('/v1/me'),
    getGlobalChart: () =>
      getOrRevalidate('charts:global', () => api<ChartResponse>('/v1/charts/global'), {
        softTtlMs: 30_000,
        hardTtlMs: 120_000,
      }),
    listCategories: () =>
      getOrRevalidate('catalog:categories', () => api<CatalogCategory[]>('/v1/catalog/categories'), {
        softTtlMs: 60_000,
        hardTtlMs: 300_000,
      }),
    listCatalogTracks: (query: CatalogTracksQuery = {}) =>
      getOrRevalidate(
        `catalog:tracks:${stableQuery(query)}`,
        () => api<CatalogTrack[]>(buildCatalogTracksPath(query)),
        { softTtlMs: 30_000, hardTtlMs: 120_000 },
      ),
    getTrack: (trackId: string) => api<CatalogTrack>(`/v1/catalog/tracks/${encodeURIComponent(trackId)}`),
    createPlaybackSession: (trackId: string) =>
      api<PlaybackSession>('/v1/playback/sessions', postJson({ trackId })),
    recordPlaybackEvent: (body: PlaybackEventBody) =>
      api<{ id: string; counted: boolean; progressMs: number }>('/v1/playback/events', postJson(body)),
    listSaves: () => api<ListenerSave[]>('/v1/listener/saves'),
    toggleSave: (trackId: string) => api<{ trackId: string; saved: boolean }>('/v1/listener/saves', postJson({ trackId })),
    rateTrack: (trackId: string, score: number) =>
      api<{ trackId: string; score: number }>('/v1/listener/ratings', postJson({ score, trackId })),
    listFollows: () => api<ListenerFollow[]>('/v1/listener/follows'),
    toggleFollow: (creatorProfileId: string) =>
      api<{ creatorProfileId: string; following: boolean }>('/v1/listener/follows', postJson({ creatorProfileId })),
    createShare: (input: { trackId: string; channel: 'copy' | 'system' }) =>
      api<{ ok: boolean }>('/v1/listener/shares', postJson(input)),
    getTrackVotes: (trackId: string) =>
      api<TrackVoteStatus>(`/v1/listener/tracks/${encodeURIComponent(trackId)}/votes`),
    castTrackVote: (trackId: string) =>
      api<TrackVoteStatus>(`/v1/listener/tracks/${encodeURIComponent(trackId)}/votes`, postJson({})),
  };
}

export function makePlaybackEventBody(
  trackId: string,
  sessionId: string,
  progressMs: number,
  deviceHash: string,
): PlaybackEventBody {
  return {
    trackId,
    sessionId,
    progressMs: Math.max(0, Math.trunc(progressMs)),
    deviceHash,
  };
}

export function shouldShowCommissionBadge(status: string) {
  return status === 'COMMISSION_ELIGIBLE' || status === 'COMMISSIONED';
}

function buildCatalogTracksPath(query: CatalogTracksQuery) {
  const params = new URLSearchParams();

  if (query.category) {
    params.set('category', query.category);
  }

  if (query.q?.trim()) {
    params.set('q', query.q.trim());
  }

  if (query.limit) {
    params.set('limit', String(query.limit));
  }

  const qs = params.toString();
  return `/v1/catalog/tracks${qs ? `?${qs}` : ''}`;
}

function stableQuery(query: CatalogTracksQuery): string {
  const parts: string[] = [];

  if (query.category != null && query.category !== '') {
    parts.push(`category=${encodeURIComponent(query.category)}`);
  }

  if (query.q?.trim()) {
    parts.push(`q=${encodeURIComponent(query.q.trim())}`);
  }

  if (query.limit != null) {
    parts.push(`limit=${encodeURIComponent(String(query.limit))}`);
  }

  return parts.join('&');
}

function postJson(body: unknown): RequestInit {
  return {
    body: JSON.stringify(body),
    method: 'POST',
  };
}
