import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { PayoutLedgerService } from './payout-ledger.service';
import { PAYMENT_PORT, resolvePaymentProvider } from './payment.port';
import { StripeAdapter } from './stripe.adapter';
import { StubCheckoutController } from './stub-checkout.controller';
import { StubPaymentAdapter } from './stub-payment.adapter';
import { StripeWebhookController } from './stripe-webhook.controller';
import { StripeWebhookService } from './stripe-webhook.service';

const paymentProvider = resolvePaymentProvider();

@Module({
  imports: [PrismaModule],
  controllers: [
    StubCheckoutController,
    ...(paymentProvider === 'stripe' ? [StripeWebhookController] : []),
  ],
  providers: [
    PayoutLedgerService,
    StripeAdapter,
    StubPaymentAdapter,
    StripeWebhookService,
    {
      provide: PAYMENT_PORT,
      useExisting: paymentProvider === 'stripe' ? StripeAdapter : StubPaymentAdapter,
    },
  ],
  exports: [PayoutLedgerService, PAYMENT_PORT, StripeAdapter],
})
export class BillingModule {}
