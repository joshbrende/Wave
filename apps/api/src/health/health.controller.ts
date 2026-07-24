import { Controller, Get } from '@nestjs/common';
import { SkipRateLimit } from '../trust/rate-limit.guard';

@Controller('health')
@SkipRateLimit()
export class HealthController {
  @Get()
  check() {
    return { ok: true, service: 'wavelength-api' };
  }
}
