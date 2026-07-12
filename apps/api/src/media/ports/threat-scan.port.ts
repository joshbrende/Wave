export const THREAT_SCAN = Symbol('THREAT_SCAN');

export interface ThreatScanPort {
  scanBytes(filename: string, bytes: Buffer): Promise<{ clean: boolean; detail?: string }>;
}
