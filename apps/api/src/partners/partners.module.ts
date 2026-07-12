import { Module } from '@nestjs/common';
import { TrustModule } from '../trust/trust.module';
import { PartnersController } from './partners.controller';
import { PartnerApiKeyGuard } from './partner-api-key.guard';
import { PartnersService } from './partners.service';

@Module({
  imports: [TrustModule],
  controllers: [PartnersController],
  providers: [PartnerApiKeyGuard, PartnersService],
  exports: [PartnersService],
})
export class PartnersModule {}
