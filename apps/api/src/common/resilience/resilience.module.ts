import { Global, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import {
  REDIS_CIRCUIT_BREAKER,
  redisCircuitBreakerProvider,
} from './redis-circuit-breaker';

@Global()
@Module({
  imports: [ConfigModule],
  providers: [redisCircuitBreakerProvider],
  exports: [REDIS_CIRCUIT_BREAKER],
})
export class ResilienceModule {}
