import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Injectable, OnModuleInit } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Job, Queue } from 'bullmq';
import { ChartsService } from './charts.service';

const CHARTS_QUEUE = 'charts';
const GLOBAL_CHART_JOB = 'chart-snapshot:global';

@Injectable()
@Processor(CHARTS_QUEUE)
export class ChartSnapshotProcessor extends WorkerHost implements OnModuleInit {
  constructor(
    private readonly charts: ChartsService,
    @InjectQueue(CHARTS_QUEUE) private readonly queue: Queue,
  ) {
    super();
  }

  async onModuleInit() {
    await this.queue.add(
      GLOBAL_CHART_JOB,
      {},
      {
        repeat: {
          every: 10 * 60 * 1000,
        },
        jobId: GLOBAL_CHART_JOB,
      },
    );
  }

  async process(_job: Job) {
    return this.charts.recompute('global');
  }
}
