import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  OnModuleDestroy,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { Request } from 'express';
import Redis from 'ioredis';

export const RATE_LIMIT = 'RATE_LIMIT';
export const SKIP_RATE_LIMIT = 'SKIP_RATE_LIMIT';

export type RateLimitMetadata = {
  limit: number;
  windowSec: number;
  keyPrefix: string;
  includeUserAndIp?: boolean;
  identityMode?: 'default' | 'admin';
};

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

const localCounters = new Map<string, Counter>();

export const RateLimit = (metadata: RateLimitMetadata) =>
  SetMetadata(RATE_LIMIT, metadata);

export const SkipRateLimit = () => SetMetadata(SKIP_RATE_LIMIT, true);

@Injectable()
export class RateLimitGuard implements CanActivate, OnModuleDestroy {
  private readonly redis: Redis | undefined;

  constructor(
    private readonly reflector: Reflector,
    config?: ConfigService,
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

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const metadata = this.reflector.getAllAndOverride<RateLimitMetadata>(
      RATE_LIMIT,
      [context.getHandler(), context.getClass()],
    );

    if (!metadata) {
      return true;
    }

    const request = context.switchToHttp().getRequest<RequestWithTrustIdentity>();
    for (const identity of this.identitiesFor(request, metadata.includeUserAndIp)) {
      const key = `${metadata.keyPrefix}:${identity}`;
      const count = await this.increment(key, metadata.windowSec);
      if (count > metadata.limit) {
        throw new HttpException('Rate limit exceeded', HttpStatus.TOO_MANY_REQUESTS);
      }
    }

    return true;
  }

  private async increment(key: string, windowSec: number): Promise<number> {
    if (this.redis) {
      try {
        const count = await this.redis.incr(key);
        if (count === 1) {
          await this.redis.expire(key, windowSec);
        }

        return count;
      } catch {
        return this.incrementLocal(key, windowSec);
      }
    }

    return this.incrementLocal(key, windowSec);
  }

  private incrementLocal(key: string, windowSec: number): number {
    const now = Date.now();
    const existing = localCounters.get(key);

    if (!existing || existing.resetAt <= now) {
      localCounters.set(key, {
        count: 1,
        resetAt: now + windowSec * 1000,
      });
      return 1;
    }

    existing.count += 1;
    return existing.count;
  }

  private identityFor(request: RequestWithTrustIdentity): string {
    return (
      request.user?.id ??
      request.partner?.id ??
      request.ip ??
      request.socket.remoteAddress ??
      'anonymous'
    );
  }

  private identitiesFor(
    request: RequestWithTrustIdentity,
    includeUserAndIp = false,
  ): string[] {
    if (!includeUserAndIp || !request.user?.id) {
      return [this.identityFor(request)];
    }

    const ip = request.ip ?? request.socket.remoteAddress ?? 'anonymous';
    return [`user:${request.user.id}`, `ip:${ip}`];
  }
}
