import { describe, it, expect, beforeEach } from 'vitest';
import { Role } from '@prisma/client';
import { IdentityService } from '../../src/identity/identity.service';

describe('IdentityService creator profiles', () => {
  const user = {
    id: 'user_1',
    clerkUserId: 'clerk_1',
    email: 'creator@example.com',
    displayName: 'Creator One',
    roles: [Role.LISTENER],
    creatorProfile: null,
  };

  let prisma: any;
  let service: IdentityService;

  beforeEach(() => {
    prisma = {
      user: {
        findUnique: async () => user,
        update: async ({ data }: any) => ({ ...user, ...data }),
      },
      creatorProfile: {
        upsert: async ({ create, update }: any) => ({
          id: 'profile_1',
          userId: user.id,
          verified: false,
          bio: update.bio ?? create.bio ?? null,
          dayJob: update.dayJob ?? create.dayJob ?? null,
        }),
        update: async ({ data }: any) => ({
          id: 'profile_1',
          userId: user.id,
          verified: false,
          bio: data.bio ?? null,
          dayJob: data.dayJob ?? null,
        }),
      },
    };
    service = new IdentityService(prisma, { isDisposable: async () => false } as any);
  });

  it('returns the current user with creatorProfile null when none exists', async () => {
    const result = await service.getMe(user);

    expect(result).toMatchObject({
      id: user.id,
      creatorProfile: null,
    });
  });

  it('upserts a creator profile and adds the CREATOR role when missing', async () => {
    let updatedRoles: Role[] | undefined;
    prisma.user.update = async ({ data }: any) => {
      updatedRoles = data.roles;
      return { ...user, roles: data.roles };
    };

    const result = await service.upsertCreatorProfile(user, {
      bio: 'Synth maker',
      dayJob: 'Night bus mechanic',
    });

    expect(updatedRoles).toEqual([Role.LISTENER, Role.CREATOR]);
    expect(result).toMatchObject({
      bio: 'Synth maker',
      dayJob: 'Night bus mechanic',
    });
  });

  it('patches existing creator profile fields', async () => {
    const result = await service.updateCreatorProfile(user, {
      dayJob: 'Library archivist',
    });

    expect(result).toMatchObject({
      bio: null,
      dayJob: 'Library archivist',
    });
  });
});
