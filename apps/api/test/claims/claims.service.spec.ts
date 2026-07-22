import { describe, it, expect, vi } from 'vitest';
import { ClaimsService, nextClaimOutcome } from '../../src/claims/claims.service';

describe('nextClaimOutcome', () => {
  it('partner preattribution beats unverified claim → attribute_to_partner_creator', () => {
    const outcome = nextClaimOutcome({
      hasPartnerAttribution: true,
      existingVerifiedClaim: false,
    });
    expect(outcome).toBe('attribute_to_partner_creator');
  });

  it('first verified claim when no partner → verify_claim', () => {
    const outcome = nextClaimOutcome({
      hasPartnerAttribution: false,
      existingVerifiedClaim: false,
    });
    expect(outcome).toBe('verify_claim');
  });

  it('second verified claim → contested', () => {
    const outcome = nextClaimOutcome({
      hasPartnerAttribution: false,
      existingVerifiedClaim: true,
    });
    expect(outcome).toBe('contested');
  });
});

describe('ClaimsService.submitClaim', () => {
  it('first claim verifies and attributes the track', async () => {
    const { claims, prisma, tracks, audioAnalysisRunner } = createClaimsPrismaMock();
    const service = new ClaimsService(prisma as never, audioAnalysisRunner as never);

    const result = await service.submitClaim('user-1', 'track-1');

    expect(result).toEqual({
      status: 'verified',
      trackId: 'track-1',
      claimId: 'claim-1',
    });
    expect(claims).toEqual([
      {
        id: 'claim-1',
        trackId: 'track-1',
        userId: 'user-1',
        status: 'VERIFIED',
      },
    ]);
    expect(tracks[0]).toMatchObject({
      id: 'track-1',
      status: 'ATTRIBUTED',
      creatorId: 'creator-1',
    });
  });

  it('second claim contests the track', async () => {
    const { prisma, tracks, audioAnalysisRunner } = createClaimsPrismaMock();
    const service = new ClaimsService(prisma as never, audioAnalysisRunner as never);

    await service.submitClaim('user-1', 'track-1');
    const result = await service.submitClaim('user-2', 'track-1');

    expect(result).toEqual({ status: 'contested' });
    expect(tracks[0]).toMatchObject({
      id: 'track-1',
      status: 'CONTESTED',
      creatorId: 'creator-1',
    });
    expect(prisma.claim.create).toHaveBeenCalledOnce();
  });

  it('same user claims twice returns verified without contesting', async () => {
    const { prisma, tracks, audioAnalysisRunner } = createClaimsPrismaMock();
    const service = new ClaimsService(prisma as never, audioAnalysisRunner as never);

    const first = await service.submitClaim('user-1', 'track-1');
    const second = await service.submitClaim('user-1', 'track-1');

    expect(first).toEqual({
      status: 'verified',
      trackId: 'track-1',
      claimId: 'claim-1',
    });
    expect(second).toEqual({
      status: 'verified',
      trackId: 'track-1',
      claimId: 'claim-1',
    });
    expect(tracks[0]).toMatchObject({
      id: 'track-1',
      status: 'ATTRIBUTED',
      creatorId: 'creator-1',
    });
    expect(prisma.claim.create).toHaveBeenCalledOnce();
  });

  it('re-checks verified claims inside the transaction before creating', async () => {
    const { prisma, claims, audioAnalysisRunner } = createClaimsPrismaMock();
    const service = new ClaimsService(prisma as never, audioAnalysisRunner as never);

    prisma.$transaction.mockImplementationOnce(async (callback) => {
      claims.push({
        id: 'claim-existing',
        trackId: 'track-1',
        userId: 'user-2',
        status: 'VERIFIED',
      });

      return callback(prisma);
    });

    const result = await service.submitClaim('user-1', 'track-1');

    expect(result).toEqual({ status: 'contested' });
    expect(prisma.claim.create).not.toHaveBeenCalled();
    expect(prisma.$transaction).toHaveBeenCalledOnce();
  });

  it('enqueues audio analysis when the track has objectKey', async () => {
    const { prisma, audioAnalysisRunner } = createClaimsPrismaMock({
      objectKey: 'partners/partner-1/track-1/audio',
    });
    const service = new ClaimsService(prisma as never, audioAnalysisRunner as never);

    await service.submitClaim('user-1', 'track-1');

    expect(audioAnalysisRunner.enqueueForTrack).toHaveBeenCalledWith('track-1');
  });

  it('skips audio analysis enqueue when objectKey is missing', async () => {
    const { prisma, audioAnalysisRunner } = createClaimsPrismaMock({ objectKey: null });
    const service = new ClaimsService(prisma as never, audioAnalysisRunner as never);

    await service.submitClaim('user-1', 'track-1');

    expect(audioAnalysisRunner.enqueueForTrack).not.toHaveBeenCalled();
  });
});

function createClaimsPrismaMock(options?: { objectKey?: string | null }) {
  const tracks = [
    {
      id: 'track-1',
      title: 'Neon Pulse',
      status: 'UNCLAIMED',
      creatorId: null as string | null,
      objectKey: options && 'objectKey' in options ? options.objectKey : null,
    },
  ];
  const creatorProfiles: Array<{ id: string; userId: string }> = [];
  const claims: Array<{
    id: string;
    trackId: string;
    userId: string;
    status: 'VERIFIED';
  }> = [];

  const prisma = {
    $transaction: vi.fn(async (callback) => callback(prisma)),
    track: {
      findUnique: vi.fn(async ({ where }) => {
        return tracks.find((track) => track.id === where.id) ?? null;
      }),
      update: vi.fn(async ({ where, data }) => {
        const track = tracks.find((candidate) => candidate.id === where.id);
        if (!track) {
          return null;
        }

        Object.assign(track, data);
        return track;
      }),
    },
    claim: {
      findFirst: vi.fn(async ({ where }) => {
        return (
          claims.find(
            (claim) =>
              claim.trackId === where.trackId && claim.status === where.status,
          ) ?? null
        );
      }),
      create: vi.fn(async ({ data }) => {
        const claim = {
          id: `claim-${claims.length + 1}`,
          trackId: data.trackId,
          userId: data.userId,
          status: data.status,
        };

        claims.push(claim);
        return claim;
      }),
    },
    creatorProfile: {
      upsert: vi.fn(async ({ where, create }) => {
        const existing = creatorProfiles.find(
          (profile) => profile.userId === where.userId,
        );
        if (existing) {
          return existing;
        }

        const profile = {
          id: `creator-${creatorProfiles.length + 1}`,
          userId: create.userId,
        };
        creatorProfiles.push(profile);
        return profile;
      }),
    },
  };

  const audioAnalysisRunner = {
    enqueueForTrack: vi.fn(async () => undefined),
  };

  return { claims, creatorProfiles, prisma, tracks, audioAnalysisRunner };
}
