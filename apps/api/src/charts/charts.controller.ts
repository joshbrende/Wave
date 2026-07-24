import { Controller, Get, Param } from '@nestjs/common';
import { CacheResponse } from '../cache/cache.decorator';
import { ChartsService } from './charts.service';

@Controller('charts')
export class ChartsController {
  constructor(private readonly charts: ChartsService) {}

  @Get(':slug')
  @CacheResponse({ ttlSec: 30, tags: ['charts', 'charts:{slug}'] })
  latest(@Param('slug') slug: string) {
    return this.charts.latest(slug);
  }
}
