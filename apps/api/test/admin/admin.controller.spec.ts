import { describe, expect, it, vi } from 'vitest';
import { AdminController } from '../../src/admin/admin.controller';

describe('AdminController.freezeChart', () => {
  it('freezes the chart slug and writes an audit log', async () => {
    const freezeStore = {
      freeze: vi.fn(),
    };
    const prisma = {
      auditLog: {
        create: vi.fn(),
      },
    };
    const controller = new AdminController(
      freezeStore as never,
      {} as never,
      prisma as never,
      { listContestedTracks: vi.fn() } as never,
      { listPartnersSummary: vi.fn() } as never,
    );

    await expect(
      controller.freezeChart('global', { id: 'admin-user' }),
    ).resolves.toEqual({ slug: 'global', frozen: true });

    expect(freezeStore.freeze).toHaveBeenCalledWith('global');
    expect(prisma.auditLog.create).toHaveBeenCalledWith({
      data: {
        actorId: 'admin-user',
        action: 'chart.freeze',
        metaJson: { slug: 'global' },
      },
    });
  });
});
