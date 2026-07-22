-- AlterTable
ALTER TABLE "Category" ADD COLUMN IF NOT EXISTS "groupSlug" TEXT;
ALTER TABLE "Category" ADD COLUMN IF NOT EXISTS "groupName" TEXT;
ALTER TABLE "Category" ADD COLUMN IF NOT EXISTS "groupSort" INTEGER;
ALTER TABLE "Category" ADD COLUMN IF NOT EXISTS "sortOrder" INTEGER;

-- Backfill legacy rows before NOT NULL
UPDATE "Category"
SET
  "groupSlug" = COALESCE("groupSlug", 'electronic'),
  "groupName" = COALESCE("groupName", 'Electronic'),
  "groupSort" = COALESCE("groupSort", 99),
  "sortOrder" = COALESCE("sortOrder", 0);

ALTER TABLE "Category" ALTER COLUMN "groupSlug" SET NOT NULL;
ALTER TABLE "Category" ALTER COLUMN "groupSlug" SET DEFAULT 'electronic';
ALTER TABLE "Category" ALTER COLUMN "groupName" SET NOT NULL;
ALTER TABLE "Category" ALTER COLUMN "groupName" SET DEFAULT 'Electronic';
ALTER TABLE "Category" ALTER COLUMN "groupSort" SET NOT NULL;
ALTER TABLE "Category" ALTER COLUMN "groupSort" SET DEFAULT 99;
ALTER TABLE "Category" ALTER COLUMN "sortOrder" SET NOT NULL;
ALTER TABLE "Category" ALTER COLUMN "sortOrder" SET DEFAULT 0;

CREATE INDEX IF NOT EXISTS "Category_groupSlug_sortOrder_idx" ON "Category"("groupSlug", "sortOrder");
