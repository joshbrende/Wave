import { Module } from '@nestjs/common';
import { ChartsModule } from '../charts/charts.module';
import { ClaimsModule } from '../claims/claims.module';
import { RolesGuard } from '../common/guards/roles.guard';
import { IdentityModule } from '../identity/identity.module';
import { PartnersModule } from '../partners/partners.module';
import { AdminController } from './admin.controller';

@Module({
  imports: [ChartsModule, IdentityModule, ClaimsModule, PartnersModule],
  controllers: [AdminController],
  providers: [RolesGuard],
})
export class AdminModule {}
