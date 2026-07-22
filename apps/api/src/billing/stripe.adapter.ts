import {
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import Stripe from 'stripe';
import {
  CreateBoostCheckoutInput,
  PaymentPort,
} from './payment.port';

@Injectable()
export class StripeAdapter implements PaymentPort {
  private readonly stripe: Stripe | null;
  private readonly webhookSecret: string | null;

  constructor() {
    const secretKey = process.env.STRIPE_SECRET_KEY?.trim();
    this.stripe = secretKey ? new Stripe(secretKey) : null;
    this.webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim() || null;
  }

  private requireClient(): Stripe {
    if (!this.stripe) {
      throw new ServiceUnavailableException(
        'Stripe is not configured. Set STRIPE_SECRET_KEY or use PAYMENT_PROVIDER=stub.',
      );
    }

    return this.stripe;
  }

  async createBoostCheckoutSession(
    input: CreateBoostCheckoutInput,
  ): Promise<{ id: string; url: string }> {
    const stripe = this.requireClient();
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      allow_promotion_codes: false,
      client_reference_id: input.boostId,
      success_url: input.successUrl,
      cancel_url: input.cancelUrl,
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: 'usd',
            unit_amount: input.amountCents,
            product_data: {
              name: 'Wave commission boost',
              description: `Campaign ${input.campaignId}`,
            },
          },
        },
      ],
      metadata: {
        boostId: input.boostId,
        campaignId: input.campaignId,
        userId: input.userId,
        shortlistEntryId: input.shortlistEntryId,
      },
    });

    if (!session.url) {
      throw new ServiceUnavailableException('Stripe Checkout session missing URL');
    }

    return { id: session.id, url: session.url };
  }

  async expireCheckoutSession(sessionId: string): Promise<void> {
    const stripe = this.requireClient();
    await stripe.checkout.sessions.expire(sessionId);
  }

  async refundPaymentIntent(paymentIntentId: string): Promise<{ id: string }> {
    const stripe = this.requireClient();
    const refund = await stripe.refunds.create({
      payment_intent: paymentIntentId,
    });
    return { id: refund.id };
  }

  constructEvent(rawBody: Buffer, signature: string): Stripe.Event {
    const stripe = this.requireClient();
    if (!this.webhookSecret) {
      throw new ServiceUnavailableException(
        'Stripe webhook secret is not configured. Set STRIPE_WEBHOOK_SECRET.',
      );
    }

    return stripe.webhooks.constructEvent(rawBody, signature, this.webhookSecret);
  }
}
