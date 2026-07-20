-- AlterTable
ALTER TABLE "Boost" ADD COLUMN IF NOT EXISTS "stripeCheckoutSessionId" TEXT;
ALTER TABLE "Boost" ADD COLUMN IF NOT EXISTS "stripeRefundId" TEXT;

-- AlterColumn default for status (PostgreSQL)
ALTER TABLE "Boost" ALTER COLUMN "status" SET DEFAULT 'pending_payment';

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "Boost_stripeCheckoutSessionId_key" ON "Boost"("stripeCheckoutSessionId");
