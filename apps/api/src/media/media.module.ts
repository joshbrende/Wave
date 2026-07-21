import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { raw } from 'express';
import { InMemoryObjectStorageAdapter } from './adapters/in-memory-object-storage.adapter';
import { NoopThreatScanAdapter } from './adapters/noop-threat-scan.adapter';
import { R2ObjectStorageAdapter } from './adapters/r2-object-storage.adapter';
import { VirusTotalScanAdapter } from './adapters/virus-total-scan.adapter';
import {
  DirectUploadController,
  MAX_DIRECT_UPLOAD_BYTES,
} from './direct-upload.controller';
import { MediaService } from './media.service';
import { OBJECT_STORAGE } from './ports/object-storage.port';
import { THREAT_SCAN } from './ports/threat-scan.port';

@Module({
  imports: [ConfigModule],
  controllers: [DirectUploadController],
  providers: [
    MediaService,
    {
      provide: OBJECT_STORAGE,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        if (config.get<string>('R2_ACCESS_KEY_ID')) {
          return new R2ObjectStorageAdapter(config);
        }

        return new InMemoryObjectStorageAdapter();
      },
    },
    {
      provide: THREAT_SCAN,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        if (config.get<string>('THREAT_SCAN_PROVIDER') === 'virustotal') {
          return new VirusTotalScanAdapter(config);
        }

        return new NoopThreatScanAdapter();
      },
    },
  ],
  exports: [MediaService, OBJECT_STORAGE, THREAT_SCAN],
})
export class MediaModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer
      .apply(raw({ type: '*/*', limit: MAX_DIRECT_UPLOAD_BYTES }))
      .forRoutes(DirectUploadController);
  }
}
