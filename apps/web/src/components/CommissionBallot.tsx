'use client';

import { SignInButton, useAuth } from '@clerk/nextjs';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import type { CommissionCampaign } from '@/src/lib/api';
import { cn } from '@/lib/utils';

const BOOST_OPTIONS = [
  { label: '$1', cents: 100 },
  { label: '$5', cents: 500 },
  { label: '$10', cents: 1000 },
] as const;

type Props = {
  campaign: CommissionCampaign;
  maxTally: number;
  variant?: 'desk' | 'moment';
  pulseIds?: Record<string, number>;
  onCampaignChange?: (campaign: CommissionCampaign) => void;
  /** When false, Vote/Boost are disabled (countdown elapsed or status closed). */
  votingOpen?: boolean;
};

export function CommissionBallot({
  campaign,
  maxTally,
  variant = 'desk',
  pulseIds = {},
  onCampaignChange,
  votingOpen = true,
}: Props) {
  const { isSignedIn } = useAuth();
  const router = useRouter();
  const [amountCents, setAmountCents] = useState(500);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const isMoment = variant === 'moment';
  const actionsEnabled = votingOpen && campaign.status === 'voting_open';

  async function vote(shortlistEntryId: string) {
    if (!actionsEnabled) return;
    setBusyKey(`vote-${shortlistEntryId}`);
    setMessage(null);
    try {
      const res = await fetch(`/api/commission/campaigns/${campaign.id}/votes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ shortlistEntryId }),
      });
      const body = (await res.json().catch(() => null)) as
        | (CommissionCampaign & { error?: string })
        | { error?: string }
        | null;
      if (!res.ok) {
        throw new Error(body && 'error' in body ? body.error : 'Vote failed');
      }
      setMessage('Vote recorded');
      if (body && 'shortlist' in body && onCampaignChange) {
        onCampaignChange(body);
      } else {
        router.refresh();
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Vote failed');
    } finally {
      setBusyKey(null);
    }
  }

  async function boost(shortlistEntryId: string) {
    if (!actionsEnabled) return;
    setBusyKey(`boost-${shortlistEntryId}`);
    setMessage(null);
    try {
      const res = await fetch(`/api/commission/campaigns/${campaign.id}/boosts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ shortlistEntryId, amountCents }),
      });
      const body = (await res.json().catch(() => null)) as {
        error?: string;
        checkoutUrl?: string;
      } | null;
      if (!res.ok || !body?.checkoutUrl) {
        throw new Error(body?.error ?? 'Boost checkout failed');
      }
      window.location.href = body.checkoutUrl;
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Boost failed');
      setBusyKey(null);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {!actionsEnabled ? (
        <div
          className={cn(
            'rounded-lg border px-4 py-3 text-sm',
            isMoment ? 'border-white/15 bg-white/5 text-white/70' : 'border-border bg-card text-muted-foreground',
          )}
        >
          Voting is closed for this moment. Tallies below are final until admin advances the campaign.
        </div>
      ) : null}

      {actionsEnabled && !isSignedIn ? (
        <div
          className={cn(
            'flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3',
            isMoment ? 'border-white/15 bg-white/5' : 'border-border bg-card',
          )}
        >
          <p className={cn('text-sm', isMoment ? 'text-white/65' : 'text-muted-foreground')}>
            Sign in to vote or boost this shortlist.
          </p>
          <SignInButton mode="modal">
            <Button type="button" size="sm">
              Sign in
            </Button>
          </SignInButton>
        </div>
      ) : actionsEnabled ? (
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={cn(
              'text-xs font-semibold uppercase tracking-wide',
              isMoment ? 'text-white/45' : 'text-muted-foreground',
            )}
          >
            Boost amount
          </span>
          {BOOST_OPTIONS.map((option) => (
            <Button
              key={option.cents}
              type="button"
              size="sm"
              variant={amountCents === option.cents ? 'default' : 'outline'}
              className={
                isMoment && amountCents !== option.cents
                  ? 'border-white/20 bg-transparent text-white hover:bg-white/10'
                  : undefined
              }
              onClick={() => setAmountCents(option.cents)}
            >
              {option.label}
            </Button>
          ))}
        </div>
      ) : null}

      {message ? (
        <p className={cn('text-sm', isMoment ? 'text-white/70' : 'text-muted-foreground')}>
          {message}
        </p>
      ) : null}

      {campaign.shortlist.map((entry) => {
        const tally = campaign.tallies[entry.id] ?? 0;
        const pulsing = Boolean(pulseIds[entry.id]) && Date.now() - pulseIds[entry.id] < 2500;

        return (
          <div
            key={entry.id}
            className={cn(
              'rounded-lg border px-4 py-4 transition-shadow duration-500',
              isMoment ? 'border-white/15 bg-white/5' : 'border-border bg-card',
              pulsing && 'shadow-[0_0_0_1px_var(--primary)]',
            )}
          >
            <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
              <strong className={cn('text-sm', isMoment ? 'text-white' : undefined)}>
                {entry.displayName}
              </strong>
              <span
                className={cn(
                  'text-xs tabular-nums transition-transform duration-300',
                  isMoment ? 'text-white/55' : 'text-muted-foreground',
                  pulsing && 'scale-110 text-primary',
                )}
              >
                {tally.toFixed(1)} pts
              </span>
            </div>
            <div
              className={cn(
                'mb-3 h-1.5 overflow-hidden rounded-full',
                isMoment ? 'bg-white/15' : 'bg-muted',
              )}
              aria-hidden
            >
              <div
                className={cn(
                  'h-full rounded-full bg-primary transition-[width] duration-700 ease-out',
                  pulsing && 'animate-pulse',
                )}
                style={{ width: `${Math.round((tally / maxTally) * 100)}%` }}
              />
            </div>
            <div className="flex flex-wrap gap-2">
                {actionsEnabled ? (
                  <>
                    <Button
                      type="button"
                      size="sm"
                      disabled={!isSignedIn || busyKey !== null}
                      onClick={() => void vote(entry.id)}
                    >
                      {busyKey === `vote-${entry.id}` ? 'Voting…' : 'Vote'}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={!isSignedIn || busyKey !== null}
                      onClick={() => void boost(entry.id)}
                      className={cn(
                        isMoment && 'border-white/20 bg-transparent text-white hover:bg-white/10',
                        !isSignedIn && 'opacity-60',
                      )}
                    >
                      {busyKey === `boost-${entry.id}`
                        ? 'Starting…'
                        : `Boost ${BOOST_OPTIONS.find((o) => o.cents === amountCents)?.label ?? ''}`}
                    </Button>
                  </>
                ) : null}
              </div>
          </div>
        );
      })}
    </div>
  );
}
