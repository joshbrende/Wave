-- UTF-8 migration for commissioning shortlist, vote, and boost schema
SET client_encoding = 'UTF8';

-- AlterEnum
ALTER TYPE "Role" ADD VALUE 'SUBSCRIBER';

-- AlterTable
ALTER TABLE "CommissionCampaign" ADD COLUMN     "winnerShortlistId" TEXT,
ADD COLUMN     "declineOfferIndex" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "votingClosesAt" TIMESTAMP(3),
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- CreateTable
CREATE TABLE "ArtistShortlistEntry" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL,
    "preCommitted" BOOLEAN NOT NULL DEFAULT false,
    "declined" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "ArtistShortlistEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Boost" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "shortlistEntryId" TEXT NOT NULL,
    "amountCents" INTEGER NOT NULL,
    "weightAdd" DOUBLE PRECISION NOT NULL,
    "stripePaymentIntentId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'recorded',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Boost_pkey" PRIMARY KEY ("id")
);

-- AlterTable
ALTER TABLE "Vote" ADD COLUMN     "shortlistEntryId" TEXT NOT NULL;

-- CreateIndex
CREATE INDEX "CommissionCampaign_trackId_idx" ON "CommissionCampaign"("trackId");

-- CreateIndex
CREATE INDEX "CommissionCampaign_status_idx" ON "CommissionCampaign"("status");

-- AddForeignKey
ALTER TABLE "ArtistShortlistEntry" ADD CONSTRAINT "ArtistShortlistEntry_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "CommissionCampaign"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CommissionCampaign" ADD CONSTRAINT "CommissionCampaign_winnerShortlistId_fkey" FOREIGN KEY ("winnerShortlistId") REFERENCES "ArtistShortlistEntry"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Vote" ADD CONSTRAINT "Vote_shortlistEntryId_fkey" FOREIGN KEY ("shortlistEntryId") REFERENCES "ArtistShortlistEntry"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Boost" ADD CONSTRAINT "Boost_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "CommissionCampaign"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Boost" ADD CONSTRAINT "Boost_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Boost" ADD CONSTRAINT "Boost_shortlistEntryId_fkey" FOREIGN KEY ("shortlistEntryId") REFERENCES "ArtistShortlistEntry"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
