import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { NotificationsModule } from '../notifications/notifications.module';
import { PrismaModule } from '../prisma/prisma.module';
import { ChartSnapshotProcessor } from './chart-snapshot.processor';
import { ChartsController } from './charts.controller';
import { ChartsService } from './charts.service';
import { FreezeStore } from './freeze-store.service';

const redisEnabled = Boolean(process.env.REDIS_URL);

@Module({
  imports: [
    ConfigModule,
    PrismaModule,
    NotificationsModule,
    ...(redisEnabled ? [BullModule.registerQueue({ name: 'charts' })] : []),
  ],
  controllers: [ChartsController],
  providers: [
    FreezeStore,
    ChartsService,
    ...(redisEnabled ? [ChartSnapshotProcessor] : []),
  ],
  exports: [ChartsService, FreezeStore],
})
export class ChartsModule {}
