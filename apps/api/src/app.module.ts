import { MiddlewareConsumer, Module, NestModule, RequestMethod } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { ConfigModule } from '@nestjs/config';
import { AdminModule } from './admin/admin.module';
import { BillingModule } from './billing/billing.module';
import { CatalogModule } from './catalog/catalog.module';
import { ChartsModule } from './charts/charts.module';
import { ClaimsModule } from './claims/claims.module';
import { CommissioningModule } from './commissioning/commissioning.module';
import { CreatorModule } from './creator/creator.module';
import { HealthController } from './health/health.controller';
import { HealthService } from './health/health.service';
import { IdentityModule } from './identity/identity.module';
import { ListenerModule } from './listener/listener.module';
import { MediaModule } from './media/media.module';
import { NotificationsModule } from './notifications/notifications.module';
import { PartnersModule } from './partners/partners.module';
import { PlaybackModule } from './playback/playback.module';
import { PrismaModule } from './prisma/prisma.module';
import { TrustModule } from './trust/trust.module';
import { InstanceHeaderMiddleware } from './common/middleware/instance-header.middleware';
import { RequestIdMiddleware } from './common/middleware/request-id.middleware';
import { ResilienceModule } from './common/resilience/resilience.module';

const redisEnabled = Boolean(process.env.REDIS_URL);

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '../../.env'],
    }),
    ResilienceModule,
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
    CatalogModule,
    ChartsModule,
    ClaimsModule,
    CommissioningModule,
    CreatorModule,
    AdminModule,
    IdentityModule,
    ListenerModule,
    MediaModule,
    NotificationsModule,
    PartnersModule,
    PlaybackModule,
    PrismaModule,
    TrustModule,
  ],
  controllers: [HealthController],
  providers: [HealthService],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer
      .apply(RequestIdMiddleware)
      .forRoutes({ path: '*', method: RequestMethod.ALL })
      .apply(InstanceHeaderMiddleware)
      .forRoutes({ path: '*', method: RequestMethod.ALL });
  }
}
