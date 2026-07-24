import { Controller, Get, Inject, Param, Post, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ClerkAuthGuard } from '../common/guards/clerk-auth.guard';
import { OptionalClerkAuthGuard } from '../common/guards/optional-clerk-auth.guard';
import { RateLimit } from '../trust/rate-limit.guard';
import { TrackVotesService } from './track-votes.service';

type CurrentUserPayload = {
  id?: string;
};

@Controller('listener/tracks')
export class TrackVotesController {
  constructor(
    @Inject(TrackVotesService)
    private readonly trackVotes: TrackVotesService,
  ) {}

  @Post(':id/votes')
  @UseGuards(ClerkAuthGuard)
  @RateLimit({ limit: 20, windowSec: 60, keyPrefix: 'listener:votes' })
  cast(
    @Param('id') id: string,
    @CurrentUser() user: CurrentUserPayload | undefined,
  ) {
    return this.trackVotes.cast(id, user!.id!);
  }

  @Get(':id/votes')
  @UseGuards(OptionalClerkAuthGuard)
  getStatus(
    @Param('id') id: string,
    @CurrentUser() user: CurrentUserPayload | undefined,
  ) {
    return this.trackVotes.getStatus(id, user?.id);
  }
}
