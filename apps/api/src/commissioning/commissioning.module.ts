import { Module } from '@nestjs/common';
import { BillingModule } from '../billing/billing.module';
import { RolesGuard } from '../common/guards/roles.guard';
import { IdentityModule } from '../identity/identity.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { PrismaModule } from '../prisma/prisma.module';
import { TrustModule } from '../trust/trust.module';
import { CommissioningAdminController } from './commissioning-admin.controller';
import { CommissionBoostController } from './commission-boost.controller';
import { CommissioningPublicController } from './commissioning-public.controller';
import { CommissioningService } from './commissioning.service';

@Module({
  imports: [
    PrismaModule,
    BillingModule,
    NotificationsModule,
    IdentityModule,
    TrustModule,
  ],
  controllers: [
    CommissioningAdminController,
    CommissioningPublicController,
    CommissionBoostController,
  ],
  providers: [CommissioningService, RolesGuard],
  exports: [CommissioningService],
})
export class CommissioningModule {}
