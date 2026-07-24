import { BadRequestException, ForbiddenException, Injectable, Optional } from '@nestjs/common';
import { Prisma, TrackStatus } from '@prisma/client';
import { CacheService } from '../cache/cache.service';
import { PrismaService } from '../prisma/prisma.service';
import { AbuseIpService } from '../trust/abuse-ip.service';

export type PartnerIngestInput = {
  externalId: string;
  title: string;
  durationMs?: number;
  objectKey: string;
  creatorExternalId?: string;
};

export type PartnerIngestResult = {
  trackId: string;
  status: TrackStatus;
};

@Injectable()
export class PartnersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly abuseIp?: AbuseIpService,
    @Optional() private readonly cache?: CacheService,
  ) {}

  async ingest(
    partnerId: string,
    input: PartnerIngestInput,
    requestIp?: string,
  ): Promise<PartnerIngestResult> {
    await this.rejectSuspiciousIp(requestIp);

    await this.prisma.partnerIngestJob.upsert({
      where: {
        partnerId_externalId: {
          partnerId,
          externalId: input.externalId,
        },
      },
      create: {
        partnerId,
        externalId: input.externalId,
        status: 'RECEIVED',
        payloadJson: input,
      },
      update: {
        status: 'RECEIVED',
        payloadJson: input,
        errorMessage: null,
      },
    });

    const existingTrack = await this.prisma.track.findUnique({
      where: {
        partnerId_partnerExternalId: {
          partnerId,
          partnerExternalId: input.externalId,
        },
      },
    });

    if (existingTrack) {
      return {
        trackId: existingTrack.id,
        status: existingTrack.status,
      };
    }

    const creatorProfileId = await this.findMappedCreatorProfileId(
      input.creatorExternalId,
    );
    const attributed = Boolean(creatorProfileId);

    const partner = await this.prisma.partner.findUnique({
      where: { id: partnerId },
      select: {
        defaultPlatformId: true,
        defaultPlatform: { select: { id: true, defaultOutputClass: true } },
      },
    });
    if (!partner?.defaultPlatform) {
      throw new BadRequestException('Partner has no default generation platform');
    }

    try {
      const track = await this.prisma.track.create({
        data: {
          partnerId,
          partnerExternalId: input.externalId,
          title: input.title,
          durationMs: input.durationMs,
          objectKey: input.objectKey,
          generationPlatformId: partner.defaultPlatform.id,
          outputClass: partner.defaultPlatform.defaultOutputClass,
          ...(creatorProfileId ? { creatorId: creatorProfileId } : {}),
          status: attributed ? TrackStatus.ATTRIBUTED : TrackStatus.UNCLAIMED,
        },
      });

      await this.cache?.invalidateTags(['catalog', 'catalog:list']);

      return {
        trackId: track.id,
        status: track.status,
      };
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const racedTrack = await this.prisma.track.findUnique({
          where: {
            partnerId_partnerExternalId: {
              partnerId,
              partnerExternalId: input.externalId,
            },
          },
        });

        if (racedTrack) {
          await this.cache?.invalidateTags(['catalog', 'catalog:list']);
          return {
            trackId: racedTrack.id,
            status: racedTrack.status,
          };
        }
      }

      throw error;
    }
  }

  listPartnersSummary() {
    return this.prisma.partner
      .findMany({
        select: {
          id: true,
          name: true,
          slug: true,
          _count: {
            select: { ingestJobs: true },
          },
        },
        orderBy: { name: 'asc' },
      })
      .then((partners) =>
        partners.map((partner) => ({
          id: partner.id,
          name: partner.name,
          slug: partner.slug,
          ingestJobCount: partner._count.ingestJobs,
        })),
      );
  }

  private async findMappedCreatorProfileId(
    creatorExternalId?: string,
  ): Promise<string | undefined> {
    if (!creatorExternalId) {
      return undefined;
    }

    const user = await this.prisma.user.findFirst({
      where: {
        OR: [{ clerkUserId: creatorExternalId }, { email: creatorExternalId }],
      },
      include: {
        creatorProfile: true,
      },
    });

    return user?.creatorProfile?.id;
  }

  private async rejectSuspiciousIp(requestIp?: string) {
    if (!requestIp || !this.abuseIp) {
      return;
    }

    if (await this.abuseIp.isSuspicious(requestIp)) {
      throw new ForbiddenException('Suspicious request IP');
    }
  }
}
