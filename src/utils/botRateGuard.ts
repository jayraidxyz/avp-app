export interface RateGuardConfig {
  cooldownMs: number;
  maxScansPerHour: number;
}

export const DEFAULT_RATE_GUARD_CONFIG: RateGuardConfig = {
  cooldownMs: 20_000, // 20 seconds per-user cooldown
  maxScansPerHour: 12, // max 12 scans per user per rolling hour
};

export function isValidSolanaAddress(value: string): boolean {
  return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(value.trim());
}

export function isValidEvmAddress(value: string): boolean {
  return /^0x[a-fA-F0-9]{40}$/.test(value.trim());
}

export function validateBotTarget(target: string): {
  valid: boolean;
  kind: 'solana_address' | 'evm_address' | 'ticker' | 'invalid';
  reason?: string;
} {
  const clean = target.trim();
  if (!clean || clean.length > 200) {
    return { valid: false, kind: 'invalid', reason: 'Input is empty or exceeds 200 characters.' };
  }
  if (/[\x00-\x1f\x7f<>`"'\\]/.test(clean)) {
    return { valid: false, kind: 'invalid', reason: 'Disallowed control or HTML characters.' };
  }
  if (isValidSolanaAddress(clean)) {
    return { valid: true, kind: 'solana_address' };
  }
  if (isValidEvmAddress(clean)) {
    return { valid: true, kind: 'evm_address' };
  }
  if (/^0x[a-fA-F0-9]+$/i.test(clean)) {
    return {
      valid: false,
      kind: 'invalid',
      reason: 'Malformed 0x EVM address (must be 42 characters).',
    };
  }
  if (/^[a-zA-Z0-9._-]{2,32}$/.test(clean)) {
    return { valid: true, kind: 'ticker' };
  }
  return {
    valid: false,
    kind: 'invalid',
    reason: 'Expected valid Solana base58 address, 0x EVM address, or ticker.',
  };
}

export interface RateCheckResult {
  allowed: boolean;
  reason?: string;
  retryAfterSeconds: number;
  scansUsedLastHour: number;
  maxScansPerHour: number;
}

const userScanTimestamps = new Map<string, number[]>();

export function checkBotRateLimit(
  userId: string,
  nowMs = Date.now(),
  config: RateGuardConfig = DEFAULT_RATE_GUARD_CONFIG,
): RateCheckResult {
  const key = userId.trim().toLowerCase() || 'anonymous';
  const oneHourAgo = nowMs - 60 * 60 * 1000;
  const recent = (userScanTimestamps.get(key) || []).filter((ts) => ts > oneHourAgo);
  userScanTimestamps.set(key, recent);

  const lastScan = recent.length > 0 ? recent[recent.length - 1] : null;
  if (lastScan !== null && nowMs - lastScan < config.cooldownMs) {
    const retryAfterSeconds = Math.ceil((config.cooldownMs - (nowMs - lastScan)) / 1000);
    return {
      allowed: false,
      reason: `Per-user cooldown active. Retry in ${retryAfterSeconds}s.`,
      retryAfterSeconds,
      scansUsedLastHour: recent.length,
      maxScansPerHour: config.maxScansPerHour,
    };
  }

  if (recent.length >= config.maxScansPerHour) {
    const oldest = recent[0];
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + 60 * 60 * 1000 - nowMs) / 1000));
    return {
      allowed: false,
      reason: `Hourly quota reached (${config.maxScansPerHour}/hr).`,
      retryAfterSeconds,
      scansUsedLastHour: recent.length,
      maxScansPerHour: config.maxScansPerHour,
    };
  }

  return {
    allowed: true,
    retryAfterSeconds: 0,
    scansUsedLastHour: recent.length,
    maxScansPerHour: config.maxScansPerHour,
  };
}

export function recordBotScan(userId: string, nowMs = Date.now()): void {
  const key = userId.trim().toLowerCase() || 'anonymous';
  const oneHourAgo = nowMs - 60 * 60 * 1000;
  const recent = (userScanTimestamps.get(key) || []).filter((ts) => ts > oneHourAgo);
  recent.push(nowMs);
  userScanTimestamps.set(key, recent);
}

export function resetBotRateLimits(): void {
  userScanTimestamps.clear();
}
