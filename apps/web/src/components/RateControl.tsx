'use client';

import { useAuth } from '@clerk/nextjs';
import { useState, type MouseEvent } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

type Props = {
  trackId: string;
  initialScore?: number | null;
  className?: string;
};

export function RateControl({ trackId, initialScore = null, className }: Props) {
  const { isSignedIn } = useAuth();
  const [score, setScore] = useState<number | null>(initialScore);
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState<string | null>(null);

  async function rate(next: number, event: MouseEvent) {
    event.preventDefault();
    event.stopPropagation();
    if (!isSignedIn) {
      setHint('Sign in to rate');
      return;
    }
    setBusy(true);
    setHint(null);
    try {
      const res = await fetch('/api/listener/ratings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ trackId, score: next }),
      });
      const body = (await res.json()) as { score?: number; error?: string };
      if (!res.ok) {
        setHint(body.error ?? 'Could not rate');
        return;
      }
      setScore(typeof body.score === 'number' ? body.score : next);
    } catch {
      setHint('Could not rate');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={cn('flex flex-col items-end gap-0.5', className)}>
      <div className="flex items-center gap-0.5" role="group" aria-label="Rate track">
        {[1, 2, 3, 4, 5].map((value) => {
          const active = score != null && value <= score;
          return (
            <Button
              key={value}
              type="button"
              size="icon"
              variant="ghost"
              disabled={busy}
              aria-label={`Rate ${value} of 5`}
              aria-pressed={score === value}
              className={cn(
                'size-7 text-xs font-semibold',
                active
                  ? 'text-primary hover:text-primary'
                  : 'text-player-foreground/40 hover:text-player-foreground',
              )}
              onClick={(event) => void rate(value, event)}
            >
              {value}
            </Button>
          );
        })}
      </div>
      {hint ? <span className="text-[10px] text-player-foreground/55">{hint}</span> : null}
    </div>
  );
}
