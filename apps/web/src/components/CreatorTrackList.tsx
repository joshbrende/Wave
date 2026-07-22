'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  coverColor,
  ingestSourceLabel,
  isDemoTrack,
  isDraftPlatform,
  trackCharacteristicLabels,
} from '@/src/lib/api';
import type { CreatorTrack } from '@/src/lib/server-api';

function statusLabel(status: string) {
  return status.replace(/_/g, ' ').toLowerCase();
}

export function CreatorTrackList({
  tracks,
  showPublish = true,
}: {
  tracks: CreatorTrack[];
  showPublish?: boolean;
}) {
  const [rows, setRows] = useState(tracks);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function publish(trackId: string) {
    setBusyId(trackId);
    setMessage(null);
    try {
      const res = await fetch(`/api/catalog/tracks/${encodeURIComponent(trackId)}/publish`, {
        method: 'POST',
      });
      const body = (await res.json()) as { status?: string; error?: string };
      if (!res.ok) {
        setMessage(body.error ?? 'Publish failed');
        return;
      }
      setRows((prev) =>
        prev.map((track) =>
          track.id === trackId ? { ...track, status: body.status ?? 'PUBLISHED' } : track,
        ),
      );
      setMessage('Track published.');
    } catch {
      setMessage('Publish failed');
    } finally {
      setBusyId(null);
    }
  }

  if (!rows.length) {
    return (
      <Card>
        <CardContent className="py-8 text-sm text-muted-foreground">
          No attributed tracks yet. Upload a track or open the claim inbox to verify partner-ingested releases.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-3">
      {message ? <p className="text-sm text-muted-foreground">{message}</p> : null}
      <ul className="flex list-none flex-col gap-3 p-0">
        {rows.map((track) => (
          <li key={track.id}>
            <Card className="overflow-hidden">
              <CardContent className="flex flex-wrap items-center gap-4 p-4">
                <div
                  className="size-14 shrink-0 rounded-lg"
                  style={{ background: coverColor(track.id) }}
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{track.title}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {ingestSourceLabel(track.partner)} · {statusLabel(track.status)}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {trackCharacteristicLabels(track)
                      .slice(0, 2)
                      .map((label) => (
                      <Badge key={label} variant="secondary">
                        {label}
                      </Badge>
                      ))}
                    {!track.generationPlatform ||
                    isDraftPlatform(track.generationPlatform.slug) ||
                    (track.generationPlatform.slug === 'wave-seed' && !isDemoTrack(track)) ? (
                      <Badge variant="secondary">Made with · Not set</Badge>
                    ) : null}
                    {track.audioProfile ? (
                      <Badge variant="outline">{track.audioProfile.mixReadiness.replace(/_/g, ' ')}</Badge>
                    ) : null}
                    {track.commission?.badge === 'voting' ? (
                      <Badge>Commission voting</Badge>
                    ) : null}
                    {track.commission?.badge === 'commissioned_tba' ? (
                      <Badge variant="outline">Commissioned · TBA</Badge>
                    ) : null}
                    {track.commission?.badge === 'released' ? (
                      <Badge>Commission released</Badge>
                    ) : null}
                  </div>
                </div>
                {showPublish && track.status === 'ATTRIBUTED' ? (
                  <Button
                    size="sm"
                    disabled={busyId === track.id}
                    onClick={() => void publish(track.id)}
                  >
                    {busyId === track.id ? 'Publishing…' : 'Publish'}
                  </Button>
                ) : null}
                <Button asChild size="sm" variant="outline">
                  <Link href={`/creator/tracks/${encodeURIComponent(track.id)}`}>Manage</Link>
                </Button>
              </CardContent>
            </Card>
          </li>
        ))}
      </ul>
    </div>
  );
}
