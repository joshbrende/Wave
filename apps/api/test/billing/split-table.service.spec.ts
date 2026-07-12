import { describe, it, expect } from 'vitest';
import { DEFAULT_SPLITS, allocateCents } from '../../src/billing/split-table.service';

describe('allocateCents', () => {
  it('allocates streaming 60/20/20', () => {
    const lines = allocateCents(1000, DEFAULT_SPLITS.streaming);
    expect(lines).toEqual([
      { beneficiary: 'creator', amountCents: 600 },
      { beneficiary: 'partner', amountCents: 200 },
      { beneficiary: 'platform', amountCents: 200 },
    ]);
  });

  it('allocates commission release 40/40/10/10', () => {
    const lines = allocateCents(1000, DEFAULT_SPLITS.commission_release);
    expect(lines.find((l) => l.beneficiary === 'creator')?.amountCents).toBe(400);
    expect(lines.find((l) => l.beneficiary === 'artist')?.amountCents).toBe(400);
  });
});
