import { Injectable, NestMiddleware } from '@nestjs/common';
import { NextFunction, Request, Response } from 'express';
import { hostname } from 'os';

@Injectable()
export class InstanceHeaderMiddleware implements NestMiddleware {
  use(_req: Request, res: Response, next: NextFunction): void {
    const enabled =
      process.env.WAVE_INSTANCE_HEADER === 'true' ||
      process.env.NODE_ENV !== 'production';
    if (enabled) {
      res.setHeader('X-Wave-Instance', hostname());
    }
    next();
  }
}
