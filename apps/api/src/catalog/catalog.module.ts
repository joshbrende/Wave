import { Module } from '@nestjs/common';
import { IdentityModule } from '../identity/identity.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { CatalogController } from './catalog.controller';
import { CatalogService } from './catalog.service';
import { CategoryService } from './category.service';
import { CreatorCatalogController } from './creator-catalog.controller';

@Module({
  imports: [IdentityModule, NotificationsModule],
  controllers: [CatalogController, CreatorCatalogController],
  providers: [CatalogService, CategoryService],
  exports: [CatalogService, CategoryService],
})
export class CatalogModule {}
