import type { NextFunction, Request, Response } from 'express';

/**
 * In-memory per-IP sliding-window rate limiter.
 * LIMITATION (no external database): Counts live in process memory only, reset on
 * server restart, and are not shared across multiple horizontal instances.
 */

interface IpBucket {
  timestamps: number[];
}

export interface RateLimitOptions {
  name: string;
  windowMs: number;
  maxRequests: number;
}

export function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim().length > 0) {
    return forwarded.split(',')[0].trim();
  }
  if (Array.isArray(forwarded) && forwarded.length > 0) {
    return forwarded[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

export class IpRateLimiter {
  private readonly buckets = new Map<string, IpBucket>();
  private readonly windowMs: number;
  private readonly maxRequests: number;
  private readonly name: string;

  constructor(opts: RateLimitOptions) {
    this.name = opts.name;
    this.windowMs = opts.windowMs;
    this.maxRequests = opts.maxRequests;
  }

  check(ip: string): {
    allowed: boolean;
    remaining: number;
    retryAfterSeconds: number;
  } {
    const now = Date.now();
    const cutoff = now - this.windowMs;

    if (this.buckets.size > 2000) {
      for (const [k, b] of this.buckets.entries()) {
        const active = b.timestamps.filter((t) => t > cutoff);
        if (active.length === 0) this.buckets.delete(k);
        else b.timestamps = active;
      }
    }

    const existing = this.buckets.get(ip) || { timestamps: [] };
    const recent = existing.timestamps.filter((t) => t > cutoff);

    if (recent.length >= this.maxRequests) {
      const oldestInWindow = recent[0];
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((oldestInWindow + this.windowMs - now) / 1000),
      );
      existing.timestamps = recent;
      this.buckets.set(ip, existing);
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds,
      };
    }

    recent.push(now);
    this.buckets.set(ip, { timestamps: recent });
    return {
      allowed: true,
      remaining: Math.max(0, this.maxRequests - recent.length),
      retryAfterSeconds: 0,
    };
  }

  middleware() {
    return (req: Request, res: Response, next: NextFunction) => {
      const ip = getClientIp(req);
      const result = this.check(ip);
      res.setHeader('X-RateLimit-Remaining', String(result.remaining));
      if (!result.allowed) {
        res.setHeader('Retry-After', String(result.retryAfterSeconds));
        return res.status(429).json({
          error: `Rate limit reached for ${this.name} (${this.maxRequests} requests per ${Math.round(
            this.windowMs / 60_000,
          )}m). Retry in ${result.retryAfterSeconds}s.`,
          code: 'RATE_LIMITED',
          retryAfterSeconds: result.retryAfterSeconds,
        });
      }
      return next();
    };
  }
}
