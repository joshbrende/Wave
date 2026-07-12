import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Optional } from '@nestjs/common';
import { Queue } from 'bullmq';
import { DomainEvent } from './domain-events';

export const NOTIFICATIONS_QUEUE = 'notifications';

@Injectable()
export class NotificationsService {
  private readonly inMemoryEvents: DomainEvent[] = [];

  constructor(
    @Optional()
    @InjectQueue(NOTIFICATIONS_QUEUE)
    private readonly queue?: Queue,
  ) {}

  get publishedEvents() {
    return [...this.inMemoryEvents];
  }

  async publish(event: DomainEvent) {
    if (this.queue) {
      try {
        await this.queue.add(event.type, event);
        return;
      } catch {
        // Fall through to the local fallback when Redis is configured but unavailable.
      }
    }

    this.inMemoryEvents.push(event);
    console.log('notification event', event);
  }
}
