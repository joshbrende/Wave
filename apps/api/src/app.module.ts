import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ClaimsModule } from './claims/claims.module';
import { HealthController } from './health/health.controller';
import { IdentityModule } from './identity/identity.module';
import { MediaModule } from './media/media.module';
import { PartnersModule } from './partners/partners.module';
import { PlaybackModule } from './playback/playback.module';
import { PrismaModule } from './prisma/prisma.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '../../.env'],
    }),
    ClaimsModule,
    IdentityModule,
    MediaModule,
    PartnersModule,
    PlaybackModule,
    PrismaModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
