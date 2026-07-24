import {
  HttpException,
  HttpStatus,
  Injectable,
  OnModuleDestroy,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Request, Response } from 'express';
import Redis from 'ioredis';
import type { RateLimitMetadata } from './rate-limit.guard';

type RequestWithTrustIdentity = Request & {
  user?: {
    id?: string;
  };
  partner?: {
    id?: string;
  };
};

type Counter = {
  count: number;
  resetAt: number;
};

type IncrementResult = {
  count: number;
  resetAt: number;
};

const GLOBAL_AUTH_LIMIT = 600;
const GLOBAL_ANON_LIMIT = 120;
const GLOBAL_WINDOW_SEC = 60;

const localCounters = new Map<string, Counter>();

@Injectable()
export class RateLimitService implements OnModuleDestroy {
  private readonly redis: Redis | undefined;

  constructor(private readonly config: ConfigService) {
    const redisUrl = config.get<string>('REDIS_URL') ?? process.env.REDIS_URL;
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

  resetLocalCounters(): void {
    localCounters.clear();
  }

  async enforce(
    request: RequestWithTrustIdentity,
    response: Response | undefined,
    routeMeta: RateLimitMetadata | 'exempt' | undefined,
    skipped: boolean,
  ): Promise<void> {
    if (skipped || this.isDisabled()) {
      return;
    }

    if (routeMeta === 'exempt') {
      return;
    }

    const multiplier = this.multiplier();

    const global = this.globalBucket(request);
    const globalLimit = this.scaleLimit(global.limit, multiplier);
    const globalResult = await this.increment(global.key, GLOBAL_WINDOW_SEC);
    if (globalResult.count > globalLimit) {
      this.setLimitHeaders(response, {
        limit: globalLimit,
        remaining: 0,
        resetAt: globalResult.resetAt,
      });
      throw new HttpException('Rate limit exceeded', HttpStatus.TOO_MANY_REQUESTS);
    }

    if (!routeMeta) {
      return;
    }

    const routeLimit = this.scaleLimit(routeMeta.limit, multiplier);
    for (const identity of this.identitiesFor(request, routeMeta)) {
      const key = `${routeMeta.keyPrefix}:${identity}`;
      const result = await this.increment(key, routeMeta.windowSec);
      if (result.count > routeLimit) {
        this.setLimitHeaders(response, {
          limit: routeLimit,
          remaining: 0,
          resetAt: result.resetAt,
        });
        throw new HttpException('Rate limit exceeded', HttpStatus.TOO_MANY_REQUESTS);
      }
    }
  }

  private isDisabled(): boolean {
    const disabled = this.config.get<string>('RATE_LIMIT_DISABLED');
    if (disabled === 'true' || disabled === '1') {
      return true;
    }
    const raw = this.config.get<string>('RATE_LIMIT_MULTIPLIER');
    if (raw === undefined || raw === null || String(raw).trim() === '') {
      return false;
    }
    const multiplier = Number(raw);
    return Number.isFinite(multiplier) && multiplier === 0;
  }

  private multiplier(): number {
    const raw = this.config.get<string>('RATE_LIMIT_MULTIPLIER');
    if (raw === undefined || raw === null || String(raw).trim() === '') {
      return 1;
    }
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      return 1;
    }
    return parsed;
  }

  private scaleLimit(limit: number, multiplier: number): number {
    if (multiplier > 0) {
      return Math.max(1, Math.floor(limit * multiplier));
    }
    return Math.max(1, limit);
  }

  private globalBucket(request: RequestWithTrustIdentity): {
    key: string;
    limit: number;
  } {
    if (request.user?.id) {
      return { key: `global:user:${request.user.id}`, limit: GLOBAL_AUTH_LIMIT };
    }
    if (request.partner?.id) {
      return {
        key: `global:partner:${request.partner.id}`,
        limit: GLOBAL_AUTH_LIMIT,
      };
    }
    const ip =
      request.ip ?? request.socket?.remoteAddress ?? 'anonymous';
    return { key: `globalAnon:ip:${ip}`, limit: GLOBAL_ANON_LIMIT };
  }

  private identityFor(request: RequestWithTrustIdentity): string {
    return (
      request.user?.id ??
      request.partner?.id ??
      request.ip ??
      request.socket?.remoteAddress ??
      'anonymous'
    );
  }

  private identitiesFor(
    request: RequestWithTrustIdentity,
    meta: RateLimitMetadata,
  ): string[] {
    if (meta.identityMode === 'admin' && request.user?.id) {
      return [`admin:${request.user.id}`];
    }

    if (!meta.includeUserAndIp || !request.user?.id) {
      return [this.identityFor(request)];
    }

    const ip = request.ip ?? request.socket?.remoteAddress ?? 'anonymous';
    return [`user:${request.user.id}`, `ip:${ip}`];
  }

  private setLimitHeaders(
    response: Response | undefined,
    info: { limit: number; remaining: number; resetAt: number },
  ): void {
    if (!response || typeof response.setHeader !== 'function') {
      return;
    }
    const retryAfter = Math.max(1, Math.ceil((info.resetAt - Date.now()) / 1000));
    response.setHeader('Retry-After', retryAfter);
    response.setHeader('X-RateLimit-Limit', info.limit);
    response.setHeader('X-RateLimit-Remaining', Math.max(0, info.remaining));
    response.setHeader('X-RateLimit-Reset', Math.ceil(info.resetAt / 1000));
  }

  private async increment(key: string, windowSec: number): Promise<IncrementResult> {
    if (this.redis) {
      try {
        const count = await this.redis.incr(key);
        if (count === 1) {
          await this.redis.expire(key, windowSec);
        }
        const ttl = await this.redis.ttl(key);
        const resetAt =
          ttl > 0 ? Date.now() + ttl * 1000 : Date.now() + windowSec * 1000;
        return { count, resetAt };
      } catch {
        return this.incrementLocal(key, windowSec);
      }
    }

    return this.incrementLocal(key, windowSec);
  }

  private incrementLocal(key: string, windowSec: number): IncrementResult {
    const now = Date.now();
    const existing = localCounters.get(key);

    if (!existing || existing.resetAt <= now) {
      const resetAt = now + windowSec * 1000;
      localCounters.set(key, { count: 1, resetAt });
      return { count: 1, resetAt };
    }

    existing.count += 1;
    return { count: existing.count, resetAt: existing.resetAt };
  }
}
