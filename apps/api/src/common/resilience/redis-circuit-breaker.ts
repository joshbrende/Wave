import { ConfigService } from '@nestjs/config';
import { CircuitBreaker } from './circuit-breaker';

export const REDIS_CIRCUIT_BREAKER = Symbol('REDIS_CIRCUIT_BREAKER');

export function createRedisCircuitBreaker(config?: ConfigService): CircuitBreaker {
  const thresholdRaw =
    config?.get<string>('CIRCUIT_REDIS_FAILURE_THRESHOLD') ??
    process.env.CIRCUIT_REDIS_FAILURE_THRESHOLD;
  const openMsRaw =
    config?.get<string>('CIRCUIT_REDIS_OPEN_MS') ??
    process.env.CIRCUIT_REDIS_OPEN_MS;

  const failureThreshold = thresholdRaw ? Number.parseInt(thresholdRaw, 10) : 5;
  const openMs = openMsRaw ? Number.parseInt(openMsRaw, 10) : 30_000;

  return new CircuitBreaker({
    name: 'redis',
    failureThreshold,
    openMs,
  });
}

export const redisCircuitBreakerProvider = {
  provide: REDIS_CIRCUIT_BREAKER,
  inject: [ConfigService],
  useFactory: (config: ConfigService) => createRedisCircuitBreaker(config),
};
