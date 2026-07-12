import { Module } from '@nestjs/common';
import { ChartsModule } from '../charts/charts.module';
import { RolesGuard } from '../common/guards/roles.guard';
import { IdentityModule } from '../identity/identity.module';
import { AdminController } from './admin.controller';

@Module({
  imports: [ChartsModule, IdentityModule],
  controllers: [AdminController],
  providers: [RolesGuard],
})
export class AdminModule {}
