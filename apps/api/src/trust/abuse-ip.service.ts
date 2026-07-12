import { Inject, Injectable } from '@nestjs/common';
import { ABUSE_IP, AbuseIpPort } from './ports/abuse-ip.port';

@Injectable()
export class AbuseIpService {
  constructor(@Inject(ABUSE_IP) private readonly abuseIp: AbuseIpPort) {}

  isSuspicious(ip: string): Promise<boolean> {
    return this.abuseIp.isSuspicious(ip);
  }
}
