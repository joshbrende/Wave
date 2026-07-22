'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { AudioProfilePanel } from '@/src/components/AudioProfilePanel';
import { ShareTrackButton } from '@/src/components/ShareTrackButton';
import type { Category, GenerationPlatform, TrackOutputClass } from '@/src/lib/api';
import { groupCategories } from '@/src/lib/api';
import type { CreatorTrack } from '@/src/lib/server-api';

const OUTPUT_CLASSES: Array<{ value: TrackOutputClass; label: string }> = [
  { value: 'FULL_SONG', label: 'Full song' },
  { value: 'INSTRUMENTAL', label: 'Instrumental' },
  { value: 'DAW_ASSISTED', label: 'DAW-assisted' },
  { value: 'OPEN_SOURCE', label: 'Open source' },
];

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
}: {
  track: CreatorTrack;
  categories: Category[];
  platforms: GenerationPlatform[];
}) {
  const router = useRouter();
  const [outputClass, setOutputClass] = useState<TrackOutputClass>(track.outputClass ?? 'FULL_SONG');
  const [platform, setPlatform] = useState(
    !track.generationPlatform || track.generationPlatform.slug === 'wave-draft'
      ? ''
      : track.generationPlatform.slug,
  );
  const [genreSlugs, setGenreSlugs] = useState(() => new Set(track.categories.map((category) => category.slug)));
  const [busy, setBusy] = useState<'save' | 'publish' | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const editable = track.status === 'ATTRIBUTED';
  const visiblePlatforms = platforms.filter(
    (item) => item.slug !== 'wave-draft' && item.slug !== 'wave-seed',
  );
  const genreGroups = groupCategories(
    categories.filter((category) => category.source !== 'seed-legacy'),
  );

  function toggleGenre(slug: string, checked: boolean) {
    setGenreSlugs((current) => {
      const next = new Set(current);
      if (checked) next.add(slug);
      else next.delete(slug);
      return next;
    });
  }

  async function save() {
    if (!platform) {
      setError('Choose the platform used to make this track.');
      return;
    }
    setBusy('save');
    setError(null);
    setMessage(null);
    try {
      const [details, genres] = await Promise.all([
        fetch(`/api/catalog/tracks/${encodeURIComponent(track.id)}/characteristics`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ outputClass, generationPlatform: platform }),
        }),
        fetch(`/api/catalog/tracks/${encodeURIComponent(track.id)}/categories`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ categorySlugs: [...genreSlugs] }),
        }),
      ]);
      const detailsBody = (await details.json()) as { error?: string };
      const genresBody = (await genres.json()) as { error?: string };
      if (!details.ok) throw new Error(detailsBody.error ?? 'Could not save Made with details.');
      if (!genres.ok) throw new Error(genresBody.error ?? 'Could not save genres.');
      setMessage('Release details saved.');
      router.refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not save release details.');
    } finally {
      setBusy(null);
    }
  }

  async function publish() {
    setBusy('publish');
    setError(null);
    setMessage(null);
    try {
      const response = await fetch(`/api/catalog/tracks/${encodeURIComponent(track.id)}/publish`, { method: 'POST' });
      const body = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(body.error ?? 'Could not publish this track.');
      setMessage('Track published. Your share link is ready.');
      router.refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not publish this track.');
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">Release</p>
        <h2 className="mt-1 font-display text-3xl font-bold tracking-tight">{track.title}</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          {editable ? 'Complete these details before taking your track live.' : 'This release is live on Wave.'}
        </p>
      </div>

      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle className="text-base">Made with</CardTitle>
          <CardDescription>Creator-declared provenance. Audio measurements appear separately below.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="output-class">Output class</Label>
              <select
                id="output-class"
                value={outputClass}
                disabled={!editable || busy !== null}
                onChange={(event) => setOutputClass(event.target.value as TrackOutputClass)}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                {OUTPUT_CLASSES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="generation-platform">Platform</Label>
              <select
                id="generation-platform"
                value={platform}
                disabled={!editable || busy !== null}
                onChange={(event) => setPlatform(event.target.value)}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="">Not set</option>
                {visiblePlatforms.map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}
              </select>
            </div>
          </div>
          <div className="space-y-4">
            <Label>Genres</Label>
            {genreGroups.map((group) => (
              <div key={group.groupSlug} className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                  {group.groupName}
                </p>
                <div className="flex flex-wrap gap-2">
                  {group.categories.map((category) => (
                    <label
                      key={category.slug}
                      className="flex cursor-pointer items-center gap-2 rounded-full border border-border px-3 py-1.5 text-sm"
                    >
                      <input
                        type="checkbox"
                        checked={genreSlugs.has(category.slug)}
                        disabled={!editable || busy !== null}
                        onChange={(event) => toggleGenre(category.slug, event.target.checked)}
                      />
                      {category.name}
                    </label>
                  ))}
                </div>
              </div>
            ))}
          </div>
          {editable ? <Button onClick={() => void save()} disabled={busy !== null} className="rounded-xl">{busy === 'save' ? 'Saving…' : 'Save release details'}</Button> : null}
        </CardContent>
      </Card>

      <AudioProfilePanel profile={track.audioProfile} />

      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle className="text-base">Actions</CardTitle>
          <CardDescription>Analysis is advisory; publishing requires a platform and at least one genre.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {editable ? (
            <p className="text-xs leading-relaxed text-muted-foreground">
              By publishing, you confirm that you have the rights to distribute this AI-assisted work on Wave.
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
          {editable ? <Button onClick={() => void publish()} disabled={busy !== null} className="rounded-xl">{busy === 'publish' ? 'Publishing…' : 'Publish'}</Button> : null}
          {DISCOVERABLE_TRACK_STATUSES.has(track.status) ? <ShareTrackButton trackId={track.id} title={track.title} /> : null}
          </div>
        </CardContent>
      </Card>

      {error ? <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert> : null}
      {message ? <Alert><AlertDescription>{message}</AlertDescription></Alert> : null}
    </div>
  );
}
