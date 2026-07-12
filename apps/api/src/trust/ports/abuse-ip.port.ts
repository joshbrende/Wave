export const ABUSE_IP = Symbol('ABUSE_IP');

export interface AbuseIpPort {
  isSuspicious(ip: string): Promise<boolean>;
}
