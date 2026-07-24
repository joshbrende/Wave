import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsInt, IsNotEmpty, IsString, Min } from 'class-validator';
import { Role } from '@prisma/client';
import { CacheResponse } from '../cache/cache.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ClerkAuthGuard } from '../common/guards/clerk-auth.guard';
import { RateLimit, RateLimitGuard } from '../trust/rate-limit.guard';
import { CommissioningService } from './commissioning.service';

type CurrentUserPayload = {
  id?: string;
  roles?: Role[];
};

export class CastVoteDto {
  @IsString()
  @IsNotEmpty()
  shortlistEntryId!: string;
}

export class CreateBoostDto {
  @IsString()
  @IsNotEmpty()
  shortlistEntryId!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  amountCents!: number;
}

@Controller('commission/campaigns')
@UseGuards(ClerkAuthGuard, RateLimitGuard)
export class CommissioningPublicController {
  constructor(private readonly commissioning: CommissioningService) {}

  @Get('active')
  @CacheResponse({ ttlSec: 15, tags: ['commission:public'] })
  listActiveCampaigns() {
    return this.commissioning.listActiveCampaigns();
  }

  @Get(':id')
  @CacheResponse({
    ttlSec: 15,
    tags: ['commission:public', 'commission:{id}'],
  })
  getCampaign(@Param('id') id: string) {
    return this.commissioning.getCampaign(id);
  }

  @Post(':id/votes')
  @RateLimit({ limit: 10, windowSec: 60, keyPrefix: 'commission:vote' })
  castVote(
    @CurrentUser() user: CurrentUserPayload | undefined,
    @Param('id') id: string,
    @Body() body: CastVoteDto,
  ) {
    return this.commissioning.castVote(id, requireUser(user), body.shortlistEntryId);
  }

  @Post(':id/boosts')
  @RateLimit({ limit: 10, windowSec: 60, keyPrefix: 'commission:boost' })
  createBoost(
    @CurrentUser() user: CurrentUserPayload | undefined,
    @Param('id') id: string,
    @Body() body: CreateBoostDto,
  ) {
    return this.commissioning.createBoost(
      id,
      requireUser(user),
      body.shortlistEntryId,
      body.amountCents,
    );
  }
}

function requireUser(user: CurrentUserPayload | undefined) {
  if (!user?.id) {
    throw new UnauthorizedException();
  }

  return {
    id: user.id,
    roles: user.roles,
  };
}
