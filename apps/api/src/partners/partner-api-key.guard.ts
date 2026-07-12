import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Partner } from '@prisma/client';
import { createHash } from 'crypto';
import { Request } from 'express';
import { PrismaService } from '../prisma/prisma.service';

export type RequestWithPartner = Request & {
  partner?: Partner;
};

export function hashPartnerApiKey(apiKey: string): string {
  return createHash('sha256').update(apiKey).digest('hex');
}

@Injectable()
export class PartnerApiKeyGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RequestWithPartner>();
    const apiKey = this.getApiKey(request);

    if (!apiKey) {
      throw new UnauthorizedException();
    }

    const partner = await this.prisma.partner.findFirst({
      where: {
        apiKeyHash: hashPartnerApiKey(apiKey),
      },
    });

    if (!partner) {
      throw new UnauthorizedException();
    }

    request.partner = partner;
    return true;
  }

  private getApiKey(request: Request): string | undefined {
    const headerApiKey = request.headers['x-api-key'];
    if (Array.isArray(headerApiKey)) {
      return headerApiKey[0];
    }

    if (headerApiKey) {
      return headerApiKey;
    }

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
}
