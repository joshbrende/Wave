import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { StripeAdapter } from './stripe.adapter';

@Injectable()
export class StripeWebhookService {
  private readonly logger = new Logger(StripeWebhookService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly stripe: StripeAdapter,
  ) {}

  async handleRawEvent(rawBody: Buffer, signature: string) {
    const event = this.stripe.constructEvent(rawBody, signature);

    switch (event.type) {
      case 'checkout.session.completed':
        await this.onCheckoutCompleted(event.data.object as {
          id: string;
          payment_status?: string;
          payment_intent?: string | { id: string } | null;
          metadata?: Record<string, string> | null;
        });
        break;
      case 'checkout.session.expired':
        await this.onCheckoutExpired(event.data.object as {
          id: string;
          metadata?: Record<string, string> | null;
        });
        break;
      default:
        this.logger.debug(`Ignoring Stripe event ${event.type}`);
    }

    return { received: true };
  }

  private async onCheckoutCompleted(session: {
    id: string;
    payment_status?: string;
    payment_intent?: string | { id: string } | null;
    metadata?: Record<string, string> | null;
  }) {
    const boostId = session.metadata?.boostId;
    if (!boostId) {
      this.logger.warn(`Checkout ${session.id} missing boostId metadata`);
      return;
    }

    if (session.payment_status && session.payment_status !== 'paid') {
      this.logger.warn(`Checkout ${session.id} payment_status=${session.payment_status}`);
      return;
    }

    const paymentIntentId =
      typeof session.payment_intent === 'string'
        ? session.payment_intent
        : session.payment_intent?.id ?? null;

    const boost = await this.prisma.boost.findUnique({ where: { id: boostId } });
    if (!boost) {
      this.logger.warn(`Boost ${boostId} not found for checkout ${session.id}`);
      return;
    }

    if (boost.status === 'recorded' || boost.status === 'refunded' || boost.status === 'refund_pending') {
      return;
    }

    await this.prisma.boost.update({
      where: { id: boostId },
      data: {
        status: 'recorded',
        stripeCheckoutSessionId: session.id,
        stripePaymentIntentId: paymentIntentId ?? boost.stripePaymentIntentId,
      },
    });
  }

  private async onCheckoutExpired(session: {
    id: string;
    metadata?: Record<string, string> | null;
  }) {
    const boostId = session.metadata?.boostId;
    const boost = boostId
      ? await this.prisma.boost.findUnique({ where: { id: boostId } })
      : await this.prisma.boost.findFirst({
          where: { stripeCheckoutSessionId: session.id },
        });

    if (!boost || boost.status !== 'pending_payment') {
      return;
    }

    await this.prisma.boost.update({
      where: { id: boost.id },
      data: { status: 'canceled' },
    });
  }
}
