import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Request } from 'express';
import { ClerkAuthGuard } from './clerk-auth.guard';

@Injectable()
export class OptionalClerkAuthGuard implements CanActivate {
  constructor(private readonly clerkAuth: ClerkAuthGuard) {}

  canActivate(context: ExecutionContext): Promise<boolean> | boolean {
    const request = context.switchToHttp().getRequest<Request>();
    if (!request.headers.authorization) {
      return true;
    }

    return this.clerkAuth.canActivate(context);
  }
}
