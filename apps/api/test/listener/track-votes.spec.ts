import { ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import { TrackVotesService } from '../../src/listener/track-votes.service';

function uniqueViolation() {
  return new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
    code: 'P2002',
    clientVersion: 'test',
  });
}

describe('TrackVotesService', () => {
  it('casts a vote and increments the count for a discoverable track', async () => {
    const prisma = {
      track: { findFirst: vi.fn().mockResolvedValue({ id: 'track-1' }) },
      trackVote: {
        create: vi.fn().mockResolvedValue({ id: 'vote-1' }),
        count: vi.fn().mockResolvedValue(1),
      },
    };
    const service = new TrackVotesService(prisma as never);

    await expect(service.cast('track-1', 'user-1')).resolves.toEqual({
      voteCount: 1,
      hasVoted: true,
    });
    expect(prisma.trackVote.create).toHaveBeenCalledWith({
      data: { trackId: 'track-1', userId: 'user-1' },
    });
  });

  it('rejects a second vote from the same user with Conflict', async () => {
    const prisma = {
      track: { findFirst: vi.fn().mockResolvedValue({ id: 'track-1' }) },
      trackVote: {
        create: vi.fn().mockRejectedValue(uniqueViolation()),
        count: vi.fn(),
      },
    };
    const service = new TrackVotesService(prisma as never);

    await expect(service.cast('track-1', 'user-1')).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('rejects casting a vote for a track that is not discoverable', async () => {
    const prisma = {
      track: { findFirst: vi.fn().mockResolvedValue(null) },
      trackVote: { create: vi.fn(), count: vi.fn() },
    };
    const service = new TrackVotesService(prisma as never);

    await expect(
      service.cast('track-hidden', 'user-1'),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.trackVote.create).not.toHaveBeenCalled();
  });

  it('returns vote counts and whether the user has voted', async () => {
    const prisma = {
      track: { findFirst: vi.fn().mockResolvedValue({ id: 'track-1' }) },
      trackVote: {
        count: vi
          .fn()
          .mockResolvedValueOnce(3)
          .mockResolvedValueOnce(1),
      },
    };
    const service = new TrackVotesService(prisma as never);

    await expect(service.getStatus('track-1', 'user-1')).resolves.toEqual({
      voteCount: 3,
      hasVoted: true,
    });
  });

  it('returns hasVoted false for an anonymous listener', async () => {
    const prisma = {
      track: { findFirst: vi.fn().mockResolvedValue({ id: 'track-1' }) },
      trackVote: {
        count: vi.fn().mockResolvedValueOnce(2),
      },
    };
    const service = new TrackVotesService(prisma as never);

    await expect(service.getStatus('track-1', undefined)).resolves.toEqual({
      voteCount: 2,
      hasVoted: false,
    });
  });

  it('rejects status lookups for a track that is not discoverable', async () => {
    const prisma = {
      track: { findFirst: vi.fn().mockResolvedValue(null) },
      trackVote: { count: vi.fn() },
    };
    const service = new TrackVotesService(prisma as never);

    await expect(
      service.getStatus('track-hidden', 'user-1'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
