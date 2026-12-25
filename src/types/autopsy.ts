export type AutopsyLane = 'token' | 'repo';

export type RiskLevel =
  | 'High'
  | 'Elevated'
  | 'No major flags found'
  | 'Incomplete';

export type StageKey = 'hunter' | 'skeptic' | 'verdict';

export type StageStatus =
  | 'pending'
  | 'running'
  | 'complete'
  | 'partial'
  | 'failed';

export type FindingSeverity = 'high' | 'elevated' | 'info' | 'unknown';

export interface AutopsySourceStatus {
  source: string;
  ok: boolean;
  label: string;
  latencyMs: number;
  cached?: boolean;
  url?: string;
  error?: string;
  checkedAt: string;
}

export interface AutopsyFinding {
  id: string;
  severity: FindingSeverity;
  category: string;
  title: string;
  meaning: string;
  evidence: string;
  sourceName: string;
  sourceUrl: string;
  timestamp: string;
  lane: AutopsyLane;
}

export interface EvidenceStatement {
  id: string;
  status: 'Verified' | 'Claimed' | 'Unknown';
  label: string;
  detail: string;
  sourceName?: string;
  sourceUrl?: string;
}

export interface TokenExtensionSummary {
  name: string;
  flagged: boolean;
  risk: 'high' | 'elevated' | 'info';
  detail: string;
  raw?: Record<string, unknown>;
}

export interface TokenHolderAccount {
  address: string;
  amountUi: number | null;
  pctOfSupply: number | null;
  knownLabel: string | null;
  isPoolOrExchange: boolean;
}

export interface TokenDexPairSummary {
  dexId: string;
  pairAddress: string;
  quoteSymbol: string;
  priceUsd: string | null;
  liquidityUsd: number;
  volume24hUsd: number;
  fdv: number | null;
  marketCap: number | null;
  pairCreatedAt: number | null;
  ageHours: number | null;
  url: string;
}

export interface TokenSnapshot {
  mint: string;
  name: string;
  symbol: string;
  programOwner: string | null;
  isToken2022: boolean;
  decimals: number | null;
  supplyUi: number | null;
  supplyRaw: string | null;
  mintAuthority: string | null;
  freezeAuthority: string | null;
  extensions: TokenExtensionSummary[];
  topHolders: TokenHolderAccount[];
  top10ConcentrationPct: number | null;
  top10NonPoolPct: number | null;
  hasUnlabeledTopHolders: boolean;
  holderCaveat: string;
  totalLiquidityUsd: number | null;
  primaryPair: TokenDexPairSummary | null;
  pairCount: number;
  claimedWebsites: { label: string; url: string }[];
  claimedSocials: { type: string; url: string }[];
  rpcConfigured: boolean;
  rpcLabel: string;
}

export interface AutopsyRevision {
  id: string;
  reportId: string;
  type: 'correction' | 'rescan';
  note: string;
  authorLabel: string;
  rescanReportId?: string | null;
  createdAt: string;
}

export interface AutopsyReport {
  id: string;
  lane: AutopsyLane;
  targetInput: string;
  normalizedTarget: string;
  subjectName: string;
  subjectSymbol: string;
  riskLevel: RiskLevel;
  riskReason: string;
  headline: string;
  plainSummary: string;
  verdictProvider: 'gemini' | 'deterministic';
  findings: AutopsyFinding[];
  verified: EvidenceStatement[];
  claimed: EvidenceStatement[];
  unknown: EvidenceStatement[];
  sources: AutopsySourceStatus[];
  tokenSnapshot: TokenSnapshot | null;
  parentReportId: string | null;
  createdAt: string;
  cacheExpiresAt: string;
  disclaimer: 'Research, not financial advice.';
  persistedInFirestore?: boolean;
  revisions?: AutopsyRevision[];
}

export interface StageState {
  key: StageKey;
  label: string;
  status: StageStatus;
  detail: string;
  startedAt: string | null;
  finishedAt: string | null;
  durationMs: number | null;
}

export interface AutopsyRunState {
  id: string;
  lane: AutopsyLane;
  input: string;
  normalizedTarget: string;
  status: 'running' | 'complete' | 'failed';
  cached: boolean;
  stages: Record<StageKey, StageState>;
  reportId: string | null;
  report: AutopsyReport | null;
  error: string | null;
  createdAt: string;
  updatedAt: string;
}
