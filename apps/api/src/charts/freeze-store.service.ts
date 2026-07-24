import { Injectable, OnModuleDestroy, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { CacheService } from '../cache/cache.service';

const localFreezes = new Set<string>();

@Injectable()
export class FreezeStore implements OnModuleDestroy {
  private readonly redis: Redis | undefined;

  constructor(
    config?: ConfigService,
    @Optional() private readonly cache?: CacheService,
  ) {
    const redisUrl = config?.get<string>('REDIS_URL') ?? process.env.REDIS_URL;
    if (redisUrl) {
      this.redis = new Redis(redisUrl, {
        maxRetriesPerRequest: 1,
        lazyConnect: true,
      });
    }
  }

  async onModuleDestroy() {
    if (this.redis) {
      await this.redis.quit();
    }
  }

  async freeze(slug: string): Promise<void> {
    if (this.redis) {
      try {
        await this.redis.set(this.key(slug), '1');
        await this.cache?.invalidateTags(['charts', `charts:${slug}`]);
        return;
      } catch {
        // Keep the admin action effective in local memory if Redis is unavailable.
      }
    }

    localFreezes.add(slug);
    await this.cache?.invalidateTags(['charts', `charts:${slug}`]);
  }

  async isFrozen(slug: string): Promise<boolean> {
    if (this.redis) {
      try {
        return Boolean(await this.redis.get(this.key(slug)));
      } catch {
        return localFreezes.has(slug);
      }
    }

    return localFreezes.has(slug);
  }

  private key(slug: string): string {
    return `chart:freeze:${slug}`;
  }
}
