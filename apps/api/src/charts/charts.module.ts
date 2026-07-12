import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { PrismaModule } from '../prisma/prisma.module';
import { ChartSnapshotProcessor } from './chart-snapshot.processor';
import { ChartsController } from './charts.controller';
import { ChartsService } from './charts.service';

const redisEnabled = Boolean(process.env.REDIS_URL);

@Module({
  imports: [
    PrismaModule,
    NotificationsModule,
    ...(redisEnabled ? [BullModule.registerQueue({ name: 'charts' })] : []),
  ],
  controllers: [ChartsController],
  providers: [
    ChartsService,
    ...(redisEnabled ? [ChartSnapshotProcessor] : []),
  ],
  exports: [ChartsService],
})
export class ChartsModule {}
