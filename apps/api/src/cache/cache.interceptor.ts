import {
  CallHandler,
  ExecutionContext,
  Injectable,
  Logger,
  NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request, Response } from 'express';
import { from, Observable, of } from 'rxjs';
import { switchMap } from 'rxjs/operators';
import {
  CACHE_RESPONSE,
  CacheResponseMetadata,
} from './cache.decorator';
import { buildCacheKey, expandTags } from './cache.keys';
import { CacheService } from './cache.service';

const HEADER = 'X-Wave-Cache';

@Injectable()
export class CacheInterceptor implements NestInterceptor {
  private readonly logger = new Logger(CacheInterceptor.name);

  constructor(
    private readonly cache: CacheService,
    private readonly reflector: Reflector,
  ) {}

  async intercept(
    context: ExecutionContext,
    next: CallHandler,
  ): Promise<Observable<unknown>> {
    const http = context.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();

    if (request.method?.toUpperCase() !== 'GET') {
      return next.handle();
    }

    if (this.cache.isDisabled()) {
      response.setHeader(HEADER, 'BYPASS');
      return next.handle();
    }

    const metadata = this.reflector.getAllAndOverride<CacheResponseMetadata>(
      CACHE_RESPONSE,
      [context.getHandler(), context.getClass()],
    );

    if (!metadata) {
      response.setHeader(HEADER, 'BYPASS');
      return next.handle();
    }

    const key = buildCacheKey(
      request.method,
      request.path,
      request.query as Record<string, unknown>,
    );

    const cached = await this.cache.get<unknown>(key);
    if (cached !== undefined) {
      response.setHeader(HEADER, 'HIT');
      return of(cached);
    }

    const tags = expandTags(
      metadata.tags,
      (request.params ?? {}) as Record<string, string | undefined>,
    );
    const ttlSec = metadata.ttlSec;

    return next.handle().pipe(
      switchMap((body) =>
        from(
          (async () => {
            response.setHeader(HEADER, 'MISS');
            try {
              await this.cache.set(key, body, ttlSec, tags);
            } catch (err) {
              this.logger.warn(
                `Cache set failed for ${key}: ${String(err)}`,
              );
            }
            return body;
          })(),
        ),
      ),
    );
  }
}
