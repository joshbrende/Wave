import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ThreatScanPort } from '../ports/threat-scan.port';

@Injectable()
export class VirusTotalScanAdapter implements ThreatScanPort {
  private readonly apiKey?: string;

  constructor(config: ConfigService) {
    this.apiKey = config.get<string>('VIRUSTOTAL_API_KEY');
  }

  async scanBytes(_filename: string, bytes: Buffer): Promise<{ clean: boolean; detail?: string }> {
    if (!this.apiKey) {
      return { clean: true };
    }

    const sha256 = createHash('sha256').update(bytes).digest('hex');
    const response = await fetch(`https://www.virustotal.com/api/v3/files/${sha256}`, {
      headers: {
        accept: 'application/json',
        'x-apikey': this.apiKey,
      },
    });

    if (response.status === 404) {
      return { clean: true, detail: 'vt-not-found' };
    }

    if (!response.ok) {
      throw new Error(`VirusTotal scan lookup failed: ${response.status}`);
    }

    const payload = (await response.json()) as {
      data?: {
        attributes?: {
          last_analysis_stats?: {
            malicious?: number;
            suspicious?: number;
          };
        };
      };
    };
    const stats = payload.data?.attributes?.last_analysis_stats;
    const malicious = stats?.malicious ?? 0;
    const suspicious = stats?.suspicious ?? 0;

    if (malicious > 0 || suspicious > 0) {
      return {
        clean: false,
        detail: `vt-malicious:${malicious};vt-suspicious:${suspicious}`,
      };
    }

    return { clean: true, detail: 'vt-clean' };
  }
}
