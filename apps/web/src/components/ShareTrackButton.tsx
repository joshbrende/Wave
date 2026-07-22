'use client';

import { Copy, Share2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';

type ShareChannel = 'copy' | 'system';

type Props = {
  trackId: string;
  title: string;
  className?: string;
};

export function ShareTrackButton({ trackId, title, className }: Props) {
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState<ShareChannel | null>(null);
  const url =
    typeof window === 'undefined'
      ? `/track/${trackId}?utm_source=share`
      : `${window.location.origin}/track/${trackId}?utm_source=share`;

  async function recordShare(channel: ShareChannel) {
    await fetch('/api/listener/shares', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ trackId, channel }),
    });
  }

  async function copyLink() {
    setBusy('copy');
    setMessage(null);
    try {
      await navigator.clipboard.writeText(url);
      void recordShare('copy');
      setMessage('Link copied');
    } catch {
      setMessage('Could not copy link');
    } finally {
      setBusy(null);
    }
  }

  async function openShareSheet() {
    if (!navigator.share) {
      await copyLink();
      return;
    }

    setBusy('system');
    setMessage(null);
    try {
      await navigator.share({ title, url });
      void recordShare('system');
      setMessage('Shared');
    } catch {
      // A dismissed share sheet is not an error and must not be recorded.
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className={className ?? 'flex flex-wrap items-center gap-2'}>
      <Button type="button" variant="outline" onClick={() => void openShareSheet()} disabled={busy !== null}>
        <Share2 className="size-4" />
        {busy === 'system' ? 'Sharing…' : 'Share'}
      </Button>
      <Button type="button" variant="ghost" onClick={() => void copyLink()} disabled={busy !== null}>
        <Copy className="size-4" />
        {busy === 'copy' ? 'Copying…' : 'Copy link'}
      </Button>
      {message ? <span className="text-xs text-muted-foreground" role="status">{message}</span> : null}
    </div>
  );
}
