import Link from 'next/link';
import { auth } from '@clerk/nextjs/server';
import { HeroTrack, TrackCard, TrackTile } from '@/src/components/TrackBits';
import {
  CampaignCard,
  EmptyState,
  FeatureStrip,
  FilterChip,
  PageHeader,
  SectionHeader,
} from '@/src/components/PageChrome';
import {
  campaignStatusLabel,
  fetchCommissionCampaigns,
  fetchGenerationPlatforms,
  fetchTracks,
  outputClassLabel,
  type TrackOutputClass,
  trackArtist,
} from '@/src/lib/api';
import { listSaves } from '@/src/lib/server-api';

export const dynamic = 'force-dynamic';

const OUTPUT_CLASSES: TrackOutputClass[] = [
  'FULL_SONG',
  'INSTRUMENTAL',
  'DAW_ASSISTED',
  'OPEN_SOURCE',
];

type DiscoverProps = {
  searchParams: Promise<{ outputClass?: TrackOutputClass; generationPlatform?: string }>;
};

export default async function DiscoverPage({ searchParams }: DiscoverProps) {
  const params = await searchParams;
  let tracks: Awaited<ReturnType<typeof fetchTracks>> = [];
  let campaigns: Awaited<ReturnType<typeof fetchCommissionCampaigns>> = [];
  let platforms: Awaited<ReturnType<typeof fetchGenerationPlatforms>> = [];
  const savedIds = new Set<string>();

  try {
    [tracks, campaigns, platforms] = await Promise.all([
      fetchTracks({
        limit: 24,
        outputClass: params.outputClass,
        generationPlatform: params.generationPlatform,
      }),
      fetchCommissionCampaigns().catch(() => []),
      fetchGenerationPlatforms().catch(() => []),
    ]);
  } catch {
    return (
      <EmptyState>
        Cannot reach the API at <code>http://localhost:3000</code>. Start it with{' '}
        <code>npm run start:dev</code> in <code>apps/api</code>.
      </EmptyState>
    );
  }

  const { userId } = await auth();
  if (userId) {
    try {
      const saves = await listSaves();
      for (const save of saves) savedIds.add(save.trackId);
    } catch {
      /* optional */
    }
  }

  const hasActiveFilters = Boolean(params.outputClass || params.generationPlatform);
  const trackById = new Map(tracks.map((track) => [track.id, track]));
  const [hero, ...rest] = tracks;
  const discoverGrid = rest.slice(0, 6);
  const newest = rest.slice(0, 8);
  const commissioned = tracks.filter((track) =>
    ['COMMISSION_ELIGIBLE', 'COMMISSIONED', 'COMMISSION_RELEASED'].includes(track.status),
  );

  function filterHref(next: { outputClass?: TrackOutputClass; generationPlatform?: string }) {
    const search = new URLSearchParams();
    if (next.outputClass) search.set('outputClass', next.outputClass);
    if (next.generationPlatform) search.set('generationPlatform', next.generationPlatform);
    const query = search.toString();
    return `/discover${query ? `?${query}` : ''}`;
  }

  return (
    <>
      <PageHeader title="Discover" hint="Tracks · commissions · charts" />

      <FeatureStrip
        items={[
          {
            title: 'Catalog details',
            body: 'Browse tracks by generation platform and output class.',
          },
          {
            title: 'Artist commissioning',
            body: 'Fans vote and boost shortlists. The artist stays secret until release.',
          },
          {
            title: 'Quality charts',
            body: 'Chart momentum can unlock commission eligibility — real cultural heat.',
          },
        ]}
      />

      <section className="mb-8" aria-label="Discover filters">
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
          Output class
        </p>
        <div className="mb-4 flex flex-wrap gap-2">
          <FilterChip
            href={filterHref({ generationPlatform: params.generationPlatform })}
            active={!params.outputClass}
          >
            All classes
          </FilterChip>
          {OUTPUT_CLASSES.map((outputClass) => (
            <FilterChip
              key={outputClass}
              href={filterHref({
                outputClass,
                generationPlatform: params.generationPlatform,
              })}
              active={params.outputClass === outputClass}
            >
              {outputClassLabel(outputClass)}
            </FilterChip>
          ))}
        </div>

        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
          Generation platform
        </p>
        <div className="flex flex-wrap gap-2">
          <FilterChip href={filterHref({ outputClass: params.outputClass })} active={!params.generationPlatform}>
            All platforms
          </FilterChip>
          {platforms.map((platform) => (
            <FilterChip
              key={platform.slug}
              href={filterHref({
                outputClass: params.outputClass,
                generationPlatform: platform.slug,
              })}
              active={params.generationPlatform === platform.slug}
            >
              {platform.name}
            </FilterChip>
          ))}
        </div>
      </section>

      {!hero ? (
        hasActiveFilters ? (
          <EmptyState>
            No tracks match the selected filters.{' '}
            <Link href="/discover" className="text-primary underline-offset-4 hover:underline">
              Clear filters
            </Link>{' '}
            to browse the full catalog.
          </EmptyState>
        ) : (
          <EmptyState>
            No published tracks yet. Run <code>npx prisma db seed</code> in apps/api.
          </EmptyState>
        )
      ) : (
        <>
      <section className="mb-10 grid gap-4 lg:grid-cols-[1.4fr_1fr]" aria-label="Featured">
        <HeroTrack track={hero} queue={tracks} saved={savedIds.has(hero.id)} />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-2">
          {discoverGrid.map((track) => (
            <TrackTile
              key={track.id}
              track={track}
              queue={tracks}
              saved={savedIds.has(track.id)}
            />
          ))}
        </div>
      </section>

      <section className="mb-10">
        <SectionHeader
          title="Commission desk"
          hint={
            <Link href="/commission" className="text-primary underline-offset-4 hover:underline">
              View all →
            </Link>
          }
        />
        {campaigns.length === 0 ? (
          <EmptyState>No commission campaigns yet.</EmptyState>
        ) : (
          <div className="grid gap-3 md:grid-cols-3">
            {campaigns.slice(0, 3).map((campaign) => {
              const track = trackById.get(campaign.trackId);
              return (
                <CampaignCard
                  key={campaign.id}
                  href={`/commission/${campaign.id}`}
                  status={campaignStatusLabel(campaign.status)}
                  title={track?.title ?? 'Commission campaign'}
                  subtitle={`${track ? trackArtist(track) : 'Catalog track'}${
                    campaign.status === 'released' && campaign.winner
                      ? ` · with ${campaign.winner.displayName}`
                      : campaign.status !== 'voting_open'
                        ? ' · commissioned artist TBA'
                        : ' · vote the shortlist'
                  }`}
                  chips={campaign.shortlist.slice(0, 4).map((entry) =>
                    campaign.status === 'released' || campaign.status === 'voting_open'
                      ? entry.displayName
                      : '••••',
                  )}
                />
              );
            })}
          </div>
        )}
      </section>

      {commissioned.length > 0 ? (
        <section className="mb-10">
          <SectionHeader title="Commission pipeline" hint="Voting · TBA · released" />
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
            {commissioned.map((track) => (
              <TrackCard
                key={track.id}
                track={track}
                queue={commissioned}
                saved={savedIds.has(track.id)}
              />
            ))}
          </div>
        </section>
      ) : null}

      <section className="mb-4">
        <SectionHeader title="New releases" hint="Recently added tracks" />
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
          {newest.map((track) => (
            <TrackCard
              key={track.id}
              track={track}
              queue={newest}
              saved={savedIds.has(track.id)}
            />
          ))}
        </div>
      </section>
        </>
      )}
    </>
  );
}
