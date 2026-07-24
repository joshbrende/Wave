import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Inject,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { OutputClass, Role } from '@prisma/client';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ClerkAuthGuard } from '../common/guards/clerk-auth.guard';
import { RateLimit } from '../trust/rate-limit.guard';
import { CatalogService } from './catalog.service';
import { CategoryService } from './category.service';
import { CatalogUploadService } from './catalog-upload.service';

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

type UploadIntentDto = {
  contentType?: string;
  byteSize?: number;
};

type ConfirmUploadDto = {
  title?: string;
};

type ArtworkIntentDto = {
  contentType?: string;
  byteSize?: number;
};

type SetTrackCategoriesDto = {
  categorySlugs?: string[];
};

type UpdateTrackMetadataDto = {
  title?: string;
  lyrics?: string | null;
  releaseYear?: number | null;
};

@Controller('catalog')
export class CatalogController {
  constructor(
    @Inject(CatalogService)
    private readonly catalog: CatalogService,
    @Inject(CategoryService)
    private readonly categories: CategoryService,
    @Inject(CatalogUploadService)
    private readonly uploads: CatalogUploadService,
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

  @Post('tracks/upload-intent')
  @UseGuards(ClerkAuthGuard)
  @RateLimit({ limit: 20, windowSec: 60, keyPrefix: 'catalog:upload-intent' })
  uploadIntent(
    @CurrentUser() user: CurrentUserPayload | undefined,
    @Body() body: UploadIntentDto,
  ) {
    if (!user?.id) {
      throw new UnauthorizedException();
    }

    if (!body.contentType) {
      throw new BadRequestException('contentType is required');
    }

    return this.uploads.uploadIntent(
      { id: user.id, roles: user.roles },
      { contentType: body.contentType, byteSize: body.byteSize },
    );
  }

  @Post('tracks/:id/confirm-upload')
  @UseGuards(ClerkAuthGuard)
  @RateLimit({ limit: 20, windowSec: 60, keyPrefix: 'catalog:confirm-upload' })
  confirmUpload(
    @Param('id') trackId: string,
    @CurrentUser() user: CurrentUserPayload | undefined,
    @Body() body: ConfirmUploadDto,
  ) {
    if (!user?.id) {
      throw new UnauthorizedException();
    }

    if (!body.title) {
      throw new BadRequestException('title is required');
    }

    return this.uploads.confirmUpload(
      trackId,
      { id: user.id, roles: user.roles },
      { title: body.title },
    );
  }

  @Post('tracks/:id/artwork-intent')
  @UseGuards(ClerkAuthGuard)
  @RateLimit({ limit: 20, windowSec: 60, keyPrefix: 'catalog:artwork-intent' })
  artworkIntent(
    @Param('id') trackId: string,
    @CurrentUser() user: CurrentUserPayload | undefined,
    @Body() body: ArtworkIntentDto,
  ) {
    if (!user?.id) {
      throw new UnauthorizedException();
    }

    if (!body.contentType) {
      throw new BadRequestException('contentType is required');
    }

    return this.uploads.artworkIntent(
      { id: user.id, roles: user.roles },
      trackId,
      { contentType: body.contentType, byteSize: body.byteSize },
    );
  }

  @Post('tracks/:id/confirm-artwork')
  @UseGuards(ClerkAuthGuard)
  @RateLimit({ limit: 20, windowSec: 60, keyPrefix: 'catalog:confirm-artwork' })
  confirmArtwork(
    @Param('id') trackId: string,
    @CurrentUser() user: CurrentUserPayload | undefined,
  ) {
    if (!user?.id) {
      throw new UnauthorizedException();
    }

    return this.uploads.confirmArtwork(trackId, { id: user.id, roles: user.roles });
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

  @Patch('tracks/:id/metadata')
  @UseGuards(ClerkAuthGuard)
  updateMetadata(
    @Param('id') trackId: string,
    @CurrentUser() user: CurrentUserPayload | undefined,
    @Body() body: UpdateTrackMetadataDto,
  ) {
    if (!user?.id) {
      throw new UnauthorizedException();
    }

    return this.catalog.updateTrackMetadata(trackId, { id: user.id, roles: user.roles }, {
      title: body.title,
      lyrics: body.lyrics,
      releaseYear: body.releaseYear,
    });
  }

  @Put('tracks/:id/categories')
  @UseGuards(ClerkAuthGuard)
  setTrackCategories(
    @Param('id') trackId: string,
    @CurrentUser() user: CurrentUserPayload | undefined,
    @Body() body: SetTrackCategoriesDto,
  ) {
    if (!user?.id) {
      throw new UnauthorizedException();
    }

    if (!Array.isArray(body.categorySlugs)) {
      throw new BadRequestException('categorySlugs is required');
    }

    return this.catalog.setTrackCategories(trackId, { id: user.id, roles: user.roles }, body.categorySlugs);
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
