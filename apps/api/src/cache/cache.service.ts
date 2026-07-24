import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

type LocalEntry = {
  value: unknown;
  expiresAt: number;
};

const localEntries = new Map<string, LocalEntry>();
const localTags = new Map<string, Set<string>>();

@Injectable()
export class CacheService implements OnModuleDestroy {
  private readonly logger = new Logger(CacheService.name);
  private readonly redis: Redis | undefined;
  private readonly multiplier: number;
  private readonly disabled: boolean;

  constructor(config?: ConfigService) {
    const redisUrl = config?.get<string>('REDIS_URL') ?? process.env.REDIS_URL;
    if (redisUrl) {
      this.redis = new Redis(redisUrl, {
        maxRetriesPerRequest: 1,
        lazyConnect: true,
      });
    }

    const rawMultiplier =
      config?.get<string>('CACHE_TTL_MULTIPLIER') ??
      process.env.CACHE_TTL_MULTIPLIER ??
      '1';
    const parsed = Number.parseFloat(rawMultiplier);
    this.multiplier = Number.isFinite(parsed) && parsed > 0 ? parsed : 1;

    const rawDisabled =
      config?.get<string>('CACHE_DISABLED') ?? process.env.CACHE_DISABLED;
    this.disabled = rawDisabled === 'true' || rawDisabled === '1';
  }

  async onModuleDestroy() {
    if (this.redis) {
      await this.redis.quit();
    }
  }

  isDisabled(): boolean {
    return this.disabled;
  }

  scaleTtl(ttlSec: number): number {
    return Math.max(1, Math.floor(ttlSec * this.multiplier));
  }

  async get<T>(key: string): Promise<T | undefined> {
    if (this.disabled) {
      return undefined;
    }

    if (this.redis) {
      try {
        const raw = await this.redis.get(key);
        if (raw == null) {
          return undefined;
        }
        return JSON.parse(raw) as T;
      } catch (err) {
        this.logger.warn(
          `Redis get failed for ${key}; falling back to local: ${String(err)}`,
        );
      }
    }

    return this.getLocal<T>(key);
  }

  async set(
    key: string,
    value: unknown,
    ttlSec: number,
    tags: string[],
  ): Promise<void> {
    if (this.disabled) {
      return;
    }

    const ttl = this.scaleTtl(ttlSec);

    if (this.redis) {
      try {
        const payload = JSON.stringify(value);
        const pipeline = this.redis.pipeline();
        pipeline.set(key, payload, 'EX', ttl);
        for (const tag of tags) {
          pipeline.sadd(this.tagKey(tag), key);
        }
        await pipeline.exec();
        return;
      } catch (err) {
        this.logger.warn(
          `Redis set failed for ${key}; falling back to local: ${String(err)}`,
        );
      }
    }

    this.setLocal(key, value, ttl, tags);
  }

  async invalidateTags(tags: string[]): Promise<void> {
    if (this.disabled) {
      return;
    }

    if (this.redis) {
      try {
        for (const tag of tags) {
          const setKey = this.tagKey(tag);
          const members = await this.redis.smembers(setKey);
          if (members.length > 0) {
            await this.redis.del(...members);
          }
          await this.redis.del(setKey);
        }
      } catch (err) {
        this.logger.warn(
          `Redis invalidateTags failed; clearing local anyway: ${String(err)}`,
        );
      }
    }

    // Always clear local Maps so a prior Redis-outage fallback cannot serve
    // stale HITs after Redis recovers.
    this.invalidateLocal(tags);
  }

  resetLocalForTests(): void {
    localEntries.clear();
    localTags.clear();
  }

  private tagKey(tag: string): string {
    return `cache:tag:${tag}`;
  }

  private getLocal<T>(key: string): T | undefined {
    const entry = localEntries.get(key);
    if (!entry) {
      return undefined;
    }
    if (entry.expiresAt <= Date.now()) {
      localEntries.delete(key);
      this.removeKeyFromLocalTags(key);
      return undefined;
    }
    return entry.value as T;
  }

  private setLocal(
    key: string,
    value: unknown,
    ttlSec: number,
    tags: string[],
  ): void {
    localEntries.set(key, {
      value,
      expiresAt: Date.now() + ttlSec * 1000,
    });

    for (const tag of tags) {
      let set = localTags.get(tag);
      if (!set) {
        set = new Set();
        localTags.set(tag, set);
      }
      set.add(key);
    }
  }

  private invalidateLocal(tags: string[]): void {
    for (const tag of tags) {
      const keys = localTags.get(tag);
      if (!keys) {
        continue;
      }
      for (const key of keys) {
        localEntries.delete(key);
        this.removeKeyFromLocalTags(key);
      }
      localTags.delete(tag);
    }
  }

  private removeKeyFromLocalTags(key: string): void {
    for (const [tag, keys] of localTags) {
      if (keys.delete(key) && keys.size === 0) {
        localTags.delete(tag);
      }
    }
  }
}
