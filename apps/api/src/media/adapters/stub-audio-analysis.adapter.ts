import { Inject, Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { AudioAnalysisPort, AudioAnalysisResult } from '../ports/audio-analysis.port';
import { OBJECT_STORAGE, ObjectStoragePort } from '../ports/object-storage.port';

@Injectable()
export class StubAudioAnalysisAdapter implements AudioAnalysisPort {
  readonly analyzerId = 'stub';

  constructor(@Inject(OBJECT_STORAGE) private readonly objectStorage: ObjectStoragePort) {}

  async analyze(objectKey: string): Promise<AudioAnalysisResult> {
    const bytes = await this.objectStorage.getObject(objectKey);
    const contentHash = createHash('sha256').update(bytes).digest('hex');

    return {
      status: 'ready',
      analyzerId: this.analyzerId,
      format: 'audio/mpeg',
      durationMs: 180_000,
      sampleRate: 44_100,
      channels: 2,
      bitrate: 320_000,
      integratedLoudnessLufs: -14,
      truePeakDbtp: -1.5,
      clippingRatio: 0,
      dynamicRangeDb: 8,
      silenceHeadMs: 0,
      silenceTailMs: 500,
      bpmEstimated: 120,
      keyEstimated: 'C',
      energyCurveJson: [],
      sectionsJson: [],
      contentHash,
      fingerprint: null,
    };
  }
}
