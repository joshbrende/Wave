'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import type { ClaimInboxTrack } from '@/src/lib/server-api';

type Props = {
  initialInbox: ClaimInboxTrack[];
};

export function ClaimInbox({ initialInbox }: Props) {
  const [inbox, setInbox] = useState(initialInbox);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function claim(trackId: string) {
    setBusyId(trackId);
    setMessage(null);
    try {
      const res = await fetch('/api/claims', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ trackId }),
      });
      const body = (await res.json()) as {
        status?: string;
        error?: string;
        claimId?: string;
      };
      if (!res.ok) {
        setMessage(body.error ?? 'Claim failed');
        return;
      }

      if (body.status === 'verified') {
        setInbox((prev) => prev.filter((track) => track.id !== trackId));
        setMessage('Claim verified — track is now on your creator profile.');
        return;
      }
      if (body.status === 'partner_attributed') {
        setMessage('This track is already attributed to a partner creator.');
        return;
      }
      if (body.status === 'contested') {
        setInbox((prev) => prev.filter((track) => track.id !== trackId));
        setMessage('Claim contested — an admin will review.');
        return;
      }
      setMessage(`Claim result: ${body.status ?? 'unknown'}`);
    } catch {
      setMessage('Claim failed');
    } finally {
      setBusyId(null);
    }
  }

  if (!inbox.length) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Claim inbox</CardTitle>
          <CardDescription>
            No unclaimed partner tracks right now. Re-seed the API to add{' '}
            <code>Unclaimed Signal</code>.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {message ? <p className="text-sm text-muted-foreground">{message}</p> : null}
      <ul className="flex list-none flex-col gap-3 p-0">
        {inbox.map((track) => (
          <li key={track.id}>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">{track.title}</CardTitle>
                <CardDescription>
                  {track.partner?.brandingName ?? track.partner?.name ?? 'Partner studio'} ·{' '}
                  {track.status}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Button
                  type="button"
                  size="sm"
                  disabled={busyId === track.id}
                  onClick={() => void claim(track.id)}
                >
                  {busyId === track.id ? 'Claiming…' : 'Claim this track'}
                </Button>
              </CardContent>
            </Card>
          </li>
        ))}
      </ul>
    </div>
  );
}
