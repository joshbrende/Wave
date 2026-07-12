import {
  Body,
  Controller,
  Post,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsInt, IsNotEmpty, IsOptional, IsString, Min } from 'class-validator';
import {
  PartnerApiKeyGuard,
  RequestWithPartner,
} from './partner-api-key.guard';
import { PartnersService } from './partners.service';
import { RateLimit, RateLimitGuard } from '../trust/rate-limit.guard';

export class PartnerIngestDto {
  @IsString()
  @IsNotEmpty()
  externalId!: string;

  @IsString()
  @IsNotEmpty()
  title!: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  durationMs?: number;

  @IsString()
  @IsNotEmpty()
  objectKey!: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  creatorExternalId?: string;
}

@Controller('partner')
@UseGuards(PartnerApiKeyGuard)
export class PartnersController {
  constructor(private readonly partners: PartnersService) {}

  @Post('ingest')
  @RateLimit({ limit: 10, windowSec: 60, keyPrefix: 'partner:ingest' })
  @UseGuards(RateLimitGuard)
  ingest(@Req() request: RequestWithPartner, @Body() body: PartnerIngestDto) {
    if (!request.partner) {
      throw new UnauthorizedException();
    }

    return this.partners.ingest(request.partner.id, body, request.ip);
  }
}
