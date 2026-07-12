import { BadRequestException, Injectable } from '@nestjs/common';
import { Role, User } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { DisposableEmailService } from './disposable-email.service';

type CreatorProfileInput = {
  bio?: string | null;
  dayJob?: string | null;
};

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

  getMe(user: Pick<User, 'id'>) {
    return this.prisma.user.findUnique({
      where: { id: user.id },
      include: {
        creatorProfile: true,
      },
    });
  }

  async upsertCreatorProfile(
    user: Pick<User, 'id' | 'roles'>,
    input: CreatorProfileInput,
  ) {
    if (!user.roles.includes(Role.CREATOR)) {
      await this.prisma.user.update({
        where: { id: user.id },
        data: {
          roles: [...user.roles, Role.CREATOR],
        },
      });
    }

    return this.prisma.creatorProfile.upsert({
      where: { userId: user.id },
      create: {
        userId: user.id,
        bio: input.bio ?? null,
        dayJob: input.dayJob ?? null,
      },
      update: {
        bio: input.bio ?? undefined,
        dayJob: input.dayJob ?? undefined,
      },
    });
  }

  updateCreatorProfile(user: Pick<User, 'id'>, input: CreatorProfileInput) {
    return this.prisma.creatorProfile.update({
      where: { userId: user.id },
      data: {
        bio: input.bio ?? undefined,
        dayJob: input.dayJob ?? undefined,
      },
    });
  }
}
