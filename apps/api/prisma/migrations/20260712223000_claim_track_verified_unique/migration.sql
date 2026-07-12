CREATE UNIQUE INDEX "Claim_trackId_verified_unique"
ON "Claim" ("trackId")
WHERE status = 'VERIFIED';
