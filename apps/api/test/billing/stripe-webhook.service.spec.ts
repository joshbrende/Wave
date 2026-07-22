import { beforeEach, describe, expect, it, vi } from 'vitest';
import { StripeWebhookService } from '../../src/billing/stripe-webhook.service';

describe('StripeWebhookService', () => {
  const prisma = {
    boost: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      update: vi.fn(),
    },
  };
  const stripe = {
    constructEvent: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('marks a pending boost recorded on checkout.session.completed', async () => {
    stripe.constructEvent.mockReturnValue({
      type: 'checkout.session.completed',
      data: {
        object: {
          id: 'cs_1',
          payment_status: 'paid',
          payment_intent: 'pi_1',
          metadata: { boostId: 'boost-1' },
        },
      },
    });
    prisma.boost.findUnique.mockResolvedValue({
      id: 'boost-1',
      status: 'pending_payment',
      stripePaymentIntentId: null,
    });
    prisma.boost.update.mockResolvedValue({});

    const service = new StripeWebhookService(prisma as never, stripe as never);
    await service.handleRawEvent(Buffer.from('{}'), 'sig');

    expect(prisma.boost.update).toHaveBeenCalledWith({
      where: { id: 'boost-1' },
      data: {
        status: 'recorded',
        stripeCheckoutSessionId: 'cs_1',
        stripePaymentIntentId: 'pi_1',
      },
    });

    prisma.boost.findUnique.mockResolvedValue({
      id: 'boost-1',
      status: 'recorded',
      stripePaymentIntentId: 'pi_1',
    });
    await service.handleRawEvent(Buffer.from('{}'), 'sig');
    expect(prisma.boost.update).toHaveBeenCalledTimes(1);
  });

  it('cancels pending boosts on checkout.session.expired', async () => {
    stripe.constructEvent.mockReturnValue({
      type: 'checkout.session.expired',
      data: {
        object: {
          id: 'cs_1',
          metadata: { boostId: 'boost-1' },
        },
      },
    });
    prisma.boost.findUnique.mockResolvedValue({
      id: 'boost-1',
      status: 'pending_payment',
    });
    prisma.boost.update.mockResolvedValue({});

    const service = new StripeWebhookService(prisma as never, stripe as never);
    await service.handleRawEvent(Buffer.from('{}'), 'sig');

    expect(prisma.boost.update).toHaveBeenCalledWith({
      where: { id: 'boost-1' },
      data: { status: 'canceled' },
    });
  });
});
