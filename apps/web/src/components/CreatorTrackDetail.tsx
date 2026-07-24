'use client';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { AudioProfilePanel } from '@/src/components/AudioProfilePanel';
import { ReleaseForm } from '@/src/components/ReleaseForm';
import { ShareStatsPanel } from '@/src/components/ShareStatsPanel';
import { ShareTrackButton } from '@/src/components/ShareTrackButton';
import type { Category, GenerationPlatform } from '@/src/lib/api';
import type { CreatorStats, CreatorTrack } from '@/src/lib/server-api';

const DISCOVERABLE_TRACK_STATUSES = new Set([
  'PUBLISHED',
  'COMMISSION_ELIGIBLE',
  'COMMISSIONED',
  'COMMISSION_RELEASED',
]);

export function CreatorTrackDetail({
  track,
  categories,
  platforms,
  stats,
}: {
  track: CreatorTrack;
  categories: Category[];
  platforms: GenerationPlatform[];
  stats?: CreatorStats | null;
}) {
  const editable = track.status === 'ATTRIBUTED';
  const isLive = DISCOVERABLE_TRACK_STATUSES.has(track.status);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">Release</p>
        <h2 className="mt-1 font-display text-3xl font-bold tracking-tight">{track.title}</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          {editable ? 'Complete these details before taking your track live.' : 'This release is live on Wave.'}
        </p>
      </div>

      <ReleaseForm track={track} categories={categories} platforms={platforms} mode="detail" />

      <AudioProfilePanel profile={track.audioProfile} />

      {stats ? (
        <Card className="shadow-sm">
          <CardHeader>
            <CardTitle className="text-base">Performance</CardTitle>
            <CardDescription>Read-only counters for this track.</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-3 gap-4 text-center">
            <div>
              <p className="font-display text-2xl font-bold">{stats.totalStreams}</p>
              <p className="text-xs text-muted-foreground">Streams</p>
            </div>
            <div>
              <p className="font-display text-2xl font-bold">{stats.totalVotes}</p>
              <p className="text-xs text-muted-foreground">Votes</p>
            </div>
            <div>
              <p className="font-display text-2xl font-bold">{stats.monthlyListeners}</p>
              <p className="text-xs text-muted-foreground">Monthly listeners</p>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {stats ? <ShareStatsPanel scope="track" trackId={track.id} /> : null}

      {isLive ? (
        <Card className="shadow-sm">
          <CardHeader>
            <CardTitle className="text-base">Share</CardTitle>
            <CardDescription>Send listeners straight to this release on Wave.</CardDescription>
          </CardHeader>
          <CardContent>
            <ShareTrackButton trackId={track.id} title={track.title} />
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
