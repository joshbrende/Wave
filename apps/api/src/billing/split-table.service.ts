export type SplitRule = { beneficiary: 'creator' | 'partner' | 'platform' | 'artist'; bps: number };

export const DEFAULT_SPLITS = {
  streaming: [
    { beneficiary: 'creator' as const, bps: 6000 },
    { beneficiary: 'partner' as const, bps: 2000 },
    { beneficiary: 'platform' as const, bps: 2000 },
  ],
  commission_release: [
    { beneficiary: 'creator' as const, bps: 4000 },
    { beneficiary: 'artist' as const, bps: 4000 },
    { beneficiary: 'partner' as const, bps: 1000 },
    { beneficiary: 'platform' as const, bps: 1000 },
  ],
  boost: [
    { beneficiary: 'creator' as const, bps: 3500 },
    { beneficiary: 'artist' as const, bps: 3500 },
    { beneficiary: 'platform' as const, bps: 3000 },
  ],
};

export function allocateCents(totalCents: number, rules: SplitRule[]) {
  const raw = rules.map((r) => ({
    beneficiary: r.beneficiary,
    amountCents: Math.floor((totalCents * r.bps) / 10000),
  }));
  const sum = raw.reduce((a, b) => a + b.amountCents, 0);
  const remainder = totalCents - sum;
  if (remainder !== 0 && raw[0]) raw[0].amountCents += remainder;
  return raw;
}
