import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { AbuseIpService } from './abuse-ip.service';
import { AbuseIpDbAdapter } from './adapters/abuseipdb.adapter';
import { NoopAbuseIpAdapter } from './adapters/noop-abuse-ip.adapter';
import { ABUSE_IP } from './ports/abuse-ip.port';
import { RateLimitGuard } from './rate-limit.guard';
import { RateLimitInterceptor } from './rate-limit.interceptor';
import { RateLimitService } from './rate-limit.service';

@Module({
  imports: [ConfigModule],
  providers: [
    AbuseIpService,
    RateLimitService,
    RateLimitGuard,
    RateLimitInterceptor,
    { provide: APP_INTERCEPTOR, useClass: RateLimitInterceptor },
    {
      provide: ABUSE_IP,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        if (
          config.get<string>('ABUSE_IP_PROVIDER') === 'abuseipdb' &&
          config.get<string>('ABUSEIPDB_API_KEY')
        ) {
          return new AbuseIpDbAdapter(config);
        }

        return new NoopAbuseIpAdapter();
      },
    },
  ],
  exports: [AbuseIpService, RateLimitGuard, RateLimitService],
})
export class TrustModule {}
