import { Injectable } from '@nestjs/common';
import { AbuseIpPort } from '../ports/abuse-ip.port';

@Injectable()
export class NoopAbuseIpAdapter implements AbuseIpPort {
  async isSuspicious(_ip: string): Promise<boolean> {
    return false;
  }
}
