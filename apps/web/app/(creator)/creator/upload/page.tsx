'use client';

import { useEffect, useState } from 'react';
import { Upload } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ReleaseForm } from '@/src/components/ReleaseForm';
import { getApiBaseUrl } from '@/src/lib/api';
import type { Category, GenerationPlatform } from '@/src/lib/api';
import type { CreatorTrack } from '@/src/lib/server-api';

const ACCEPTED_TYPES = ['audio/mpeg', 'audio/wav', 'audio/flac', 'audio/mp4'];
const MAX_BYTES = 52_428_800;

const WIZARD_STEPS = ['Audio', 'Details', 'Cover', 'Review'] as const;

function titleFromFile(file: File) {
  return file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim();
}

function Stepper({ activeIndex }: { activeIndex: number }) {
  return (
    <ol className="mb-6 flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em]">
      {WIZARD_STEPS.map((step, index) => (
        <li
          key={step}
          className={
            index <= activeIndex ? 'text-primary' : 'text-muted-foreground'
          }
        >
          {index + 1}. {step}
          {index < WIZARD_STEPS.length - 1 ? <span className="mx-2 text-muted-foreground">→</span> : null}
        </li>
      ))}
    </ol>
  );
}

export default function CreatorUploadPage() {
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [track, setTrack] = useState<CreatorTrack | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [platforms, setPlatforms] = useState<GenerationPlatform[]>([]);

  useEffect(() => {
    if (!track) return;
    const base = getApiBaseUrl();
    void Promise.all([
      fetch(`${base}/v1/catalog/categories`).then((r) => (r.ok ? r.json() : [])),
      fetch(`${base}/v1/catalog/platforms`).then((r) => (r.ok ? r.json() : [])),
    ]).then(([nextCategories, nextPlatforms]) => {
      setCategories(nextCategories as Category[]);
      setPlatforms(nextPlatforms as GenerationPlatform[]);
    });
  }, [track]);

  function selectFile(next: File | null) {
    setError(null);
    if (!next) {
      setFile(null);
      return;
    }
    if (!ACCEPTED_TYPES.includes(next.type)) {
      setError('Choose an MP3, WAV, FLAC, or M4A audio file.');
      return;
    }
    if (next.size > MAX_BYTES) {
      setError('Audio files must be 50 MiB or smaller.');
      return;
    }
    setFile(next);
    setTitle((current) => current || titleFromFile(next));
  }

  async function upload(event: React.FormEvent) {
    event.preventDefault();
    if (!file || !title.trim()) {
      setError('Choose an audio file and enter a title.');
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const intentResponse = await fetch('/api/catalog/tracks/upload-intent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contentType: file.type, byteSize: file.size }),
      });
      const intent = (await intentResponse.json()) as { trackId?: string; uploadUrl?: string; error?: string };
      if (!intentResponse.ok || !intent.trackId || !intent.uploadUrl) {
        throw new Error(intent.error ?? 'Could not create an upload.');
      }

      const putResponse = await fetch(intent.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': file.type },
        body: file,
      });
      if (!putResponse.ok) {
        throw new Error('Audio upload failed. Please try again.');
      }

      const confirmResponse = await fetch(
        `/api/catalog/tracks/${encodeURIComponent(intent.trackId)}/confirm-upload`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title: title.trim() }),
        },
      );
      const confirmed = (await confirmResponse.json()) as {
        id?: string;
        title?: string;
        status?: string;
        error?: string;
      };
      if (!confirmResponse.ok || !confirmed.id) {
        throw new Error(confirmed.error ?? 'Could not confirm the audio upload.');
      }
      setTrack({
        id: confirmed.id,
        title: confirmed.title ?? title.trim(),
        status: confirmed.status ?? 'ATTRIBUTED',
        aiOrigin: true,
        outputClass: 'FULL_SONG',
        generationPlatform: null,
        lyrics: null,
        releaseYear: null,
        artworkUrl: null,
        categories: [],
        audioProfile: null,
      });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not upload audio.');
    } finally {
      setBusy(false);
    }
  }

  if (track) {
    return (
      <div className="mx-auto max-w-4xl">
        <Stepper activeIndex={1} />
        <div className="mb-6">
          <h1 className="font-display text-2xl font-bold tracking-tight">Finish your release</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Audio uploaded. Add your cover, provenance, and genres, then publish “{track.title}”.
          </p>
        </div>
        <ReleaseForm track={track} categories={categories} platforms={platforms} mode="wizard" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl">
      <Stepper activeIndex={0} />
      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle className="font-display text-2xl">Upload a track</CardTitle>
          <CardDescription>
            Add your own release to Wave. You&apos;ll set the cover, Made with, and genres before publishing.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={upload} className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="audio-file">Audio file</Label>
              <Input
                id="audio-file"
                type="file"
                accept=".mp3,.wav,.flac,.m4a,audio/mpeg,audio/wav,audio/flac,audio/mp4"
                disabled={busy}
                onChange={(event) => selectFile(event.target.files?.[0] ?? null)}
              />
              <p className="text-xs text-muted-foreground">MP3, WAV, FLAC, or M4A · maximum 50 MiB. WAV or FLAC preferred.</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="track-title">Title</Label>
              <Input
                id="track-title"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="Name your track"
                maxLength={160}
                disabled={busy}
              />
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground">
              By uploading, you confirm that you have the rights to distribute this audio on Wave.
            </p>
            {error ? (
              <Alert variant="destructive">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            ) : null}
            <Button type="submit" disabled={busy || !file} className="rounded-xl">
              <Upload className="size-4" />
              {busy ? 'Uploading…' : 'Upload & continue'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
