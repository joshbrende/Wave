import { ExecutionContext, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { describe, expect, it, vi } from 'vitest';
import { SharesController } from '../../src/listener/shares.controller';
import { SharesService } from '../../src/listener/shares.service';
import { RateLimitGuard } from '../../src/trust/rate-limit.guard';
import { RateLimitService } from '../../src/trust/rate-limit.service';

function sharesHttpContext(): ExecutionContext {
  const ip = `203.0.113.${process.pid}`;
  return {
    getHandler: () => SharesController.prototype.create,
    getClass: () => SharesController,
    switchToHttp: () => ({
      getRequest: () => ({
        ip,
        socket: { remoteAddress: ip },
        method: 'POST',
        path: '/listener/shares',
      }),
      getResponse: () => ({
        setHeader() {},
      }),
    }),
  } as unknown as ExecutionContext;
}

describe('SharesService', () => {
  it('allows 30 share requests per hour before rejecting the next request', async () => {
    const config = { get: () => undefined } as ConfigService;
    const service = new RateLimitService(config);
    service.resetLocalCounters();
    const guard = new RateLimitGuard(new Reflector(), service);
    const context = sharesHttpContext();

    for (let count = 0; count < 30; count += 1) {
      await expect(guard.canActivate(context)).resolves.toBe(true);
    }

    await expect(guard.canActivate(context)).rejects.toThrow('Rate limit exceeded');
  });

  it('persists an anonymous copy share for a discoverable track', async () => {
    const prisma = {
      track: { findFirst: vi.fn().mockResolvedValue({ id: 'track-1' }) },
      trackShare: {
        create: vi.fn().mockResolvedValue({
          id: 'share-1',
          trackId: 'track-1',
          userId: null,
          channel: 'copy',
          createdAt: new Date('2026-07-21T10:00:00.000Z'),
        }),
      },
    };
    const service = new SharesService(prisma as never);

    await expect(service.createShare({ trackId: 'track-1', channel: 'copy' })).resolves.toEqual({
      id: 'share-1',
      trackId: 'track-1',
      userId: null,
      channel: 'copy',
      createdAt: new Date('2026-07-21T10:00:00.000Z'),
    });
    expect(prisma.trackShare.create).toHaveBeenCalledWith({
      data: { trackId: 'track-1', userId: null, channel: 'copy' },
    });
  });

  it('associates a system share with the authenticated listener', async () => {
    const prisma = {
      track: { findFirst: vi.fn().mockResolvedValue({ id: 'track-1' }) },
      trackShare: {
        create: vi.fn().mockResolvedValue({
          id: 'share-1',
          trackId: 'track-1',
          userId: 'user-1',
          channel: 'system',
          createdAt: new Date('2026-07-21T10:00:00.000Z'),
        }),
      },
    };
    const service = new SharesService(prisma as never);

    await service.createShare({ trackId: 'track-1', channel: 'system' }, 'user-1');

    expect(prisma.trackShare.create).toHaveBeenCalledWith({
      data: { trackId: 'track-1', userId: 'user-1', channel: 'system' },
    });
  });

  it('rejects shares for a track that is not discoverable', async () => {
    const prisma = {
      track: { findFirst: vi.fn().mockResolvedValue(null) },
      trackShare: { create: vi.fn() },
    };
    const service = new SharesService(prisma as never);

    await expect(
      service.createShare({ trackId: 'track-hidden', channel: 'copy' }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.trackShare.create).not.toHaveBeenCalled();
  });
});
