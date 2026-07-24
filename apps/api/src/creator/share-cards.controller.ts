import {
  Body,
  Controller,
  Post,
  StreamableFile,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { IsIn, IsOptional, IsString } from 'class-validator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ClerkAuthGuard } from '../common/guards/clerk-auth.guard';
import { RateLimit } from '../trust/rate-limit.guard';
import {
  ShareCardsService,
  type ShareMetric,
  type ShareScope,
  type ShareTemplate,
} from './share-cards.service';

type CurrentUserPayload = {
  id?: string;
};

class ShareCardDto {
  @IsIn(['profile', 'track'])
  scope!: ShareScope;

  @IsOptional()
  @IsString()
  trackId?: string;

  @IsIn(['totalStreams', 'totalVotes', 'monthlyListeners'])
  metric!: ShareMetric;

  @IsIn(['milestone', 'trackSpotlight'])
  template!: ShareTemplate;
}

@Controller('creator')
@UseGuards(ClerkAuthGuard)
export class ShareCardsController {
  constructor(private readonly shareCards: ShareCardsService) {}

  @Post('share-cards')
  @RateLimit({ limit: 10, windowSec: 60, keyPrefix: 'creator:share-cards' })
  async create(
    @CurrentUser() user: CurrentUserPayload | undefined,
    @Body() body: ShareCardDto,
  ): Promise<StreamableFile> {
    if (!user?.id) {
      throw new UnauthorizedException();
    }

    const png = await this.shareCards.render(user.id, {
      scope: body.scope,
      trackId: body.trackId,
      metric: body.metric,
      template: body.template,
    });

    return new StreamableFile(png, {
      type: 'image/png',
      disposition: 'attachment; filename="wave-stats.png"',
    });
  }
}
