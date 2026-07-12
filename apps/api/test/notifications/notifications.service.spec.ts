import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NotificationsService } from '../../src/notifications/notifications.service';

describe('NotificationsService.publish', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('stores events in memory when no queue is available', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const service = new NotificationsService();
    const event = {
      type: 'chart.snapshot.ready' as const,
      chartSlug: 'global',
      snapshotId: 'snapshot-1',
    };

    await service.publish(event);

    expect(service.publishedEvents).toEqual([event]);
    expect(log).toHaveBeenCalledWith('notification event', event);
  });

  it('pushes events to the notifications queue when available', async () => {
    const queue = {
      add: vi.fn().mockResolvedValue({ id: 'job-1' }),
    };
    const service = new NotificationsService(queue as never);
    const event = {
      type: 'track.published' as const,
      trackId: 'track-1',
    };

    await service.publish(event);

    expect(queue.add).toHaveBeenCalledWith(event.type, event);
    expect(service.publishedEvents).toEqual([]);
  });
});
