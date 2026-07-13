# Wavelength Phase 3 — Commissioning Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver the signature commissioning loop: admin opens a campaign with a curated artist shortlist on a chart-eligible track; listeners vote (subscriber-weighted) and optionally boost; winner stays secret until release; public APIs never leak the commissioned artist identity pre-reveal; ledger settles on release/void.

**Architecture:** NestJS `CommissioningModule` owns campaigns, shortlists, votes, boosts, secret winner, reveal, decline cascade. Admin routes under `/v1/admin/commission`. Public listener routes under `/v1/commission`. Expo listener screens for active campaigns + voting. Creator app shows TBA / revealed status on owned tracks. Stripe boost payment is stubbed (record Boost with amount; real Stripe PaymentIntent deferred) unless `STRIPE_SECRET_KEY` is set — then create PaymentIntent and confirm via webhook stub.

**Tech Stack:** Existing Nest/Prisma/Expo listener + creator apps. Expand Prisma models beyond stub `CommissionCampaign` / `Vote`.

**Spec:** `docs/superpowers/specs/2026-07-12-wavelength-design.md` §7  
**Depends on:** Phases 0–2 on `master`

**Out of scope:** Full Stripe Connect artist payouts UI, realtime WebSocket vote ticker (poll or refetch OK), artist portal uploads (admin uploads linked Release).

---

## Schema expansion

Replace/extend stubs:

```prisma
model CommissionCampaign {
  id                    String   @id @default(cuid())
  trackId               String
  status                String   // eligible|voting_open|voting_closed|artist_confirmed|in_production|released|settled|voided
  winnerShortlistId     String?  // secret until released
  declineOfferIndex     Int      @default(0)
  votingClosesAt        DateTime?
  createdAt             DateTime @default(now())
  updatedAt             DateTime @updatedAt
  shortlist             ArtistShortlistEntry[]
  votes                 Vote[]
  boosts                Boost[]
  @@index([trackId])
  @@index([status])
}

model ArtistShortlistEntry {
  id           String @id @default(cuid())
  campaignId   String
  campaign     CommissionCampaign @relation(...)
  displayName  String   // public on ballot
  sortOrder    Int
  preCommitted Boolean  @default(false)
  declined     Boolean  @default(false)
}

model Vote {
  id         String @id @default(cuid())
  campaignId String
  userId     String
  shortlistEntryId String
  weight     Float
  createdAt  DateTime @default(now())
  @@unique([campaignId, userId])
}

model Boost {
  id         String @id @default(cuid())
  campaignId String
  userId     String
  shortlistEntryId String
  amountCents Int
  weightAdd  Float
  stripePaymentIntentId String?
  status     String @default("recorded") // recorded|refunded
  createdAt  DateTime @default(now())
}
```

Public DTO rule: strip `winnerShortlistId` and never join winner artist until `status === 'released'`.

Vote weight: free = 1, subscriber = 3 (check user roles or Subscription stub — if no Subscription model, use role or `user.roles` includes a future SUBSCRIBER; for Phase 3 use Config `SUBSCRIBER_VOTE_WEIGHT=3` and treat users with role CREATOR or a new flag — simplest: add optional `User.isSubscriber Boolean @default(false)` OR weight 1 for all + 3 if `roles` contains a string we add `SUBSCRIBER` to Role enum).

Add to Role enum: `SUBSCRIBER` (listener paid tier marker for vote weight).

Boost cap: total boost weightAdd from one user per campaign ≤ 10% of current tallied vote weight (or absolute cap of +5 weight) — implement `maxBoostWeightPerUser = 5`.

---

### Task 1: Schema migration for commissioning

- Expand Prisma models; UTF-8 migration
- Commit: `feat(db): commissioning shortlist vote boost schema`

### Task 2: Pure helpers TDD — vote weight, boost cap, reveal redaction, decline cascade

**Files:** `apps/api/src/commissioning/commissioning.rules.ts` + tests

```typescript
export function voteWeight(isSubscriber: boolean): number
export function cappedBoostAdd(requested: number, alreadyUsed: number, cap: number): number
export function publicCampaignDto(campaign, { includeWinner: boolean })
export function nextDeclineIndex(current: number, shortlistLength: number): number | 'voided'
```

Commit: `feat(commissioning): domain rules for vote boost reveal`

### Task 3: CommissioningService — admin create/open/close

- `POST /v1/admin/commission/campaigns` body: `{ trackId, shortlist: [{ displayName, sortOrder, preCommitted? }], votingClosesAt? }` — requires track COMMISSION_ELIGIBLE or PUBLISHED (promote to COMMISSION_ELIGIBLE)
- Sets status `voting_open`, creates shortlist 3–5
- `POST /v1/admin/commission/campaigns/:id/close` → tally → set `winnerShortlistId` secretly → `artist_confirmed`
- RolesGuard ADMIN
- Emit notification `commission.tba`
- Tests with mocks
Commit: `feat(api): admin commission campaign open and close`

### Task 4: Public campaign read + vote + boost

- `GET /v1/commission/campaigns/active` — open campaigns, redacted DTOs, shortlist names, live tallies (aggregate votes+boosts by shortlistEntryId)
- `GET /v1/commission/campaigns/:id` — same
- `POST /v1/commission/campaigns/:id/votes` `{ shortlistEntryId }` — one vote per user; weight by subscriber
- `POST /v1/commission/campaigns/:id/boosts` `{ shortlistEntryId, amountCents }` — compute weightAdd, enforce cap; stub payment
- Rate limits
- Tests: cannot see winner; second vote rejected; boost capped
Commit: `feat(api): public commission vote and boost`

### Task 5: Decline cascade + void + release

- `POST /v1/admin/commission/campaigns/:id/decline` — mark current winner declined, offer next shortlist entry or voided + refund boosts (status refunded)
- `POST /v1/admin/commission/campaigns/:id/release` `{ releaseTitle, objectKey? }` — create linked Release kind=commissioned, set track COMMISSION_RELEASED, campaign `released`, clear secrecy (winner visible), emit `commission.revealed`, `recordAllocation` commission_release split with refs
- Tests for cascade and reveal DTO
Commit: `feat(api): commission decline cascade and reveal`

### Task 6: Listener Expo — campaigns + vote UI

- Tab or Home section “Commission”
- `apps/listener/app/(app)/commission.tsx` + `commission/[id].tsx`
- Show shortlist, vote button, boost stub sheet, TBA banner (no winner name until released)
- Use tokens
Commit: `feat(listener): commission voting screens`

### Task 7: Creator Expo — campaign status on library tracks

- Show badge: Commission voting / Commissioned (artist TBA) / Released (artist name)
- Fetch lightweight `GET /v1/creator/tracks` extended with campaign summary (redacted)
Commit: `feat(creator): commission status on library`

### Task 8: README + verify + leak tests

- Document admin flow
- Automated test: public GET never includes winnerShortlistId / winner displayName before release
- Commit: `docs: commissioning runbook`

---

## Spec coverage

| Spec item | Task |
|-----------|------|
| Curated shortlist 3–5 | 3 |
| Subscriber-weighted votes | 2, 4 |
| Boosts with caps | 2, 4 |
| Secret until release | 2, 4, 5, 8 |
| Decline → 2nd/3rd / void | 5 |
| Linked release + ledger | 5 |
| Listener vote UI | 6 |
| Creator TBA status | 7 |

---

## Self-review notes

- Allowlist public DTOs (never blocklist-only).
- Winner only on admin routes + post-release public.
- Stripe boost real charges optional stub.
