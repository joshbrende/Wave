import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { IsIn, IsNotEmpty, IsString } from 'class-validator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { OptionalClerkAuthGuard } from '../common/guards/optional-clerk-auth.guard';
import { RateLimit, RateLimitGuard } from '../trust/rate-limit.guard';
import { SharesService } from './shares.service';

type CurrentUserPayload = {
  id?: string;
};

class CreateShareDto {
  @IsString()
  @IsNotEmpty()
  trackId!: string;

  @IsIn(['copy', 'system'])
  channel!: 'copy' | 'system';
}

@Controller('listener/shares')
export class SharesController {
  constructor(private readonly shares: SharesService) {}

  @Post()
  @UseGuards(OptionalClerkAuthGuard, RateLimitGuard)
  @RateLimit({
    limit: 30,
    windowSec: 60 * 60,
    keyPrefix: 'listener:shares',
    includeUserAndIp: true,
  })
  create(
    @CurrentUser() user: CurrentUserPayload | undefined,
    @Body() body: CreateShareDto,
  ) {
    return this.shares.createShare(body, user?.id);
  }
}
