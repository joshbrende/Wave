import { Controller, Get, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ClerkAuthGuard } from '../common/guards/clerk-auth.guard';

@Controller('v1/me')
export class IdentityController {
  @Get()
  @UseGuards(ClerkAuthGuard)
  me(@CurrentUser() user: unknown) {
    return user;
  }
}
