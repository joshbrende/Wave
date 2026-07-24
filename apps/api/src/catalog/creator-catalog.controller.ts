import {
  Controller,
  Get,
  Param,
  Query,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { ClaimsService } from '../claims/claims.service';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ClerkAuthGuard } from '../common/guards/clerk-auth.guard';
import { CatalogService } from './catalog.service';

type CurrentUserPayload = {
  id?: string;
};

@Controller('creator')
@UseGuards(ClerkAuthGuard)
export class CreatorCatalogController {
  constructor(
    private readonly catalog: CatalogService,
    private readonly claims: ClaimsService,
  ) {}

  @Get('tracks')
  listTracks(@CurrentUser() user: CurrentUserPayload | undefined) {
    if (!user?.id) {
      throw new UnauthorizedException();
    }

    return this.catalog.listCreatorTracks(user.id);
  }

  @Get('tracks/:id')
  getTrack(
    @CurrentUser() user: CurrentUserPayload | undefined,
    @Param('id') trackId: string,
  ) {
    if (!user?.id) {
      throw new UnauthorizedException();
    }

    return this.catalog.getCreatorTrack(user.id, trackId);
  }

  @Get('stats')
  getStats(
    @CurrentUser() user: CurrentUserPayload | undefined,
    @Query('trackId') trackId?: string,
  ) {
    if (!user?.id) {
      throw new UnauthorizedException();
    }

    return this.catalog.getCreatorStats(user.id, trackId);
  }

  @Get('payouts')
  getPayouts(@CurrentUser() user: CurrentUserPayload | undefined) {
    if (!user?.id) {
      throw new UnauthorizedException();
    }

    return this.catalog.getCreatorPayouts(user.id);
  }

  @Get('inbox')
  listInbox(@CurrentUser() user: CurrentUserPayload | undefined) {
    if (!user?.id) {
      throw new UnauthorizedException();
    }

    return this.catalog.listCreatorInbox();
  }

  @Get('claims')
  listClaims(@CurrentUser() user: CurrentUserPayload | undefined) {
    if (!user?.id) {
      throw new UnauthorizedException();
    }

    return this.claims.listClaimsForUser(user.id);
  }
}
