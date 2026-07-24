import { Controller, Get, Inject, Res } from '@nestjs/common';
import { Response } from 'express';
import { HealthService } from './health.service';

@Controller()
export class HealthController {
  constructor(
    @Inject(HealthService)
    private readonly health: HealthService,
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
}
