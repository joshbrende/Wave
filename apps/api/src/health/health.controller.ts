import { Controller, Get, Inject, Res } from '@nestjs/common';
import { Response } from 'express';
import { snapshotServiceEndpoints } from '../common/discovery/service-endpoints';
import { CircuitBreaker } from '../common/resilience/circuit-breaker';
import { REDIS_CIRCUIT_BREAKER } from '../common/resilience/redis-circuit-breaker';
import { HealthService } from './health.service';

@Controller()
export class HealthController {
  constructor(
    @Inject(HealthService)
    private readonly health: HealthService,
    @Inject(REDIS_CIRCUIT_BREAKER)
    private readonly redisCircuit: CircuitBreaker,
  ) {}

  @Get('health')
  check() {
    return { ok: true, service: 'wavelength-api' };
  }

  @Get('ready')
  async ready(@Res({ passthrough: true }) res: Response) {
    const result = await this.health.checkReady();
    res.status(result.ready ? 200 : 503);
    return result;
  }

  @Get('discovery')
  async discovery() {
    const snap = snapshotServiceEndpoints();
    const ready = await this.health.checkReady();
    return {
      service: 'wavelength-api',
      dependencies: {
        postgres: {
          configured: snap.postgres.configured,
          status: ready.checks.postgres,
        },
        redis: {
          configured: snap.redis.configured,
          status: ready.checks.redis,
          circuit: this.redisCircuit.state,
        },
        publicApi: { configured: snap.publicApi.configured },
        mediaCdn: { configured: snap.mediaCdn.configured },
      },
    };
  }
}
