import { Module } from '@nestjs/common';
import { IdentityModule } from '../identity/identity.module';
import { TrustModule } from '../trust/trust.module';
import { ListenerController } from './listener.controller';
import { ListenerService } from './listener.service';
import { SharesController } from './shares.controller';
import { SharesService } from './shares.service';

@Module({
  imports: [IdentityModule, TrustModule],
  controllers: [ListenerController, SharesController],
  providers: [ListenerService, SharesService],
})
export class ListenerModule {}
