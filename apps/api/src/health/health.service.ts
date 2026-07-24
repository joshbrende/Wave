import { Inject, Injectable } from '@nestjs/common';
import Redis from 'ioredis';
import { PrismaService } from '../prisma/prisma.service';

export type ReadyChecks = {
  postgres: 'ok' | 'fail';
  redis: 'ok' | 'fail' | 'skipped' | 'missing_url';
};

@Injectable()
export class HealthService {
  constructor(
    @Inject(PrismaService)
    private readonly prisma: PrismaService,
  ) {}

  async checkReady(): Promise<{ ready: boolean; checks: ReadyChecks }> {
    const [postgres, redis] = await Promise.all([
      this.checkPostgres(),
      this.checkRedis(),
    ]);
    const ready = postgres === 'ok' && (redis === 'ok' || redis === 'skipped');
    return { ready, checks: { postgres, redis } };
  }

  private async checkPostgres(): Promise<ReadyChecks['postgres']> {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return 'ok';
    } catch {
      return 'fail';
    }
  }

  private async checkRedis(): Promise<ReadyChecks['redis']> {
    const requireRedis = process.env.REQUIRE_REDIS === 'true';
    const redisUrl = process.env.REDIS_URL;

    if (requireRedis && !redisUrl) {
      return 'missing_url';
    }

    if (!redisUrl) {
      return 'skipped';
    }

    return this.pingRedis(redisUrl);
  }

  private async pingRedis(url: string): Promise<'ok' | 'fail'> {
    const client = new Redis(url, {
      maxRetriesPerRequest: 1,
      connectTimeout: 1_000,
      commandTimeout: 1_000,
      lazyConnect: true,
      enableOfflineQueue: false,
    });

    try {
      await client.connect();
      const result = await client.ping();
      return result === 'PONG' ? 'ok' : 'fail';
    } catch {
      return 'fail';
    } finally {
      try {
        await client.quit();
      } catch {
        client.disconnect();
      }
    }
  }
}
