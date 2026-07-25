import { config } from 'dotenv';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';

config({ path: ['.env', '../../.env'] });

import { AppModule } from './app.module';
import { applyTrustProxy } from './common/security/trust-proxy';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  applyTrustProxy(app.getHttpAdapter().getInstance());
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  app.setGlobalPrefix('v1');
  await app.listen(process.env.PORT ? Number(process.env.PORT) : 3000);
}
bootstrap();
