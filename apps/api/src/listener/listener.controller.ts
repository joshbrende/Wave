import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Inject,
  Post,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsInt, IsNotEmpty, IsString, Max, Min } from 'class-validator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ClerkAuthGuard } from '../common/guards/clerk-auth.guard';
import { RateLimit } from '../trust/rate-limit.guard';
import { ListenerService } from './listener.service';

type CurrentUserPayload = {
  id?: string;
};

export class ToggleSaveDto {
  @IsString()
  @IsNotEmpty()
  trackId!: string;
}

export class RateTrackDto {
  @IsString()
  @IsNotEmpty()
  trackId!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  score!: number;
}

export class ToggleFollowDto {
  @IsString()
  @IsNotEmpty()
  creatorProfileId!: string;
}

@Controller('listener')
@UseGuards(ClerkAuthGuard)
export class ListenerController {
  constructor(
    @Inject(ListenerService)
    private readonly listener: ListenerService,
  ) {}

  @Post('saves')
  @RateLimit({ limit: 60, windowSec: 60, keyPrefix: 'listener:saves' })
  toggleSave(
    @CurrentUser() user: CurrentUserPayload | undefined,
    @Body() body: ToggleSaveDto,
  ) {
    return this.listener.toggleSave(requireUserId(user), body.trackId);
  }

  @Get('saves')
  listSaves(@CurrentUser() user: CurrentUserPayload | undefined) {
    return this.listener.listSaves(requireUserId(user));
  }

  @Post('ratings')
  @RateLimit({ limit: 60, windowSec: 60, keyPrefix: 'listener:ratings' })
  rateTrack(
    @CurrentUser() user: CurrentUserPayload | undefined,
    @Body() body: RateTrackDto,
  ) {
    assertValidRatingScore(body.score);
    return this.listener.rateTrack(requireUserId(user), body.trackId, body.score);
  }

  @Post('follows')
  @RateLimit({ limit: 60, windowSec: 60, keyPrefix: 'listener:follows' })
  toggleFollow(
    @CurrentUser() user: CurrentUserPayload | undefined,
    @Body() body: ToggleFollowDto,
  ) {
    return this.listener.toggleFollow(
      requireUserId(user),
      body.creatorProfileId,
    );
  }

  @Get('follows')
  listFollows(@CurrentUser() user: CurrentUserPayload | undefined) {
    return this.listener.listFollows(requireUserId(user));
  }
}

function requireUserId(user: CurrentUserPayload | undefined) {
  if (!user?.id) {
    throw new UnauthorizedException();
  }

  return user.id;
}

function assertValidRatingScore(score: number) {
  if (!Number.isInteger(score) || score < 1 || score > 5) {
    throw new BadRequestException('Rating score must be between 1 and 5');
  }
}
