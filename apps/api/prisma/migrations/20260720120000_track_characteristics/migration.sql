-- CreateEnum
CREATE TYPE "OutputClass" AS ENUM ('FULL_SONG', 'INSTRUMENTAL', 'DAW_ASSISTED', 'OPEN_SOURCE');

-- CreateTable
CREATE TABLE "GenerationPlatform" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "defaultOutputClass" "OutputClass" NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GenerationPlatform_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "GenerationPlatform_slug_key" ON "GenerationPlatform"("slug");

-- Insert curated v1 platforms (including wave-seed for local demo catalog)
INSERT INTO "GenerationPlatform" ("id", "slug", "name", "defaultOutputClass", "sortOrder", "active", "createdAt") VALUES
  (gen_random_uuid()::text, 'suno', 'Suno', 'FULL_SONG', 1, true, CURRENT_TIMESTAMP),
  (gen_random_uuid()::text, 'udio', 'Udio', 'FULL_SONG', 2, true, CURRENT_TIMESTAMP),
  (gen_random_uuid()::text, 'gemini-lyria', 'Gemini Lyria', 'FULL_SONG', 3, true, CURRENT_TIMESTAMP),
  (gen_random_uuid()::text, 'eleven-music', 'Eleven Music', 'FULL_SONG', 4, true, CURRENT_TIMESTAMP),
  (gen_random_uuid()::text, 'stable-audio', 'Stable Audio', 'INSTRUMENTAL', 10, true, CURRENT_TIMESTAMP),
  (gen_random_uuid()::text, 'soundraw', 'Soundraw', 'INSTRUMENTAL', 11, true, CURRENT_TIMESTAMP),
  (gen_random_uuid()::text, 'beatoven', 'Beatoven', 'INSTRUMENTAL', 12, true, CURRENT_TIMESTAMP),
  (gen_random_uuid()::text, 'aiva', 'AIVA', 'INSTRUMENTAL', 13, true, CURRENT_TIMESTAMP),
  (gen_random_uuid()::text, 'boomy', 'Boomy', 'INSTRUMENTAL', 14, true, CURRENT_TIMESTAMP),
  (gen_random_uuid()::text, 'landr-composer', 'LANDR Composer', 'DAW_ASSISTED', 20, true, CURRENT_TIMESTAMP),
  (gen_random_uuid()::text, 'roland-melody-flip', 'Roland Melody Flip', 'DAW_ASSISTED', 21, true, CURRENT_TIMESTAMP),
  (gen_random_uuid()::text, 'kg-studio', 'K.G.Studio', 'DAW_ASSISTED', 22, true, CURRENT_TIMESTAMP),
  (gen_random_uuid()::text, 'ai-music-workspace', 'AI Music Workspace', 'DAW_ASSISTED', 23, true, CURRENT_TIMESTAMP),
  (gen_random_uuid()::text, 'the-muse', 'The Muse', 'OPEN_SOURCE', 30, true, CURRENT_TIMESTAMP),
  (gen_random_uuid()::text, 'mcp-music-studio', 'MCP Music Studio', 'OPEN_SOURCE', 31, true, CURRENT_TIMESTAMP),
  (gen_random_uuid()::text, 'wave-seed', 'Wave Seed', 'OPEN_SOURCE', 32, true, CURRENT_TIMESTAMP);

-- AlterTable (nullable columns first)
ALTER TABLE "Track" ADD COLUMN "outputClass" "OutputClass",
ADD COLUMN "generationPlatformId" TEXT;

ALTER TABLE "Partner" ADD COLUMN "defaultPlatformId" TEXT;

-- Set demo partner default platform
UPDATE "Partner"
SET "defaultPlatformId" = (SELECT id FROM "GenerationPlatform" WHERE slug = 'wave-seed')
WHERE slug = 'wavelength-demo';

-- Backfill existing tracks before NOT NULL
UPDATE "Track"
SET
  "outputClass" = 'FULL_SONG',
  "generationPlatformId" = COALESCE(
    (SELECT p."defaultPlatformId" FROM "Partner" p WHERE p.id = "Track"."partnerId"),
    (SELECT id FROM "GenerationPlatform" WHERE slug = 'wave-seed')
  );

-- AlterTable (enforce NOT NULL on Track)
ALTER TABLE "Track" ALTER COLUMN "outputClass" SET NOT NULL,
ALTER COLUMN "generationPlatformId" SET NOT NULL;

-- CreateIndex
CREATE INDEX "Track_outputClass_idx" ON "Track"("outputClass");
CREATE INDEX "Track_generationPlatformId_idx" ON "Track"("generationPlatformId");

-- AddForeignKey
ALTER TABLE "Partner" ADD CONSTRAINT "Partner_defaultPlatformId_fkey" FOREIGN KEY ("defaultPlatformId") REFERENCES "GenerationPlatform"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Track" ADD CONSTRAINT "Track_generationPlatformId_fkey" FOREIGN KEY ("generationPlatformId") REFERENCES "GenerationPlatform"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
