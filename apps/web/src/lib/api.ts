export type Category = {
  id: string;
  slug: string;
  name: string;
  source: string;
  groupSlug?: string;
  groupName?: string;
  groupSort?: number;
  sortOrder?: number;
};

export type CategoryGroup = {
  groupSlug: string;
  groupName: string;
  groupSort: number;
  categories: Category[];
};

export function groupCategories(categories: Category[]): CategoryGroup[] {
  const groups = new Map<string, CategoryGroup>();
  for (const category of categories) {
    const groupSlug = category.groupSlug ?? 'other';
    const existing = groups.get(groupSlug);
    if (existing) {
      existing.categories.push(category);
      continue;
    }
    groups.set(groupSlug, {
      groupSlug,
      groupName: category.groupName ?? 'Other',
      groupSort: category.groupSort ?? 99,
      categories: [category],
    });
  }
  return [...groups.values()].sort((a, b) => a.groupSort - b.groupSort || a.groupName.localeCompare(b.groupName));
}

export type TrackOutputClass =
  | 'FULL_SONG'
  | 'INSTRUMENTAL'
  | 'DAW_ASSISTED'
  | 'OPEN_SOURCE';

export type GenerationPlatformRef = {
  slug: string;
  name: string;
};

export type GenerationPlatform = GenerationPlatformRef & {
  defaultOutputClass: TrackOutputClass;
  sortOrder: number;
};

export type CatalogTrack = {
  id: string;
  title: string;
  status: string;
  aiOrigin: boolean;
  outputClass?: TrackOutputClass | null;
  durationMs: number | null;
  generationPlatform?: GenerationPlatformRef | null;
  partner: { id: string; name: string; slug: string } | null;
  creator: { id: string; displayName: string | null; verified: boolean } | null;
  categories: Array<{ id: string; slug: string; name: string }>;
  artworkUrl?: string | null;
  lyrics?: string | null;
  releaseYear?: number | null;
  voteCount?: number;
};

export type ChartPayload = {
  chart: { id: string; slug: string; name: string; windowDays: number };
  snapshot: {
    id: string;
    computedAt: string;
    entries: Array<{
      id: string;
      rank: number;
      score: number;
      track: { id: string; title: string; status: string };
    }>;
  };
};

export type CommissionShortlistEntry = {
  id: string;
  displayName: string;
  sortOrder: number;
  preCommitted: boolean;
  declined: boolean;
};

export type CommissionCampaign = {
  id: string;
  trackId: string;
  status: string;
  declineOfferIndex: number;
  votingClosesAt: string | null;
  createdAt: string;
  updatedAt: string;
  shortlist: CommissionShortlistEntry[];
  tallies: Record<string, number>;
  winner?: { id: string; displayName: string };
};

export type TrackAiBadge =
  | 'voting'
  | 'commissioned_tba'
  | 'commission_released'
  | 'chart_eligible';

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000';

async function apiGet<T>(path: string): Promise<T> {
  try {
    const response = await fetch(`${API_URL}/v1${path}`, {
      next: { revalidate: 15 },
    });

    if (!response.ok) {
      throw new Error(`API ${path} failed: ${response.status}`);
    }

    return response.json() as Promise<T>;
  } catch (error) {
    throw new Error(
      `API unreachable at ${API_URL}/v1${path}. Is the Nest API running on :3000? (${
        error instanceof Error ? error.message : 'unknown error'
      })`,
    );
  }
}

export function getApiBase() {
  return API_URL;
}

/** Browser-safe alias for client polling (public Nest routes). */
export function getApiBaseUrl() {
  return API_URL;
}

export async function fetchCategories() {
  return apiGet<Category[]>('/catalog/categories');
}

export async function fetchTracks(params?: {
  category?: string;
  q?: string;
  limit?: number;
  outputClass?: TrackOutputClass;
  generationPlatform?: string;
}) {
  const search = new URLSearchParams();
  if (params?.category) search.set('category', params.category);
  if (params?.q) search.set('q', params.q);
  if (params?.limit) search.set('limit', String(params.limit));
  if (params?.outputClass) search.set('outputClass', params.outputClass);
  if (params?.generationPlatform) search.set('generationPlatform', params.generationPlatform);
  const query = search.toString();
  return apiGet<CatalogTrack[]>(`/catalog/tracks${query ? `?${query}` : ''}`);
}

export async function fetchGenerationPlatforms() {
  return apiGet<GenerationPlatform[]>('/catalog/platforms');
}

export async function fetchTrack(id: string) {
  return apiGet<CatalogTrack>(`/catalog/tracks/${encodeURIComponent(id)}`);
}

export async function fetchChart(slug = 'global') {
  return apiGet<ChartPayload>(`/charts/${slug}`);
}

export async function fetchCommissionCampaigns() {
  return apiGet<CommissionCampaign[]>('/commission/campaigns/active');
}

export async function fetchCommissionCampaign(id: string) {
  return apiGet<CommissionCampaign>(`/commission/campaigns/${encodeURIComponent(id)}`);
}

export function formatDuration(durationMs: number | null | undefined) {
  if (!durationMs || durationMs <= 0) return '--:--';
  const totalSeconds = Math.round(durationMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

/** Draft platform is never listener-facing. Wave Seed is OK only on the Demo partner catalog. */
export const DRAFT_PLATFORM_SLUG = 'wave-draft';
export const SEED_PLATFORM_SLUG = 'wave-seed';
export const DEMO_PARTNER_SLUG = 'wavelength-demo';

export function trackArtist(track: CatalogTrack) {
  return track.creator?.displayName ?? track.partner?.name ?? 'Unknown';
}

export function isDemoTrack(
  track: Pick<CatalogTrack, 'partner'> | { partner?: { slug?: string | null } | null },
) {
  return track.partner?.slug === DEMO_PARTNER_SLUG;
}

export function isDraftPlatform(slug?: string | null) {
  return slug === DRAFT_PLATFORM_SLUG;
}

/** Hide platform name from listeners unless it's a real tool, or Wave Seed on Demo catalog. */
export function isListenerHiddenPlatform(
  slug: string | null | undefined,
  partner?: { slug?: string | null } | null,
) {
  if (!slug || slug === DRAFT_PLATFORM_SLUG) return true;
  if (slug === SEED_PLATFORM_SLUG) return partner?.slug !== DEMO_PARTNER_SLUG;
  return false;
}

export function outputClassLabel(value: TrackOutputClass | null | undefined): string | null {
  if (!value) return null;
  switch (value) {
    case 'FULL_SONG':
      return 'Full song';
    case 'INSTRUMENTAL':
      return 'Instrumental';
    case 'DAW_ASSISTED':
      return 'DAW-assisted';
    case 'OPEN_SOURCE':
      return 'Open source';
    default:
      return null;
  }
}

/**
 * Listener-facing chips.
 * - Demo partner + Wave Seed: show as-is (sample catalog is fine).
 * - Active accounts: only real Made-with platforms + output class.
 */
export function trackCharacteristicLabels(
  track: Pick<CatalogTrack, 'outputClass' | 'generationPlatform'> & {
    partner?: CatalogTrack['partner'] | { name?: string | null; slug?: string | null } | null;
  },
): string[] {
  const labels: string[] = [];
  const platform = track.generationPlatform;
  if (platform?.name && !isListenerHiddenPlatform(platform.slug, track.partner)) {
    if (platform.slug === SEED_PLATFORM_SLUG) {
      labels.push(platform.name);
    } else {
      labels.push(`Made with ${platform.name}`);
    }
  }
  const classLabel = outputClassLabel(track.outputClass);
  if (classLabel) labels.push(classLabel);
  return labels;
}

/**
 * Partner credit:
 * - Demo partner → `via Demo` (sample catalog OK)
 * - Active partner → `via {name}`
 * - No partner → null
 */
export function partnerCreditLabel(
  partner: Pick<NonNullable<CatalogTrack['partner']>, 'slug' | 'name'> | null | undefined,
): string | null {
  if (!partner) return null;
  if (partner.slug === DEMO_PARTNER_SLUG) return 'via Demo';
  return `via ${partner.name}`;
}

/** Creator-facing ingest source. */
export function ingestSourceLabel(
  partner: { slug?: string; name?: string | null; brandingName?: string | null } | null | undefined,
): string {
  if (!partner) return 'Direct upload';
  if (partner.slug === DEMO_PARTNER_SLUG) {
    return partner.brandingName ?? partner.name ?? 'Demo';
  }
  return partner.brandingName ?? partner.name ?? 'Partner ingest';
}

/** Commission / detail hint: creator · platform/class · via partner. */
export function trackProvenanceHint(
  track: Pick<CatalogTrack, 'creator' | 'partner' | 'outputClass' | 'generationPlatform'>,
): string {
  return [
    track.creator?.displayName ?? null,
    ...trackCharacteristicLabels(track),
    partnerCreditLabel(track.partner),
  ]
    .filter(Boolean)
    .join(' · ');
}

export function trackAiBadges(track: Pick<CatalogTrack, 'status'>): TrackAiBadge[] {
  const badges: TrackAiBadge[] = [];
  if (track.status === 'COMMISSION_ELIGIBLE') badges.push('chart_eligible');
  if (track.status === 'COMMISSIONED') badges.push('commissioned_tba');
  if (track.status === 'COMMISSION_RELEASED') badges.push('commission_released');
  return badges;
}

export function badgeLabel(badge: TrackAiBadge) {
  switch (badge) {
    case 'voting':
      return 'Live commission';
    case 'commissioned_tba':
      return 'Commissioned · TBA';
    case 'commission_released':
      return 'Commissioned drop';
    case 'chart_eligible':
      return 'Commission eligible';
    default:
      return badge;
  }
}

export function campaignStatusLabel(status: string) {
  switch (status) {
    case 'voting_open':
      return 'Voting open';
    case 'artist_confirmed':
      return 'Artist TBA';
    case 'in_production':
      return 'In production';
    case 'released':
      return 'Released';
    case 'voided':
      return 'Paused';
    default:
      return status;
  }
}

export function canShowCampaignWinner(campaign: CommissionCampaign) {
  return campaign.status === 'released' && Boolean(campaign.winner?.displayName);
}

const COVER_COLORS = ['#B026FF', '#0A0A0A', '#18181B', '#3F3F46', '#7C1FD4', '#27272A'];

/** Solid cover color — no gradients. */
export function coverColor(seed: string) {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return COVER_COLORS[hash % COVER_COLORS.length];
}

/** @deprecated use coverColor */
export function coverGradient(seed: string) {
  return coverColor(seed);
}
