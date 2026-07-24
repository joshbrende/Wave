'use client';

import { Pause, Play, SkipBack, SkipForward } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EqualizerBars } from '@/src/components/EqualizerBars';
import { TrackCover } from '@/src/components/TrackCover';
import { usePlayer } from '@/src/components/PlayerProvider';
import { formatDuration, trackArtist, type CatalogTrack } from '@/src/lib/api';
import { cn } from '@/lib/utils';

type LandingPlayerProps = {
  track: CatalogTrack | null;
};

export function LandingPlayer({ track }: LandingPlayerProps) {
  const { current, playing, progress, playTrack, toggle, source, error, levels } = usePlayer();

  if (!track) {
    return (
      <div className="w-full max-w-md rounded-2xl border border-white/15 bg-black/50 p-4 text-white backdrop-blur-md">
        <p className="text-sm font-semibold">Wave preview</p>
        <p className="text-xs text-white/55">Catalog offline — start the API to demo a track.</p>
      </div>
    );
  }

  const active = current?.id === track.id ? current : track;
  const isThisPlaying = current?.id === track.id && playing;

  return (
    <div className="w-full max-w-md rounded-2xl border border-white/15 bg-black/50 p-4 text-white backdrop-blur-md">
      <div className="mb-3 flex items-center gap-3">
        <div className="relative size-12 shrink-0 overflow-hidden rounded-lg">
          <TrackCover trackId={active.id} title={active.title} src={active.artworkUrl} size="sm" fill />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{active.title}</p>
          <p className="truncate text-xs text-white/55">
            {trackArtist(active)} · {formatDuration(active.durationMs)}
            {source === 'demo' && current?.id === track.id ? ' · demo' : ''}
          </p>
        </div>
        <EqualizerBars
          levels={current?.id === track.id ? levels : levels.map(() => 0.12)}
          playing={isThisPlaying}
          className="h-7 shrink-0"
          barClassName="bg-white"
        />
      </div>

      {error && current?.id === track.id ? (
        <p className="mb-2 text-[11px] text-amber-200/90">{error}</p>
      ) : null}

      <div className="mb-3 h-1 overflow-hidden rounded-full bg-white/15">
        <div
          className={cn('h-full bg-primary transition-[width] duration-200')}
          style={{
            width: `${Math.round((current?.id === track.id ? progress : 0) * 100)}%`,
          }}
        />
      </div>

      <div className="flex items-center justify-center gap-2">
        <Button
          type="button"
          size="icon"
          variant="ghost"
          className="text-white/70 hover:bg-white/10 hover:text-white"
          aria-label="Previous"
        >
          <SkipBack />
        </Button>
        <Button
          type="button"
          size="icon"
          className="rounded-full bg-white text-black hover:bg-white/90"
          aria-label={isThisPlaying ? 'Pause' : 'Play'}
          onClick={() => {
            if (current?.id === track.id) {
              toggle();
            } else {
              void playTrack(track);
            }
          }}
        >
          {isThisPlaying ? <Pause /> : <Play />}
        </Button>
        <Button
          type="button"
          size="icon"
          variant="ghost"
          className="text-white/70 hover:bg-white/10 hover:text-white"
          aria-label="Next"
        >
          <SkipForward />
        </Button>
      </div>
    </div>
  );
}
