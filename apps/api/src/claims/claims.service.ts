import { Injectable, NotFoundException } from '@nestjs/common';
import { ClaimStatus, TrackStatus } from '@prisma/client';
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
  constructor(private readonly prisma: PrismaService) {}

  async submitClaim(
    userId: string,
    trackId: string,
  ): Promise<SubmitClaimResult> {
    const track = await this.prisma.track.findUnique({
      where: { id: trackId },
    });

    if (!track) {
      throw new NotFoundException('Track not found');
    }

    const existingVerified = await this.prisma.claim.findFirst({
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
      await this.prisma.track.update({
        where: { id: trackId },
        data: { status: TrackStatus.CONTESTED },
      });

      return { status: 'contested' };
    }

    if (outcome === 'attribute_to_partner_creator') {
      return { status: 'partner_attributed' };
    }

    const profile = await this.prisma.creatorProfile.upsert({
      where: { userId },
      create: { userId },
      update: {},
    });
    const claim = await this.prisma.claim.create({
      data: {
        trackId,
        userId,
        status: ClaimStatus.VERIFIED,
        resolvedAt: new Date(),
      },
    });

    await this.prisma.track.update({
      where: { id: trackId },
      data: {
        status: TrackStatus.ATTRIBUTED,
        creatorId: profile.id,
      },
    });

    return {
      status: 'verified',
      trackId,
      claimId: claim.id,
    };
  }
}
