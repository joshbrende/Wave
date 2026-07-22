'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ingestSourceLabel } from '@/src/lib/api';
import type { ClaimInboxTrack } from '@/src/lib/server-api';

export function CreatorClaimQueue({ initialInbox }: { initialInbox: ClaimInboxTrack[] }) {
  const [inbox, setInbox] = useState(initialInbox.slice(0, 3));
  const [busyId, setBusyId] = useState<string | null>(null);

  async function claim(trackId: string) {
    setBusyId(trackId);
    try {
      const res = await fetch('/api/claims', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ trackId }),
      });
      if (res.ok) {
        setInbox((prev) => prev.filter((track) => track.id !== trackId));
      }
    } finally {
      setBusyId(null);
    }
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Claim queue</CardTitle>
        <CardDescription>Unclaimed partner tracks waiting for you</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {inbox.length === 0 ? (
          <p className="text-sm text-muted-foreground">Inbox clear — check back after partner ingest.</p>
        ) : (
          inbox.map((track) => (
            <div
              key={track.id}
              className="flex items-center justify-between gap-3 rounded-lg border border-border bg-muted/40 px-3 py-2.5"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{track.title}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {ingestSourceLabel(track.partner)}
                </p>
              </div>
              <Button
                size="sm"
                variant="outline"
                disabled={busyId === track.id}
                onClick={() => void claim(track.id)}
              >
                {busyId === track.id ? '…' : 'Claim'}
              </Button>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}
