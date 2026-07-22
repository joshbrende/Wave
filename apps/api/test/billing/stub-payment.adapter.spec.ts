import { describe, expect, it } from 'vitest';
import { StubPaymentAdapter } from '../../src/billing/stub-payment.adapter';
import { resolvePaymentProvider } from '../../src/billing/payment.port';

describe('StubPaymentAdapter', () => {
  it('builds a local stub checkout URL that points at the API', async () => {
    process.env.API_PUBLIC_URL = 'http://localhost:3000';
    const adapter = new StubPaymentAdapter();
    const session = await adapter.createBoostCheckoutSession({
      boostId: 'boost-1',
      campaignId: 'campaign-1',
      userId: 'user-1',
      shortlistEntryId: 'entry-1',
      amountCents: 500,
      successUrl: 'http://localhost:3001/boosts/success?boostId=boost-1',
      cancelUrl: 'http://localhost:3001/boosts/cancel?boostId=boost-1',
    });

    expect(session.id).toMatch(/^stub_cs_/);
    expect(session.url).toContain('/v1/billing/stub/checkout/boost-1');
    expect(session.url).toContain('sessionId=');
    expect(session.url).toContain('redirect=');
  });

  it('defaults payment provider to stub', () => {
    const previous = process.env.PAYMENT_PROVIDER;
    delete process.env.PAYMENT_PROVIDER;
    expect(resolvePaymentProvider()).toBe('stub');
    process.env.PAYMENT_PROVIDER = previous;
  });
});
