-- DropIndex
DROP INDEX "Track_partnerId_partnerExternalId_idx";

-- CreateIndex
CREATE UNIQUE INDEX "Track_partnerId_partnerExternalId_key" ON "Track"("partnerId", "partnerExternalId");
