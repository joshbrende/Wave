import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AbuseIpPort } from '../ports/abuse-ip.port';

type AbuseIpDbResponse = {
  data?: {
    abuseConfidenceScore?: number;
  };
};

@Injectable()
export class AbuseIpDbAdapter implements AbuseIpPort {
  private readonly apiKey?: string;
  private readonly threshold: number;

  constructor(config: ConfigService) {
    this.apiKey = config.get<string>('ABUSEIPDB_API_KEY');
    this.threshold = Number(config.get<string>('ABUSEIPDB_SCORE_THRESHOLD') ?? 50);
  }

  async isSuspicious(ip: string): Promise<boolean> {
    if (!this.apiKey) {
      return false;
    }

    try {
      const params = new URLSearchParams({
        ipAddress: ip,
        maxAgeInDays: '90',
      });
      const response = await fetch(
        `https://api.abuseipdb.com/api/v2/check?${params.toString()}`,
        {
          headers: {
            accept: 'application/json',
            key: this.apiKey,
          },
        },
      );

      if (!response.ok) {
        return false;
      }

      const payload = (await response.json()) as AbuseIpDbResponse;
      const score = payload.data?.abuseConfidenceScore ?? 0;

      return score >= this.threshold;
    } catch {
      return false;
    }
  }
}
