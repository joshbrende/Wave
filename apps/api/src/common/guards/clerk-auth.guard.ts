import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { verifyToken } from '@clerk/backend';
import { Request } from 'express';
import { IdentityService } from '../../identity/identity.service';

type RequestWithUser = Request & {
  user?: unknown;
};

@Injectable()
export class ClerkAuthGuard implements CanActivate {
  constructor(
    private readonly config: ConfigService,
    private readonly identity: IdentityService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const token = this.getBearerToken(request);
    const secretKey = this.config.get<string>('CLERK_SECRET_KEY')?.trim();
    const devAuthToken = this.config.get<string>('DEV_AUTH_TOKEN')?.trim();

    if (!token) {
      throw new UnauthorizedException('Missing Bearer token. Sign in with Clerk.');
    }

    // Local escape hatch when Clerk keys are not set yet (never enable in production).
    if (
      devAuthToken &&
      token === devAuthToken &&
      this.config.get<string>('NODE_ENV') !== 'production'
    ) {
      request.user = await this.identity.upsertFromClerk({
        clerkUserId: 'dev-local-user',
        email: 'dev@wave.local',
        displayName: 'Dev Listener',
      });
      return true;
    }

    if (!secretKey) {
      throw new UnauthorizedException(
        'CLERK_SECRET_KEY is not configured on the API. Add it to apps/api/.env (see README).',
      );
    }

    const payload = await this.verifyClerkToken(token, secretKey);
    const claims = payload as Record<string, unknown>;
    const clerkUserId = typeof payload.sub === 'string' ? payload.sub : undefined;

    if (!clerkUserId) {
      throw new UnauthorizedException('Invalid Clerk token (missing subject).');
    }

    request.user = await this.identity.upsertFromClerk({
      clerkUserId,
      email: this.stringClaim(claims.email),
      displayName: this.stringClaim(claims.name),
    });

    return true;
  }

  private getBearerToken(request: Request): string | undefined {
    const authorization = request.headers.authorization;
    if (!authorization) {
      return undefined;
    }

    const [scheme, token] = authorization.split(' ');
    if (scheme !== 'Bearer' || !token) {
      return undefined;
    }

    return token;
  }

  private stringClaim(value: unknown): string | undefined {
    return typeof value === 'string' && value.length > 0 ? value : undefined;
  }

  private async verifyClerkToken(token: string, secretKey: string) {
    try {
      return await verifyToken(token, { secretKey });
    } catch {
      throw new UnauthorizedException();
    }
  }
}

