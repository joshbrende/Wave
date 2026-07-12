import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { NotificationsProcessor } from './notifications.processor';
import { NOTIFICATIONS_QUEUE, NotificationsService } from './notifications.service';

const redisEnabled = Boolean(process.env.REDIS_URL);

@Module({
  imports: [
    ...(redisEnabled
      ? [BullModule.registerQueue({ name: NOTIFICATIONS_QUEUE })]
      : []),
  ],
  providers: [
    NotificationsService,
    ...(redisEnabled ? [NotificationsProcessor] : []),
  ],
  exports: [NotificationsService],
})
export class NotificationsModule {}
