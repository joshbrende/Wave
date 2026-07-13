import {
  Controller,
  Get,
  Inject,
  Param,
  Post,
  Query,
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

type CatalogTracksQuery = {
  category?: string;
  q?: string;
  limit?: string;
};

@Controller('catalog')
export class CatalogController {
  constructor(
    @Inject(CatalogService)
    private readonly catalog: CatalogService,
    @Inject(CategoryService)
    private readonly categories: CategoryService,
  ) {}

  @Get('categories')
  listCategories() {
    return this.categories.list();
  }

  @Get('tracks')
  listTracks(@Query() query: CatalogTracksQuery) {
    return this.catalog.listPublishedTracks({
      category: query.category,
      q: query.q,
      limit: parseOptionalLimit(query.limit),
    });
  }

  @Get('tracks/:id')
  getTrack(@Param('id') trackId: string) {
    return this.catalog.getPublishedTrack(trackId);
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

function parseOptionalLimit(value?: string) {
  if (!value) {
    return undefined;
  }

  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : undefined;
}
