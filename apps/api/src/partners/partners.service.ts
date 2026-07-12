import { Injectable } from '@nestjs/common';
import { TrackStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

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
  constructor(private readonly prisma: PrismaService) {}

  async ingest(
    partnerId: string,
    input: PartnerIngestInput,
  ): Promise<PartnerIngestResult> {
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

    const existingTrack = await this.prisma.track.findFirst({
      where: {
        partnerId,
        partnerExternalId: input.externalId,
      },
    });

    if (existingTrack) {
      return {
        trackId: existingTrack.id,
        status: existingTrack.status,
      };
    }

    const track = await this.prisma.track.create({
      data: {
        partnerId,
        partnerExternalId: input.externalId,
        title: input.title,
        durationMs: input.durationMs,
        objectKey: input.objectKey,
        status: TrackStatus.UNCLAIMED,
      },
    });

    return {
      trackId: track.id,
      status: track.status,
    };
  }
}
