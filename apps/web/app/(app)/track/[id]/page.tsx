import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { TrackCover } from '@/src/components/TrackCover';
import { PublicTrackPlayer } from '@/src/components/PublicTrackPlayer';
import { ShareTrackButton } from '@/src/components/ShareTrackButton';
import {
  fetchTrack,
  formatDuration,
  isListenerHiddenPlatform,
  outputClassLabel,
  trackArtist,
} from '@/src/lib/api';

type TrackPageProps = {
  params: Promise<{ id: string }>;
};

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: TrackPageProps): Promise<Metadata> {
  const { id } = await params;
  try {
    const track = await fetchTrack(id);
    const title = `${track.title} | Wave`;
    const description = `Listen to ${track.title} by ${trackArtist(track)} on Wave.`;
    return {
      title,
      description,
      openGraph: {
        title,
        description,
        type: 'music.song',
        images: [{ url: `https://picsum.photos/seed/${encodeURIComponent(track.id)}/1200/630` }],
      },
      twitter: { card: 'summary_large_image', title, description },
    };
  } catch {
    return { title: 'Track not found | Wave' };
  }
}

export default async function PublicTrackPage({ params }: TrackPageProps) {
  const { id } = await params;
  let track;
  try {
    track = await fetchTrack(id);
  } catch {
    notFound();
  }

  return (
    <main className="mx-auto max-w-3xl py-8">
      <article className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
        <div className="relative aspect-16/8 bg-muted">
          <TrackCover trackId={track.id} title={track.title} src={track.artworkUrl} size="xl" fill />
        </div>
        <div className="space-y-5 p-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">Now playing</p>
            <h1 className="mt-1 font-display text-3xl font-bold tracking-tight">{track.title}</h1>
            <p className="mt-2 text-muted-foreground">by {trackArtist(track)}</p>
          </div>
          <div className="flex flex-wrap gap-2 text-sm text-muted-foreground">
            {track.generationPlatform?.name &&
            !isListenerHiddenPlatform(track.generationPlatform.slug, track.partner) ? (
              <span>
                {track.generationPlatform.slug === 'wave-seed'
                  ? track.generationPlatform.name
                  : `Made with ${track.generationPlatform.name}`}
              </span>
            ) : null}
            {outputClassLabel(track.outputClass) ? (
              <>
                {track.generationPlatform?.name &&
                !isListenerHiddenPlatform(track.generationPlatform.slug, track.partner) ? (
                  <span aria-hidden>·</span>
                ) : null}
                <span>{outputClassLabel(track.outputClass)}</span>
              </>
            ) : null}
            <span aria-hidden>·</span>
            <span>{formatDuration(track.durationMs)}</span>
            {track.releaseYear ? (
              <>
                <span aria-hidden>·</span>
                <span>{track.releaseYear}</span>
              </>
            ) : null}
          </div>
          {track.categories.length ? (
            <p className="text-sm text-muted-foreground">
              {track.categories.map((category) => category.name).join(' · ')}
            </p>
          ) : null}
          <div className="flex flex-wrap items-center gap-2">
            <PublicTrackPlayer track={track} />
            <ShareTrackButton trackId={track.id} title={track.title} />
          </div>
          {track.lyrics?.trim() ? (
            <div className="rounded-xl border border-border bg-muted/40 p-4">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">Lyrics</p>
              <p className="mt-2 whitespace-pre-line text-sm text-foreground/90">{track.lyrics}</p>
            </div>
          ) : null}
        </div>
      </article>
    </main>
  );
}
