import { Injectable } from '@nestjs/common';
import { ThreatScanPort } from '../ports/threat-scan.port';

@Injectable()
export class NoopThreatScanAdapter implements ThreatScanPort {
  async scanBytes(): Promise<{ clean: boolean }> {
    return { clean: true };
  }
}
