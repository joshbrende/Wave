export type CircuitState = 'closed' | 'open' | 'half_open';

export type CircuitBreakerOptions = {
  name: string;
  failureThreshold?: number;
  openMs?: number;
  now?: () => number;
};

export class CircuitOpenError extends Error {
  constructor(circuitName: string) {
    super(`Circuit open: ${circuitName}`);
    this.name = 'CircuitOpenError';
  }
}

export class CircuitBreaker {
  private state_: CircuitState = 'closed';
  private failureCount = 0;
  private openedAt = 0;
  private readonly failureThreshold: number;
  private readonly openMs: number;
  private readonly now: () => number;
  private readonly circuitName: string;

  constructor(opts: CircuitBreakerOptions) {
    this.circuitName = opts.name;
    this.failureThreshold = opts.failureThreshold ?? 5;
    this.openMs = opts.openMs ?? 30_000;
    this.now = opts.now ?? Date.now;
  }

  get state(): CircuitState {
    return this.state_;
  }

  async exec<T>(fn: () => Promise<T>): Promise<T> {
    if (this.state_ === 'open') {
      if (this.now() - this.openedAt >= this.openMs) {
        this.state_ = 'half_open';
      } else {
        throw new CircuitOpenError(this.circuitName);
      }
    }

    try {
      const result = await fn();
      this.onSuccess();
      return result;
    } catch (err) {
      this.onFailure();
      throw err;
    }
  }

  private onSuccess(): void {
    this.failureCount = 0;
    this.state_ = 'closed';
  }

  private onFailure(): void {
    if (this.state_ === 'half_open') {
      this.trip();
      return;
    }

    this.failureCount += 1;
    if (this.failureCount >= this.failureThreshold) {
      this.trip();
    }
  }

  private trip(): void {
    this.state_ = 'open';
    this.openedAt = this.now();
    this.failureCount = 0;
  }
}
