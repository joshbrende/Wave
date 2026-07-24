import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request, Response } from 'express';
import { from, Observable } from 'rxjs';
import { switchMap } from 'rxjs/operators';
import {
  RATE_LIMIT,
  RateLimitMetadata,
  SKIP_RATE_LIMIT,
} from './rate-limit.guard';
import { resolveRateLimitPolicy } from './rate-limit.policy';
import { RateLimitService } from './rate-limit.service';

type RequestWithTrustIdentity = Request & {
  user?: {
    id?: string;
  };
  partner?: {
    id?: string;
  };
};

@Injectable()
export class RateLimitInterceptor implements NestInterceptor {
  constructor(
    private readonly reflector: Reflector,
    private readonly rateLimits: RateLimitService,
  ) {}

  intercept(
    context: ExecutionContext,
    next: CallHandler,
  ): Observable<unknown> {
    return from(this.enforce(context)).pipe(switchMap(() => next.handle()));
  }

  private async enforce(context: ExecutionContext): Promise<void> {
    const skipped =
      this.reflector.getAllAndOverride<boolean>(SKIP_RATE_LIMIT, [
        context.getHandler(),
        context.getClass(),
      ]) === true;
    const override = this.reflector.getAllAndOverride<RateLimitMetadata>(
      RATE_LIMIT,
      [context.getHandler(), context.getClass()],
    );
    const req = context.switchToHttp().getRequest<RequestWithTrustIdentity>();
    const res = context.switchToHttp().getResponse<Response>();
    const routeMeta =
      override ??
      resolveRateLimitPolicy(req.method ?? 'GET', req.path ?? req.url ?? '');
    await this.rateLimits.enforce(req, res, routeMeta, skipped);
  }
}
