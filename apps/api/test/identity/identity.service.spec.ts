import { BadRequestException } from '@nestjs/common';
import { describe, it, expect, beforeEach } from 'vitest';
import { IdentityService } from '../../src/identity/identity.service';

describe('IdentityService.upsertFromClerk', () => {
  const store = new Map<string, any>();
  const prisma = {
    user: {
      upsert: async ({ where, create, update }: any) => {
        const existing = store.get(where.clerkUserId);
        const row = existing ? { ...existing, ...update } : { id: 'u1', ...create };
        store.set(where.clerkUserId, row);
        return row;
      },
    },
  } as any;

  const disposable = { isDisposable: async () => false };
  let service: IdentityService;

  beforeEach(() => {
    store.clear();
    service = new IdentityService(prisma, disposable as any);
  });

  it('creates user on first login', async () => {
    const user = await service.upsertFromClerk({
      clerkUserId: 'clerk_abc',
      email: 'a@example.com',
      displayName: 'A',
    });

    expect(user.clerkUserId).toBe('clerk_abc');
  });

  it('rejects disposable email addresses', async () => {
    service = new IdentityService(prisma, {
      isDisposable: async () => true,
    } as any);

    await expect(
      service.upsertFromClerk({
        clerkUserId: 'clerk_disposable',
        email: 'a@mailinator.com',
      }),
    ).rejects.toThrow(BadRequestException);
  });
});
