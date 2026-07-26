import { describe, expect, it, vi } from 'vitest';
import {
  CircuitBreaker,
  CircuitOpenError,
} from '../../src/common/resilience/circuit-breaker';

describe('CircuitBreaker', () => {
  it('opens after failureThreshold failures and exec does not invoke fn', async () => {
    let now = 0;
    const breaker = new CircuitBreaker({
      name: 'test',
      failureThreshold: 5,
      openMs: 30_000,
      now: () => now,
    });
    const fail = () => Promise.reject(new Error('fail'));

    for (let i = 0; i < 5; i++) {
      await expect(breaker.exec(fail)).rejects.toThrow('fail');
    }

    expect(breaker.state).toBe('open');

    const fn = vi.fn(() => Promise.resolve('ok'));
    await expect(breaker.exec(fn)).rejects.toBeInstanceOf(CircuitOpenError);
    expect(fn).not.toHaveBeenCalled();
  });

  it('transitions to half_open after openMs, closes on success, reopens on failure', async () => {
    let now = 0;
    const breaker = new CircuitBreaker({
      name: 'test',
      failureThreshold: 1,
      openMs: 30_000,
      now: () => now,
    });

    await expect(breaker.exec(() => Promise.reject(new Error('fail')))).rejects.toThrow(
      'fail',
    );
    expect(breaker.state).toBe('open');

    now += 30_000;
    expect(breaker.state).toBe('open');

    const successFn = vi.fn(() => Promise.resolve('ok'));
    await expect(breaker.exec(successFn)).resolves.toBe('ok');
    expect(successFn).toHaveBeenCalledOnce();
    expect(breaker.state).toBe('closed');

    await expect(breaker.exec(() => Promise.reject(new Error('fail again')))).rejects.toThrow(
      'fail again',
    );
    expect(breaker.state).toBe('open');
  });

  it('resets failure count on success in closed state', async () => {
    let now = 0;
    const breaker = new CircuitBreaker({
      name: 'test',
      failureThreshold: 5,
      openMs: 30_000,
      now: () => now,
    });
    const fail = () => Promise.reject(new Error('fail'));

    for (let i = 0; i < 4; i++) {
      await expect(breaker.exec(fail)).rejects.toThrow('fail');
    }
    expect(breaker.state).toBe('closed');

    await expect(breaker.exec(() => Promise.resolve('ok'))).resolves.toBe('ok');
    expect(breaker.state).toBe('closed');

    for (let i = 0; i < 4; i++) {
      await expect(breaker.exec(fail)).rejects.toThrow('fail');
    }
    expect(breaker.state).toBe('closed');
  });

  it('throws CircuitOpenError with circuit name in message', async () => {
    let now = 0;
    const breaker = new CircuitBreaker({
      name: 'redis',
      failureThreshold: 1,
      openMs: 30_000,
      now: () => now,
    });

    await expect(breaker.exec(() => Promise.reject(new Error('fail')))).rejects.toThrow(
      'fail',
    );

    await expect(breaker.exec(() => Promise.resolve('ok'))).rejects.toMatchObject({
      name: 'CircuitOpenError',
      message: 'Circuit open: redis',
    });
  });
});
