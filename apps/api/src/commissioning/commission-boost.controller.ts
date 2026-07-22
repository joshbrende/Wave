import {
  Controller,
  Get,
  Param,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ClerkAuthGuard } from '../common/guards/clerk-auth.guard';
import { CommissioningService } from './commissioning.service';

type CurrentUserPayload = {
  id?: string;
  roles?: Role[];
};

@Controller('commission/boosts')
@UseGuards(ClerkAuthGuard)
export class CommissionBoostController {
  constructor(private readonly commissioning: CommissioningService) {}

  @Get(':boostId')
  getBoost(
    @CurrentUser() user: CurrentUserPayload | undefined,
    @Param('boostId') boostId: string,
  ) {
    if (!user?.id) {
      throw new UnauthorizedException();
    }

    return this.commissioning.getBoostForUser(boostId, user.id);
  }
}
