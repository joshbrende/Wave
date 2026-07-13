import { Module } from '@nestjs/common';
import { IdentityModule } from '../identity/identity.module';
import { ListenerController } from './listener.controller';
import { ListenerService } from './listener.service';

@Module({
  imports: [IdentityModule],
  controllers: [ListenerController],
  providers: [ListenerService],
})
export class ListenerModule {}
