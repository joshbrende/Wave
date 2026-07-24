import Link from 'next/link';
import { auth } from '@clerk/nextjs/server';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState, PageHeader } from '@/src/components/PageChrome';
import { ShareStatsPanel } from '@/src/components/ShareStatsPanel';
import { getCreatorStats, listCreatorTracks } from '@/src/lib/server-api';

export const dynamic = 'force-dynamic';

export default async function CreatorAnalyticsPage() {
  const { userId } = await auth();
  if (!userId) {
    return (
      <EmptyState>
        <Link href="/sign-in" className="text-primary underline-offset-4 hover:underline">
          Sign in
        </Link>{' '}
        to view analytics.
      </EmptyState>
    );
  }

  let stats = {
    plays7d: 0,
    trackCount: 0,
    publishedCount: 0,
    totalStreams: 0,
    totalVotes: 0,
    monthlyListeners: 0,
  };
  let tracks: Awaited<ReturnType<typeof listCreatorTracks>> = [];
  let error: string | null = null;

  try {
    [stats, tracks] = await Promise.all([getCreatorStats(), listCreatorTracks()]);
  } catch (err) {
    error = err instanceof Error ? err.message : 'Could not load analytics';
  }

  const publishedPct =
    stats.trackCount > 0 ? Math.round((stats.publishedCount / stats.trackCount) * 100) : 0;
  const commissionCount = tracks.filter((track) => track.commission).length;

  return (
    <>
      <PageHeader
        title="Analytics"
        hint="Signal from plays, publishing, and commission momentum"
      />

      {error ? (
        <EmptyState>{error}</EmptyState>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          <Card>
            <CardHeader>
              <CardDescription>7-day plays</CardDescription>
              <CardTitle className="font-display text-4xl">{stats.plays7d}</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">
              Counted playback events on your attributed tracks.
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardDescription>Publish rate</CardDescription>
              <CardTitle className="font-display text-4xl">{publishedPct}%</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">
              {stats.publishedCount} of {stats.trackCount} tracks are live on Wave.
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardDescription>Commission campaigns</CardDescription>
              <CardTitle className="font-display text-4xl">{commissionCount}</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">
              Tracks that entered voting, TBA, or released commission flows.
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardDescription>Total streams</CardDescription>
              <CardTitle className="font-display text-4xl">{stats.totalStreams}</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">
              All-time counted plays across your catalog.
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardDescription>Total votes</CardDescription>
              <CardTitle className="font-display text-4xl">{stats.totalVotes}</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">
              Listener votes cast on your tracks.
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardDescription>Monthly listeners</CardDescription>
              <CardTitle className="font-display text-4xl">{stats.monthlyListeners}</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">
              Distinct listeners with a counted play in the last 30 days.
            </CardContent>
          </Card>

          <Card className="md:col-span-2 xl:col-span-3">
            <CardHeader>
              <CardTitle className="text-base">Track performance index</CardTitle>
              <CardDescription>
                Full time-series charts ship when daily aggregates land in the API. For now, use
                admin chart recompute to see listener-driven rank changes.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              {tracks.slice(0, 8).map((track) => (
                <Badge key={track.id} variant="secondary">
                  {track.title}
                </Badge>
              ))}
            </CardContent>
          </Card>

          <div className="md:col-span-2 xl:col-span-3">
            <ShareStatsPanel scope="profile" />
          </div>
        </div>
      )}
    </>
  );
}
