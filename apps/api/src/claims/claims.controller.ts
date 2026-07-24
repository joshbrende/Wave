import {
  Body,
  Controller,
  Post,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { IsNotEmpty, IsString } from 'class-validator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ClerkAuthGuard } from '../common/guards/clerk-auth.guard';
import { RateLimit } from '../trust/rate-limit.guard';
import { ClaimsService } from './claims.service';

type CurrentUserPayload = {
  id?: string;
};

export class SubmitClaimDto {
  @IsString()
  @IsNotEmpty()
  trackId!: string;
}

@Controller('claims')
@UseGuards(ClerkAuthGuard)
export class ClaimsController {
  constructor(private readonly claims: ClaimsService) {}

  @Post()
  @RateLimit({ limit: 10, windowSec: 60, keyPrefix: 'claims:submit' })
  submit(
    @CurrentUser() user: CurrentUserPayload | undefined,
    @Body() body: SubmitClaimDto,
  ) {
    if (!user?.id) {
      throw new UnauthorizedException();
    }

    return this.claims.submitClaim(user.id, body.trackId);
  }
}
