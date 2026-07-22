import Link from 'next/link';
import { auth } from '@clerk/nextjs/server';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { CreatorClaimQueue } from '@/src/components/CreatorClaimQueue';
import { CreatorStudioActions } from '@/src/components/CreatorStudioActions';
import { EmptyState } from '@/src/components/PageChrome';
import { RoleBadge } from '@/src/components/RoleBadge';
import {
  fetchMe,
  getCreatorPayouts,
  getCreatorStats,
  listCreatorInbox,
  listCreatorTracks,
  type CreatorTrack,
} from '@/src/lib/server-api';

export const dynamic = 'force-dynamic';

function KpiCard({
  label,
  value,
  hint,
}: {
  label: string;
  value: string | number;
  hint: string;
}) {
  return (
    <Card className="shadow-sm">
      <CardHeader className="pb-2">
        <CardDescription>{label}</CardDescription>
        <CardTitle className="font-display text-3xl font-bold">{value}</CardTitle>
      </CardHeader>
      <CardContent>
        <p className="text-xs text-muted-foreground">{hint}</p>
        <div className="mt-4 h-1 rounded-full bg-primary/40" />
      </CardContent>
    </Card>
  );
}

function statusLabel(status: string) {
  return status.replace(/_/g, ' ').toLowerCase();
}

function statusBreakdown(tracks: CreatorTrack[]) {
  const counts = new Map<string, number>();
  for (const track of tracks) {
    counts.set(track.status, (counts.get(track.status) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]);
}

function partnerBreakdown(tracks: CreatorTrack[]) {
  const counts = new Map<string, number>();
  for (const track of tracks) {
    const key = track.partner?.brandingName ?? track.partner?.name ?? 'Direct';
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
}

function formatCents(cents: number) {
  return `$${(cents / 100).toFixed(2)}`;
}

export default async function CreatorDashboardPage() {
  const { userId } = await auth();
  if (!userId) {
    return (
      <EmptyState>
        <Link href="/sign-in" className="text-primary underline-offset-4 hover:underline">
          Sign in
        </Link>{' '}
        to open Creator Studio.
      </EmptyState>
    );
  }

  let me: Awaited<ReturnType<typeof fetchMe>> | null = null;
  let stats = { plays7d: 0, trackCount: 0, publishedCount: 0 };
  let tracks: CreatorTrack[] = [];
  let inbox: Awaited<ReturnType<typeof listCreatorInbox>> = [];
  let payouts = { totals: {} as Record<string, number> };
  let error: string | null = null;

  try {
    [me, stats, tracks, inbox, payouts] = await Promise.all([
      fetchMe(),
      getCreatorStats(),
      listCreatorTracks(),
      listCreatorInbox(),
      getCreatorPayouts(),
    ]);
  } catch (err) {
    error = err instanceof Error ? err.message : 'Could not load creator dashboard';
  }

  const payableCents = payouts.totals.PAYABLE ?? 0;
  const statuses = statusBreakdown(tracks);
  const partners = partnerBreakdown(tracks);
  const commissionTracks = tracks.filter((track) => track.commission);
  const openClaims = inbox.length;

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_20rem]">
      <div className="space-y-6">
        {error ? (
          <EmptyState>
            {error}
            <br />
            Confirm Nest is on <code>:3000</code> with matching Clerk keys.
          </EmptyState>
        ) : null}

        <CreatorStudioActions />

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <KpiCard
            label="Catalog tracks"
            value={stats.trackCount}
            hint="Attributed, draft, and published releases linked to your creator profile"
          />
          <KpiCard
            label="Claims open"
            value={openClaims}
            hint="Partner-ingested tracks awaiting ownership verification"
          />
          <KpiCard
            label="Commission-linked"
            value={commissionTracks.length}
            hint="Catalog tracks currently linked to a commission campaign"
          />
          <KpiCard
            label="Plays (7 days)"
            value={stats.plays7d.toLocaleString()}
            hint="Counted listener sessions on your catalog"
          />
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="shadow-sm">
            <CardHeader>
              <CardTitle className="text-base">Catalog status</CardTitle>
              <CardDescription>How your tracks are distributed across lifecycle states</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {statuses.length === 0 ? (
                <p className="text-sm text-muted-foreground">Upload or claim your first track to see status mix.</p>
              ) : (
                statuses.map(([status, count]) => {
                  const pct = Math.round((count / Math.max(tracks.length, 1)) * 100);
                  return (
                    <div key={status}>
                      <div className="mb-1 flex justify-between text-sm">
                        <span className="capitalize">{status.replace(/_/g, ' ').toLowerCase()}</span>
                        <span className="text-muted-foreground">
                          {count} · {pct}%
                        </span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-muted">
                        <div className="h-full bg-primary" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>

          <Card className="shadow-sm">
            <CardHeader>
              <CardTitle className="text-base">Partner studios</CardTitle>
              <CardDescription>Where your AI tracks were ingested from</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {partners.length === 0 ? (
                <p className="text-sm text-muted-foreground">No partner attribution yet.</p>
              ) : (
                partners.map(([name, count]) => (
                  <div
                    key={name}
                    className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-sm"
                  >
                    <span>{name}</span>
                    <Badge variant="secondary">{count}</Badge>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>

        <section>
          <div className="mb-4 flex items-end justify-between gap-2">
            <div>
              <h2 className="font-display text-xl font-bold">Recent tracks</h2>
              <p className="text-sm text-muted-foreground">
                Latest attributed releases and their publication readiness
              </p>
            </div>
            <Link href="/creator/tracks" className="text-sm text-primary underline-offset-4 hover:underline">
              View all
            </Link>
          </div>
          <Card className="overflow-hidden shadow-sm">
            {tracks.length === 0 ? (
              <CardContent className="py-8 text-sm text-muted-foreground">
                No attributed tracks yet. Upload a track or open the claim inbox to verify partner-ingested
                releases.
              </CardContent>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-152 text-left text-sm">
                  <thead className="border-b border-border bg-muted/40 text-xs text-muted-foreground">
                    <tr>
                      <th scope="col" className="px-4 py-3 font-medium">
                        Track
                      </th>
                      <th scope="col" className="px-4 py-3 font-medium">
                        Status
                      </th>
                      <th scope="col" className="px-4 py-3 font-medium">
                        Platform
                      </th>
                      <th scope="col" className="px-4 py-3 font-medium">
                        Mix
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {tracks.slice(0, 8).map((track) => (
                      <tr key={track.id} className="hover:bg-muted/30">
                        <td className="px-4 py-3 font-medium">
                          <Link
                            href={`/creator/tracks/${encodeURIComponent(track.id)}`}
                            className="hover:text-primary hover:underline"
                          >
                            {track.title}
                          </Link>
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant="secondary" className="capitalize">
                            {statusLabel(track.status)}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-muted-foreground">
                          {track.generationPlatform?.name ?? 'Not set'}
                        </td>
                        <td className="px-4 py-3 text-muted-foreground">
                          {track.audioProfile?.mixReadiness
                            ? track.audioProfile.mixReadiness.replace(/_/g, ' ')
                            : 'Not analyzed'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </section>
      </div>

      <aside className="space-y-4">
        <Card className="shadow-sm">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">
              {me?.displayName?.trim() || me?.email || 'Creator'}
            </CardTitle>
            <CardDescription>
              {me?.creatorProfile?.dayJob
                ? `${me.creatorProfile.dayJob} · `
                : ''}
              {me?.roles.includes('CREATOR') ? (
                <RoleBadge role="CREATOR" className="inline-flex align-middle" />
              ) : (
                'Listener + creator'
              )}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-sm text-muted-foreground">
            {me?.creatorProfile?.bio ? <p>{me.creatorProfile.bio}</p> : null}
            <p>
              Payable balance:{' '}
              <strong className="text-foreground">{formatCents(payableCents)}</strong>
            </p>
            <Link href="/creator/payouts" className="text-primary underline-offset-4 hover:underline">
              Payout ledger
            </Link>
          </CardContent>
        </Card>

        <CreatorClaimQueue initialInbox={inbox} />

        <Card className="shadow-sm">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Commission pipeline</CardTitle>
            <CardDescription>Tracks entering the artist commissioning loop</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {commissionTracks.length === 0 ? (
              <p className="text-sm text-muted-foreground">No commission campaigns on your tracks yet.</p>
            ) : (
              commissionTracks.slice(0, 4).map((track) => (
                <div
                  key={track.id}
                  className="rounded-lg border border-border px-3 py-2 text-sm"
                >
                  <p className="font-medium">{track.title}</p>
                  <p className="text-xs text-muted-foreground capitalize">
                    {track.commission?.badge?.replace(/_/g, ' ')}
                  </p>
                  {track.commission?.campaignId ? (
                    <Link
                      href={`/commission/${track.commission.campaignId}`}
                      className="text-xs text-primary underline-offset-4 hover:underline"
                    >
                      View campaign
                    </Link>
                  ) : null}
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </aside>
    </div>
  );
}
