import {
  CanActivate,
  ExecutionContext,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request, Response } from 'express';
import { resolveRateLimitPolicy } from './rate-limit.policy';
import { RateLimitService } from './rate-limit.service';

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

export const RateLimit = (metadata: RateLimitMetadata) =>
  SetMetadata(RATE_LIMIT, metadata);

export const SkipRateLimit = () => SetMetadata(SKIP_RATE_LIMIT, true);

@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly service: RateLimitService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const override = this.reflector.getAllAndOverride<RateLimitMetadata>(
      RATE_LIMIT,
      [context.getHandler(), context.getClass()],
    );
    const skipped =
      this.reflector.getAllAndOverride<boolean>(SKIP_RATE_LIMIT, [
        context.getHandler(),
        context.getClass(),
      ]) === true;

    const req = context.switchToHttp().getRequest<RequestWithTrustIdentity>();
    const res = context.switchToHttp().getResponse<Response>();
    const routeMeta =
      override ??
      resolveRateLimitPolicy(req.method ?? 'GET', req.path ?? req.url ?? '');

    await this.service.enforce(req, res, routeMeta, skipped);
    return true;
  }
}
