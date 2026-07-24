-- AlterTable
ALTER TABLE "ArtistShortlistEntry" ADD COLUMN "creatorProfileId" TEXT;

-- CreateIndex
CREATE INDEX "ArtistShortlistEntry_creatorProfileId_idx" ON "ArtistShortlistEntry"("creatorProfileId");

-- AddForeignKey
ALTER TABLE "ArtistShortlistEntry" ADD CONSTRAINT "ArtistShortlistEntry_creatorProfileId_fkey" FOREIGN KEY ("creatorProfileId") REFERENCES "CreatorProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;
