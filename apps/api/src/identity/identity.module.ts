import { Module } from '@nestjs/common';
import { ClerkAuthGuard } from '../common/guards/clerk-auth.guard';
import { OptionalClerkAuthGuard } from '../common/guards/optional-clerk-auth.guard';
import { PrismaModule } from '../prisma/prisma.module';
import { DisposableEmailService } from './disposable-email.service';
import { IdentityController } from './identity.controller';
import { IdentityService } from './identity.service';

@Module({
  imports: [PrismaModule],
  controllers: [IdentityController],
  providers: [
    IdentityService,
    DisposableEmailService,
    ClerkAuthGuard,
    OptionalClerkAuthGuard,
  ],
  exports: [IdentityService, ClerkAuthGuard, OptionalClerkAuthGuard],
})
export class IdentityModule {}
