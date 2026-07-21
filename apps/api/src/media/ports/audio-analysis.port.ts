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

export function assertAudioAnalyzerConfigured(): 'stub' | 'ffmpeg' {
  const provider = resolveAudioAnalyzer();
  if (provider === 'ffmpeg') {
    throw new Error('AUDIO_ANALYZER=ffmpeg is not configured yet');
  }

  const nodeEnv = process.env.NODE_ENV?.trim().toLowerCase();
  const allowStub = process.env.AUDIO_ANALYZER_ALLOW_STUB === '1';
  if (nodeEnv === 'production' && !allowStub) {
    throw new Error(
      'AUDIO_ANALYZER resolves to stub in production. Set AUDIO_ANALYZER=ffmpeg when available, or set AUDIO_ANALYZER=stub with AUDIO_ANALYZER_ALLOW_STUB=1 for emergency use only.',
    );
  }

  return provider;
}
