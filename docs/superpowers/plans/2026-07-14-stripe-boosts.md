# Commission Boosts Checkout Implementation Plan

> **Ops note (2026-07-15):** Shipped as `PaymentPort` with default **`PAYMENT_PROVIDER=stub`**. Stripe adapter remains for when a company can onboard a PSP; Paynow is the intended regional follow-on. Do not treat “must use Stripe locally” as a requirement.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Checkout before tallies update (`pending_payment` → `recorded`), with refunds on campaign void and web success/cancel pages.

**Architecture:** Nest `BillingModule` owns a thin Stripe adapter (Checkout sessions, refunds, webhook verification). `CommissioningService.createBoost` creates a `pending_payment` Boost, reserves cap weight, opens Checkout, returns `{ checkoutUrl, boostId }`. Webhooks mark `recorded`/`canceled`. Void/close expires pending sessions and refunds `recorded` boosts. Expo listener opens Checkout via `WebBrowser`; `apps/web` hosts static success/cancel pages (no auth poll).

**Tech Stack:** NestJS, Prisma/Postgres, Stripe Node SDK, Vitest, Expo `expo-web-browser`, Next.js `apps/web`

**Spec:** `docs/superpowers/specs/2026-07-14-stripe-boosts-design.md`

---

## File map

| Path | Responsibility |
|------|----------------|
| `apps/api/prisma/schema.prisma` + migration | Boost session/refund fields; status doc |
| `apps/api/src/billing/stripe.adapter.ts` | Stripe SDK wrapper (create session, expire, refund, constructEvent) |
| `apps/api/src/billing/stripe-webhook.controller.ts` | Raw-body webhook route |
| `apps/api/src/billing/stripe-webhook.service.ts` | Map events → boost status updates |
| `apps/api/src/billing/billing.module.ts` | Wire Stripe providers + export adapter |
| `apps/api/src/commissioning/commissioning.rules.ts` | Amount bounds; pending-aware cap helper |
| `apps/api/src/commissioning/commissioning.service.ts` | Checkout boost create; void/close pending+refund |
| `apps/api/src/commissioning/commissioning-public.controller.ts` | New response DTO; optional owner boost GET |
| `apps/api/src/main.ts` | Raw body for Stripe webhook path |
| `apps/listener/src/api/commissioning.ts` + screen + tests | Open Checkout URL |
| `apps/web/app/boosts/success/page.tsx` | Static success copy |
| `apps/web/app/boosts/cancel/page.tsx` | Static cancel copy |
| `README.md` | Stripe CLI runbook snippet |

---

### Task 1: Pure rules — amount bounds + pending-aware cap

**Files:**
- Modify: `apps/api/src/commissioning/commissioning.rules.ts`
- Test: `apps/api/test/commissioning/commissioning.rules.spec.ts` (create if missing; otherwise extend existing)

- [ ] **Step 1: Write failing tests**

```ts
import {
  MIN_BOOST_CENTS,
  MAX_BOOST_CENTS,
  assertBoostAmountCents,
  boostStatusesCountingTowardCap,
  sumBoostWeightTowardCap,
} from '../../src/commissioning/commissioning.rules';

it('rejects amounts below min and above max', () => {
  expect(() => assertBoostAmountCents(50)).toThrow();
  expect(() => assertBoostAmountCents(6000)).toThrow();
  expect(assertBoostAmountCents(100)).toBe(100);
  expect(MIN_BOOST_CENTS).toBe(100);
  expect(MAX_BOOST_CENTS).toBe(5000);
});

it('counts recorded and pending_payment toward cap, ignores canceled', () => {
  expect(boostStatusesCountingTowardCap).toEqual(
    expect.arrayContaining(['recorded', 'pending_payment']),
  );
  const used = sumBoostWeightTowardCap([
    { weightAdd: 2, status: 'recorded' },
    { weightAdd: 2, status: 'pending_payment' },
    { weightAdd: 5, status: 'canceled' },
  ]);
  expect(used).toBe(4);
});
```

- [ ] **Step 2: Run test — expect FAIL**

Run: `cd apps/api && npm test -- test/commissioning/commissioning.rules.spec.ts`

- [ ] **Step 3: Implement helpers in `commissioning.rules.ts`**

Export `MIN_BOOST_CENTS = 100`, `MAX_BOOST_CENTS = 5000`, `assertBoostAmountCents`, `boostStatusesCountingTowardCap = ['recorded','pending_payment']`, `sumBoostWeightTowardCap(boosts)`.

- [ ] **Step 4: Run test — expect PASS**

- [ ] **Step 5: Commit** (only if user asked for commits; otherwise skip)

---

### Task 2: Prisma Boost fields

**Files:**
- Modify: `apps/api/prisma/schema.prisma` (`Boost` model)
- Create: migration via `npx prisma migrate dev --name boost_stripe_checkout`

- [ ] **Step 1: Extend model**

```prisma
model Boost {
  // ...existing fields...
  stripeCheckoutSessionId String? @unique
  stripePaymentIntentId   String?
  stripeRefundId          String?
  status                  String  @default("pending_payment")
}
```

Keep existing rows: migration should backfill nothing critical; existing `recorded` stubs remain valid for tallies.

- [ ] **Step 2: Run migrate + generate**

```bash
cd apps/api
npx prisma migrate dev --name boost_stripe_checkout
npx prisma generate
```

- [ ] **Step 3: Commit** (if requested)

---

### Task 3: Stripe adapter (mockable port)

**Files:**
- Create: `apps/api/src/billing/stripe.adapter.ts`
- Create: `apps/api/test/billing/stripe.adapter.spec.ts`
- Modify: `apps/api/package.json` — add dependency `stripe`
- Modify: `apps/api/src/billing/billing.module.ts`

- [ ] **Step 1: Install**

```bash
cd apps/api && npm install stripe
```

- [ ] **Step 2: Write failing test with injected fake client** (unit the adapter methods when Stripe is missing → throws ServiceUnavailable-style error message)

- [ ] **Step 3: Implement adapter interface**

```ts
export type CreateBoostCheckoutInput = {
  boostId: string;
  campaignId: string;
  userId: string;
  shortlistEntryId: string;
  amountCents: number;
  successUrl: string; // already substituted boostId
  cancelUrl: string;
};

export class StripeAdapter {
  createBoostCheckoutSession(input: CreateBoostCheckoutInput): Promise<{ id: string; url: string }>;
  expireCheckoutSession(sessionId: string): Promise<void>;
  refundPaymentIntent(paymentIntentId: string): Promise<{ id: string }>;
  constructEvent(rawBody: Buffer, signature: string): Stripe.Event;
}
```

If `STRIPE_SECRET_KEY` unset, methods throw a clear error (mapped to 503 by callers).

- [ ] **Step 4: Export from `BillingModule`**

- [ ] **Step 5: Run tests PASS**

---

### Task 4: Webhook service + controller + raw body

**Files:**
- Create: `apps/api/src/billing/stripe-webhook.service.ts`
- Create: `apps/api/src/billing/stripe-webhook.controller.ts`
- Create: `apps/api/test/billing/stripe-webhook.service.spec.ts`
- Modify: `apps/api/src/billing/billing.module.ts`
- Modify: `apps/api/src/main.ts` — `rawBody: true` on NestFactory **or** route-specific raw middleware before JSON parser for `/v1/billing/stripe/webhook`

- [ ] **Step 1: Failing tests**

Cases:
1. `checkout.session.completed` + `payment_status=paid` + metadata.boostId → status `recorded`, set session + PI ids; idempotent second call.
2. `checkout.session.expired` → `canceled` only if still `pending_payment`.
3. Invalid signature → service/controller surfaces error (400).

- [ ] **Step 2: Implement webhook service using Prisma + StripeAdapter.constructEvent**

- [ ] **Step 3: Controller**

```ts
@Controller('billing/stripe')
export class StripeWebhookController {
  @Post('webhook')
  handle(@Req() req: RawBodyRequest<Request>, @Headers('stripe-signature') sig: string) { ... }
}
```

- [ ] **Step 4: Enable raw body in `main.ts`** (Nest 10: `NestFactory.create(AppModule, { rawBody: true })`) and ensure CORS still works.

- [ ] **Step 5: Tests PASS**

---

### Task 5: `createBoost` → Checkout (breaking response)

**Files:**
- Modify: `apps/api/src/commissioning/commissioning.service.ts`
- Modify: `apps/api/src/commissioning/commissioning.module.ts` — import BillingModule
- Modify: `apps/api/src/commissioning/commissioning-public.controller.ts`
- Modify: `apps/api/test/commissioning/*.spec.ts` that expect immediate `recorded` / campaign DTO

- [ ] **Step 1: Update/add service tests with mocked StripeAdapter**

Expect:
- amount bounds enforced
- creates boost `pending_payment` with `weightAdd` from capped amount
- alreadyUsed includes pending
- returns `{ boostId, checkoutUrl, amountCents, weightAdd, status }`
- does **not** change tallies until webhook marks recorded

- [ ] **Step 2: Implement `createBoost`**

Pseudo:

```ts
assertBoostAmountCents(amountCents);
// validate campaign / entry
const alreadyUsed = sumBoostWeightTowardCap(userBoosts);
const weightAdd = cappedBoostAdd(boostWeightFromAmount(amountCents), alreadyUsed);
if (weightAdd <= 0) throw BadRequestException('Boost cap reached...');
const boost = await prisma.boost.create({ status: 'pending_payment', ... });
const session = await stripe.createBoostCheckoutSession({...urls with boost.id...});
await prisma.boost.update({ where: { id: boost.id }, data: { stripeCheckoutSessionId: session.id }});
return { boostId: boost.id, checkoutUrl: session.url, amountCents, weightAdd, status: 'pending_payment' };
```

- [ ] **Step 3: Controller returns that payload (not `getCampaign`)**

- [ ] **Step 4: Fix broken commissioning tests; run `npm test` green for commissioning + billing

---

### Task 6: Void / close — expire pending + refund recorded

**Files:**
- Modify: `apps/api/src/commissioning/commissioning.service.ts` (`declineWinner` void paths; `close` if present)
- Create/extend: `apps/api/test/commissioning/commissioning.decline-release.spec.ts`

- [ ] **Step 1: Failing tests**

On void:
- each `recorded` boost → `refund_pending` then adapter.refundPaymentIntent → `refunded` + `stripeRefundId`
- if refund throws → leave `refund_pending` (or `recorded` + log); assert adapter called
- each `pending_payment` with session id → expireCheckoutSession → `canceled`

- [ ] **Step 2: Extract helper `settleBoostsOnVoid(campaignId)` used by void paths**

- [ ] **Step 3: On voting close**, also cancel `pending_payment` boosts the same way (no refunds for unpaid).

- [ ] **Step 4: Tests PASS**

---

### Task 7: Optional owner boost GET

**Files:**
- Modify: `apps/api/src/commissioning/commissioning-public.controller.ts`
- Modify: `apps/api/src/commissioning/commissioning.service.ts`

- [ ] **Step 1: `GET /v1/commission/boosts/:boostId`** — Clerk auth; 404 if not owner; return `{ id, status, campaignId, amountCents }`

- [ ] **Step 2: Small controller/service test**

Note: web v1 does **not** call this (static pages only). Exists for Expo refresh / future Clerk web.

---

### Task 8: Expo listener opens Checkout

**Files:**
- Modify: `apps/listener/src/api/commissioning.ts`
- Modify: `apps/listener/app/(app)/commission/[id].tsx`
- Modify: `apps/listener/__tests__/commissioning-api.test.ts`
- Modify: `apps/listener/package.json` if `expo-web-browser` missing — add it

- [ ] **Step 1: Update client type**

```ts
export type BoostCheckoutResponse = {
  boostId: string;
  checkoutUrl: string;
  amountCents: number;
  weightAdd: number;
  status: string;
};

createBoost(...): Promise<BoostCheckoutResponse>
```

- [ ] **Step 2: Fix unit test expectations for new payload**

- [ ] **Step 3: Replace stub Alert** with confirm → API → `WebBrowser.openBrowserAsync(checkoutUrl)` → `loadCampaign()` on return

- [ ] **Step 4: Run listener tests

```bash
cd apps/listener && npm test
```

---

### Task 9: Web static success/cancel pages

**Files:**
- Create: `apps/web/app/boosts/success/page.tsx`
- Create: `apps/web/app/boosts/cancel/page.tsx`

- [ ] **Step 1: Success page** shows Wavelength branding + “Payment submitted. Return to the Wavelength listener app and refresh the Commission tab to see your boost.” Include optional `boostId` from query for support display only (not trusted).

- [ ] **Step 2: Cancel page** — “Checkout canceled. No charge was made. Return to the listener app to try again.”

- [ ] **Step 3: Manual open `http://localhost:3001/boosts/success?boostId=demo`**

---

### Task 10: Env + README runbook

**Files:**
- Modify: `apps/api` env example / `.env` keys (no secrets committed)
- Modify: `README.md` — Stripe boosts section

Document:

```bash
# API .env
STRIPE_SECRET_KEY=sk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...
STRIPE_SUCCESS_URL=http://localhost:3001/boosts/success?boostId={CHECKOUT_SESSION_ID}
# Prefer substituting boostId in code, not session id — document actual:
STRIPE_SUCCESS_URL=http://localhost:3001/boosts/success?boostId=
STRIPE_CANCEL_URL=http://localhost:3001/boosts/cancel?boostId=

# Terminal
stripe listen --forward-to localhost:3000/v1/billing/stripe/webhook
```

Code must append `boostId` when creating the session URLs.

- [ ] **Step 1: Add env keys to example file if present**
- [ ] **Step 2: README commissioning section note: boosts now require Stripe**
- [ ] **Step 3: Status update on design doc → Approved**

---

### Task 11: Verification gate

- [ ] `cd apps/api && npm test`
- [ ] `cd apps/listener && npm test`
- [ ] API starts with Stripe key missing: boost create returns 503 clear error (smoke)
- [ ] With Stripe test mode + CLI: one boost → Checkout → `4242` card → webhook → tallies include weight
- [ ] Void campaign with recorded boost → refund mock/test mode

Do not claim done without evidence from the commands above.

---

## Out of scope (do not implement)

- Stripe Connect / creator transfers  
- Subscriptions  
- Payment Element  
- Web Clerk + authenticated boost polling  
- Seeding live Stripe products in Dashboard beyond Checkout `price_data`

## Manual test card

`4242 4242 4242 4242`, any future expiry, any CVC.
