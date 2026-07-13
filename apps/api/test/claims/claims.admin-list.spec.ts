import { describe, expect, it, vi } from 'vitest';
import { ClaimsService } from '../../src/claims/claims.service';

describe('ClaimsService.listContestedTracks', () => {
  it('returns contested tracks ordered by most recently updated', async () => {
    const contested = [
      {
        id: 'track-1',
        title: 'Contested Track',
        status: 'CONTESTED',
        updatedAt: new Date('2026-07-13T00:00:00.000Z'),
        claims: [],
      },
    ];
    const prisma = {
      track: {
        findMany: vi.fn().mockResolvedValue(contested),
      },
    };
    const service = new ClaimsService(prisma as never);

    await expect(service.listContestedTracks()).resolves.toEqual(contested);
    expect(prisma.track.findMany).toHaveBeenCalledWith({
      where: { status: 'CONTESTED' },
      select: expect.objectContaining({
        id: true,
        title: true,
        status: true,
        updatedAt: true,
        claims: expect.any(Object),
      }),
      orderBy: { updatedAt: 'desc' },
    });
  });
});
