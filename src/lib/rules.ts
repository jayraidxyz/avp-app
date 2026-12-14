import type { ScanVerdict, StageStatus } from '../types/screening';

export const RULES_VERSION = '1.2.0';

export interface RulesConfig {
  version: string;
  maxUnknownStages: number;
  safeScoreThreshold: number;
  criticalFailCountForToxic: number;
  weights: {
    identity: number;
    safety: number;
    liquidity: number;
    market: number;
    narrative: number;
  };
  statusMultipliers: {
    pass: number;
    warn: number;
    fail: number;
    unknown: number;
  };
  stage1: {
    minAgeHoursPass: number;
    maxDuplicatesPass: number;
  };
  stage2: {
    maxTaxPctToxic: number;
    maxTaxPctWarn: number;
  };
  stage3: {
    minLiquidityUsdSafe: number;
    minLiquidityUsdToxic: number;
    maxTop10HolderPctPass: number;
    maxTop10HolderPctToxic: number;
    maxLiquidityOhlcDropPctToxic: number;
  };
  stage4: {
    minTxns24hPass: number;
    thinLiquidityWashUsd: number;
  };
  stage5: {
    requireOfficialLinksPass: boolean;
  };
}

export const RULES_CONFIG: RulesConfig = {
  version: RULES_VERSION,
  // Upgrade C strict rule: if more than 1 of 5 stages are unknown, verdict MUST be UNABLE TO VERIFY.
  maxUnknownStages: 1,
  safeScoreThreshold: 50,
  criticalFailCountForToxic: 2,
  weights: {
    identity: 15,
    safety: 35,
    liquidity: 25,
    market: 15,
    narrative: 10,
  },
  statusMultipliers: {
    pass: 1,
    warn: 0.45,
    fail: 0,
    unknown: 0, // Never average over missing data
  },
  stage1: {
    minAgeHoursPass: 24,
    maxDuplicatesPass: 0,
  },
  stage2: {
    maxTaxPctToxic: 15,
    maxTaxPctWarn: 5,
  },
  stage3: {
    minLiquidityUsdSafe: 20_000,
    minLiquidityUsdToxic: 5_000,
    maxTop10HolderPctPass: 35,
    maxTop10HolderPctToxic: 65,
    maxLiquidityOhlcDropPctToxic: 50,
  },
  stage4: {
    minTxns24hPass: 1,
    thinLiquidityWashUsd: 25_000,
  },
  stage5: {
    requireOfficialLinksPass: true,
  },
};

export interface RulesChangelogEntry {
  version: string;
  date: string;
  summary: string;
  breaking: boolean;
}

export const RULES_CHANGELOG: RulesChangelogEntry[] = [
  {
    version: '1.2.0',
    date: '2026-11-26',
    summary:
      'Stricter abstention rule: verdict becomes UNABLE TO VERIFY whenever more than 1 of 5 stages is unknown (maxUnknownStages = 1). Weighted score sums out of fixed 100 weights and never averages over missing stages.',
    breaking: true,
  },
  {
    version: '1.1.0',
    date: '2026-11-18',
    summary:
      'Added Birdeye v3 pair liquidity OHLC 24h drawdown check (>=50% LP drain -> Stage 03 fail) and standardized raw source metadata recording.',
    breaking: false,
  },
  {
    version: '1.0.0',
    date: '2026-11-01',
    summary:
      'Initial deterministic 5-stage scanner rules (DexScreener, RugCheck, GoPlus, News/Links) with tri-state verdict (SAFE_LOOKING, TOXIC, UNVERIFIED).',
    breaking: false,
  },
];

export const STAGE_WEIGHT_LIST = [
  RULES_CONFIG.weights.identity,
  RULES_CONFIG.weights.safety,
  RULES_CONFIG.weights.liquidity,
  RULES_CONFIG.weights.market,
  RULES_CONFIG.weights.narrative,
] as const;

/**
 * Deterministic scoring guard:
 * Verdicts and scores are computed strictly from numeric stage statuses below.
 * HARD GUARD: LLM/Gemini summaries or explanations must NEVER set or override stage statuses, scores, or verdicts.
 */
export function evaluateVerdictFromStatuses(statuses: StageStatus[]): {
  verdict: ScanVerdict;
  score: number | null;
  unknownCount: number;
  failCount: number;
  warnCount: number;
  abstentionReason: string | null;
} {
  const unknownCount = statuses.filter((s) => s === 'unknown').length;
  const failCount = statuses.filter((s) => s === 'fail').length;
  const warnCount = statuses.filter((s) => s === 'warn').length;

  const safetyStatus = statuses[1] ?? 'unknown';
  const liquidityStatus = statuses[2] ?? 'unknown';

  if (unknownCount > RULES_CONFIG.maxUnknownStages) {
    return {
      verdict: 'UNVERIFIED',
      score: null,
      unknownCount,
      failCount,
      warnCount,
      abstentionReason: `${unknownCount}/5 stages unknown (max allowed: ${RULES_CONFIG.maxUnknownStages}). Never averaging over missing telemetry.`,
    };
  }

  if (safetyStatus === 'unknown' && liquidityStatus === 'unknown') {
    return {
      verdict: 'UNVERIFIED',
      score: null,
      unknownCount,
      failCount,
      warnCount,
      abstentionReason: 'Both Contract Safety (02) and Liquidity (03) are unknown.',
    };
  }

  // Compute weighted sum across all 5 fixed weights (unknown earns 0 — never divided by fewer than 5 stages).
  let totalScore = 0;
  for (let i = 0; i < STAGE_WEIGHT_LIST.length; i++) {
    const st = statuses[i] ?? 'unknown';
    totalScore += STAGE_WEIGHT_LIST[i] * RULES_CONFIG.statusMultipliers[st];
  }
  const score = Math.max(0, Math.min(100, Math.round(totalScore)));

  const hasCriticalFail =
    safetyStatus === 'fail' ||
    liquidityStatus === 'fail' ||
    failCount >= RULES_CONFIG.criticalFailCountForToxic;

  const verdict: ScanVerdict =
    hasCriticalFail || score < RULES_CONFIG.safeScoreThreshold ? 'TOXIC' : 'SAFE_LOOKING';

  return {
    verdict,
    score,
    unknownCount,
    failCount,
    warnCount,
    abstentionReason: null,
  };
}
