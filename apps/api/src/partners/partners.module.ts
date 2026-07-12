import { Module } from '@nestjs/common';
import { PartnersController } from './partners.controller';
import { PartnerApiKeyGuard } from './partner-api-key.guard';
import { PartnersService } from './partners.service';

@Module({
  controllers: [PartnersController],
  providers: [PartnerApiKeyGuard, PartnersService],
  exports: [PartnersService],
})
export class PartnersModule {}
