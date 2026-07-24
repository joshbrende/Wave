import {
  HttpException,
  HttpStatus,
  Injectable,
  OnModuleDestroy,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

const localFreezes = new Set<string>();

function requireRedisEnabled(config?: ConfigService): boolean {
  const fromConfig = config?.get<string>('REQUIRE_REDIS');
  const value = fromConfig ?? process.env.REQUIRE_REDIS;
  return value === 'true';
}

@Injectable()
export class FreezeStore implements OnModuleDestroy {
  private readonly redis: Redis | undefined;
  private readonly requireRedis: boolean;

  constructor(config?: ConfigService) {
    this.requireRedis = requireRedisEnabled(config);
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
        return;
      } catch {
        if (this.requireRedis) {
          throw new HttpException(
            'Freeze store unavailable',
            HttpStatus.SERVICE_UNAVAILABLE,
          );
        }
        // Keep the admin action effective in local memory if Redis is unavailable.
      }
    } else if (this.requireRedis) {
      throw new HttpException(
        'Freeze store unavailable',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }

    localFreezes.add(slug);
  }

  async isFrozen(slug: string): Promise<boolean> {
    if (this.redis) {
      try {
        return Boolean(await this.redis.get(this.key(slug)));
      } catch {
        if (this.requireRedis) {
          throw new HttpException(
            'Freeze store unavailable',
            HttpStatus.SERVICE_UNAVAILABLE,
          );
        }
        return localFreezes.has(slug);
      }
    }

    if (this.requireRedis) {
      throw new HttpException(
        'Freeze store unavailable',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }

    return localFreezes.has(slug);
  }

  private key(slug: string): string {
    return `chart:freeze:${slug}`;
  }
}
