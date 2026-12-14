/**
 * Per-upstream-source circuit breaker.
 * After `failureThreshold` (default 3) consecutive upstream failures/timeouts,
 * opens for `cooldownMs` (default 60s) and skips network calls so degraded sources
 * resolve promptly as "unknown: source temporarily unavailable".
 * LIMITATION (no external database): State is kept in process memory and resets on restart.
 */

interface SourceBreakerState {
  consecutiveFailures: number;
  openUntilMs: number;
}

export class SourceCircuitBreaker {
  private readonly states = new Map<string, SourceBreakerState>();
  private readonly failureThreshold: number;
  private readonly cooldownMs: number;

  constructor(failureThreshold = 3, cooldownMs = 60_000) {
    this.failureThreshold = failureThreshold;
    this.cooldownMs = cooldownMs;
  }

  isOpen(sourceName: string): { open: boolean; retryAfterSeconds: number } {
    const state = this.states.get(sourceName);
    if (!state) return { open: false, retryAfterSeconds: 0 };
    const now = Date.now();
    if (state.openUntilMs > now) {
      return {
        open: true,
        retryAfterSeconds: Math.max(1, Math.ceil((state.openUntilMs - now) / 1000)),
      };
    }
    // Cooldown expired — allow next probe call (half-open)
    if (state.openUntilMs > 0) {
      this.states.set(sourceName, {
        consecutiveFailures: Math.max(0, this.failureThreshold - 1),
        openUntilMs: 0,
      });
    }
    return { open: false, retryAfterSeconds: 0 };
  }

  recordSuccess(sourceName: string): void {
    this.states.set(sourceName, { consecutiveFailures: 0, openUntilMs: 0 });
  }

  recordFailure(sourceName: string): void {
    const current = this.states.get(sourceName) || {
      consecutiveFailures: 0,
      openUntilMs: 0,
    };
    const nextFailures = current.consecutiveFailures + 1;
    if (nextFailures >= this.failureThreshold) {
      this.states.set(sourceName, {
        consecutiveFailures: nextFailures,
        openUntilMs: Date.now() + this.cooldownMs,
      });
    } else {
      this.states.set(sourceName, {
        consecutiveFailures: nextFailures,
        openUntilMs: 0,
      });
    }
  }
}
