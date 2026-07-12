import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { ConfigModule } from '@nestjs/config';
import { BillingModule } from './billing/billing.module';
import { ChartsModule } from './charts/charts.module';
import { ClaimsModule } from './claims/claims.module';
import { HealthController } from './health/health.controller';
import { IdentityModule } from './identity/identity.module';
import { MediaModule } from './media/media.module';
import { NotificationsModule } from './notifications/notifications.module';
import { PartnersModule } from './partners/partners.module';
import { PlaybackModule } from './playback/playback.module';
import { PrismaModule } from './prisma/prisma.module';

const redisEnabled = Boolean(process.env.REDIS_URL);

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '../../.env'],
    }),
    ...(redisEnabled
      ? [
          BullModule.forRoot({
            connection: {
              url: process.env.REDIS_URL,
            },
          }),
        ]
      : []),
    BillingModule,
    ChartsModule,
    ClaimsModule,
    IdentityModule,
    MediaModule,
    NotificationsModule,
    PartnersModule,
    PlaybackModule,
    PrismaModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
