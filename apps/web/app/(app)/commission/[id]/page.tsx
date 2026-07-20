import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { CommissionMoment } from '@/src/components/CommissionMoment';
import { EmptyState, InfoPanel, PageHeader, SectionHeader } from '@/src/components/PageChrome';
import {
  campaignStatusLabel,
  canShowCampaignWinner,
  fetchCommissionCampaign,
  fetchTrack,
  trackCharacteristicLabels,
  trackArtist,
} from '@/src/lib/api';

export const dynamic = 'force-dynamic';

type Props = {
  params: Promise<{ id: string }>;
};

export default async function CommissionDetailPage({ params }: Props) {
  const { id } = await params;
  let campaign: Awaited<ReturnType<typeof fetchCommissionCampaign>>;
  try {
    campaign = await fetchCommissionCampaign(id);
  } catch {
    return (
      <EmptyState>
        Campaign not found. <Link href="/commission">Back to Commission</Link>
      </EmptyState>
    );
  }

  const track = await fetchTrack(campaign.trackId).catch(() => null);
  const showWinner = canShowCampaignWinner(campaign);
  const votingOpen = campaign.status === 'voting_open';
  const hideNames = !votingOpen && !showWinner;

  if (votingOpen) {
    return (
      <CommissionMoment
        initialCampaign={campaign}
        trackTitle={track?.title ?? 'Commission campaign'}
        trackHint={[
          track ? trackArtist(track) : 'AI creator',
          ...(track ? trackCharacteristicLabels(track) : []),
          track?.partner ? `via ${track.partner.name}` : null,
          'Artist stays secret until drop',
        ]
          .filter(Boolean)
          .join(' · ')}
      />
    );
  }

  return (
    <>
      <PageHeader
        title={track?.title ?? 'Commission campaign'}
        hint={
          <>
            <Link href="/commission" className="text-primary underline-offset-4 hover:underline">
              Commission
            </Link>
            {' / '}
            {campaignStatusLabel(campaign.status)}
            <br />
            {track?.creator?.displayName ?? track?.partner?.name ?? 'AI creator'}
            {track ? ` · ${trackCharacteristicLabels(track).join(' · ')}` : ''}
            {track?.partner ? ` · via ${track.partner.name}` : ''}
          </>
        }
        action={<Badge>{campaignStatusLabel(campaign.status)}</Badge>}
      />

      {showWinner ? (
        <InfoPanel title="Commissioned artist revealed">
          <p>
            <strong className="text-foreground">{campaign.winner!.displayName}</strong> is live
            on this release. The shortlist vote is closed.
          </p>
        </InfoPanel>
      ) : null}

      {!showWinner ? (
        <InfoPanel title="Artist TBA">
          <p>
            A winner is confirmed in private. Wave keeps the identity secret until the
            commissioned track is released — so the drop stays a moment, not a spoiler.
          </p>
        </InfoPanel>
      ) : null}

      <section className="mb-8">
        <SectionHeader title="Shortlist" hint="Campaign shortlist" />
        <div className="flex flex-col gap-2">
          {campaign.shortlist.map((entry) => {
            const tally = campaign.tallies[entry.id] ?? 0;
            return (
              <Card key={entry.id}>
                <CardContent className="py-4">
                  <div className="mb-2 flex items-center justify-between gap-3">
                    <strong className="text-sm">
                      {hideNames ? 'Artist TBA' : entry.displayName}
                    </strong>
                    <span className="text-xs text-muted-foreground">
                      {entry.declined ? 'Declined' : `${tally.toFixed(1)} pts`}
                    </span>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </section>

      <InfoPanel title="What happens next">
        <p>
          Follow this campaign from Discover. When it releases, the commissioned artist name
          unlocks here and on the track.
        </p>
        <p>
          <Link href="/commission">← All commissions</Link>
          {' · '}
          <Link href="/charts">Charts</Link>
        </p>
      </InfoPanel>
    </>
  );
}
