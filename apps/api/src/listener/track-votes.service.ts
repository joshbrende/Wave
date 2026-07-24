import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, TrackStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

const DISCOVERABLE_TRACK_STATUSES = [
  TrackStatus.PUBLISHED,
  TrackStatus.COMMISSION_ELIGIBLE,
  TrackStatus.COMMISSIONED,
  TrackStatus.COMMISSION_RELEASED,
];

export type TrackVoteStatus = {
  voteCount: number;
  hasVoted: boolean;
};

@Injectable()
export class TrackVotesService {
  constructor(private readonly prisma: PrismaService) {}

  async cast(trackId: string, userId: string): Promise<TrackVoteStatus> {
    await this.requireDiscoverableTrack(trackId);

    try {
      await this.prisma.trackVote.create({
        data: { trackId, userId },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('You have already voted for this track');
      }

      throw error;
    }

    const voteCount = await this.prisma.trackVote.count({ where: { trackId } });

    return { voteCount, hasVoted: true };
  }

  async getStatus(trackId: string, userId: string | undefined): Promise<TrackVoteStatus> {
    await this.requireDiscoverableTrack(trackId);

    const voteCount = await this.prisma.trackVote.count({ where: { trackId } });

    if (!userId) {
      return { voteCount, hasVoted: false };
    }

    const existingVotes = await this.prisma.trackVote.count({
      where: { trackId, userId },
    });

    return { voteCount, hasVoted: existingVotes > 0 };
  }

  private async requireDiscoverableTrack(trackId: string) {
    const track = await this.prisma.track.findFirst({
      where: { id: trackId, status: { in: DISCOVERABLE_TRACK_STATUSES } },
      select: { id: true },
    });

    if (!track) {
      throw new NotFoundException('Track not found');
    }

    return track;
  }
}
