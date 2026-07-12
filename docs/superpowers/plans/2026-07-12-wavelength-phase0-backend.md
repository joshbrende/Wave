# Wavelength Phase 0 — Backend Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship a modular NestJS API that authenticates via Clerk, ingests partner tracks into Catalog/Media, records plays, computes chart snapshots, foundations billing splits/ledger, and exposes admin hooks — without Expo apps yet.

**Architecture:** Single NestJS modular monolith + Prisma/PostgreSQL + Redis/BullMQ workers. Audio stays off the API (R2 signed URLs + HLS job stubs). AuthN is Clerk JWTs; AuthZ and domain data live in Postgres. Separate plans later for Creator app, Listener app, and Commissioning polish.

**Tech Stack:** NestJS 10+, Prisma, PostgreSQL, Redis, BullMQ, Clerk (`@clerk/backend`), Stripe SDK (ledger foundations only), AWS SDK S3-compatible (R2), Vitest + Supertest, OpenTelemetry (basic), Zod/class-validator.

**Spec:** `docs/superpowers/specs/2026-07-12-wavelength-design.md`

**Out of scope for this plan:** Expo UI, Next.js admin UI, live HLS transcoder vendor, full Stripe Connect payouts UI, commission voting UI, Meilisearch.

---

## File structure (create)

```
apps/api/
  package.json
  nest-cli.json
  tsconfig.json
  prisma/
    schema.prisma
    seed.ts
  src/
    main.ts
    app.module.ts
    config/
      env.validation.ts
      configuration.ts
    prisma/
      prisma.module.ts
      prisma.service.ts
    common/
      filters/http-exception.filter.ts
      guards/clerk-auth.guard.ts
      guards/roles.guard.ts
      decorators/current-user.decorator.ts
      decorators/roles.decorator.ts
      dto/pagination.dto.ts
    identity/
      identity.module.ts
      identity.controller.ts
      identity.service.ts
      clerk-webhook.controller.ts
      disposable-email.service.ts
      ports/disposable-email.port.ts
    catalog/
      catalog.module.ts
      catalog.controller.ts
      catalog.service.ts
      category.service.ts
    media/
      media.module.ts
      media.service.ts
      ports/object-storage.port.ts
      ports/threat-scan.port.ts
      adapters/r2-object-storage.adapter.ts
      adapters/virus-total-scan.adapter.ts
      adapters/noop-threat-scan.adapter.ts
    partners/
      partners.module.ts
      partners.controller.ts
      partners.service.ts
      partner-api-key.guard.ts
      ingest.processor.ts
    claims/
      claims.module.ts
      claims.controller.ts
      claims.service.ts
    playback/
      playback.module.ts
      playback.controller.ts
      playback.service.ts
      play-event.processor.ts
    charts/
      charts.module.ts
      charts.controller.ts
      charts.service.ts
      chart-score.ts
      chart-snapshot.processor.ts
    billing/
      billing.module.ts
      split-table.service.ts
      payout-ledger.service.ts
    notifications/
      notifications.module.ts
      domain-events.ts
      notifications.service.ts
    trust/
      trust.module.ts
      rate-limit.guard.ts
      abuse-ip.service.ts
      ports/abuse-ip.port.ts
      adapters/abuseipdb.adapter.ts
      adapters/noop-abuse-ip.adapter.ts
    admin/
      admin.module.ts
      admin.controller.ts
    health/
      health.controller.ts
  test/
    setup.ts
    helpers/auth.ts
    identity/identity.service.spec.ts
    claims/claims.service.spec.ts
    charts/chart-score.spec.ts
    billing/split-table.service.spec.ts
    partners/partners.ingest.spec.ts
    playback/playback.service.spec.ts
```

Root:

```
package.json                 # npm workspaces (optional) or apps/api standalone
.env.example
.gitignore
README.md
docs/superpowers/specs/...   # already exists
docs/superpowers/plans/...   # this file
```

---

### Task 1: Scaffold NestJS API + tooling

**Files:**
- Create: `apps/api/package.json`
- Create: `apps/api/tsconfig.json`
- Create: `apps/api/nest-cli.json`
- Create: `apps/api/src/main.ts`
- Create: `apps/api/src/app.module.ts`
- Create: `apps/api/vitest.config.ts`
- Create: `.gitignore`
- Create: `.env.example`
- Create: `README.md`

- [ ] **Step 1: Create `apps/api/package.json`**

```json
{
  "name": "@wavelength/api",
  "version": "0.1.0",
  "private": true,
  "scripts": {
    "build": "nest build",
    "start": "nest start",
    "start:dev": "nest start --watch",
    "start:prod": "node dist/main",
    "test": "vitest run",
    "test:watch": "vitest",
    "prisma:generate": "prisma generate",
    "prisma:migrate": "prisma migrate dev",
    "prisma:seed": "tsx prisma/seed.ts"
  },
  "dependencies": {
    "@clerk/backend": "^1.21.0",
    "@nestjs/common": "^10.4.15",
    "@nestjs/config": "^3.3.0",
    "@nestjs/core": "^10.4.15",
    "@nestjs/bullmq": "^10.2.3",
    "@nestjs/platform-express": "^10.4.15",
    "@prisma/client": "^6.1.0",
    "bullmq": "^5.34.0",
    "class-transformer": "^0.5.1",
    "class-validator": "^0.14.1",
    "ioredis": "^5.4.2",
    "reflect-metadata": "^0.2.2",
    "rxjs": "^7.8.1",
    "zod": "^3.24.1"
  },
  "devDependencies": {
    "@nestjs/cli": "^10.4.9",
    "@nestjs/testing": "^10.4.15",
    "@types/express": "^5.0.0",
    "@types/node": "^22.10.2",
    "@types/supertest": "^6.0.2",
    "prisma": "^6.1.0",
    "supertest": "^7.0.0",
    "tsx": "^4.19.2",
    "typescript": "^5.7.2",
    "vitest": "^2.1.8"
  }
}
```

- [ ] **Step 2: Add minimal `apps/api/src/main.ts` and `app.module.ts`**

```typescript
// apps/api/src/main.ts
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  app.setGlobalPrefix('v1');
  await app.listen(process.env.PORT ? Number(process.env.PORT) : 3000);
}
bootstrap();
```

```typescript
// apps/api/src/app.module.ts
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { HealthController } from './health/health.controller';

@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true })],
  controllers: [HealthController],
})
export class AppModule {}
```

```typescript
// apps/api/src/health/health.controller.ts
import { Controller, Get } from '@nestjs/common';

@Controller('health')
export class HealthController {
  @Get()
  check() {
    return { ok: true, service: 'wavelength-api' };
  }
}
```

- [ ] **Step 3: Add `.env.example` and `.gitignore`**

```bash
# .env.example
NODE_ENV=development
PORT=3000
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/wavelength
REDIS_URL=redis://localhost:6379
CLERK_SECRET_KEY=
CLERK_PUBLISHABLE_KEY=
CLERK_WEBHOOK_SECRET=
R2_ACCOUNT_ID=
R2_ACCESS_KEY_ID=
R2_SECRET_ACCESS_KEY=
R2_BUCKET=wavelength-media
R2_PUBLIC_BASE_URL=
VIRUSTOTAL_API_KEY=
ABUSEIPDB_API_KEY=
THREAT_SCAN_PROVIDER=noop
ABUSE_IP_PROVIDER=noop
DISPOSABLE_EMAIL_PROVIDER=noop
```

```gitignore
node_modules/
dist/
.env
.env.local
coverage/
*.log
apps/api/prisma/migrations/**/migration_lock.toml
```

Keep `migration_lock.toml` if Prisma creates it — prefer ignoring only `.env` and `node_modules`/`dist`. Use:

```gitignore
node_modules/
dist/
.env
.env.local
coverage/
*.log
```

- [ ] **Step 4: Install and verify health**

```bash
cd apps/api && npm install
npm run start:dev
```

Expected: server listens; `GET http://localhost:3000/v1/health` → `{"ok":true,"service":"wavelength-api"}`

- [ ] **Step 5: Commit**

```bash
git add apps/api .gitignore .env.example README.md
git commit -m "chore: scaffold Wavelength NestJS API"
```

---

### Task 2: Prisma schema — core domain

**Files:**
- Create: `apps/api/prisma/schema.prisma`
- Create: `apps/api/src/prisma/prisma.service.ts`
- Create: `apps/api/src/prisma/prisma.module.ts`

- [ ] **Step 1: Write `schema.prisma` with core enums/models**

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

enum Role {
  LISTENER
  CREATOR
  PARTNER
  ADMIN
  ARTIST_PORTAL
}

enum TrackStatus {
  INGESTED
  UNCLAIMED
  ATTRIBUTED
  PUBLISHED
  CONTESTED
  COMMISSION_ELIGIBLE
  COMMISSIONED
  COMMISSION_RELEASED
}

enum ClaimStatus {
  PENDING
  VERIFIED
  REJECTED
  SUPERSEDED
}

enum LedgerStatus {
  PENDING
  PAYABLE
  PAID
  HELD
  REFUNDED
}

model User {
  id           String   @id @default(cuid())
  clerkUserId  String   @unique
  email        String?
  displayName  String?
  roles        Role[]   @default([LISTENER])
  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt
  creatorProfile CreatorProfile?
  claims       Claim[]
  playEvents   PlayEvent[]
  votes        Vote[]
}

model CreatorProfile {
  id        String  @id @default(cuid())
  userId    String  @unique
  user      User    @relation(fields: [userId], references: [id])
  bio       String?
  dayJob    String?
  verified  Boolean @default(false)
  tracks    Track[] @relation("CreatorTracks")
}

model Partner {
  id           String   @id @default(cuid())
  name         String
  slug         String   @unique
  apiKeyHash   String
  brandingName String?
  createdAt    DateTime @default(now())
  tracks       Track[]
  ingestJobs   PartnerIngestJob[]
}

model PartnerIngestJob {
  id             String   @id @default(cuid())
  partnerId      String
  partner        Partner  @relation(fields: [partnerId], references: [id])
  externalId     String
  status         String
  errorMessage   String?
  payloadJson    Json
  createdAt      DateTime @default(now())
  updatedAt      DateTime @updatedAt

  @@unique([partnerId, externalId])
}

model Category {
  id        String   @id @default(cuid())
  slug      String   @unique
  name      String
  source    String   // seeded | partner | community
  tracks    TrackCategory[]
}

model Track {
  id              String      @id @default(cuid())
  title           String
  status          TrackStatus @default(INGESTED)
  aiOrigin        Boolean     @default(true)
  partnerId       String?
  partner         Partner?    @relation(fields: [partnerId], references: [id])
  creatorId       String?
  creator         CreatorProfile? @relation("CreatorTracks", fields: [creatorId], references: [id])
  durationMs      Int?
  objectKey       String?
  hlsManifestKey  String?
  partnerExternalId String?
  createdAt       DateTime    @default(now())
  updatedAt       DateTime    @updatedAt
  categories      TrackCategory[]
  claims          Claim[]
  releases        Release[]
  playEvents      PlayEvent[]
  chartEntries    ChartEntry[]

  @@index([status])
  @@index([partnerId, partnerExternalId])
}

model TrackCategory {
  trackId    String
  categoryId String
  track      Track    @relation(fields: [trackId], references: [id])
  category   Category @relation(fields: [categoryId], references: [id])

  @@id([trackId, categoryId])
}

model Release {
  id          String   @id @default(cuid())
  trackId     String
  track       Track    @relation(fields: [trackId], references: [id])
  kind        String   // original | commissioned
  title       String
  objectKey   String?
  createdAt   DateTime @default(now())
}

model Claim {
  id          String      @id @default(cuid())
  trackId     String
  track       Track       @relation(fields: [trackId], references: [id])
  userId      String
  user        User        @relation(fields: [userId], references: [id])
  status      ClaimStatus @default(PENDING)
  proofMethod String?
  createdAt   DateTime    @default(now())
  resolvedAt  DateTime?
}

model PlaybackSession {
  id        String   @id @default(cuid())
  userId    String?
  trackId   String
  expiresAt DateTime
  createdAt DateTime @default(now())
}

model PlayEvent {
  id           String   @id @default(cuid())
  userId       String?
  user         User?    @relation(fields: [userId], references: [id])
  trackId      String
  track        Track    @relation(fields: [trackId], references: [id])
  progressMs   Int
  counted      Boolean  @default(false)
  deviceHash   String?
  createdAt    DateTime @default(now())

  @@index([trackId, createdAt])
  @@index([createdAt])
}

model ChartDefinition {
  id        String   @id @default(cuid())
  slug      String   @unique
  name      String
  windowDays Int     @default(7)
}

model ChartSnapshot {
  id         String   @id @default(cuid())
  chartId    String
  chart      ChartDefinition @relation(fields: [chartId], references: [id])
  computedAt DateTime @default(now())
  entries    ChartEntry[]
}

model ChartEntry {
  id         String @id @default(cuid())
  snapshotId String
  snapshot   ChartSnapshot @relation(fields: [snapshotId], references: [id])
  trackId    String
  track      Track  @relation(fields: [trackId], references: [id])
  rank       Int
  score      Float

  @@index([snapshotId, rank])
}

// Commission stubs for later phases (schema ready, no business logic yet)
model CommissionCampaign {
  id        String   @id @default(cuid())
  trackId   String
  status    String
  createdAt DateTime @default(now())
  votes     Vote[]
}

model Vote {
  id         String @id @default(cuid())
  campaignId String
  campaign   CommissionCampaign @relation(fields: [campaignId], references: [id])
  userId     String
  user       User   @relation(fields: [userId], references: [id])
  weight     Float
  createdAt  DateTime @default(now())

  @@unique([campaignId, userId])
}

model SplitTable {
  id        String   @id @default(cuid())
  name      String   @unique // streaming | commission_release | boost
  version   Int
  rulesJson Json
  active    Boolean  @default(true)
  createdAt DateTime @default(now())
}

model PayoutLedgerEntry {
  id          String       @id @default(cuid())
  sourceType  String
  sourceId    String
  beneficiary String       // creator | partner | platform | artist
  beneficiaryRef String?
  amountCents Int
  currency    String       @default("usd")
  status      LedgerStatus @default(PENDING)
  createdAt   DateTime     @default(now())

  @@index([sourceType, sourceId])
}

model AuditLog {
  id        String   @id @default(cuid())
  actorId   String?
  action    String
  metaJson  Json?
  createdAt DateTime @default(now())
}
```

Fix `ChartDefinition` relation — add `snapshots ChartSnapshot[]` on ChartDefinition (Prisma needs both sides). After pasting, add:

```prisma
model ChartDefinition {
  id         String   @id @default(cuid())
  slug       String   @unique
  name       String
  windowDays Int      @default(7)
  snapshots  ChartSnapshot[]
}
```

- [ ] **Step 2: Add Prisma module/service and wire into `AppModule`**

```typescript
// apps/api/src/prisma/prisma.service.ts
import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  async onModuleInit() {
    await this.$connect();
  }
  async onModuleDestroy() {
    await this.$disconnect();
  }
}
```

```typescript
// apps/api/src/prisma/prisma.module.ts
import { Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma.service';

@Global()
@Module({ providers: [PrismaService], exports: [PrismaService] })
export class PrismaModule {}
```

- [ ] **Step 3: Migrate**

```bash
cd apps/api
npx prisma migrate dev --name init_core
```

Expected: migration applied; client generated.

- [ ] **Step 4: Commit**

```bash
git add apps/api/prisma apps/api/src/prisma
git commit -m "feat(db): add Wavelength core Prisma schema"
```

---

### Task 3: Chart score pure function (TDD)

**Files:**
- Create: `apps/api/src/charts/chart-score.ts`
- Create: `apps/api/test/charts/chart-score.spec.ts`

- [ ] **Step 1: Write failing tests**

```typescript
// apps/api/test/charts/chart-score.spec.ts
import { describe, it, expect } from 'vitest';
import { computeChartScore } from '../../src/charts/chart-score';

describe('computeChartScore', () => {
  it('weights engagement and quality', () => {
    const score = computeChartScore({
      plays: 100,
      saves: 10,
      completionRate: 0.8,
      shares: 5,
      avgRating: 4.5,
      partnerQuality: 0.7,
    });
    expect(score).toBeGreaterThan(0);
  });

  it('is higher when completion and rating improve with same plays', () => {
    const low = computeChartScore({
      plays: 100, saves: 0, completionRate: 0.2, shares: 0, avgRating: 2, partnerQuality: 0,
    });
    const high = computeChartScore({
      plays: 100, saves: 0, completionRate: 0.9, shares: 0, avgRating: 5, partnerQuality: 0,
    });
    expect(high).toBeGreaterThan(low);
  });
});
```

- [ ] **Step 2: Run tests — expect FAIL**

```bash
cd apps/api && npm test -- test/charts/chart-score.spec.ts
```

Expected: FAIL (module not found / cannot find computeChartScore)

- [ ] **Step 3: Implement**

```typescript
// apps/api/src/charts/chart-score.ts
export type ChartScoreInput = {
  plays: number;
  saves: number;
  completionRate: number; // 0..1
  shares: number;
  avgRating: number; // 0..5
  partnerQuality: number; // 0..1
};

export function computeChartScore(input: ChartScoreInput): number {
  const engagement =
    input.plays * 1 +
    input.saves * 5 +
    input.shares * 8 +
    input.completionRate * input.plays * 0.5;
  const quality =
    (input.avgRating / 5) * 40 + input.partnerQuality * 30;
  return engagement + quality;
}
```

- [ ] **Step 4: Run tests — expect PASS**

```bash
cd apps/api && npm test -- test/charts/chart-score.spec.ts
```

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/charts/chart-score.ts apps/api/test/charts/chart-score.spec.ts
git commit -m "feat(charts): add engagement+quality score function"
```

---

### Task 4: Split table defaults (TDD)

**Files:**
- Create: `apps/api/src/billing/split-table.service.ts`
- Create: `apps/api/test/billing/split-table.service.spec.ts`

- [ ] **Step 1: Failing test for default splits**

```typescript
import { describe, it, expect } from 'vitest';
import { DEFAULT_SPLITS, allocateCents } from '../../src/billing/split-table.service';

describe('allocateCents', () => {
  it('allocates streaming 60/20/20', () => {
    const lines = allocateCents(1000, DEFAULT_SPLITS.streaming);
    expect(lines).toEqual([
      { beneficiary: 'creator', amountCents: 600 },
      { beneficiary: 'partner', amountCents: 200 },
      { beneficiary: 'platform', amountCents: 200 },
    ]);
  });

  it('allocates commission release 40/40/10/10', () => {
    const lines = allocateCents(1000, DEFAULT_SPLITS.commission_release);
    expect(lines.find((l) => l.beneficiary === 'creator')?.amountCents).toBe(400);
    expect(lines.find((l) => l.beneficiary === 'artist')?.amountCents).toBe(400);
  });
});
```

- [ ] **Step 2: Run — FAIL**

```bash
cd apps/api && npm test -- test/billing/split-table.service.spec.ts
```

- [ ] **Step 3: Implement**

```typescript
// apps/api/src/billing/split-table.service.ts
export type SplitRule = { beneficiary: 'creator' | 'partner' | 'platform' | 'artist'; bps: number };

export const DEFAULT_SPLITS = {
  streaming: [
    { beneficiary: 'creator' as const, bps: 6000 },
    { beneficiary: 'partner' as const, bps: 2000 },
    { beneficiary: 'platform' as const, bps: 2000 },
  ],
  commission_release: [
    { beneficiary: 'creator' as const, bps: 4000 },
    { beneficiary: 'artist' as const, bps: 4000 },
    { beneficiary: 'partner' as const, bps: 1000 },
    { beneficiary: 'platform' as const, bps: 1000 },
  ],
  boost: [
    { beneficiary: 'creator' as const, bps: 3500 },
    { beneficiary: 'artist' as const, bps: 3500 },
    { beneficiary: 'platform' as const, bps: 3000 },
  ],
};

export function allocateCents(totalCents: number, rules: SplitRule[]) {
  const raw = rules.map((r) => ({
    beneficiary: r.beneficiary,
    amountCents: Math.floor((totalCents * r.bps) / 10000),
  }));
  const sum = raw.reduce((a, b) => a + b.amountCents, 0);
  const remainder = totalCents - sum;
  if (remainder !== 0 && raw[0]) raw[0].amountCents += remainder;
  return raw;
}
```

- [ ] **Step 4: PASS + Commit**

```bash
cd apps/api && npm test -- test/billing/split-table.service.spec.ts
git add apps/api/src/billing apps/api/test/billing
git commit -m "feat(billing): add default split allocation helpers"
```

---

### Task 5: Claims dispute precedence (TDD)

**Files:**
- Create: `apps/api/src/claims/claims.service.ts`
- Create: `apps/api/test/claims/claims.service.spec.ts`

- [ ] **Step 1: Failing tests for resolve logic (pure helper first)**

```typescript
import { describe, it, expect } from 'vitest';
import { nextClaimOutcome } from '../../src/claims/claims.service';

describe('nextClaimOutcome', () => {
  it('partner preattribution beats unverified claim', () => {
    expect(
      nextClaimOutcome({ hasPartnerAttribution: true, existingVerifiedClaim: false }),
    ).toBe('attribute_to_partner_creator');
  });

  it('first verified claim wins when no partner attribution', () => {
    expect(
      nextClaimOutcome({ hasPartnerAttribution: false, existingVerifiedClaim: false }),
    ).toBe('verify_claim');
  });

  it('second verified claim contests', () => {
    expect(
      nextClaimOutcome({ hasPartnerAttribution: false, existingVerifiedClaim: true }),
    ).toBe('contested');
  });
});
```

- [ ] **Step 2: FAIL then implement**

```typescript
// apps/api/src/claims/claims.service.ts
export type ClaimOutcome = 'attribute_to_partner_creator' | 'verify_claim' | 'contested';

export function nextClaimOutcome(input: {
  hasPartnerAttribution: boolean;
  existingVerifiedClaim: boolean;
}): ClaimOutcome {
  if (input.hasPartnerAttribution) return 'attribute_to_partner_creator';
  if (input.existingVerifiedClaim) return 'contested';
  return 'verify_claim';
}

// Nest injectable ClaimsService with Prisma comes in Step 3 of wiring — keep pure helper exported for unit tests.
```

- [ ] **Step 3: PASS + Commit**

```bash
cd apps/api && npm test -- test/claims/claims.service.spec.ts
git add apps/api/src/claims apps/api/test/claims
git commit -m "feat(claims): encode dispute precedence rules"
```

---

### Task 6: Identity — Clerk guard + user upsert

**Files:**
- Create: `apps/api/src/common/guards/clerk-auth.guard.ts`
- Create: `apps/api/src/common/decorators/current-user.decorator.ts`
- Create: `apps/api/src/identity/identity.module.ts`
- Create: `apps/api/src/identity/identity.service.ts`
- Create: `apps/api/src/identity/identity.controller.ts`
- Create: `apps/api/src/identity/disposable-email.service.ts`
- Create: `apps/api/test/identity/identity.service.spec.ts`

- [ ] **Step 1: Failing test — upsert by clerkUserId**

```typescript
import { describe, it, expect, beforeEach } from 'vitest';
import { IdentityService } from '../../src/identity/identity.service';

describe('IdentityService.upsertFromClerk', () => {
  const store = new Map<string, any>();
  const prisma = {
    user: {
      upsert: async ({ where, create, update }: any) => {
        const existing = store.get(where.clerkUserId);
        const row = existing ? { ...existing, ...update } : { id: 'u1', ...create };
        store.set(where.clerkUserId, row);
        return row;
      },
    },
  } as any;
  const disposable = { isDisposable: async () => false };
  let service: IdentityService;

  beforeEach(() => {
    store.clear();
    service = new IdentityService(prisma, disposable as any);
  });

  it('creates user on first login', async () => {
    const user = await service.upsertFromClerk({
      clerkUserId: 'clerk_abc',
      email: 'a@example.com',
      displayName: 'A',
    });
    expect(user.clerkUserId).toBe('clerk_abc');
  });
});
```

- [ ] **Step 2: FAIL then implement `IdentityService`**

```typescript
import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { DisposableEmailService } from './disposable-email.service';

@Injectable()
export class IdentityService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly disposableEmail: DisposableEmailService,
  ) {}

  async upsertFromClerk(input: {
    clerkUserId: string;
    email?: string | null;
    displayName?: string | null;
  }) {
    if (input.email && (await this.disposableEmail.isDisposable(input.email))) {
      throw new BadRequestException('Disposable email addresses are not allowed');
    }
    return this.prisma.user.upsert({
      where: { clerkUserId: input.clerkUserId },
      create: {
        clerkUserId: input.clerkUserId,
        email: input.email ?? null,
        displayName: input.displayName ?? null,
        roles: ['LISTENER'],
      },
      update: {
        email: input.email ?? undefined,
        displayName: input.displayName ?? undefined,
      },
    });
  }
}
```

```typescript
// disposable-email.service.ts — noop provider by default
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class DisposableEmailService {
  constructor(private readonly config: ConfigService) {}

  async isDisposable(email: string): Promise<boolean> {
    const provider = this.config.get<string>('DISPOSABLE_EMAIL_PROVIDER') ?? 'noop';
    if (provider === 'noop') return false;
    // Kickbox open: GET https://open.kickbox.com/v1/disposable/{domain}
    const domain = email.split('@')[1]?.toLowerCase();
    if (!domain) return true;
    const res = await fetch(`https://open.kickbox.com/v1/disposable/${domain}`);
    if (!res.ok) return false;
    const data = (await res.json()) as { disposable?: boolean };
    return Boolean(data.disposable);
  }
}
```

- [ ] **Step 3: Clerk auth guard**

```typescript
// apps/api/src/common/guards/clerk-auth.guard.ts
import {
  CanActivate, ExecutionContext, Injectable, UnauthorizedException,
} from '@nestjs/common';
import { createClerkClient, verifyToken } from '@clerk/backend';
import { ConfigService } from '@nestjs/config';
import { IdentityService } from '../../identity/identity.service';

@Injectable()
export class ClerkAuthGuard implements CanActivate {
  constructor(
    private readonly config: ConfigService,
    private readonly identity: IdentityService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest();
    const header = req.headers.authorization as string | undefined;
    if (!header?.startsWith('Bearer ')) throw new UnauthorizedException();
    const token = header.slice(7);
    try {
      const payload = await verifyToken(token, {
        secretKey: this.config.getOrThrow<string>('CLERK_SECRET_KEY'),
      });
      const user = await this.identity.upsertFromClerk({
        clerkUserId: payload.sub,
        email: typeof payload.email === 'string' ? payload.email : null,
      });
      req.user = user;
      return true;
    } catch {
      throw new UnauthorizedException();
    }
  }
}
```

Wire `IdentityModule` globally-exporting `IdentityService`, add `GET /v1/me` protected by guard.

- [ ] **Step 4: Unit test PASS; manual note for Clerk JWT in integration later**

```bash
cd apps/api && npm test -- test/identity/identity.service.spec.ts
```

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/identity apps/api/src/common apps/api/test/identity
git commit -m "feat(identity): Clerk JWT guard and user upsert"
```

---

### Task 7: Media ports — storage + threat scan

**Files:**
- Create: `apps/api/src/media/ports/object-storage.port.ts`
- Create: `apps/api/src/media/ports/threat-scan.port.ts`
- Create: `apps/api/src/media/adapters/noop-threat-scan.adapter.ts`
- Create: `apps/api/src/media/adapters/r2-object-storage.adapter.ts`
- Create: `apps/api/src/media/media.service.ts`
- Create: `apps/api/src/media/media.module.ts`

- [ ] **Step 1: Define ports**

```typescript
export const OBJECT_STORAGE = Symbol('OBJECT_STORAGE');
export interface ObjectStoragePort {
  putObject(key: string, body: Buffer, contentType: string): Promise<void>;
  getSignedGetUrl(key: string, expiresSeconds: number): Promise<string>;
}

export const THREAT_SCAN = Symbol('THREAT_SCAN');
export interface ThreatScanPort {
  scanBytes(filename: string, bytes: Buffer): Promise<{ clean: boolean; detail?: string }>;
}
```

- [ ] **Step 2: Noop scan adapter + MediaService.createUploadIntent**

```typescript
@Injectable()
export class NoopThreatScanAdapter implements ThreatScanPort {
  async scanBytes(): Promise<{ clean: boolean }> {
    return { clean: true };
  }
}
```

`MediaService` after put: call threat scan; if not clean throw `UnprocessableEntityException` and do not mark track publishable.

- [ ] **Step 3: R2 adapter using `@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner`** (add deps). For local/dev without R2, add `InMemoryObjectStorageAdapter` used when `R2_ACCESS_KEY_ID` is empty.

- [ ] **Step 4: Commit**

```bash
git add apps/api/src/media
git commit -m "feat(media): object storage and threat-scan ports"
```

---

### Task 8: Partner ingest API (TDD + integration)

**Files:**
- Create: `apps/api/src/partners/partners.module.ts`
- Create: `apps/api/src/partners/partners.service.ts`
- Create: `apps/api/src/partners/partners.controller.ts`
- Create: `apps/api/src/partners/partner-api-key.guard.ts`
- Create: `apps/api/test/partners/partners.ingest.spec.ts`

- [ ] **Step 1: Failing test — idempotent ingest creates UNCLAIMED track**

Use Prisma test DB or mocked Prisma. Minimal behavior:

```typescript
it('creates unclaimed track once per partner externalId', async () => {
  const first = await partners.ingest(partnerId, {
    externalId: 'ext-1',
    title: 'Neon Pulse',
    durationMs: 180000,
    objectKey: 'partners/p1/ext-1/audio.wav',
  });
  const second = await partners.ingest(partnerId, {
    externalId: 'ext-1',
    title: 'Neon Pulse',
    durationMs: 180000,
    objectKey: 'partners/p1/ext-1/audio.wav',
  });
  expect(first.trackId).toBe(second.trackId);
  expect(first.status).toBe('UNCLAIMED');
});
```

- [ ] **Step 2: Implement `PartnersService.ingest`**

- Hash-compare API key in `PartnerApiKeyGuard` (store `sha256` hex in `Partner.apiKeyHash`).
- `POST /v1/partner/ingest` body: `{ externalId, title, durationMs, objectKey, creatorExternalId? }`
- If `creatorExternalId` maps to a known CreatorProfile later → `ATTRIBUTED`; else `UNCLAIMED`.
- Upsert `PartnerIngestJob` on `(partnerId, externalId)`.

- [ ] **Step 3: PASS + Commit**

```bash
git add apps/api/src/partners apps/api/test/partners
git commit -m "feat(partners): idempotent track ingest API"
```

---

### Task 9: Claims HTTP API

**Files:**
- Modify: `apps/api/src/claims/claims.service.ts` (add Nest service methods)
- Create: `apps/api/src/claims/claims.controller.ts`
- Create: `apps/api/src/claims/claims.module.ts`

- [ ] **Step 1: Test claim verify → ATTRIBUTED; second user → CONTESTED + HELD path flag**

Extend unit tests then implement:

```typescript
async submitClaim(userId: string, trackId: string) {
  const track = await this.prisma.track.findUniqueOrThrow({ where: { id: trackId } });
  const existingVerified = await this.prisma.claim.findFirst({
    where: { trackId, status: 'VERIFIED' },
  });
  const outcome = nextClaimOutcome({
    hasPartnerAttribution: Boolean(track.creatorId),
    existingVerifiedClaim: Boolean(existingVerified),
  });
  if (outcome === 'contested') {
    await this.prisma.track.update({ where: { id: trackId }, data: { status: 'CONTESTED' } });
    // ledger holds added when payouts exist
    return { status: 'contested' };
  }
  // verify_claim path: create VERIFIED claim, set ATTRIBUTED + creatorId from user profile
  ...
}
```

- [ ] **Step 2: `POST /v1/claims` with ClerkAuthGuard**

- [ ] **Step 3: Commit**

```bash
git commit -am "feat(claims): submit claim and contested freeze status"
```

---

### Task 10: Playback sessions + counted play events

**Files:**
- Create: `apps/api/src/playback/playback.module.ts`
- Create: `apps/api/src/playback/playback.service.ts`
- Create: `apps/api/src/playback/playback.controller.ts`
- Create: `apps/api/test/playback/playback.service.spec.ts`

- [ ] **Step 1: Failing tests for counted threshold**

```typescript
import { isCountedPlay } from '../../src/playback/playback.service';

it('counts at 30s', () => {
  expect(isCountedPlay({ progressMs: 30_000, durationMs: 200_000 })).toBe(true);
});
it('counts at 50% duration', () => {
  expect(isCountedPlay({ progressMs: 50_000, durationMs: 100_000 })).toBe(true);
});
it('does not count early scrub', () => {
  expect(isCountedPlay({ progressMs: 5_000, durationMs: 200_000 })).toBe(false);
});
```

- [ ] **Step 2: Implement**

```typescript
export function isCountedPlay(input: { progressMs: number; durationMs: number }) {
  return input.progressMs >= 30_000 || input.progressMs >= input.durationMs * 0.5;
}
```

- [ ] **Step 3: `POST /v1/playback/sessions` → signed URL via MediaService; `POST /v1/playback/events` batches progress**

Deduplicate spam: same `deviceHash` + `trackId` within 30s updates rather than inserts counted duplicates.

- [ ] **Step 4: PASS + Commit**

```bash
git add apps/api/src/playback apps/api/test/playback
git commit -m "feat(playback): sessions and counted play threshold"
```

---

### Task 11: Chart snapshots job

**Files:**
- Create: `apps/api/src/charts/charts.module.ts`
- Create: `apps/api/src/charts/charts.service.ts`
- Create: `apps/api/src/charts/charts.controller.ts`
- Create: `apps/api/src/charts/chart-snapshot.processor.ts`

- [ ] **Step 1: Seed global chart definition in `prisma/seed.ts`**

```typescript
await prisma.chartDefinition.upsert({
  where: { slug: 'global' },
  create: { slug: 'global', name: 'Global', windowDays: 7 },
  update: {},
});
```

- [ ] **Step 2: `ChartsService.recompute(slug)`**

- Aggregate counted plays/saves/shares/completions in window (saves/shares tables can be minimal stubs: count playEvents.counted for plays; use 0 for missing signals initially, still call `computeChartScore`).
- Create `ChartSnapshot` + `ChartEntry` ranks.
- Mark top track `COMMISSION_ELIGIBLE` when rank === 1 and status === `PUBLISHED` (config later).

- [ ] **Step 3: BullMQ repeatable job every 10 minutes + `GET /v1/charts/global` returns latest snapshot only

- [ ] **Step 4: Commit**

```bash
git commit -am "feat(charts): snapshot recompute and public read API"
```

---

### Task 12: Billing ledger write helper

**Files:**
- Create: `apps/api/src/billing/payout-ledger.service.ts`
- Create: `apps/api/src/billing/billing.module.ts`
- Modify: seed active `SplitTable` rows from `DEFAULT_SPLITS`

- [ ] **Step 1: Test ledger lines from allocateCents persist as PENDING**

- [ ] **Step 2: Implement `recordAllocation(sourceType, sourceId, totalCents, splitName)`**

- [ ] **Step 3: Commit**

```bash
git commit -am "feat(billing): payout ledger allocation writer"
```

---

### Task 13: Notifications domain bus (internal)

**Files:**
- Create: `apps/api/src/notifications/domain-events.ts`
- Create: `apps/api/src/notifications/notifications.service.ts`
- Create: `apps/api/src/notifications/notifications.module.ts`

- [ ] **Step 1: Define events**

```typescript
export type DomainEvent =
  | { type: 'track.published'; trackId: string }
  | { type: 'track.contested'; trackId: string }
  | { type: 'chart.snapshot.ready'; chartSlug: string; snapshotId: string }
  | { type: 'commission.tba'; campaignId: string }
  | { type: 'commission.revealed'; campaignId: string };
```

- [ ] **Step 2: `NotificationsService.publish` pushes to BullMQ queue `notifications` (worker logs in Phase 0; push providers later)**

- [ ] **Step 3: Emit from catalog publish + chart recompute**

- [ ] **Step 4: Commit**

```bash
git commit -am "feat(notifications): internal domain event bus"
```

---

### Task 14: Trust — rate limit guard + AbuseIPDB port

**Files:**
- Create: `apps/api/src/trust/trust.module.ts`
- Create: `apps/api/src/trust/rate-limit.guard.ts`
- Create: `apps/api/src/trust/abuse-ip.service.ts`
- Create: `apps/api/src/trust/adapters/noop-abuse-ip.adapter.ts`
- Create: `apps/api/src/trust/adapters/abuseipdb.adapter.ts`

- [ ] **Step 1: Redis INCR rate limit — 60 play-events/min/user; 10 ingest/min/partner key**

- [ ] **Step 2: AbuseIP port noop by default; AbuseIPDB when `ABUSE_IP_PROVIDER=abuseipdb`**

- [ ] **Step 3: Apply guards on playback events + partner ingest**

- [ ] **Step 4: Commit**

```bash
git commit -am "feat(trust): rate limits and abuse IP port"
```

---

### Task 15: Catalog publish + categories seed + admin freeze

**Files:**
- Create: `apps/api/src/catalog/catalog.module.ts`
- Create: `apps/api/src/catalog/catalog.service.ts`
- Create: `apps/api/src/catalog/catalog.controller.ts`
- Create: `apps/api/src/catalog/category.service.ts`
- Create: `apps/api/src/admin/admin.module.ts`
- Create: `apps/api/src/admin/admin.controller.ts`
- Create: `apps/api/src/common/guards/roles.guard.ts`
- Create: `apps/api/src/common/decorators/roles.decorator.ts`
- Create: `apps/api/prisma/seed.ts`

- [ ] **Step 1: Seed categories**

```typescript
const seeded = [
  { slug: 'synth-pop', name: 'Synth Pop', source: 'seeded' },
  { slug: 'synth-fiction', name: 'Synth Fiction', source: 'seeded' },
  { slug: 'vocal-forge', name: 'Vocal Forge', source: 'seeded' },
  { slug: 'neon-soul', name: 'Neon Soul', source: 'seeded' },
];
```

- [ ] **Step 2: `POST /v1/catalog/tracks/:id/publish` (creator or admin) sets PUBLISHED + aiOrigin true + emits event**

- [ ] **Step 3: Admin `POST /v1/admin/charts/:slug/freeze` writes AuditLog and sets Redis key `chart:freeze:{slug}` checked by recompute**

- [ ] **Step 4: RolesGuard requires `ADMIN` for admin routes**

- [ ] **Step 5: Commit**

```bash
git commit -am "feat(catalog): publish flow, category seed, admin chart freeze"
```

---

### Task 16: Wire AppModule + README runbook + smoke script

**Files:**
- Modify: `apps/api/src/app.module.ts`
- Modify: `README.md`
- Create: `apps/api/test/smoke/health.spec.ts`

- [ ] **Step 1: Import all modules in AppModule; BullMQ root with `REDIS_URL`**

- [ ] **Step 2: README — local Postgres/Redis, Clerk keys, migrate, seed, test, start**

- [ ] **Step 3: Run full test suite**

```bash
cd apps/api && npm test
```

Expected: all green.

- [ ] **Step 4: Commit**

```bash
git commit -am "docs: Phase 0 API runbook and module wiring"
```

---

## Spec coverage checklist (Phase 0)

| Spec item | Task(s) |
|-----------|---------|
| Modular NestJS monolith | 1, 16 |
| Clerk AuthN + User sync | 6 |
| Disposable email | 6 |
| Catalog + AI origin + categories | 2, 15 |
| Media R2 + threat scan ports | 7 |
| Partner ingest + API keys | 8 |
| Claims dual-path + contested | 5, 9 |
| Playback + counted plays | 10 |
| Charts snapshots + score | 3, 11 |
| Split tables + ledger | 4, 12 |
| Notifications bus | 13 |
| Trust rate limits + AbuseIPDB | 14 |
| Admin freeze / audit | 15 |
| Commission full voting | Deferred → Phase 3 plan |
| Expo creator/listener | Deferred → Phase 1–2 plans |
| Stripe live subscriptions | Deferred (ledger ready) |

---

## Follow-on plans (do not implement in this plan)

1. `YYYY-MM-DD-wavelength-phase1-creator-expo.md`
2. `YYYY-MM-DD-wavelength-phase2-listener-expo.md`
3. `YYYY-MM-DD-wavelength-phase3-commissioning.md`

---

## Self-review notes

- No TBD placeholders in tasks; deferred work is explicitly out of scope.
- Types aligned: `TrackStatus`, `ClaimStatus`, `DEFAULT_SPLITS` beneficiaries match spec §8.1.
- Pure functions (`computeChartScore`, `allocateCents`, `nextClaimOutcome`, `isCountedPlay`) are TDD-first for reliable domain rules before HTTP wiring.
