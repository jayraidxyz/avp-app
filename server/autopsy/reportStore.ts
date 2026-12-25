import crypto from 'crypto';
import type {
  AutopsyLane,
  AutopsyReport,
  AutopsyRevision,
  AutopsyRunState,
  StageKey,
  StageState,
} from '../../src/types/autopsy';
import { TtlCache } from '../cache';

export const REPORT_CACHE_TTL_MS = 10 * 60_000; // 10-minute report cache per specification

const MAX_RETAINED_REPORTS = 200;
const MAX_RETAINED_RUNS = 300;

type RunListener = (state: AutopsyRunState) => void;

const reportCacheByKey = new TtlCache(REPORT_CACHE_TTL_MS, 400);
const reportsById = new Map<string, AutopsyReport>();
const revisionsByReportId = new Map<string, AutopsyRevision[]>();
const runsById = new Map<string, AutopsyRunState>();
const runListeners = new Map<string, Set<RunListener>>();

function makeId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

export function buildReportCacheKey(lane: AutopsyLane, normalizedTarget: string): string {
  return `${lane}:${normalizedTarget.toLowerCase()}`;
}

export function createInitialStages(lane: AutopsyLane): Record<StageKey, StageState> {
  return {
    hunter: {
      key: 'hunter',
      label: 'Hunter',
      status: 'pending',
      detail:
        lane === 'token'
          ? 'Waiting to query Solana RPC and DexScreener v1 in parallel.'
          : 'Waiting to inspect public GitHub repository metadata and files.',
      startedAt: null,
      finishedAt: null,
      durationMs: null,
    },
    skeptic: {
      key: 'skeptic',
      label: 'Skeptic',
      status: 'pending',
      detail: 'Waiting to run deterministic code checks and challenge claims.',
      startedAt: null,
      finishedAt: null,
      durationMs: null,
    },
    verdict: {
      key: 'verdict',
      label: 'Verdict',
      status: 'pending',
      detail: 'Waiting to assemble plain-English explanation of findings.',
      startedAt: null,
      finishedAt: null,
      durationMs: null,
    },
  };
}

export function createRun(
  lane: AutopsyLane,
  input: string,
  normalizedTarget: string,
  cached = false,
): AutopsyRunState {
  if (runsById.size >= MAX_RETAINED_RUNS) {
    const oldest = runsById.keys().next().value;
    if (oldest) runsById.delete(oldest);
  }
  const now = new Date().toISOString();
  const state: AutopsyRunState = {
    id: makeId('run'),
    lane,
    input,
    normalizedTarget,
    status: 'running',
    cached,
    stages: createInitialStages(lane),
    reportId: null,
    report: null,
    error: null,
    createdAt: now,
    updatedAt: now,
  };
  runsById.set(state.id, state);
  return state;
}

export function getRun(runId: string): AutopsyRunState | null {
  return runsById.get(runId) ?? null;
}

function notifyRun(run: AutopsyRunState): void {
  const listeners = runListeners.get(run.id);
  if (!listeners || listeners.size === 0) return;
  for (const fn of listeners) {
    try {
      fn(run);
    } catch {
      // Ignore individual subscriber errors
    }
  }
}

export function updateRunStage(
  runId: string,
  stageKey: StageKey,
  patch: Partial<StageState>,
): AutopsyRunState | null {
  const run = runsById.get(runId);
  if (!run) return null;
  const now = new Date().toISOString();
  run.stages[stageKey] = {
    ...run.stages[stageKey],
    ...patch,
  };
  run.updatedAt = now;
  notifyRun(run);
  return run;
}

export function completeRun(runId: string, report: AutopsyReport): AutopsyRunState | null {
  const run = runsById.get(runId);
  if (!run) return null;
  const now = new Date().toISOString();
  run.status = 'complete';
  run.reportId = report.id;
  run.report = report;
  run.updatedAt = now;
  notifyRun(run);
  return run;
}

export function failRun(runId: string, errorMessage: string): AutopsyRunState | null {
  const run = runsById.get(runId);
  if (!run) return null;
  const now = new Date().toISOString();
  run.status = 'failed';
  run.error = errorMessage;
  run.updatedAt = now;
  notifyRun(run);
  return run;
}

export function subscribeRun(runId: string, listener: RunListener): () => void {
  let set = runListeners.get(runId);
  if (!set) {
    set = new Set();
    runListeners.set(runId, set);
  }
  set.add(listener);
  return () => {
    const current = runListeners.get(runId);
    if (!current) return;
    current.delete(listener);
    if (current.size === 0) {
      runListeners.delete(runId);
    }
  };
}

export function saveReport(report: AutopsyReport): void {
  if (reportsById.size >= MAX_RETAINED_REPORTS) {
    const oldest = reportsById.keys().next().value;
    if (oldest) reportsById.delete(oldest);
  }
  reportsById.set(report.id, report);
  reportCacheByKey.set(buildReportCacheKey(report.lane, report.normalizedTarget), report);
  if (!revisionsByReportId.has(report.id)) {
    revisionsByReportId.set(report.id, []);
  }
}

export function getCachedReportForTarget(
  lane: AutopsyLane,
  normalizedTarget: string,
): AutopsyReport | null {
  return reportCacheByKey.get<AutopsyReport>(buildReportCacheKey(lane, normalizedTarget));
}

export function getReportById(reportId: string): AutopsyReport | null {
  const report = reportsById.get(reportId);
  if (!report) return null;
  return {
    ...report,
    revisions: [...(revisionsByReportId.get(reportId) || [])],
  };
}

export function listReports(filters?: {
  lane?: string;
  risk?: string;
  q?: string;
  limit?: number;
}): AutopsyReport[] {
  const max = Math.min(Math.max(filters?.limit ?? 20, 1), 100);
  const q = (filters?.q || '').trim().toLowerCase();
  const lane = (filters?.lane || '').trim().toLowerCase();
  const risk = (filters?.risk || '').trim().toLowerCase();

  const items = Array.from(reportsById.values()).sort(
    (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
  );

  return items
    .filter((r) => {
      if (lane && lane !== 'all' && r.lane !== lane) return false;
      if (risk && risk !== 'all' && r.riskLevel.toLowerCase() !== risk) return false;
      if (q) {
        const hay = `${r.subjectName} ${r.subjectSymbol} ${r.targetInput} ${r.headline}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .slice(0, max)
    .map((r) => ({
      ...r,
      revisions: [...(revisionsByReportId.get(r.id) || [])],
    }));
}

export function appendRevision(
  reportId: string,
  revision: Omit<AutopsyRevision, 'id' | 'reportId' | 'createdAt'>,
): AutopsyRevision | null {
  if (!reportsById.has(reportId)) return null;
  const entry: AutopsyRevision = {
    id: makeId('rev'),
    reportId,
    type: revision.type,
    note: revision.note.slice(0, 600),
    authorLabel: revision.authorLabel.slice(0, 60),
    rescanReportId: revision.rescanReportId ?? null,
    createdAt: new Date().toISOString(),
  };
  const existing = revisionsByReportId.get(reportId) || [];
  existing.unshift(entry);
  revisionsByReportId.set(reportId, existing.slice(0, 50));
  return entry;
}

export function generateReportId(): string {
  return makeId('rpt');
}
