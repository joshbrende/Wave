import { randomUUID } from 'node:crypto';
import { Injectable, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';

export const REQUEST_ID_HEADER = 'x-request-id';
export const REQUEST_ID_MAX_LEN = 128;
export const REQUEST_ID_PATTERN = /^[A-Za-z0-9._\-:]+$/;

export function normalizeRequestId(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  if (/[\r\n]/.test(raw)) return undefined;
  const id = raw.trim();
  if (!id || id.length > REQUEST_ID_MAX_LEN) return undefined;
  if (!REQUEST_ID_PATTERN.test(id)) return undefined;
  return id;
}

@Injectable()
export class RequestIdMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction): void {
    const incoming = normalizeRequestId(req.headers[REQUEST_ID_HEADER]);
    const id = incoming ?? randomUUID();
    (req as Request & { requestId?: string }).requestId = id;
    res.setHeader('X-Request-Id', id);
    next();
  }
}
