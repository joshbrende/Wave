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
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ClerkAuthGuard } from '../common/guards/clerk-auth.guard';
import { RateLimit } from '../trust/rate-limit.guard';
import { PlaybackService } from './playback.service';

type CurrentUserPayload = {
  id?: string;
};

export class CreatePlaybackSessionDto {
  @IsString()
  @IsNotEmpty()
  trackId!: string;
}

export class RecordPlaybackEventDto {
  @IsString()
  @IsNotEmpty()
  trackId!: string;

  @IsString()
  @IsNotEmpty()
  sessionId!: string;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  progressMs!: number;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  deviceHash?: string;
}

@Controller('playback')
@UseGuards(ClerkAuthGuard)
export class PlaybackController {
  constructor(private readonly playback: PlaybackService) {}

  @Post('sessions')
  @RateLimit({ limit: 30, windowSec: 60, keyPrefix: 'playback:sessions' })
  createSession(
    @CurrentUser() user: CurrentUserPayload | undefined,
    @Body() body: CreatePlaybackSessionDto,
  ) {
    if (!user?.id) {
      throw new UnauthorizedException();
    }

    return this.playback.createSession(user.id, body.trackId);
  }

  @Post('events')
  @RateLimit({ limit: 60, windowSec: 60, keyPrefix: 'playback:events' })
  recordEvent(
    @CurrentUser() user: CurrentUserPayload | undefined,
    @Req() request: { ip?: string },
    @Body() body: RecordPlaybackEventDto,
  ) {
    if (!user?.id) {
      throw new UnauthorizedException();
    }

    return this.playback.recordEvent({
      userId: user.id,
      trackId: body.trackId,
      sessionId: body.sessionId,
      progressMs: body.progressMs,
      deviceHash: body.deviceHash,
      requestIp: request.ip,
    });
  }
}
