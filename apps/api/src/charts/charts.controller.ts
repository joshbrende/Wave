import { Controller, Get, Param } from '@nestjs/common';
import { ChartsService } from './charts.service';

@Controller('charts')
export class ChartsController {
  constructor(private readonly charts: ChartsService) {}

  @Get(':slug')
  latest(@Param('slug') slug: string) {
    return this.charts.latest(slug);
  }
}
