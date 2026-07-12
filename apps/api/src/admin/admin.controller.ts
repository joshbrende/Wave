import {
  Controller,
  Param,
  Post,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { FreezeStore } from '../charts/freeze-store.service';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { ClerkAuthGuard } from '../common/guards/clerk-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { PrismaService } from '../prisma/prisma.service';

type CurrentUserPayload = {
  id?: string;
};

@Controller('admin')
@UseGuards(ClerkAuthGuard, RolesGuard)
export class AdminController {
  constructor(
    private readonly freezeStore: FreezeStore,
    private readonly prisma: PrismaService,
  ) {}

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
