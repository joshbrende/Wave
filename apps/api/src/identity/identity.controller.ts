import {
  Body,
  Controller,
  Get,
  Patch,
  Post,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ClerkAuthGuard } from '../common/guards/clerk-auth.guard';
import { IdentityService } from './identity.service';

type CurrentUserPayload = {
  id?: string;
  roles?: Role[];
};

type CreatorProfileDto = {
  bio?: string | null;
  dayJob?: string | null;
};

@Controller('me')
export class IdentityController {
  constructor(private readonly identity: IdentityService) {}

  @Get()
  @UseGuards(ClerkAuthGuard)
  me(@CurrentUser() user: CurrentUserPayload | undefined) {
    if (!user?.id) {
      throw new UnauthorizedException();
    }

    return this.identity.getMe({ id: user.id });
  }

  @Post('creator-profile')
  @UseGuards(ClerkAuthGuard)
  upsertCreatorProfile(
    @CurrentUser() user: CurrentUserPayload | undefined,
    @Body() body: CreatorProfileDto,
  ) {
    if (!user?.id || !user.roles) {
      throw new UnauthorizedException();
    }

    return this.identity.upsertCreatorProfile(
      { id: user.id, roles: user.roles },
      body,
    );
  }

  @Patch('creator-profile')
  @UseGuards(ClerkAuthGuard)
  updateCreatorProfile(
    @CurrentUser() user: CurrentUserPayload | undefined,
    @Body() body: CreatorProfileDto,
  ) {
    if (!user?.id) {
      throw new UnauthorizedException();
    }

    return this.identity.updateCreatorProfile({ id: user.id }, body);
  }
}
