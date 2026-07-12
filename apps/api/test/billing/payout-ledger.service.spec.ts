import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PayoutLedgerService } from '../../src/billing/payout-ledger.service';

describe('PayoutLedgerService.recordAllocation', () => {
  const prisma = {
    splitTable: {
      findFirst: vi.fn(),
    },
    payoutLedgerEntry: {
      createMany: vi.fn(),
    },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    prisma.payoutLedgerEntry.createMany.mockResolvedValue({ count: 0 });
  });

  it('persists fallback split allocations as pending ledger lines', async () => {
    prisma.splitTable.findFirst.mockResolvedValue(null);
    const service = new PayoutLedgerService(prisma as never);

    const lines = await service.recordAllocation(
      'play_event',
      'play-1',
      1001,
      'streaming',
    );

    expect(prisma.splitTable.findFirst).toHaveBeenCalledWith({
      where: {
        name: 'streaming',
        active: true,
      },
    });
    expect(prisma.payoutLedgerEntry.createMany).toHaveBeenCalledWith({
      data: [
        {
          sourceType: 'play_event',
          sourceId: 'play-1',
          beneficiary: 'creator',
          beneficiaryRef: null,
          amountCents: 601,
          status: 'PENDING',
        },
        {
          sourceType: 'play_event',
          sourceId: 'play-1',
          beneficiary: 'partner',
          beneficiaryRef: null,
          amountCents: 200,
          status: 'PENDING',
        },
        {
          sourceType: 'play_event',
          sourceId: 'play-1',
          beneficiary: 'platform',
          beneficiaryRef: null,
          amountCents: 200,
          status: 'PENDING',
        },
      ],
    });
    expect(lines).toEqual(
      prisma.payoutLedgerEntry.createMany.mock.calls[0][0].data,
    );
  });

  it('uses active split table rules before defaults', async () => {
    prisma.splitTable.findFirst.mockResolvedValue({
      rulesJson: [
        { beneficiary: 'artist', bps: 2500 },
        { beneficiary: 'platform', bps: 7500 },
      ],
    });
    const service = new PayoutLedgerService(prisma as never);

    await expect(
      service.recordAllocation('boost_purchase', 'boost-1', 999, 'boost'),
    ).resolves.toEqual([
      {
        sourceType: 'boost_purchase',
        sourceId: 'boost-1',
        beneficiary: 'artist',
        beneficiaryRef: null,
        amountCents: 250,
        status: 'PENDING',
      },
      {
        sourceType: 'boost_purchase',
        sourceId: 'boost-1',
        beneficiary: 'platform',
        beneficiaryRef: null,
        amountCents: 749,
        status: 'PENDING',
      },
    ]);
  });

  it('records the creator beneficiary ref when provided', async () => {
    prisma.splitTable.findFirst.mockResolvedValue(null);
    const service = new PayoutLedgerService(prisma as never);

    await service.recordAllocation('play_event', 'play-1', 1000, 'streaming', {
      creator: 'creator-1',
    });

    expect(prisma.payoutLedgerEntry.createMany).toHaveBeenCalledWith({
      data: expect.arrayContaining([
        expect.objectContaining({
          beneficiary: 'creator',
          beneficiaryRef: 'creator-1',
        }),
        expect.objectContaining({
          beneficiary: 'partner',
          beneficiaryRef: null,
        }),
        expect.objectContaining({
          beneficiary: 'platform',
          beneficiaryRef: null,
        }),
      ]),
    });
  });
});
