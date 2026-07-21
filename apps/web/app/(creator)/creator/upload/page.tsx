'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Upload } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

const ACCEPTED_TYPES = ['audio/mpeg', 'audio/wav', 'audio/flac', 'audio/mp4'];
const MAX_BYTES = 52_428_800;

function titleFromFile(file: File) {
  return file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim();
}

export default function CreatorUploadPage() {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
      const confirmed = (await confirmResponse.json()) as { error?: string };
      if (!confirmResponse.ok) {
        throw new Error(confirmed.error ?? 'Could not confirm the audio upload.');
      }
      router.push(`/creator/tracks/${encodeURIComponent(intent.trackId)}`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not upload audio.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl">
      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle className="font-display text-2xl">Upload a track</CardTitle>
          <CardDescription>
            Add your own release to Wave. You&apos;ll set Made with and genres before publishing.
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
              {busy ? 'Uploading…' : 'Upload track'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
