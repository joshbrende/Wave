import { Injectable, NotFoundException } from '@nestjs/common';
import { ClaimStatus, Prisma, TrackStatus } from '@prisma/client';
import { AudioAnalysisRunner } from '../media/audio-analysis.runner';
import { PrismaService } from '../prisma/prisma.service';

export type ClaimOutcome = 'attribute_to_partner_creator' | 'verify_claim' | 'contested';

export type SubmitClaimResult =
  | { status: 'contested' }
  | { status: 'partner_attributed' }
  | { status: 'verified'; trackId: string; claimId: string };

export function nextClaimOutcome(input: {
  hasPartnerAttribution: boolean;
  existingVerifiedClaim: boolean;
}): ClaimOutcome {
  if (input.existingVerifiedClaim) return 'contested';
  if (input.hasPartnerAttribution) return 'attribute_to_partner_creator';
  return 'verify_claim';
}

@Injectable()
export class ClaimsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audioAnalysisRunner: AudioAnalysisRunner,
  ) {}

  async submitClaim(
    userId: string,
    trackId: string,
  ): Promise<SubmitClaimResult> {
    const track = await this.prisma.track.findUnique({
      where: { id: trackId },
      select: { id: true, creatorId: true, objectKey: true },
    });

    if (!track) {
      throw new NotFoundException('Track not found');
    }

    return this.prisma.$transaction(async (tx) => {
      const existingVerified = await tx.claim.findFirst({
        where: {
          trackId,
          status: ClaimStatus.VERIFIED,
        },
      });

      if (existingVerified?.userId === userId) {
        return {
          status: 'verified',
          trackId,
          claimId: existingVerified.id,
        };
      }

      const outcome = nextClaimOutcome({
        hasPartnerAttribution: Boolean(track.creatorId),
        existingVerifiedClaim: Boolean(existingVerified),
      });

      if (outcome === 'contested') {
        await tx.track.update({
          where: { id: trackId },
          data: { status: TrackStatus.CONTESTED },
        });

        return { status: 'contested' };
      }

      if (outcome === 'attribute_to_partner_creator') {
        return { status: 'partner_attributed' };
      }

      const profile = await tx.creatorProfile.upsert({
        where: { userId },
        create: { userId },
        update: {},
      });

      try {
        const claim = await tx.claim.create({
          data: {
            trackId,
            userId,
            status: ClaimStatus.VERIFIED,
            resolvedAt: new Date(),
          },
        });

        await tx.track.update({
          where: { id: trackId },
          data: {
            status: TrackStatus.ATTRIBUTED,
            creatorId: profile.id,
          },
        });

        if (track.objectKey) {
          await this.audioAnalysisRunner.enqueueForTrack(trackId);
        }

        return {
          status: 'verified',
          trackId,
          claimId: claim.id,
        };
      } catch (error) {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === 'P2002'
        ) {
          return this.resolveVerifiedClaimRace(tx, userId, trackId);
        }

        throw error;
      }
    });
  }

  private async resolveVerifiedClaimRace(
    tx: Pick<PrismaService, 'claim' | 'track'>,
    userId: string,
    trackId: string,
  ): Promise<SubmitClaimResult> {
    const existingVerified = await tx.claim.findFirst({
      where: {
        trackId,
        status: ClaimStatus.VERIFIED,
      },
    });

    if (existingVerified?.userId === userId) {
      return {
        status: 'verified',
        trackId,
        claimId: existingVerified.id,
      };
    }

    if (existingVerified) {
      await tx.track.update({
        where: { id: trackId },
        data: { status: TrackStatus.CONTESTED },
      });

      return { status: 'contested' };
    }

    throw new Error('Verified claim race could not be resolved');
  }

  listContestedTracks() {
    return this.prisma.track.findMany({
      where: { status: TrackStatus.CONTESTED },
      select: {
        id: true,
        title: true,
        status: true,
        updatedAt: true,
        claims: {
          select: {
            id: true,
            status: true,
            userId: true,
            createdAt: true,
            user: {
              select: {
                id: true,
                displayName: true,
                email: true,
              },
            },
          },
          orderBy: { createdAt: 'asc' },
        },
      },
      orderBy: { updatedAt: 'desc' },
    });
  }
}
