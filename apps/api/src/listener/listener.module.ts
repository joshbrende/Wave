import { Module } from '@nestjs/common';
import { IdentityModule } from '../identity/identity.module';
import { TrustModule } from '../trust/trust.module';
import { ListenerController } from './listener.controller';
import { ListenerService } from './listener.service';
import { SharesController } from './shares.controller';
import { SharesService } from './shares.service';
import { TrackVotesController } from './track-votes.controller';
import { TrackVotesService } from './track-votes.service';

@Module({
  imports: [IdentityModule, TrustModule],
  controllers: [ListenerController, SharesController, TrackVotesController],
  providers: [ListenerService, SharesService, TrackVotesService],
})
export class ListenerModule {}
