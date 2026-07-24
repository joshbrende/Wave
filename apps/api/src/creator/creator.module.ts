import { Module } from '@nestjs/common';
import { CatalogModule } from '../catalog/catalog.module';
import { ShareCardsController } from './share-cards.controller';
import { ShareCardsService } from './share-cards.service';

@Module({
  imports: [CatalogModule],
  controllers: [ShareCardsController],
  providers: [ShareCardsService],
  exports: [ShareCardsService],
})
export class CreatorModule {}
