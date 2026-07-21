import { Injectable, NotFoundException } from '@nestjs/common';
import { TrackStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

const DISCOVERABLE_TRACK_STATUSES = [
  TrackStatus.PUBLISHED,
  TrackStatus.COMMISSION_ELIGIBLE,
  TrackStatus.COMMISSIONED,
  TrackStatus.COMMISSION_RELEASED,
];

export type CreateShareInput = {
  trackId: string;
  channel: 'copy' | 'system';
};

@Injectable()
export class SharesService {
  constructor(private readonly prisma: PrismaService) {}

  async createShare(input: CreateShareInput, userId?: string) {
    const track = await this.prisma.track.findFirst({
      where: {
        id: input.trackId,
        status: { in: DISCOVERABLE_TRACK_STATUSES },
      },
      select: { id: true },
    });

    if (!track) {
      throw new NotFoundException('Track not found');
    }

    return this.prisma.trackShare.create({
      data: {
        trackId: input.trackId,
        userId: userId ?? null,
        channel: input.channel,
      },
    });
  }
}
