import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { DisposableEmailService } from './disposable-email.service';

@Injectable()
export class IdentityService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly disposableEmail: DisposableEmailService,
  ) {}

  async upsertFromClerk(input: {
    clerkUserId: string;
    email?: string | null;
    displayName?: string | null;
  }) {
    if (input.email && (await this.disposableEmail.isDisposable(input.email))) {
      throw new BadRequestException('Disposable email addresses are not allowed');
    }

    return this.prisma.user.upsert({
      where: { clerkUserId: input.clerkUserId },
      create: {
        clerkUserId: input.clerkUserId,
        email: input.email ?? null,
        displayName: input.displayName ?? null,
        roles: ['LISTENER'],
      },
      update: {
        email: input.email ?? undefined,
        displayName: input.displayName ?? undefined,
      },
    });
  }
}
