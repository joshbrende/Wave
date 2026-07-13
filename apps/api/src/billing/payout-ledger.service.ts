import { Injectable } from '@nestjs/common';
import { LedgerStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { DEFAULT_SPLITS, SplitRule, allocateCents } from './split-table.service';

export type SplitName = keyof typeof DEFAULT_SPLITS;

export type PayoutLedgerLine = {
  sourceType: string;
  sourceId: string;
  beneficiary: SplitRule['beneficiary'];
  beneficiaryRef: string | null;
  amountCents: number;
  status: LedgerStatus;
};

type PayoutLedgerRefs = {
  creator?: string;
  artist?: string;
};

@Injectable()
export class PayoutLedgerService {
  constructor(private readonly prisma: PrismaService) {}

  async recordAllocation(
    sourceType: string,
    sourceId: string,
    totalCents: number,
    splitName: SplitName,
    refs?: PayoutLedgerRefs,
  ): Promise<PayoutLedgerLine[]> {
    const splitTable = await this.prisma.splitTable.findFirst({
      where: {
        name: splitName,
        active: true,
      },
    });
    const rules = (splitTable?.rulesJson as SplitRule[] | undefined) ?? DEFAULT_SPLITS[splitName];
    const lines = allocateCents(totalCents, rules).map((line) => ({
      sourceType,
      sourceId,
      beneficiary: line.beneficiary,
      beneficiaryRef:
        line.beneficiary === 'creator'
          ? refs?.creator ?? null
          : line.beneficiary === 'artist'
            ? refs?.artist ?? null
            : null,
      amountCents: line.amountCents,
      status: LedgerStatus.PENDING,
    }));

    await this.prisma.payoutLedgerEntry.createMany({
      data: lines,
    });

    return lines;
  }
}
