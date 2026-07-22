'use client';

import { useAuth } from '@clerk/nextjs';
import { useEffect, useState, type MouseEvent } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

type Props = {
  creatorProfileId: string;
  initialFollowing?: boolean;
  className?: string;
  label?: string;
};

export function FollowButton({
  creatorProfileId,
  initialFollowing = false,
  className,
  label,
}: Props) {
  const { isSignedIn } = useAuth();
  const [following, setFollowing] = useState(initialFollowing);
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState<string | null>(null);

  useEffect(() => {
    setFollowing(initialFollowing);
  }, [initialFollowing, creatorProfileId]);

  async function onToggle(event: MouseEvent) {
    event.preventDefault();
    event.stopPropagation();
    if (!isSignedIn) {
      setHint('Sign in to follow');
      return;
    }
    setBusy(true);
    setHint(null);
    try {
      const res = await fetch('/api/listener/follows', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ creatorProfileId }),
      });
      const body = (await res.json()) as { following?: boolean; error?: string };
      if (!res.ok) {
        setHint(body.error ?? 'Could not follow');
        return;
      }
      setFollowing(Boolean(body.following));
    } catch {
      setHint('Could not follow');
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className={cn('inline-flex flex-col items-start gap-0.5', className)}>
      <Button
        type="button"
        size="sm"
        variant={following ? 'secondary' : 'outline'}
        disabled={busy}
        onClick={onToggle}
        aria-pressed={following}
      >
        {label ?? (following ? 'Following' : 'Follow')}
      </Button>
      {hint ? <span className="text-[11px] text-muted-foreground">{hint}</span> : null}
    </span>
  );
}
