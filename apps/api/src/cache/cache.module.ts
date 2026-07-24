import { Global, Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { CacheInterceptor } from './cache.interceptor';
import { CacheService } from './cache.service';

/**
 * Global so write-path services (catalog, charts, commissioning, partners, …)
 * can inject CacheService without importing CacheModule in every feature module.
 */
@Global()
@Module({
  imports: [ConfigModule],
  providers: [
    CacheService,
    {
      provide: APP_INTERCEPTOR,
      useClass: CacheInterceptor,
    },
  ],
  exports: [CacheService],
})
export class CacheModule {}
