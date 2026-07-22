import {
  Controller,
  Get,
  Param,
  Post,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { ChartsService } from '../charts/charts.service';
import { FreezeStore } from '../charts/freeze-store.service';
import { ClaimsService } from '../claims/claims.service';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { ClerkAuthGuard } from '../common/guards/clerk-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { PartnersService } from '../partners/partners.service';
import { PrismaService } from '../prisma/prisma.service';

type CurrentUserPayload = {
  id?: string;
};

@Controller('admin')
@UseGuards(ClerkAuthGuard, RolesGuard)
export class AdminController {
  constructor(
    private readonly freezeStore: FreezeStore,
    private readonly charts: ChartsService,
    private readonly prisma: PrismaService,
    private readonly claims: ClaimsService,
    private readonly partners: PartnersService,
  ) {}

  @Get('claims/contested')
  @Roles(Role.ADMIN)
  listContestedClaims() {
    return this.claims.listContestedTracks();
  }

  @Get('partners')
  @Roles(Role.ADMIN)
  listPartners() {
    return this.partners.listPartnersSummary();
  }

  @Post('charts/:slug/recompute')
  @Roles(Role.ADMIN)
  async recomputeChart(
    @Param('slug') slug: string,
    @CurrentUser() user: CurrentUserPayload | undefined,
  ) {
    if (!user?.id) {
      throw new UnauthorizedException();
    }

    const result = await this.charts.recompute(slug);
    await this.prisma.auditLog.create({
      data: {
        actorId: user.id,
        action: 'chart.recompute',
        metaJson: { slug, result },
      },
    });

    return { slug, ...result };
  }

  @Post('charts/:slug/freeze')
  @Roles(Role.ADMIN)
  async freezeChart(
    @Param('slug') slug: string,
    @CurrentUser() user: CurrentUserPayload | undefined,
  ) {
    if (!user?.id) {
      throw new UnauthorizedException();
    }

    await this.freezeStore.freeze(slug);
    await this.prisma.auditLog.create({
      data: {
        actorId: user.id,
        action: 'chart.freeze',
        metaJson: { slug },
      },
    });

    return { slug, frozen: true };
  }
}
