import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { OutputClass, Role } from '@prisma/client';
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
  outputClass?: string;
  generationPlatform?: string;
};

type UpdateTrackCharacteristicsDto = {
  outputClass?: string;
  generationPlatform?: string;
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

  @Get('platforms')
  listPlatforms() {
    return this.catalog.listGenerationPlatforms();
  }

  @Get('tracks')
  listTracks(@Query() query: CatalogTracksQuery) {
    return this.catalog.listPublishedTracks({
      category: query.category,
      q: query.q,
      limit: parseOptionalLimit(query.limit),
      outputClass: parseOptionalOutputClass(query.outputClass),
      generationPlatform: query.generationPlatform,
    });
  }

  @Get('tracks/:id')
  getTrack(@Param('id') trackId: string) {
    return this.catalog.getPublishedTrack(trackId);
  }

  @Patch('tracks/:id/characteristics')
  @UseGuards(ClerkAuthGuard)
  updateCharacteristics(
    @Param('id') trackId: string,
    @CurrentUser() user: CurrentUserPayload | undefined,
    @Body() body: UpdateTrackCharacteristicsDto,
  ) {
    if (!user?.id) {
      throw new UnauthorizedException();
    }

    if (!body.generationPlatform) {
      throw new BadRequestException('generationPlatform is required');
    }

    return this.catalog.updateTrackCharacteristics(
      trackId,
      { id: user.id, roles: user.roles },
      {
        outputClass: parseRequiredOutputClass(body.outputClass),
        generationPlatform: body.generationPlatform,
      },
    );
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

function parseOptionalOutputClass(value?: string): OutputClass | undefined {
  if (!value) {
    return undefined;
  }

  if (!Object.values(OutputClass).includes(value as OutputClass)) {
    throw new BadRequestException('Invalid outputClass');
  }

  return value as OutputClass;
}

function parseRequiredOutputClass(value?: string): OutputClass {
  const outputClass = parseOptionalOutputClass(value);

  if (!outputClass) {
    throw new BadRequestException('outputClass is required');
  }

  return outputClass;
}
