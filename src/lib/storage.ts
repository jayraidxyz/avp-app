import type {
  BenchmarkCase,
  BenchmarkRun,
  ScanResult,
  TrackOutcome,
  TrackRecordEntry,
  TrackRecordOutcomeRevision,
} from '../types/screening';
import { signTrackRecordChain } from './chain';
import { RULES_VERSION } from './rules';

export const STORAGE_KEYS = {
  BENCHMARK_CASES: 'toxicology_benchmark_cases_v1',
  BENCHMARK_RUNS: 'toxicology_benchmark_runs_v1',
  SCAN_RESULTS: 'toxicology_scan_results_v1',
  TRACK_RECORD: 'toxicology_track_record_v1',
  SCORECARD_PROVENANCE: 'toxicology_scorecard_provenance_v1',
  WATCHLIST: 'toxicology_lab_watchlist_v1',
  PROMPT_PRESETS: 'avp100x_prompt_presets_v1',
  PROMPT_HISTORY: 'avp100x_prompt_history_v1',
} as const;

export type ScorecardAxisSource = 'manual' | 'data-suggested';

export interface ScorecardAxisMetadata {
  source: ScorecardAxisSource;
  measuredLabel?: string;
  provider?: string;
}

export interface ScorecardProvenanceRecord {
  incentives: ScorecardAxisMetadata;
  load: ScorecardAxisMetadata;
  usage: ScorecardAxisMetadata;
  updatedAt: string;
}

export const storage = {
  get<T>(key: string): T | null {
    if (typeof window === 'undefined') return null;
    try {
      const raw = window.localStorage.getItem(key);
      if (raw === null) return null;
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  },

  set<T>(key: string, value: T): void {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Ignore storage quota or private browsing write errors
    }
  },

  trySet<T>(key: string, value: T): { ok: boolean; error: string | null } {
    if (typeof window === 'undefined') return { ok: true, error: null };
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
      return { ok: true, error: null };
    } catch (err) {
      return {
        ok: false,
        error:
          err instanceof Error
            ? `Storage write failed: ${err.message}`
            : 'Unable to save to browser localStorage (quota exceeded or restricted).',
      };
    }
  },

  list<T>(key: string): T[] {
    const val = storage.get<unknown>(key);
    return Array.isArray(val) ? (val as T[]) : [];
  },

  tryList<T>(key: string): { items: T[]; error: string | null } {
    if (typeof window === 'undefined') return { items: [], error: null };
    try {
      const raw = window.localStorage.getItem(key);
      if (raw === null) return { items: [], error: null };
      const parsed = JSON.parse(raw) as unknown;
      if (!Array.isArray(parsed)) {
        return { items: [], error: 'Saved local storage data was malformed.' };
      }
      return { items: parsed as T[], error: null };
    } catch {
      return {
        items: [],
        error: 'Unable to read saved local storage data.',
      };
    }
  },

  clear(key: string): void {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.removeItem(key);
    } catch {
      // Ignore storage errors
    }
  },
};

export const benchmarkStore = {
  list: (): BenchmarkCase[] => storage.list<BenchmarkCase>(STORAGE_KEYS.BENCHMARK_CASES),
  tryList: () => storage.tryList<BenchmarkCase>(STORAGE_KEYS.BENCHMARK_CASES),
  saveAll: (cases: BenchmarkCase[]): void => storage.set(STORAGE_KEYS.BENCHMARK_CASES, cases),
  trySaveAll: (cases: BenchmarkCase[]) => storage.trySet(STORAGE_KEYS.BENCHMARK_CASES, cases),
  clear: (): void => storage.clear(STORAGE_KEYS.BENCHMARK_CASES),
};

export const benchmarkRunStore = {
  list: (): BenchmarkRun[] => storage.list<BenchmarkRun>(STORAGE_KEYS.BENCHMARK_RUNS),
  append: (run: BenchmarkRun, maxRuns = 40): BenchmarkRun[] => {
    const next = [run, ...benchmarkRunStore.list()].slice(0, maxRuns);
    storage.set(STORAGE_KEYS.BENCHMARK_RUNS, next);
    return next;
  },
  clear: (): void => storage.clear(STORAGE_KEYS.BENCHMARK_RUNS),
};

export const scanResultStore = {
  list: (): ScanResult[] => storage.list<ScanResult>(STORAGE_KEYS.SCAN_RESULTS),
  append: (result: ScanResult, maxEntries = 100): ScanResult[] => {
    const existing = scanResultStore.list().filter((r) => r.id !== result.id);
    const next = [result, ...existing].slice(0, maxEntries);
    storage.set(STORAGE_KEYS.SCAN_RESULTS, next);
    return next;
  },
  remove: (id: string): ScanResult[] => {
    const next = scanResultStore.list().filter((r) => r.id !== id);
    storage.set(STORAGE_KEYS.SCAN_RESULTS, next);
    return next;
  },
  clear: (): void => storage.clear(STORAGE_KEYS.SCAN_RESULTS),
};

export const scorecardProvenanceStore = {
  getMap: (): Record<string, ScorecardProvenanceRecord> => {
    const val = storage.get<Record<string, ScorecardProvenanceRecord>>(
      STORAGE_KEYS.SCORECARD_PROVENANCE,
    );
    return val && typeof val === 'object' ? val : {};
  },
  saveForProtocol: (protocolKey: string, rec: ScorecardProvenanceRecord): void => {
    const map = scorecardProvenanceStore.getMap();
    map[protocolKey.trim().toLowerCase()] = rec;
    storage.set(STORAGE_KEYS.SCORECARD_PROVENANCE, map);
  },
  getForProtocol: (protocolKey: string): ScorecardProvenanceRecord | null => {
    const map = scorecardProvenanceStore.getMap();
    return map[protocolKey.trim().toLowerCase()] ?? null;
  },
};

export const trackRecordStore = {
  list: (): TrackRecordEntry[] => storage.list<TrackRecordEntry>(STORAGE_KEYS.TRACK_RECORD),
  tryList: () => storage.tryList<TrackRecordEntry>(STORAGE_KEYS.TRACK_RECORD),
  saveAll: (entries: TrackRecordEntry[]): void => storage.set(STORAGE_KEYS.TRACK_RECORD, entries),
  logScan: async (scan: ScanResult, maxEntries = 250): Promise<TrackRecordEntry[]> => {
    const existing = trackRecordStore.list();
    if (existing.some((entry) => entry.scanId === scan.id)) {
      return existing;
    }
    const entry: TrackRecordEntry = {
      scanId: scan.id,
      input: scan.input,
      verdictAtScan: scan.verdict,
      scannedAt: scan.scannedAt,
      rulesVersion: scan.rulesVersion || RULES_VERSION,
      outcomeLater: 'none',
      outcomeNotes: '',
      outcomeUpdatedAt: scan.scannedAt,
      outcomeHistory: [],
      chain: scan.chain,
      scoreAtScan: scan.score,
      stagesSummary: scan.stages,
    };
    const combined = [entry, ...existing].slice(0, maxEntries);
    try {
      const signed = await signTrackRecordChain(combined);
      storage.set(STORAGE_KEYS.TRACK_RECORD, signed.entries);
      return signed.entries;
    } catch {
      storage.set(STORAGE_KEYS.TRACK_RECORD, combined);
      return combined;
    }
  },
  signAllLocal: async (): Promise<{ entries: TrackRecordEntry[]; headHash: string }> => {
    const existing = trackRecordStore.list();
    const signed = await signTrackRecordChain(existing);
    storage.set(STORAGE_KEYS.TRACK_RECORD, signed.entries);
    return { entries: signed.entries, headHash: signed.headHash };
  },
  tryAppendOutcome: async (
    scanId: string,
    outcome: Exclude<TrackOutcome, 'none'>,
    notes: string,
  ): Promise<{ entries: TrackRecordEntry[]; error: string | null }> => {
    const nowIso = new Date().toISOString();
    const { items: existing, error: readErr } = trackRecordStore.tryList();
    if (readErr) {
      return { entries: existing, error: readErr };
    }
    const updated = existing.map((entry) => {
      if (entry.scanId !== scanId) return entry;

      const baseHistory: TrackRecordOutcomeRevision[] = Array.isArray(entry.outcomeHistory)
        ? [...entry.outcomeHistory]
        : entry.outcomeLater !== 'none'
          ? [
              {
                id: `rev_init_${entry.scanId}`,
                outcome: entry.outcomeLater,
                notes: entry.outcomeNotes,
                updatedAt: entry.outcomeUpdatedAt,
              },
            ]
          : [];

      const revision: TrackRecordOutcomeRevision = {
        id: `rev_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        outcome,
        notes: notes.trim().slice(0, 500),
        updatedAt: nowIso,
      };

      return {
        ...entry,
        outcomeLater: outcome,
        outcomeNotes: revision.notes,
        outcomeUpdatedAt: nowIso,
        outcomeHistory: [...baseHistory, revision],
      };
    });

    let finalEntries = updated;
    try {
      const signed = await signTrackRecordChain(updated);
      finalEntries = signed.entries;
    } catch {
      // Fallback if SubtleCrypto is unavailable
    }

    const writeRes = storage.trySet(STORAGE_KEYS.TRACK_RECORD, finalEntries);
    return { entries: finalEntries, error: writeRes.error };
  },
  clear: (): void => storage.clear(STORAGE_KEYS.TRACK_RECORD),
};
