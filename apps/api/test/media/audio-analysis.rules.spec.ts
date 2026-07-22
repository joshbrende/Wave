import { OutputClass } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import { deriveMixReadiness } from '../../src/media/audio-analysis.rules';

const readyMetrics = {
  integratedLoudnessLufs: -14,
  truePeakDbtp: -1.5,
  clippingRatio: 0,
  durationMs: 180_000,
};

describe('deriveMixReadiness', () => {
  it('returns ready when metrics sit in the ready band', () => {
    const result = deriveMixReadiness({
      outputClass: OutputClass.FULL_SONG,
      ...readyMetrics,
    });

    expect(result.mixReadiness).toBe('ready');
    expect(result.mixNotes).toEqual([]);
  });

  it('flags hot integrated loudness', () => {
    const result = deriveMixReadiness({
      outputClass: OutputClass.FULL_SONG,
      ...readyMetrics,
      integratedLoudnessLufs: -10,
    });

    expect(result.mixReadiness).toBe('needs_attention');
    expect(result.mixNotes.some((note) => note.toLowerCase().includes('hot'))).toBe(true);
  });

  it('flags quiet integrated loudness', () => {
    const result = deriveMixReadiness({
      outputClass: OutputClass.FULL_SONG,
      ...readyMetrics,
      integratedLoudnessLufs: -18,
    });

    expect(result.mixReadiness).toBe('needs_attention');
    expect(result.mixNotes.some((note) => note.toLowerCase().includes('quiet'))).toBe(true);
  });

  it('flags clipping above the negligible threshold', () => {
    const result = deriveMixReadiness({
      outputClass: OutputClass.FULL_SONG,
      ...readyMetrics,
      clippingRatio: 0.01,
    });

    expect(result.mixReadiness).toBe('needs_attention');
    expect(result.mixNotes.some((note) => note.toLowerCase().includes('clipping'))).toBe(true);
  });

  it('flags short duration for full songs', () => {
    const result = deriveMixReadiness({
      outputClass: OutputClass.FULL_SONG,
      ...readyMetrics,
      durationMs: 30_000,
    });

    expect(result.mixReadiness).toBe('needs_attention');
    expect(result.mixNotes.some((note) => note.toLowerCase().includes('45s'))).toBe(true);
  });

  it('flags short duration for drafts with neutral copy', () => {
    const result = deriveMixReadiness({
      outputClass: 'DRAFT',
      ...readyMetrics,
      durationMs: 30_000,
    });

    expect(result.mixReadiness).toBe('needs_attention');
    expect(result.mixNotes.some((note) => note.toLowerCase().includes('clip'))).toBe(true);
  });

  it('flags true peak above the ready ceiling', () => {
    const result = deriveMixReadiness({
      outputClass: OutputClass.FULL_SONG,
      ...readyMetrics,
      truePeakDbtp: -0.5,
    });

    expect(result.mixReadiness).toBe('needs_attention');
    expect(result.mixNotes.some((note) => note.toLowerCase().includes('peak'))).toBe(true);
  });
});
