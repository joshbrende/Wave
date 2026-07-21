import { MixReadiness, OutputClass } from '@prisma/client';

export const LUFS_READY_MIN = -16.0;
export const LUFS_READY_MAX = -11.0;
export const TRUE_PEAK_READY_MAX = -1.0;
export const CLIPPING_NEGLIGIBLE_MAX = 0.001;
export const SHORT_DURATION_MS = 45_000;

export type MixReadinessInput = {
  outputClass: OutputClass | 'DRAFT';
  integratedLoudnessLufs: number | null;
  truePeakDbtp: number | null;
  clippingRatio: number | null;
  durationMs: number | null;
};

export function deriveMixReadiness(input: MixReadinessInput): {
  mixReadiness: MixReadiness;
  mixNotes: string[];
} {
  const mixNotes: string[] = [];

  if (input.integratedLoudnessLufs === null) {
    mixNotes.push('Integrated loudness is unavailable');
  } else if (input.integratedLoudnessLufs > LUFS_READY_MAX) {
    mixNotes.push('Integrated loudness is above the ready range (hot)');
  } else if (input.integratedLoudnessLufs < LUFS_READY_MIN) {
    mixNotes.push('Integrated loudness is below the ready range (quiet)');
  }

  if (input.truePeakDbtp === null) {
    mixNotes.push('True peak is unavailable');
  } else if (input.truePeakDbtp > TRUE_PEAK_READY_MAX) {
    mixNotes.push('True peak exceeds −1.0 dBTP');
  }

  if (input.clippingRatio === null) {
    mixNotes.push('Clipping ratio is unavailable');
  } else if (input.clippingRatio >= CLIPPING_NEGLIGIBLE_MAX) {
    mixNotes.push('Clipping detected in the signal');
  }

  if (input.durationMs !== null && input.durationMs < SHORT_DURATION_MS) {
    if (input.outputClass === 'DRAFT') {
      mixNotes.push('Duration under 45s — confirm this is not a clip');
    } else if (input.outputClass === OutputClass.FULL_SONG) {
      mixNotes.push('Duration under 45s for a full song — confirm this is intentional');
    }
  }

  return {
    mixReadiness: mixNotes.length === 0 ? MixReadiness.ready : MixReadiness.needs_attention,
    mixNotes,
  };
}
