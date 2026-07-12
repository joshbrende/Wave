import {
  Controller,
  Get,
  Param,
  Post,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ClerkAuthGuard } from '../common/guards/clerk-auth.guard';
import { CatalogService } from './catalog.service';
import { CategoryService } from './category.service';

type CurrentUserPayload = {
  id?: string;
  roles?: Role[];
};

@Controller('catalog')
export class CatalogController {
  constructor(
    private readonly catalog: CatalogService,
    private readonly categories: CategoryService,
  ) {}

  @Get('categories')
  listCategories() {
    return this.categories.list();
  }

  @Post('tracks/:id/publish')
  @UseGuards(ClerkAuthGuard)
  publishTrack(
    @Param('id') trackId: string,
    @CurrentUser() user: CurrentUserPayload | undefined,
  ) {
    if (!user?.id) {
      throw new UnauthorizedException();
    }

    return this.catalog.publishTrack(trackId, {
      id: user.id,
      roles: user.roles,
    });
  }
}
