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
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';
import { Role } from '@prisma/client';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { ClerkAuthGuard } from '../common/guards/clerk-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { CommissioningService } from './commissioning.service';

type CurrentUserPayload = {
  id?: string;
};

class ShortlistEntryDto {
  @IsString()
  @IsNotEmpty()
  displayName!: string;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  sortOrder!: number;

  @IsOptional()
  @IsBoolean()
  preCommitted?: boolean;
}

export class CreateCampaignDto {
  @IsString()
  @IsNotEmpty()
  trackId!: string;

  @IsArray()
  @ArrayMinSize(3)
  @ArrayMaxSize(5)
  @ValidateNested({ each: true })
  @Type(() => ShortlistEntryDto)
  shortlist!: ShortlistEntryDto[];

  @IsOptional()
  @IsDateString()
  votingClosesAt?: string;
}

export class ReleaseCampaignDto {
  @IsString()
  @IsNotEmpty()
  releaseTitle!: string;

  @IsOptional()
  @IsString()
  objectKey?: string;
}

@Controller('admin/commission')
@UseGuards(ClerkAuthGuard, RolesGuard)
export class CommissioningAdminController {
  constructor(private readonly commissioning: CommissioningService) {}

  @Get('campaigns')
  @Roles(Role.ADMIN)
  listCampaigns() {
    return this.commissioning.listAdminCampaigns();
  }

  @Get('campaigns/:id')
  @Roles(Role.ADMIN)
  getCampaign(@Param('id') id: string) {
    return this.commissioning.getAdminCampaign(id);
  }

  @Post('campaigns')
  @Roles(Role.ADMIN)
  createCampaign(
    @CurrentUser() user: CurrentUserPayload | undefined,
    @Body() body: CreateCampaignDto,
  ) {
    requireUserId(user);
    return this.commissioning.createCampaign({
      trackId: body.trackId,
      shortlist: body.shortlist,
      votingClosesAt: body.votingClosesAt
        ? new Date(body.votingClosesAt)
        : undefined,
    });
  }

  @Post('campaigns/:id/close')
  @Roles(Role.ADMIN)
  closeCampaign(
    @CurrentUser() user: CurrentUserPayload | undefined,
    @Param('id') id: string,
  ) {
    requireUserId(user);
    return this.commissioning.closeCampaign(id);
  }

  @Post('campaigns/:id/decline')
  @Roles(Role.ADMIN)
  declineWinner(
    @CurrentUser() user: CurrentUserPayload | undefined,
    @Param('id') id: string,
  ) {
    requireUserId(user);
    return this.commissioning.declineWinner(id);
  }

  @Post('campaigns/:id/start-production')
  @Roles(Role.ADMIN)
  startProduction(
    @CurrentUser() user: CurrentUserPayload | undefined,
    @Param('id') id: string,
  ) {
    requireUserId(user);
    return this.commissioning.startProduction(id);
  }

  @Post('campaigns/:id/void')
  @Roles(Role.ADMIN)
  voidCampaign(
    @CurrentUser() user: CurrentUserPayload | undefined,
    @Param('id') id: string,
  ) {
    requireUserId(user);
    return this.commissioning.voidCampaign(id);
  }

  @Post('campaigns/:id/shortlist/:entryId/invite')
  @Roles(Role.ADMIN)
  markInvited(
    @CurrentUser() user: CurrentUserPayload | undefined,
    @Param('id') id: string,
    @Param('entryId') entryId: string,
  ) {
    requireUserId(user);
    return this.commissioning.markShortlistInvited(id, entryId);
  }

  @Post('campaigns/:id/shortlist/:entryId/pre-commit')
  @Roles(Role.ADMIN)
  setPreCommitted(
    @CurrentUser() user: CurrentUserPayload | undefined,
    @Param('id') id: string,
    @Param('entryId') entryId: string,
    @Body() body: { preCommitted?: boolean },
  ) {
    requireUserId(user);
    return this.commissioning.setShortlistPreCommitted(
      id,
      entryId,
      body.preCommitted !== false,
    );
  }

  @Post('campaigns/:id/release')
  @Roles(Role.ADMIN)
  releaseCampaign(
    @CurrentUser() user: CurrentUserPayload | undefined,
    @Param('id') id: string,
    @Body() body: ReleaseCampaignDto,
  ) {
    requireUserId(user);
    return this.commissioning.releaseCampaign(id, body);
  }
}

function requireUserId(user: CurrentUserPayload | undefined) {
  if (!user?.id) {
    throw new UnauthorizedException();
  }

  return user.id;
}
