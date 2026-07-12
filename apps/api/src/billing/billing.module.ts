import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { PayoutLedgerService } from './payout-ledger.service';

@Module({
  imports: [PrismaModule],
  providers: [PayoutLedgerService],
  exports: [PayoutLedgerService],
})
export class BillingModule {}
