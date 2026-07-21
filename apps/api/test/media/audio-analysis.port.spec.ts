import { afterEach, describe, expect, it } from 'vitest';
import { assertAudioAnalyzerConfigured } from '../../src/media/ports/audio-analysis.port';

describe('assertAudioAnalyzerConfigured', () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it('allows stub analyzer outside production', () => {
    process.env.NODE_ENV = 'development';
    delete process.env.AUDIO_ANALYZER;
    delete process.env.AUDIO_ANALYZER_ALLOW_STUB;

    expect(assertAudioAnalyzerConfigured()).toBe('stub');
  });

  it('rejects stub analyzer in production unless emergency override is set', () => {
    process.env.NODE_ENV = 'production';
    process.env.AUDIO_ANALYZER = 'stub';
    delete process.env.AUDIO_ANALYZER_ALLOW_STUB;

    expect(() => assertAudioAnalyzerConfigured()).toThrow(/stub in production/i);
  });

  it('allows stub analyzer in production with emergency override', () => {
    process.env.NODE_ENV = 'production';
    process.env.AUDIO_ANALYZER = 'stub';
    process.env.AUDIO_ANALYZER_ALLOW_STUB = '1';

    expect(assertAudioAnalyzerConfigured()).toBe('stub');
  });

  it('rejects ffmpeg until the adapter is implemented', () => {
    process.env.NODE_ENV = 'development';
    process.env.AUDIO_ANALYZER = 'ffmpeg';

    expect(() => assertAudioAnalyzerConfigured()).toThrow(/ffmpeg is not configured/i);
  });
});
