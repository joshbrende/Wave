import { Inject, Injectable, UnprocessableEntityException } from '@nestjs/common';
import { ObjectStoragePort, OBJECT_STORAGE } from './ports/object-storage.port';
import { ThreatScanPort, THREAT_SCAN } from './ports/threat-scan.port';

@Injectable()
export class MediaService {
  constructor(
    @Inject(OBJECT_STORAGE) private readonly objectStorage: ObjectStoragePort,
    @Inject(THREAT_SCAN) private readonly threatScan: ThreatScanPort,
  ) {}

  async storeAndScan(
    key: string,
    body: Buffer,
    contentType: string,
    filename: string,
  ): Promise<{ key: string; clean: true }> {
    await this.objectStorage.putObject(key, body, contentType);

    const scan = await this.threatScan.scanBytes(filename, body);
    if (!scan.clean) {
      throw new UnprocessableEntityException(scan.detail ?? 'Media failed threat scan');
    }

    return { key, clean: true };
  }

  async getSignedUrl(key: string, expiresSeconds = 900): Promise<string> {
    return this.objectStorage.getSignedGetUrl(key, expiresSeconds);
  }
}
