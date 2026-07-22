import { auth } from '@clerk/nextjs/server';
import { ChartRow } from '@/src/components/TrackBits';
import { FeatureStrip, PageHeader } from '@/src/components/PageChrome';
import {
  fetchChart,
  fetchCommissionCampaigns,
  fetchTracks,
  type CatalogTrack,
} from '@/src/lib/api';
import { listFollows, listSaves } from '@/src/lib/server-api';

export const dynamic = 'force-dynamic';

export default async function ChartsPage() {
  const [chart, tracks, campaigns] = await Promise.all([
    fetchChart('global').catch(() => null),
    fetchTracks({ limit: 48 }),
    fetchCommissionCampaigns().catch(() => []),
  ]);

  const savedIds = new Set<string>();
  const followingIds = new Set<string>();
  const { userId } = await auth();
  if (userId) {
    try {
      const [saves, follows] = await Promise.all([listSaves(), listFollows()]);
      for (const save of saves) savedIds.add(save.trackId);
      for (const follow of follows) followingIds.add(follow.creatorProfileId);
    } catch {
      /* optional */
    }
  }

  const byId = new Map(tracks.map((track) => [track.id, track]));
  const campaignByTrack = new Map(campaigns.map((campaign) => [campaign.trackId, campaign]));

  const entries =
    chart?.snapshot.entries
      .map((entry) => {
        const track = byId.get(entry.track.id);
        if (!track) return null;
        return { rank: entry.rank, score: entry.score, track };
      })
      .filter((value): value is { rank: number; score: number; track: CatalogTrack } =>
        Boolean(value),
      ) ?? [];

  const rows =
    entries.length > 0
      ? entries
      : tracks.slice(0, 12).map((track, index) => ({
          rank: index + 1,
          score: 100 - index,
          track,
        }));

  const queue = rows.map((row) => row.track);

  function commissionBridge(track: CatalogTrack) {
    const campaign = campaignByTrack.get(track.id);
    if (campaign?.status === 'voting_open') {
      return { href: `/commission/${campaign.id}`, label: 'Enter moment' };
    }
    if (
      ['COMMISSION_ELIGIBLE', 'COMMISSIONED', 'COMMISSION_RELEASED'].includes(track.status) ||
      campaign
    ) {
      return {
        href: campaign ? `/commission/${campaign.id}` : '/commission',
        label: campaign ? 'View campaign' : 'Commission desk',
      };
    }
    return null;
  }

  return (
    <>
      <PageHeader
        title={`${chart?.chart.name ?? 'Global'} Chart`}
        hint={
          chart
            ? `${chart.chart.windowDays}-day window · updated ${new Date(
                chart.snapshot.computedAt,
              ).toLocaleString()}`
            : 'Chart snapshot unavailable — showing catalog order'
        }
      />

      <FeatureStrip
        items={[
          {
            title: 'Engagement + quality',
            body: 'Wave scores plays with quality signals — not raw spam streams.',
          },
          {
            title: 'Commission unlock',
            body: 'Eligible chart heat opens artist shortlists — jump straight into the Moment.',
          },
          {
            title: 'Partner scorecards',
            body: 'Generation studios get chart feedback looping back into their product.',
          },
        ]}
      />

      <ol className="flex list-none flex-col gap-2 p-0">
        {rows.map((entry) => {
          const bridge = commissionBridge(entry.track);
          return (
            <ChartRow
              key={entry.track.id}
              rank={entry.rank}
              track={entry.track}
              score={entry.score}
              queue={queue}
              saved={savedIds.has(entry.track.id)}
              following={
                entry.track.creator?.id
                  ? followingIds.has(entry.track.creator.id)
                  : false
              }
              commissionHref={bridge?.href}
              commissionLabel={bridge?.label}
            />
          );
        })}
      </ol>
    </>
  );
}
