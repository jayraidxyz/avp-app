export type ScanVerdict = 'SAFE_LOOKING' | 'TOXIC' | 'UNVERIFIED';
export type StageStatus = 'pass' | 'warn' | 'fail' | 'unknown';

export interface ScanStageResult {
  name: string;
  status: StageStatus;
  evidence: string;
  source: string;
  checkedAt: string; // ISO timestamp
  rawValues?: Record<string, unknown>;
}

export interface ScanResult {
  id: string;
  input: string;
  chain: string;
  scannedAt: string; // ISO timestamp
  rulesVersion: string;
  verdict: ScanVerdict;
  score: number | null; // 0-100 | null
  stages: ScanStageResult[];
}

export interface BenchmarkCase {
  id: string;
  label: string;
  contractOrHandle: string;
  expectedLabel: 'RUG' | 'LEGIT';
  notes: string;
  lastResult?: ScanResult;
  correct?: boolean;
}

export interface BenchmarkMetricsSnapshot {
  totalCases: number;
  evaluatedCount: number;
  abstainedCount: number;
  tp: number;
  fn: number;
  fp: number;
  tn: number;
  rugAbstained: number;
  legitAbstained: number;
  accuracy: number | null;
  precision: number | null;
  recall: number | null;
  fpr: number | null;
  fnr: number | null;
}

export interface BenchmarkRunCaseSnapshot {
  caseId: string;
  label: string;
  contractOrHandle: string;
  expectedLabel: 'RUG' | 'LEGIT';
  verdict: ScanVerdict | null;
  score: number | null;
  correct?: boolean;
}

export interface BenchmarkRun {
  id: string;
  name: string;
  createdAt: string; // ISO timestamp
  rulesVersion: string;
  casesHash: string;
  caseCount: number;
  metrics: BenchmarkMetricsSnapshot;
  results: BenchmarkRunCaseSnapshot[];
}

export type TrackOutcome = 'none' | 'rugged' | 'held' | 'dumped' | 'unknown';

export interface TrackRecordOutcomeRevision {
  id: string;
  outcome: Exclude<TrackOutcome, 'none'>;
  notes: string;
  updatedAt: string; // ISO timestamp
  prevHash?: string;
  hash?: string;
}

export interface TrackRecordEntry {
  scanId: string;
  input: string;
  verdictAtScan: ScanVerdict;
  scannedAt: string; // ISO timestamp
  rulesVersion?: string;
  outcomeLater: TrackOutcome;
  outcomeNotes: string;
  outcomeUpdatedAt: string; // ISO timestamp
  outcomeHistory?: TrackRecordOutcomeRevision[];
  chain?: string;
  scoreAtScan?: number | null;
  stagesSummary?: ScanStageResult[];
  chainIndex?: number;
  prevHash?: string;
  hash?: string;
}

export interface PublishedHistoryItem {
  scanId: string;
  input: string;
  revisionId: string;
  outcome: Exclude<TrackOutcome, 'none'>;
  notes: string;
  updatedAt: string;
  prevHash?: string;
  hash?: string;
}

export interface PublishedRecordSnapshot {
  version: number;
  generatedAt: string | null;
  rulesVersion: string;
  chainHeadHash: string;
  entries: TrackRecordEntry[];
  history: PublishedHistoryItem[];
}

