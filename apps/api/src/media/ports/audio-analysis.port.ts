export const AUDIO_ANALYZER = Symbol('AUDIO_ANALYZER');

export type AudioAnalysisResult = {
  status: 'ready';
  analyzerId: string;
  format?: string;
  durationMs?: number;
  sampleRate?: number;
  channels?: number;
  bitrate?: number;
  integratedLoudnessLufs: number;
  truePeakDbtp: number;
  clippingRatio: number;
  dynamicRangeDb?: number;
  silenceHeadMs?: number;
  silenceTailMs?: number;
  bpmEstimated?: number;
  keyEstimated?: string;
  energyCurveJson?: unknown;
  sectionsJson?: unknown;
  contentHash: string;
  fingerprint?: string | null;
};

export interface AudioAnalysisPort {
  analyze(objectKey: string): Promise<AudioAnalysisResult>;
}

export function resolveAudioAnalyzer(): 'stub' | 'ffmpeg' {
  const configured = process.env.AUDIO_ANALYZER?.trim().toLowerCase();
  if (configured === 'ffmpeg' || configured === 'stub') {
    return configured;
  }

  return 'stub';
}
