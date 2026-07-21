import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { raw } from 'express';
import { PrismaModule } from '../prisma/prisma.module';
import { StubAudioAnalysisAdapter } from './adapters/stub-audio-analysis.adapter';
import { InMemoryObjectStorageAdapter } from './adapters/in-memory-object-storage.adapter';
import { NoopThreatScanAdapter } from './adapters/noop-threat-scan.adapter';
import { R2ObjectStorageAdapter } from './adapters/r2-object-storage.adapter';
import { VirusTotalScanAdapter } from './adapters/virus-total-scan.adapter';
import { AudioAnalysisRunner } from './audio-analysis.runner';
import {
  DirectUploadController,
  MAX_DIRECT_UPLOAD_BYTES,
} from './direct-upload.controller';
import { MediaService } from './media.service';
import {
  AUDIO_ANALYZER,
  resolveAudioAnalyzer,
} from './ports/audio-analysis.port';
import { OBJECT_STORAGE, ObjectStoragePort } from './ports/object-storage.port';
import { THREAT_SCAN } from './ports/threat-scan.port';

@Module({
  imports: [ConfigModule, PrismaModule],
  controllers: [DirectUploadController],
  providers: [
    MediaService,
    AudioAnalysisRunner,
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
    {
      provide: AUDIO_ANALYZER,
      inject: [ConfigService, OBJECT_STORAGE],
      useFactory: (config: ConfigService, storage: ObjectStoragePort) => {
        const provider = resolveAudioAnalyzer();
        if (provider === 'ffmpeg') {
          throw new Error('AUDIO_ANALYZER=ffmpeg is not configured yet');
        }

        void config;
        return new StubAudioAnalysisAdapter(storage);
      },
    },
  ],
  exports: [MediaService, OBJECT_STORAGE, THREAT_SCAN, AudioAnalysisRunner],
})
export class MediaModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer
      .apply(raw({ type: '*/*', limit: MAX_DIRECT_UPLOAD_BYTES }))
      .forRoutes(DirectUploadController);
  }
}
