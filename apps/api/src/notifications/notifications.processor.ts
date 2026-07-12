import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import { Job } from 'bullmq';
import { DomainEvent } from './domain-events';
import { NOTIFICATIONS_QUEUE } from './notifications.service';

@Injectable()
@Processor(NOTIFICATIONS_QUEUE)
export class NotificationsProcessor extends WorkerHost {
  async process(job: Job<DomainEvent>) {
    console.log('notification job', job.data);
  }
}
