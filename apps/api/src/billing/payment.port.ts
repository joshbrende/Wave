export type CreateBoostCheckoutInput = {
  boostId: string;
  campaignId: string;
  userId: string;
  shortlistEntryId: string;
  amountCents: number;
  successUrl: string;
  cancelUrl: string;
};

export interface PaymentPort {
  createBoostCheckoutSession(
    input: CreateBoostCheckoutInput,
  ): Promise<{ id: string; url: string }>;
  expireCheckoutSession(sessionId: string): Promise<void>;
  refundPaymentIntent(paymentIntentId: string): Promise<{ id: string }>;
}

export const PAYMENT_PORT = Symbol('PAYMENT_PORT');

export function resolvePaymentProvider(): 'stub' | 'stripe' {
  const configured = process.env.PAYMENT_PROVIDER?.trim().toLowerCase();
  if (configured === 'stripe' || configured === 'stub') {
    return configured;
  }

  // Default stub until a company can onboard a real PSP (e.g. Paynow).
  return 'stub';
}
