'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { CommissionBallot } from '@/src/components/CommissionBallot';
import { getApiBaseUrl, type CommissionCampaign } from '@/src/lib/api';

const POLL_MS = 8000;

type Props = {
  initialCampaign: CommissionCampaign;
  trackTitle: string;
  trackHint: string;
};

function formatCountdown(closesAt: string | null, now: number) {
  if (!closesAt) return { label: 'No deadline', sub: 'Admin closes when ready', expired: false };
  const end = new Date(closesAt).getTime();
  const delta = end - now;
  if (Number.isNaN(end)) {
    return { label: 'Open now', sub: 'Live shortlist', expired: false };
  }
  if (delta <= 0) {
    return { label: 'Closed', sub: 'Voting window ended', expired: true };
  }
  const totalSec = Math.floor(delta / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const label =
    h > 0
      ? `${h}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`
      : `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return { label, sub: 'until voting closes', expired: false };
}

async function copyShareLink() {
  try {
    await navigator.clipboard.writeText(window.location.href);
    return true;
  } catch {
    return false;
  }
}

export function CommissionMoment({ initialCampaign, trackTitle, trackHint }: Props) {
  const [campaign, setCampaign] = useState(initialCampaign);
  const [now, setNow] = useState(() => Date.now());
  const [pulseIds, setPulseIds] = useState<Record<string, number>>({});
  const [copied, setCopied] = useState(false);
  const [pollError, setPollError] = useState(false);
  const prevTallies = useRef(initialCampaign.tallies);

  useEffect(() => {
    setCampaign(initialCampaign);
    prevTallies.current = initialCampaign.tallies;
  }, [initialCampaign]);

  useEffect(() => {
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(tick);
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function poll() {
      try {
        const res = await fetch(
          `${getApiBaseUrl()}/v1/commission/campaigns/${encodeURIComponent(campaign.id)}`,
          { cache: 'no-store' },
        );
        if (!res.ok || cancelled) {
          if (!cancelled) setPollError(true);
          return;
        }
        const next = (await res.json()) as CommissionCampaign;
        if (cancelled) return;

        const changed: Record<string, number> = {};
        for (const entry of next.shortlist) {
          const before = prevTallies.current[entry.id] ?? 0;
          const after = next.tallies[entry.id] ?? 0;
          if (after !== before) {
            changed[entry.id] = Date.now();
          }
        }
        if (Object.keys(changed).length) {
          setPulseIds((prev) => ({ ...prev, ...changed }));
        }
        prevTallies.current = next.tallies;
        setCampaign(next);
        setPollError(false);
      } catch {
        if (!cancelled) setPollError(true);
      }
    }

    const id = window.setInterval(() => void poll(), POLL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [campaign.id]);

  const maxTally = Math.max(1, ...Object.values(campaign.tallies));
  const countdown = formatCountdown(campaign.votingClosesAt, now);
  const live = campaign.status === 'voting_open' && !countdown.expired;
  const votingOpen = live;

  return (
    <div className="relative -mx-5 -my-6 min-h-[calc(100vh-8rem)] overflow-hidden bg-[#0a0a0a] px-5 py-6 text-white md:-mx-8 md:-my-8 md:px-8 md:py-8">
      <div
        aria-hidden
        className="pointer-events-none absolute right-[-10%] top-16 size-[min(55vw,22rem)] rounded-full bg-primary/25"
      />

      <div className="relative z-10 mx-auto flex max-w-3xl flex-col gap-8">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/50">
              Commission moment
            </p>
            <h1 className="mt-2 font-display text-3xl font-bold tracking-tight md:text-5xl">
              {trackTitle}
            </h1>
            <p className="mt-2 text-sm text-white/60">{trackHint}</p>
          </div>
          <div className="text-right">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">
              {live ? 'Live' : 'Closed'}
            </p>
            <p className="mt-1 font-display text-2xl font-bold tabular-nums md:text-3xl">
              {countdown.label}
            </p>
            <p className="text-xs text-white/45">{countdown.sub}</p>
          </div>
        </header>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            className="rounded-md border border-white/20 bg-white/5 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/10"
            onClick={() => {
              void copyShareLink().then((ok) => {
                setCopied(ok);
                window.setTimeout(() => setCopied(false), 2000);
              });
            }}
          >
            {copied ? 'Link copied' : 'Share moment'}
          </button>
          <Link
            href="/commission"
            className="text-xs font-medium text-white/55 underline-offset-4 hover:text-white hover:underline"
          >
            All commissions
          </Link>
          <span className="text-xs text-white/35">
            {pollError ? 'Live update paused — last snapshot shown' : `Updates every ${POLL_MS / 1000}s`}
          </span>
        </div>

        <CommissionBallot
          campaign={campaign}
          maxTally={maxTally}
          variant="moment"
          pulseIds={pulseIds}
          onCampaignChange={setCampaign}
          votingOpen={votingOpen}
        />
      </div>
    </div>
  );
}
