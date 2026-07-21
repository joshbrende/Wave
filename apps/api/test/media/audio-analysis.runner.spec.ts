import { OutputClass } from '@prisma/client';
import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { AudioAnalysisRunner } from '../../src/media/audio-analysis.runner';
import { AudioAnalysisResult } from '../../src/media/ports/audio-analysis.port';

const objectKey = 'creators/creator-1/track-1/audio';
const bytes = Buffer.from('stub-audio-bytes');
const contentHash = createHash('sha256').update(bytes).digest('hex');

const analysisResult: AudioAnalysisResult = {
  status: 'ready',
  analyzerId: 'stub',
  format: 'audio/mpeg',
  durationMs: 180_000,
  sampleRate: 44_100,
  channels: 2,
  bitrate: 320_000,
  integratedLoudnessLufs: -14,
  truePeakDbtp: -1.5,
  clippingRatio: 0,
  dynamicRangeDb: 8,
  silenceHeadMs: 0,
  silenceTailMs: 500,
  bpmEstimated: 120,
  keyEstimated: 'C',
  energyCurveJson: [],
  sectionsJson: [],
  contentHash,
  fingerprint: null,
};

function createRunner(overrides?: {
  job?: { id: string; trackId: string; status: string; attempts: number } | null;
  track?: {
    id: string;
    objectKey: string | null;
    outputClass: OutputClass;
    generationPlatform: { slug: string };
  } | null;
  matchingProfile?: { trackId: string } | null;
}) {
  const jobs: Array<{
    id: string;
    trackId: string;
    status: string;
    attempts: number;
    lastError?: string | null;
  }> = overrides?.job ? [{ ...overrides.job }] : [];

  const prisma = {
    audioAnalysisJob: {
      findFirst: vi.fn(async ({ where, orderBy }) => {
        const pending = jobs
          .filter((job) => job.status === where.status)
          .sort((left, right) => left.id.localeCompare(right.id));
        return pending[0] ?? null;
      }),
      update: vi.fn(async ({ where, data }) => {
        const job = jobs.find((candidate) => candidate.id === where.id);
        if (!job) {
          throw new Error('job not found');
        }

        const patch = { ...data };
        if (patch.attempts && typeof patch.attempts === 'object' && 'increment' in patch.attempts) {
          job.attempts += patch.attempts.increment;
          delete patch.attempts;
        }

        Object.assign(job, patch);
        return job;
      }),
    },
    track: {
      findUnique: vi.fn(async () =>
        overrides?.track ?? {
          id: 'track-1',
          objectKey,
          outputClass: OutputClass.FULL_SONG,
          generationPlatform: { slug: 'suno' },
        },
      ),
      update: vi.fn(async ({ where, data }) => ({
        id: where.id,
        ...data,
      })),
    },
    trackAudioProfile: {
      findFirst: vi.fn(async () => overrides?.matchingProfile ?? null),
      upsert: vi.fn(async ({ create, update }) => ({
        id: 'profile-1',
        ...(create ?? update),
      })),
    },
  };

  const analyzer = {
    analyze: vi.fn(async () => analysisResult),
  };

  const runner = new AudioAnalysisRunner(prisma as never, analyzer as never);

  return { runner, prisma, analyzer, jobs };
}

describe('AudioAnalysisRunner.kick', () => {
  it('does nothing when no pending jobs exist', async () => {
    const { runner, prisma, analyzer } = createRunner({ job: null });

    await runner.kick();

    expect(analyzer.analyze).not.toHaveBeenCalled();
    expect(prisma.trackAudioProfile.upsert).not.toHaveBeenCalled();
  });

  it('processes the oldest pending job and upserts the profile', async () => {
    const { runner, prisma, analyzer, jobs } = createRunner({
      job: { id: 'job-1', trackId: 'track-1', status: 'pending', attempts: 0 },
    });

    await runner.kick();

    expect(analyzer.analyze).toHaveBeenCalledWith(objectKey);
    expect(jobs[0]).toMatchObject({ status: 'completed', attempts: 1 });
    expect(prisma.track.update).toHaveBeenCalledWith({
      where: { id: 'track-1' },
      data: { durationMs: 180_000 },
    });
    expect(prisma.trackAudioProfile.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { trackId: 'track-1' },
        create: expect.objectContaining({
          status: 'ready',
          analyzerId: 'stub',
          contentHash,
          uniquenessStatus: 'clear',
          mixReadiness: 'ready',
        }),
      }),
    );
  });

  it('marks possible_match when another profile shares the content hash', async () => {
    const { runner, prisma } = createRunner({
      job: { id: 'job-1', trackId: 'track-1', status: 'pending', attempts: 0 },
      matchingProfile: { trackId: 'track-other' },
    });

    await runner.kick();

    expect(prisma.trackAudioProfile.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          uniquenessStatus: 'possible_match',
          possibleMatchTrackId: 'track-other',
        }),
      }),
    );
  });

  it('marks the job failed when analysis throws', async () => {
    const { runner, analyzer, jobs } = createRunner({
      job: { id: 'job-1', trackId: 'track-1', status: 'pending', attempts: 0 },
    });
    analyzer.analyze.mockRejectedValueOnce(new Error('analyze failed'));

    await runner.kick();

    expect(jobs[0]).toMatchObject({
      status: 'failed',
      attempts: 1,
      lastError: 'analyze failed',
    });
  });
});

describe('AudioAnalysisRunner.enqueueForTrack', () => {
  it('creates a pending job and profile when none exist', async () => {
    const prisma = {
      audioAnalysisJob: {
        findFirst: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue({ id: 'job-1' }),
      },
      trackAudioProfile: {
        upsert: vi.fn().mockResolvedValue({ id: 'profile-1' }),
      },
    };
    const runner = new AudioAnalysisRunner(prisma as never, { analyze: vi.fn() } as never);

    await runner.enqueueForTrack('track-1');

    expect(prisma.audioAnalysisJob.create).toHaveBeenCalledWith({
      data: { trackId: 'track-1', status: 'pending' },
    });
    expect(prisma.trackAudioProfile.upsert).toHaveBeenCalled();
  });
});
