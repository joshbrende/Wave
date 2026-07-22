import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { UniquenessStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { deriveMixReadiness } from './audio-analysis.rules';
import { AUDIO_ANALYZER, AudioAnalysisPort } from './ports/audio-analysis.port';

const DRAIN_INTERVAL_MS = 10_000;

@Injectable()
export class AudioAnalysisRunner implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AudioAnalysisRunner.name);
  private drainTimer?: NodeJS.Timeout;
  private draining = false;

  constructor(
    private readonly prisma: PrismaService,
    @Inject(AUDIO_ANALYZER) private readonly analyzer: AudioAnalysisPort,
  ) {}

  onModuleInit() {
    this.drainTimer = setInterval(() => {
      void this.kick();
    }, DRAIN_INTERVAL_MS);
  }

  onModuleDestroy() {
    if (this.drainTimer) {
      clearInterval(this.drainTimer);
    }
  }

  async enqueueForTrack(trackId: string) {
    const pendingJob = await this.prisma.audioAnalysisJob.findFirst({
      where: { trackId, status: { in: ['pending', 'running'] } },
      select: { id: true },
    });

    if (!pendingJob) {
      await this.prisma.audioAnalysisJob.create({
        data: { trackId, status: 'pending' },
      });
    }

    await this.prisma.trackAudioProfile.upsert({
      where: { trackId },
      create: {
        trackId,
        status: 'pending',
        analyzerId: 'pending',
        uniquenessStatus: 'pending',
        mixReadiness: 'pending',
      },
      update: {
        status: 'pending',
        analyzerId: 'pending',
        uniquenessStatus: 'pending',
        mixReadiness: 'pending',
        errorMessage: null,
      },
    });
  }

  async kick() {
    if (this.draining) {
      return;
    }

    this.draining = true;
    try {
      await this.processNextJob();
    } finally {
      this.draining = false;
    }
  }

  private async processNextJob() {
    const job = await this.prisma.audioAnalysisJob.findFirst({
      where: { status: 'pending' },
      orderBy: { createdAt: 'asc' },
    });

    if (!job) {
      return;
    }

    await this.prisma.audioAnalysisJob.update({
      where: { id: job.id },
      data: { status: 'running' },
    });

    try {
      const track = await this.prisma.track.findUnique({
        where: { id: job.trackId },
        select: {
          id: true,
          objectKey: true,
          outputClass: true,
          generationPlatform: { select: { slug: true } },
        },
      });

      if (!track?.objectKey) {
        throw new Error('Track is missing objectKey for analysis');
      }

      const result = await this.analyzer.analyze(track.objectKey);
      const mixClass =
        track.generationPlatform.slug === 'wave-draft' ? ('DRAFT' as const) : track.outputClass;
      const mix = deriveMixReadiness({
        outputClass: mixClass,
        integratedLoudnessLufs: result.integratedLoudnessLufs,
        truePeakDbtp: result.truePeakDbtp,
        clippingRatio: result.clippingRatio,
        durationMs: result.durationMs ?? null,
      });

      const matchingProfile = await this.prisma.trackAudioProfile.findFirst({
        where: {
          contentHash: result.contentHash,
          trackId: { not: track.id },
        },
        select: { trackId: true },
      });

      const uniquenessStatus = matchingProfile
        ? UniquenessStatus.possible_match
        : UniquenessStatus.clear;
      const profileData = {
        status: result.status,
        analyzerId: result.analyzerId,
        format: result.format,
        durationMs: result.durationMs,
        sampleRate: result.sampleRate,
        channels: result.channels,
        bitrate: result.bitrate,
        integratedLoudnessLufs: result.integratedLoudnessLufs,
        truePeakDbtp: result.truePeakDbtp,
        clippingRatio: result.clippingRatio,
        dynamicRangeDb: result.dynamicRangeDb,
        silenceHeadMs: result.silenceHeadMs,
        silenceTailMs: result.silenceTailMs,
        bpmEstimated: result.bpmEstimated,
        keyEstimated: result.keyEstimated,
        energyCurveJson: result.energyCurveJson ?? undefined,
        sectionsJson: result.sectionsJson ?? undefined,
        contentHash: result.contentHash,
        fingerprint: result.fingerprint,
        uniquenessStatus,
        possibleMatchTrackId: matchingProfile?.trackId ?? null,
        mixReadiness: mix.mixReadiness,
        mixNotesJson: mix.mixNotes,
        analyzedAt: new Date(),
        errorMessage: null,
      };

      await this.prisma.trackAudioProfile.upsert({
        where: { trackId: track.id },
        create: {
          trackId: track.id,
          ...profileData,
        },
        update: profileData,
      });

      if (result.durationMs !== undefined) {
        await this.prisma.track.update({
          where: { id: track.id },
          data: { durationMs: result.durationMs },
        });
      }

      await this.prisma.audioAnalysisJob.update({
        where: { id: job.id },
        data: {
          status: 'completed',
          attempts: { increment: 1 },
          lastError: null,
        },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Audio analysis failed';
      this.logger.warn(`Audio analysis job ${job.id} failed: ${message}`);

      await this.prisma.audioAnalysisJob.update({
        where: { id: job.id },
        data: {
          status: 'failed',
          attempts: { increment: 1 },
          lastError: message,
        },
      });

      await this.prisma.trackAudioProfile.upsert({
        where: { trackId: job.trackId },
        create: {
          trackId: job.trackId,
          status: 'failed',
          analyzerId: 'failed',
          uniquenessStatus: 'pending',
          mixReadiness: 'failed',
          errorMessage: message,
        },
        update: {
          status: 'failed',
          mixReadiness: 'failed',
          errorMessage: message,
        },
      });
    }
  }
}
