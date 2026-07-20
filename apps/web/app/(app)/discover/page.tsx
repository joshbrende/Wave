import Link from 'next/link';
import { auth } from '@clerk/nextjs/server';
import { HeroTrack, TrackCard, TrackTile } from '@/src/components/TrackBits';
import {
  CampaignCard,
  EmptyState,
  FeatureStrip,
  PageHeader,
  SectionHeader,
} from '@/src/components/PageChrome';
import {
  campaignStatusLabel,
  fetchCommissionCampaigns,
  fetchTracks,
  trackArtist,
} from '@/src/lib/api';
import { listSaves } from '@/src/lib/server-api';

export const dynamic = 'force-dynamic';

export default async function DiscoverPage() {
  let tracks: Awaited<ReturnType<typeof fetchTracks>> = [];
  let campaigns: Awaited<ReturnType<typeof fetchCommissionCampaigns>> = [];
  const savedIds = new Set<string>();

  try {
    [tracks, campaigns] = await Promise.all([
      fetchTracks({ limit: 24 }),
      fetchCommissionCampaigns().catch(() => []),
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

  const trackById = new Map(tracks.map((track) => [track.id, track]));
  const [hero, ...rest] = tracks;
  const discoverGrid = rest.slice(0, 6);
  const newest = rest.slice(0, 8);
  const commissioned = tracks.filter((track) =>
    ['COMMISSION_ELIGIBLE', 'COMMISSIONED', 'COMMISSION_RELEASED'].includes(track.status),
  );

  if (!hero) {
    return (
      <EmptyState>
        No published tracks yet. Run <code>npx prisma db seed</code> in apps/api.
      </EmptyState>
    );
  }

  return (
    <>
      <PageHeader title="Discover" hint="AI creators · commissions · charts" />

      <FeatureStrip
        items={[
          {
            title: 'AI-native catalog',
            body: 'Every track is labeled AI-made with creator + partner studio attribution.',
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
          <EmptyState>No commission campaigns yet. Seed the API for demos.</EmptyState>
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
                  subtitle={`${track ? trackArtist(track) : 'AI creator track'}${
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
        <SectionHeader title="New AI songs" hint="Fresh from partner studios" />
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
  );
}
