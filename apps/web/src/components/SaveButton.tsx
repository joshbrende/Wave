'use client';

import { useAuth } from '@clerk/nextjs';
import { Bookmark } from 'lucide-react';
import { useEffect, useState, type MouseEvent } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

type Props = {
  trackId: string;
  initialSaved?: boolean;
  className?: string;
  size?: 'default' | 'sm' | 'icon';
  variant?: 'ghost' | 'outline' | 'secondary';
};

export function SaveButton({
  trackId,
  initialSaved = false,
  className,
  size = 'icon',
  variant = 'ghost',
}: Props) {
  const { isSignedIn } = useAuth();
  const [saved, setSaved] = useState(initialSaved);
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState<string | null>(null);

  useEffect(() => {
    setSaved(initialSaved);
  }, [initialSaved, trackId]);

  async function onToggle(event: MouseEvent) {
    event.preventDefault();
    event.stopPropagation();
    if (!isSignedIn) {
      setHint('Sign in to save');
      return;
    }
    setBusy(true);
    setHint(null);
    try {
      const res = await fetch('/api/listener/saves', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ trackId }),
      });
      const body = (await res.json()) as { saved?: boolean; error?: string };
      if (!res.ok) {
        setHint(body.error ?? 'Could not save');
        return;
      }
      setSaved(Boolean(body.saved));
    } catch {
      setHint('Could not save');
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className={cn('inline-flex items-center gap-1', className)}>
      <Button
        type="button"
        size={size}
        variant={variant}
        aria-label={saved ? 'Unsave track' : 'Save track'}
        aria-pressed={saved}
        disabled={busy}
        onClick={onToggle}
        className={cn(saved && 'text-primary')}
      >
        <Bookmark className={cn('size-4', saved && 'fill-current')} />
      </Button>
      {hint ? <span className="text-[11px] text-muted-foreground">{hint}</span> : null}
    </span>
  );
}
