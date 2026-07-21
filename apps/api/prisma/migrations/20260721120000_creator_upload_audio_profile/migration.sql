-- CreateEnum
CREATE TYPE "MixReadiness" AS ENUM ('pending', 'ready', 'needs_attention', 'failed');

-- CreateEnum
CREATE TYPE "UniquenessStatus" AS ENUM ('pending', 'clear', 'possible_match', 'skipped');

-- CreateTable
CREATE TABLE "TrackAudioProfile" (
    "id" TEXT NOT NULL,
    "trackId" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "analyzerId" TEXT NOT NULL,
    "format" TEXT,
    "durationMs" INTEGER,
    "sampleRate" INTEGER,
    "channels" INTEGER,
    "bitrate" INTEGER,
    "integratedLoudnessLufs" DOUBLE PRECISION,
    "truePeakDbtp" DOUBLE PRECISION,
    "clippingRatio" DOUBLE PRECISION,
    "dynamicRangeDb" DOUBLE PRECISION,
    "silenceHeadMs" INTEGER,
    "silenceTailMs" INTEGER,
    "bpmEstimated" DOUBLE PRECISION,
    "keyEstimated" TEXT,
    "bpmOverride" DOUBLE PRECISION,
    "keyOverride" TEXT,
    "energyCurveJson" JSONB,
    "sectionsJson" JSONB,
    "contentHash" TEXT,
    "fingerprint" TEXT,
    "uniquenessStatus" "UniquenessStatus" NOT NULL DEFAULT 'pending',
    "possibleMatchTrackId" TEXT,
    "mixReadiness" "MixReadiness" NOT NULL DEFAULT 'pending',
    "mixNotesJson" JSONB,
    "errorMessage" TEXT,
    "analyzedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TrackAudioProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AudioAnalysisJob" (
    "id" TEXT NOT NULL,
    "trackId" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AudioAnalysisJob_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TrackShare" (
    "id" TEXT NOT NULL,
    "trackId" TEXT NOT NULL,
    "userId" TEXT,
    "channel" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TrackShare_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "TrackAudioProfile_trackId_key" ON "TrackAudioProfile"("trackId");

-- CreateIndex
CREATE INDEX "TrackAudioProfile_contentHash_idx" ON "TrackAudioProfile"("contentHash");

-- CreateIndex
CREATE INDEX "TrackAudioProfile_uniquenessStatus_idx" ON "TrackAudioProfile"("uniquenessStatus");

-- CreateIndex
CREATE INDEX "AudioAnalysisJob_status_createdAt_idx" ON "AudioAnalysisJob"("status", "createdAt");

-- CreateIndex
CREATE INDEX "AudioAnalysisJob_trackId_idx" ON "AudioAnalysisJob"("trackId");

-- CreateIndex
CREATE INDEX "TrackShare_trackId_createdAt_idx" ON "TrackShare"("trackId", "createdAt");

-- CreateIndex
CREATE INDEX "TrackShare_userId_createdAt_idx" ON "TrackShare"("userId", "createdAt");

-- AddForeignKey
ALTER TABLE "TrackAudioProfile" ADD CONSTRAINT "TrackAudioProfile_trackId_fkey" FOREIGN KEY ("trackId") REFERENCES "Track"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AudioAnalysisJob" ADD CONSTRAINT "AudioAnalysisJob_trackId_fkey" FOREIGN KEY ("trackId") REFERENCES "Track"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrackShare" ADD CONSTRAINT "TrackShare_trackId_fkey" FOREIGN KEY ("trackId") REFERENCES "Track"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrackShare" ADD CONSTRAINT "TrackShare_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Seed wave-draft platform (hidden from creator pickers in service layer)
INSERT INTO "GenerationPlatform" ("id", "slug", "name", "defaultOutputClass", "sortOrder", "active", "createdAt")
VALUES (gen_random_uuid()::text, 'wave-draft', 'Draft', 'OPEN_SOURCE', 999, true, CURRENT_TIMESTAMP)
ON CONFLICT ("slug") DO NOTHING;
