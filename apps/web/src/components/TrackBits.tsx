'use client';

import Link from 'next/link';
import { usePlayer } from '@/src/components/PlayerProvider';
import { FollowButton } from '@/src/components/FollowButton';
import { SaveButton } from '@/src/components/SaveButton';
import { TrackCover } from '@/src/components/TrackCover';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  badgeLabel,
  formatDuration,
  trackCharacteristicLabels,
  trackAiBadges,
  trackArtist,
  type CatalogTrack,
  type TrackAiBadge,
} from '@/src/lib/api';
import { cn } from '@/lib/utils';

function BadgeList({ track, badges }: { track: CatalogTrack; badges: TrackAiBadge[] }) {
  const characteristics = trackCharacteristicLabels(track).slice(0, 2);
  if (!characteristics.length && !badges.length) return null;
  return (
    <div className="mt-2 flex flex-wrap gap-1.5">
      {characteristics.map((label) => (
        <Badge key={label} variant="secondary">
          {label}
        </Badge>
      ))}
      {badges.map((badge) => (
        <Badge
          key={badge}
          variant={
            badge.startsWith('commission') ||
            badge === 'voting' ||
            badge === 'chart_eligible'
              ? 'default'
              : 'secondary'
          }
        >
          {badgeLabel(badge)}
        </Badge>
      ))}
    </div>
  );
}

type QueueProps = {
  track: CatalogTrack;
  queue?: CatalogTrack[];
  saved?: boolean;
};

export function HeroTrack({ track, queue, saved }: QueueProps) {
  const { playTrack } = usePlayer();
  const badges = trackAiBadges(track);
  const characteristics = trackCharacteristicLabels(track).slice(0, 2);

  return (
    <div className="relative flex min-h-80 flex-col justify-end overflow-hidden rounded-xl border border-border bg-[#0a0a0a] p-5 text-left text-white">
      <button
        type="button"
        onClick={() => void playTrack(track, queue)}
        className="absolute inset-0 z-0 text-left"
        aria-label={`Play ${track.title}`}
      >
        <TrackCover trackId={track.id} title={track.title} src={track.artworkUrl} size="xl" fill dim />
      </button>
      <span className="absolute right-3 top-3 z-10 rounded-md border border-white/20 bg-black/50 px-2 py-1 text-xs font-semibold text-white">
        {formatDuration(track.durationMs)}
      </span>
      <div className="absolute right-3 bottom-3 z-10">
        <SaveButton
          trackId={track.id}
          initialSaved={saved}
          className="rounded-md bg-black/40 text-white hover:bg-black/60"
          variant="ghost"
        />
      </div>
      <div className="relative z-10 pointer-events-none">
        <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-white/70">
          Featured track
        </p>
        <h1 className="font-display text-3xl font-bold leading-tight text-white md:text-4xl">
          {track.title}
        </h1>
        <p className="mt-1 text-sm text-white/70">{trackArtist(track)}</p>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {characteristics.map((label) => (
            <Badge key={label} variant="secondary" className="bg-white text-black">
              {label}
            </Badge>
          ))}
          {badges.map((badge) => (
            <Badge key={badge} variant="secondary" className="bg-white text-black">
              {badgeLabel(badge)}
            </Badge>
          ))}
        </div>
      </div>
    </div>
  );
}

export function TrackTile({ track, queue, saved }: QueueProps) {
  const { playTrack } = usePlayer();
  const badges = trackAiBadges(track);

  return (
    <div className="relative flex min-h-38 flex-col justify-end overflow-hidden rounded-xl border border-border text-left text-white">
      <button
        type="button"
        onClick={() => void playTrack(track, queue)}
        className="absolute inset-0 z-0"
        aria-label={`Play ${track.title}`}
      >
        <TrackCover trackId={track.id} title={track.title} src={track.artworkUrl} size="md" fill dim />
      </button>
      <span className="absolute right-2 top-2 z-10 rounded-md bg-black/50 px-2 py-0.5 text-[11px] font-semibold">
        {formatDuration(track.durationMs)}
      </span>
      <div className="absolute right-1 bottom-1 z-10">
        <SaveButton trackId={track.id} initialSaved={saved} className="text-white" />
      </div>
      <div className="relative z-10 pointer-events-none p-3 pr-10">
        <p className="truncate text-sm font-semibold">{track.title}</p>
        <p className="truncate text-xs text-white/70">{trackArtist(track)}</p>
        <BadgeList track={track} badges={badges} />
      </div>
    </div>
  );
}

export function TrackCard({ track, queue, saved }: QueueProps) {
  const { playTrack } = usePlayer();
  const badges = trackAiBadges(track);

  return (
    <div className="group relative text-left">
      <button
        type="button"
        onClick={() => void playTrack(track, queue)}
        className="w-full text-left"
        aria-label={`Play ${track.title}`}
      >
        <div
          className={cn(
            'relative mb-2 aspect-square overflow-hidden rounded-xl border border-border transition-opacity group-hover:opacity-90',
          )}
        >
          <TrackCover trackId={track.id} title={track.title} src={track.artworkUrl} size="md" fill />
        </div>
        <p className="truncate text-sm font-semibold">{track.title}</p>
        <p className="truncate text-xs text-muted-foreground">{trackArtist(track)}</p>
        <BadgeList track={track} badges={badges} />
      </button>
      <div className="absolute right-1 top-1 z-10">
        <SaveButton
          trackId={track.id}
          initialSaved={saved}
          className="rounded-md bg-background/80"
        />
      </div>
    </div>
  );
}

export function ChartRow({
  rank,
  track,
  score,
  queue,
  saved,
  following,
  commissionHref,
  commissionLabel,
}: {
  rank: number;
  track: CatalogTrack;
  score: number;
  queue?: CatalogTrack[];
  saved?: boolean;
  following?: boolean;
  commissionHref?: string;
  commissionLabel?: string;
}) {
  const { playTrack } = usePlayer();
  const badges = trackAiBadges(track);

  return (
    <li className="flex flex-col gap-2 rounded-xl border border-border bg-card px-3 py-2.5 md:flex-row md:items-center md:gap-3">
      <button
        type="button"
        onClick={() => void playTrack(track, queue)}
        className="grid min-w-0 flex-1 grid-cols-[2.5rem_3.5rem_1fr_auto] items-center gap-3 text-left transition-colors hover:opacity-90"
      >
        <span className="font-display text-lg font-bold text-primary">{rank}</span>
        <div className="relative size-14 overflow-hidden rounded-lg">
          <TrackCover trackId={track.id} title={track.title} src={track.artworkUrl} size="sm" fill />
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{track.title}</p>
          <p className="truncate text-xs text-muted-foreground">{trackArtist(track)}</p>
          <BadgeList track={track} badges={badges} />
        </div>
        <span className="text-xs text-muted-foreground">{Math.round(score)}</span>
      </button>
      <div className="flex flex-wrap items-center gap-2 md:justify-end">
        <SaveButton trackId={track.id} initialSaved={saved} />
        {track.creator?.id ? (
          <FollowButton
            creatorProfileId={track.creator.id}
            initialFollowing={following}
          />
        ) : null}
        {commissionHref ? (
          <Button asChild size="sm" variant="outline">
            <Link href={commissionHref}>{commissionLabel ?? 'Commission desk'}</Link>
          </Button>
        ) : null}
      </div>
    </li>
  );
}
