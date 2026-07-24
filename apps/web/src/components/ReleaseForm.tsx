'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, Circle, ImagePlus } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { Category, GenerationPlatform, TrackOutputClass } from '@/src/lib/api';
import { groupCategories } from '@/src/lib/api';
import { publishBlockers } from '@/src/lib/release-form';
import type { CreatorTrack } from '@/src/lib/server-api';

const OUTPUT_CLASSES: Array<{ value: TrackOutputClass; label: string }> = [
  { value: 'FULL_SONG', label: 'Full song' },
  { value: 'INSTRUMENTAL', label: 'Instrumental' },
  { value: 'DAW_ASSISTED', label: 'DAW-assisted' },
  { value: 'OPEN_SOURCE', label: 'Open source' },
];

const MAX_ARTWORK_BYTES = 10_485_760;
const ACCEPTED_ARTWORK_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

const CONTROL_CLASS =
  'flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm';

export function ReleaseForm({
  track,
  categories,
  platforms,
  mode,
}: {
  track: CreatorTrack;
  categories: Category[];
  platforms: GenerationPlatform[];
  mode: 'wizard' | 'detail';
}) {
  const router = useRouter();
  const editable = track.status === 'ATTRIBUTED';

  const [title, setTitle] = useState(track.title === 'Untitled' ? '' : track.title);
  const [outputClass, setOutputClass] = useState<TrackOutputClass>(track.outputClass ?? 'FULL_SONG');
  const [platform, setPlatform] = useState(
    !track.generationPlatform || track.generationPlatform.slug === 'wave-draft'
      ? ''
      : track.generationPlatform.slug,
  );
  const [genreSlugs, setGenreSlugs] = useState(() => new Set(track.categories.map((c) => c.slug)));
  const [releaseYear, setReleaseYear] = useState(
    track.releaseYear != null ? String(track.releaseYear) : '',
  );
  const [lyrics, setLyrics] = useState(track.lyrics ?? '');
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverUrl, setCoverUrl] = useState<string | null>(track.artworkUrl ?? null);
  const [hasArtwork, setHasArtwork] = useState(Boolean(track.artworkUrl));

  const [busy, setBusy] = useState<'save' | 'publish' | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const visiblePlatforms = platforms.filter(
    (item) => item.slug !== 'wave-draft' && item.slug !== 'wave-seed',
  );
  const genreGroups = groupCategories(
    categories.filter((category) => category.source !== 'seed-legacy'),
  );

  const parsedYear = releaseYear.trim() === '' ? null : Number.parseInt(releaseYear, 10);
  const blockers = useMemo(
    () =>
      publishBlockers({
        title,
        outputClass,
        generationPlatform: platform,
        categorySlugs: [...genreSlugs],
        releaseYear: Number.isNaN(parsedYear as number) ? null : parsedYear,
        lyrics,
        hasArtwork,
        hasAudio: true,
      }),
    [title, outputClass, platform, genreSlugs, parsedYear, lyrics, hasArtwork],
  );

  function toggleGenre(slug: string, checked: boolean) {
    setGenreSlugs((current) => {
      const next = new Set(current);
      if (checked) next.add(slug);
      else next.delete(slug);
      return next;
    });
  }

  function selectCover(next: File | null) {
    setError(null);
    if (!next) {
      setCoverFile(null);
      return;
    }
    if (!ACCEPTED_ARTWORK_TYPES.includes(next.type)) {
      setError('Choose a JPEG, PNG, or WebP image for the cover.');
      return;
    }
    if (next.size > MAX_ARTWORK_BYTES) {
      setError('Cover images must be 10 MiB or smaller.');
      return;
    }
    setCoverFile(next);
    setCoverUrl(URL.createObjectURL(next));
  }

  async function uploadCover() {
    if (!coverFile) return;
    const intentResponse = await fetch(
      `/api/catalog/tracks/${encodeURIComponent(track.id)}/artwork-intent`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contentType: coverFile.type, byteSize: coverFile.size }),
      },
    );
    const intent = (await intentResponse.json()) as { uploadUrl?: string; error?: string };
    if (!intentResponse.ok || !intent.uploadUrl) {
      throw new Error(intent.error ?? 'Could not start the cover upload.');
    }
    const putResponse = await fetch(intent.uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': coverFile.type },
      body: coverFile,
    });
    if (!putResponse.ok) {
      throw new Error('Cover upload failed. Please try again.');
    }
    const confirmResponse = await fetch(
      `/api/catalog/tracks/${encodeURIComponent(track.id)}/confirm-artwork`,
      { method: 'POST' },
    );
    const confirmed = (await confirmResponse.json()) as { error?: string };
    if (!confirmResponse.ok) {
      throw new Error(confirmed.error ?? 'Could not confirm the cover upload.');
    }
    setHasArtwork(true);
    setCoverFile(null);
  }

  async function save() {
    setBusy('save');
    setError(null);
    setMessage(null);
    try {
      if (editable) {
        if (!platform) {
          throw new Error('Choose the platform used to make this track.');
        }
        const [details, genres, metadata] = await Promise.all([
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
          fetch(`/api/catalog/tracks/${encodeURIComponent(track.id)}/metadata`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              title: title.trim(),
              lyrics,
              releaseYear: parsedYear,
            }),
          }),
        ]);
        const detailsBody = (await details.json()) as { error?: string };
        const genresBody = (await genres.json()) as { error?: string };
        const metadataBody = (await metadata.json()) as { error?: string };
        if (!details.ok) throw new Error(detailsBody.error ?? 'Could not save Made with details.');
        if (!genres.ok) throw new Error(genresBody.error ?? 'Could not save genres.');
        if (!metadata.ok) throw new Error(metadataBody.error ?? 'Could not save release info.');
        if (coverFile) await uploadCover();
      } else {
        const metadata = await fetch(
          `/api/catalog/tracks/${encodeURIComponent(track.id)}/metadata`,
          {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ lyrics }),
          },
        );
        const metadataBody = (await metadata.json()) as { error?: string };
        if (!metadata.ok) throw new Error(metadataBody.error ?? 'Could not save lyrics.');
      }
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
      const response = await fetch(
        `/api/catalog/tracks/${encodeURIComponent(track.id)}/publish`,
        { method: 'POST' },
      );
      const body = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(body.error ?? 'Could not publish this track.');
      setMessage('Track published. Your share link is ready.');
      if (mode === 'wizard') {
        router.push(`/creator/tracks/${encodeURIComponent(track.id)}`);
      } else {
        router.refresh();
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not publish this track.');
    } finally {
      setBusy(null);
    }
  }

  const disabled = busy !== null;

  return (
    <div className="space-y-6">
      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle className="text-base">Release details</CardTitle>
          <CardDescription>
            {editable
              ? 'Creator-declared provenance and release info. Audio measurements appear separately.'
              : 'This release is live. Only lyrics can be edited now.'}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="release-title">Title</Label>
              <Input
                id="release-title"
                value={title}
                disabled={!editable || disabled}
                maxLength={160}
                placeholder="Name your track"
                onChange={(event) => setTitle(event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="release-year">Release year</Label>
              <Input
                id="release-year"
                type="number"
                inputMode="numeric"
                min={1000}
                max={2100}
                value={releaseYear}
                disabled={!editable || disabled}
                placeholder="2024"
                onChange={(event) => setReleaseYear(event.target.value)}
              />
            </div>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="output-class">Output class</Label>
              <select
                id="output-class"
                value={outputClass}
                disabled={!editable || disabled}
                onChange={(event) => setOutputClass(event.target.value as TrackOutputClass)}
                className={CONTROL_CLASS}
              >
                {OUTPUT_CLASSES.map((item) => (
                  <option key={item.value} value={item.value}>{item.label}</option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="generation-platform">Platform</Label>
              <select
                id="generation-platform"
                value={platform}
                disabled={!editable || disabled}
                onChange={(event) => setPlatform(event.target.value)}
                className={CONTROL_CLASS}
              >
                <option value="">Not set</option>
                {visiblePlatforms.map((item) => (
                  <option key={item.slug} value={item.slug}>{item.name}</option>
                ))}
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
                        disabled={!editable || disabled}
                        onChange={(event) => toggleGenre(category.slug, event.target.checked)}
                      />
                      {category.name}
                    </label>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <div className="space-y-2">
            <Label htmlFor="release-lyrics">Lyrics (optional)</Label>
            <textarea
              id="release-lyrics"
              value={lyrics}
              disabled={disabled}
              rows={5}
              placeholder="Paste lyrics to show on the track page"
              onChange={(event) => setLyrics(event.target.value)}
              className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            />
          </div>
        </CardContent>
      </Card>

      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle className="text-base">Cover art</CardTitle>
          <CardDescription>Required to publish · JPEG, PNG, or WebP · maximum 10 MiB.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center gap-4">
            <div className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-muted">
              {coverUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={coverUrl} alt="Cover preview" className="size-full object-cover" />
              ) : (
                <ImagePlus className="size-6 text-muted-foreground" />
              )}
            </div>
            <div className="space-y-2">
              <Input
                id="cover-file"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={!editable || disabled}
                onChange={(event) => selectCover(event.target.files?.[0] ?? null)}
              />
              <p className="text-xs text-muted-foreground">
                {hasArtwork && !coverFile ? 'Cover uploaded.' : 'Choose an image, then Save to upload it.'}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {editable ? (
        <Card className="shadow-sm">
          <CardHeader>
            <CardTitle className="text-base">{mode === 'wizard' ? 'Review & publish' : 'Publish'}</CardTitle>
            <CardDescription>Complete every requirement below before your track can go live.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <ul className="space-y-1.5">
              {PUBLISH_REQUIREMENTS.map((requirement) => {
                const done = !blockers.includes(requirement);
                return (
                  <li key={requirement} className="flex items-center gap-2 text-sm">
                    {done ? (
                      <CheckCircle2 className="size-4 text-primary" />
                    ) : (
                      <Circle className="size-4 text-muted-foreground" />
                    )}
                    <span className={done ? 'text-foreground' : 'text-muted-foreground'}>{requirement}</span>
                  </li>
                );
              })}
            </ul>
            <p className="text-xs leading-relaxed text-muted-foreground">
              By publishing, you confirm that you have the rights to distribute this AI-assisted work on Wave.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => void save()} disabled={disabled} variant="outline" className="rounded-xl">
                {busy === 'save' ? 'Saving…' : 'Save draft'}
              </Button>
              <Button
                onClick={() => void publish()}
                disabled={disabled || blockers.length > 0}
                className="rounded-xl"
              >
                {busy === 'publish' ? 'Publishing…' : 'Publish'}
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <Button onClick={() => void save()} disabled={disabled} className="rounded-xl">
          {busy === 'save' ? 'Saving…' : 'Save lyrics'}
        </Button>
      )}

      {error ? <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert> : null}
      {message ? <Alert><AlertDescription>{message}</AlertDescription></Alert> : null}
    </div>
  );
}

const PUBLISH_REQUIREMENTS = [
  'Audio file',
  'Title',
  'Cover art',
  'Platform',
  'At least one genre',
  'Release year',
];
