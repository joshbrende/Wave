import {
  Controller,
  Get,
  NotFoundException,
  Param,
  Query,
  Res,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { Response } from 'express';
import { PrismaService } from '../prisma/prisma.service';
import { resolvePaymentProvider } from './payment.port';

@Controller('billing/stub')
export class StubCheckoutController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('checkout/:boostId')
  async completeCheckout(
    @Param('boostId') boostId: string,
    @Query('sessionId') sessionId: string | undefined,
    @Query('redirect') redirect: string | undefined,
    @Res() res: Response,
  ) {
    if (resolvePaymentProvider() !== 'stub') {
      throw new ServiceUnavailableException(
        'Stub checkout is disabled. Set PAYMENT_PROVIDER=stub to enable.',
      );
    }

    const boost = await this.prisma.boost.findUnique({ where: { id: boostId } });
    if (!boost) {
      throw new NotFoundException('Boost not found');
    }

    if (boost.status === 'pending_payment') {
      await this.prisma.boost.update({
        where: { id: boost.id },
        data: {
          status: 'recorded',
          stripeCheckoutSessionId: sessionId || boost.stripeCheckoutSessionId,
          stripePaymentIntentId:
            boost.stripePaymentIntentId || `stub_pi_${boost.id.slice(-16)}`,
        },
      });
    }

    const fallback = buildStubSuccessUrl(boost.id, boost.campaignId);
    const target = redirect || fallback;

    return res.redirect(target);
  }
}

function buildStubSuccessUrl(boostId: string, campaignId: string) {
  const raw =
    process.env.STRIPE_SUCCESS_URL?.trim() ||
    'http://localhost:3001/boosts/success';
  const base = raw.replace(/[?&]boostId=$/i, '').replace(/\?$/, '');
  const url = new URL(base);
  url.searchParams.set('campaignId', campaignId);
  url.searchParams.set('boostId', boostId);
  return url.toString();
}
