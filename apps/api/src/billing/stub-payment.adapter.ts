import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import {
  CreateBoostCheckoutInput,
  PaymentPort,
} from './payment.port';

@Injectable()
export class StubPaymentAdapter implements PaymentPort {
  async createBoostCheckoutSession(
    input: CreateBoostCheckoutInput,
  ): Promise<{ id: string; url: string }> {
    const sessionId = `stub_cs_${randomUUID().replace(/-/g, '').slice(0, 24)}`;
    const apiBase = (
      process.env.API_PUBLIC_URL?.trim() ||
      `http://localhost:${process.env.PORT || 3000}`
    ).replace(/\/$/, '');

    const redirect = encodeURIComponent(input.successUrl);
    const url = `${apiBase}/v1/billing/stub/checkout/${encodeURIComponent(
      input.boostId,
    )}?sessionId=${encodeURIComponent(sessionId)}&redirect=${redirect}`;

    return { id: sessionId, url };
  }

  async expireCheckoutSession(_sessionId: string): Promise<void> {
    // no-op for stub sessions
  }

  async refundPaymentIntent(paymentIntentId: string): Promise<{ id: string }> {
    return { id: `stub_re_${paymentIntentId.slice(-12) || randomUUID().slice(0, 8)}` };
  }
}
