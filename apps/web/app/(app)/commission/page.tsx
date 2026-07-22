import {
  CampaignCard,
  EmptyState,
  FeatureStrip,
  PageHeader,
  SectionHeader,
} from '@/src/components/PageChrome';
import {
  campaignStatusLabel,
  canShowCampaignWinner,
  fetchCommissionCampaigns,
  fetchTracks,
  trackArtist,
} from '@/src/lib/api';

export const dynamic = 'force-dynamic';

export default async function CommissionIndexPage() {
  const [campaigns, tracks] = await Promise.all([
    fetchCommissionCampaigns().catch(() => []),
    fetchTracks({ limit: 48 }).catch(() => []),
  ]);
  const trackById = new Map(tracks.map((track) => [track.id, track]));

  const voting = campaigns.filter((c) => c.status === 'voting_open');
  const tba = campaigns.filter((c) =>
    ['artist_confirmed', 'in_production'].includes(c.status),
  );
  const released = campaigns.filter((c) => c.status === 'released');

  return (
    <>
      <PageHeader
        title="Commission"
        hint="Vote shortlists · boost · artist stays secret until drop"
      />

      <FeatureStrip
        items={[
          {
            title: '1. Chart heat',
            body: 'Tracks that climb can become commission-eligible.',
          },
          {
            title: '2. Fan shortlist',
            body: 'Listeners vote (and optionally boost) a curated artist list.',
          },
          {
            title: '3. Reveal on release',
            body: 'Winner identity is hidden until the commissioned track ships.',
          },
        ]}
      />

      <CampaignBlock
        title="Open for votes"
        empty="No open votes right now."
        campaigns={voting}
        trackById={trackById}
      />
      <CampaignBlock
        title="Commissioned · TBA"
        empty="No secret commissions in flight."
        campaigns={tba}
        trackById={trackById}
        hideNames
      />
      <CampaignBlock
        title="Released commissions"
        empty="No commissioned drops yet."
        campaigns={released}
        trackById={trackById}
      />
    </>
  );
}

function CampaignBlock({
  title,
  empty,
  campaigns,
  trackById,
  hideNames = false,
}: {
  title: string;
  empty: string;
  campaigns: Awaited<ReturnType<typeof fetchCommissionCampaigns>>;
  trackById: Map<string, Awaited<ReturnType<typeof fetchTracks>>[number]>;
  hideNames?: boolean;
}) {
  return (
    <section className="mb-10">
      <SectionHeader title={title} hint={`${campaigns.length} campaigns`} />
      {campaigns.length === 0 ? (
        <EmptyState>{empty}</EmptyState>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {campaigns.map((campaign) => {
            const track = trackById.get(campaign.trackId);
            const showWinner = canShowCampaignWinner(campaign);
            return (
              <CampaignCard
                key={campaign.id}
                href={`/commission/${campaign.id}`}
                status={campaignStatusLabel(campaign.status)}
                title={track?.title ?? 'Commission campaign'}
                subtitle={`${track ? trackArtist(track) : 'Creator track'}${
                  showWinner
                    ? ` · featuring ${campaign.winner!.displayName}`
                    : hideNames
                      ? ' · commissioned artist TBA'
                      : ''
                }`}
                chips={campaign.shortlist.map((entry) =>
                  hideNames && !showWinner ? 'Artist TBA' : entry.displayName,
                )}
              />
            );
          })}
        </div>
      )}
    </section>
  );
}
