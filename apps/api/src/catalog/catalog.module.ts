import { Module } from '@nestjs/common';
import { IdentityModule } from '../identity/identity.module';
import { MediaModule } from '../media/media.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { CatalogController } from './catalog.controller';
import { CatalogService } from './catalog.service';
import { CatalogUploadService } from './catalog-upload.service';
import { CategoryService } from './category.service';
import { CreatorCatalogController } from './creator-catalog.controller';

@Module({
  imports: [IdentityModule, MediaModule, NotificationsModule],
  controllers: [CatalogController, CreatorCatalogController],
  providers: [CatalogService, CatalogUploadService, CategoryService],
  exports: [CatalogService, CategoryService],
})
export class CatalogModule {}
