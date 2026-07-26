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
  private halfOpenTrialInProgress = false;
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
    if (
      this.state_ === 'open' &&
      this.now() - this.openedAt >= this.openMs
    ) {
      return 'half_open';
    }
    return this.state_;
  }

  async exec<T>(fn: () => Promise<T>): Promise<T> {
    if (this.state_ === 'open') {
      if (this.now() - this.openedAt >= this.openMs) {
        if (this.halfOpenTrialInProgress) {
          throw new CircuitOpenError(this.circuitName);
        }
        this.state_ = 'half_open';
        this.halfOpenTrialInProgress = true;
      } else {
        throw new CircuitOpenError(this.circuitName);
      }
    } else if (this.state_ === 'half_open') {
      if (this.halfOpenTrialInProgress) {
        throw new CircuitOpenError(this.circuitName);
      }
      this.halfOpenTrialInProgress = true;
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
    this.halfOpenTrialInProgress = false;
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
    this.halfOpenTrialInProgress = false;
  }
}
