import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from './firebase';
import { RULES_VERSION } from './rules';
import type { PromptHistoryEntry, PromptModel, PromptPreset } from '../types';
import type { WatchlistItem } from '../types/lab';
import type {
  BenchmarkCase,
  BenchmarkMetricsSnapshot,
  BenchmarkRun,
  BenchmarkRunCaseSnapshot,
  ScanResult,
  ScanVerdict,
  TrackRecordEntry,
} from '../types/screening';

const MAX_SYNC_ITEMS = 50;

export function sanitizeFirestoreId(raw: string, fallback = 'item'): string {
  const cleaned = raw
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 128);
  return cleaned || fallback;
}

function clampNumber(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.max(min, Math.min(max, val));
}

function normalizeVerdict(v: unknown): ScanVerdict {
  if (v === 'SAFE_LOOKING' || v === 'TOXIC' || v === 'UNVERIFIED') return v;
  return 'UNVERIFIED';
}

function normalizeModel(m: unknown): PromptModel {
  return m === 'gemini-3.1-flash-lite' ? 'gemini-3.1-flash-lite' : 'gemini-4-hydrogen';
}

function sanitizeStages(stages: ScanResult['stages']): ScanResult['stages'] {
  const bounded = (Array.isArray(stages) ? stages : []).slice(0, 5);
  if (bounded.length === 0) {
    return [
      {
        name: '01 Identity',
        status: 'unknown',
        evidence: 'No stage telemetry recorded.',
        source: 'Lab Proxy',
        checkedAt: new Date().toISOString(),
      },
    ];
  }
  return bounded.map((st) => ({
    name: String(st.name || 'Stage').slice(0, 80),
    status:
      st.status === 'pass' || st.status === 'warn' || st.status === 'fail'
        ? st.status
        : 'unknown',
    evidence: String(st.evidence || '').slice(0, 600),
    source: String(st.source || 'Lab Proxy').slice(0, 120),
    checkedAt: String(st.checkedAt || new Date().toISOString()).slice(0, 64),
  }));
}

// ---------------------------------------------------------------------------
// Token Scans (/users/{uid}/scans/{scanId})
// ---------------------------------------------------------------------------

export async function fetchCloudScans(uid: string): Promise<ScanResult[]> {
  const path = `users/${uid}/scans`;
  try {
    const q = query(
      collection(db, path),
      where('userId', '==', uid),
      orderBy('updatedAt', 'desc'),
      limit(MAX_SYNC_ITEMS),
    );
    const snap = await getDocs(q);
    const items: ScanResult[] = [];
    snap.forEach((d) => {
      const data = d.data();
      items.push({
        id: String(data.scanId || d.id),
        input: String(data.input || ''),
        chain: String(data.chain || 'unknown'),
        scannedAt: String(data.scannedAt || new Date().toISOString()),
        rulesVersion: String(data.rulesVersion || RULES_VERSION),
        verdict: normalizeVerdict(data.verdict),
        score: typeof data.score === 'number' ? data.score : null,
        stages: Array.isArray(data.stages) ? (data.stages as ScanResult['stages']) : [],
      });
    });
    return items;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function upsertCloudScan(uid: string, scan: ScanResult): Promise<void> {
  const scanId = sanitizeFirestoreId(scan.id, `scan_${Date.now()}`);
  const path = `users/${uid}/scans/${scanId}`;
  try {
    const ref = doc(db, 'users', uid, 'scans', scanId);
    await setDoc(ref, {
      userId: uid,
      scanId,
      input: String(scan.input || 'unknown').trim().slice(0, 240) || 'unknown',
      chain: String(scan.chain || 'unknown').trim().slice(0, 40) || 'unknown',
      scannedAt: String(scan.scannedAt || new Date().toISOString()).slice(0, 64),
      rulesVersion: String(scan.rulesVersion || RULES_VERSION).slice(0, 24),
      verdict: normalizeVerdict(scan.verdict),
      score:
        typeof scan.score === 'number' && Number.isFinite(scan.score)
          ? Math.round(clampNumber(scan.score, 0, 100))
          : null,
      stages: sanitizeStages(scan.stages),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteCloudScan(uid: string, scanIdRaw: string): Promise<void> {
  const scanId = sanitizeFirestoreId(scanIdRaw);
  const path = `users/${uid}/scans/${scanId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'scans', scanId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------------------------
// Watchlist (/users/{uid}/watchlist/{itemKey})
// ---------------------------------------------------------------------------

export async function fetchCloudWatchlist(uid: string): Promise<WatchlistItem[]> {
  const path = `users/${uid}/watchlist`;
  try {
    const q = query(
      collection(db, path),
      where('userId', '==', uid),
      orderBy('updatedAt', 'desc'),
      limit(MAX_SYNC_ITEMS),
    );
    const snap = await getDocs(q);
    const items: WatchlistItem[] = [];
    snap.forEach((d) => {
      const data = d.data();
      items.push({
        key: `${data.chainId}:${data.address}`,
        chainId: String(data.chainId || ''),
        address: String(data.address || ''),
        pairAddress: String(data.pairAddress || ''),
        symbol: String(data.symbol || ''),
        name: String(data.name || ''),
        savedAt: typeof data.savedAt === 'number' ? data.savedAt : Date.now(),
        flagsObserved: typeof data.flagsObserved === 'number' ? data.flagsObserved : 0,
        coverage: String(data.coverage || '0/5'),
        verdict: data.verdict ? normalizeVerdict(data.verdict) : null,
        score: typeof data.score === 'number' ? data.score : null,
        lastScannedAt: typeof data.lastScannedAt === 'string' ? data.lastScannedAt : null,
        prevFlagsObserved:
          typeof data.prevFlagsObserved === 'number' ? data.prevFlagsObserved : null,
        prevCoverage: typeof data.prevCoverage === 'string' ? data.prevCoverage : null,
        prevVerdict: data.prevVerdict ? normalizeVerdict(data.prevVerdict) : null,
        prevScore: typeof data.prevScore === 'number' ? data.prevScore : null,
        prevScannedAt: typeof data.prevScannedAt === 'string' ? data.prevScannedAt : null,
        rescanCount: typeof data.rescanCount === 'number' ? data.rescanCount : 0,
      });
    });
    return items;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function upsertCloudWatchlistItem(
  uid: string,
  item: WatchlistItem,
  isUpdate = false,
): Promise<void> {
  const itemKey = sanitizeFirestoreId(item.key, `wl_${Date.now()}`);
  const path = `users/${uid}/watchlist/${itemKey}`;
  try {
    const ref = doc(db, 'users', uid, 'watchlist', itemKey);
    const payload = {
      userId: uid,
      itemKey,
      chainId: String(item.chainId || 'unknown').slice(0, 40),
      address: String(item.address || 'unknown').slice(0, 128),
      pairAddress: String(item.pairAddress || '').slice(0, 128),
      symbol: String(item.symbol || '').slice(0, 32),
      name: String(item.name || '').slice(0, 100),
      savedAt: Math.max(0, Number(item.savedAt) || Date.now()),
      flagsObserved: Math.round(clampNumber(Number(item.flagsObserved) || 0, 0, 500)),
      coverage: String(item.coverage || '0/5').slice(0, 16),
      verdict: item.verdict ? normalizeVerdict(item.verdict) : null,
      score:
        typeof item.score === 'number' && Number.isFinite(item.score)
          ? Math.round(clampNumber(item.score, 0, 100))
          : null,
      lastScannedAt: item.lastScannedAt ? String(item.lastScannedAt).slice(0, 64) : null,
      prevFlagsObserved:
        typeof item.prevFlagsObserved === 'number'
          ? Math.round(clampNumber(item.prevFlagsObserved, 0, 500))
          : null,
      prevCoverage: item.prevCoverage ? String(item.prevCoverage).slice(0, 16) : null,
      prevVerdict: item.prevVerdict ? normalizeVerdict(item.prevVerdict) : null,
      prevScore:
        typeof item.prevScore === 'number' && Number.isFinite(item.prevScore)
          ? Math.round(clampNumber(item.prevScore, 0, 100))
          : null,
      prevScannedAt: item.prevScannedAt ? String(item.prevScannedAt).slice(0, 64) : null,
      rescanCount: Math.round(clampNumber(Number(item.rescanCount) || 0, 0, 100000)),
      ...(isUpdate ? {} : { createdAt: serverTimestamp() }),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, payload, { merge: isUpdate });
  } catch (err) {
    handleFirestoreError(err, isUpdate ? OperationType.UPDATE : OperationType.WRITE, path);
  }
}

export async function deleteCloudWatchlistItem(uid: string, rawKey: string): Promise<void> {
  const itemKey = sanitizeFirestoreId(rawKey);
  const path = `users/${uid}/watchlist/${itemKey}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'watchlist', itemKey));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------------------------
// Track Record (/users/{uid}/trackRecord/{scanId})
// ---------------------------------------------------------------------------

export async function fetchCloudTrackRecord(uid: string): Promise<TrackRecordEntry[]> {
  const path = `users/${uid}/trackRecord`;
  try {
    const q = query(
      collection(db, path),
      where('userId', '==', uid),
      orderBy('updatedAt', 'desc'),
      limit(MAX_SYNC_ITEMS),
    );
    const snap = await getDocs(q);
    const items: TrackRecordEntry[] = [];
    snap.forEach((d) => {
      const data = d.data();
      items.push({
        scanId: String(data.scanId || d.id),
        input: String(data.input || ''),
        chain: typeof data.chain === 'string' ? data.chain : undefined,
        verdictAtScan: normalizeVerdict(data.verdictAtScan),
        scoreAtScan: typeof data.scoreAtScan === 'number' ? data.scoreAtScan : null,
        scannedAt: String(data.scannedAt || new Date().toISOString()),
        rulesVersion: typeof data.rulesVersion === 'string' ? data.rulesVersion : RULES_VERSION,
        outcomeLater:
          data.outcomeLater === 'rugged' ||
          data.outcomeLater === 'held' ||
          data.outcomeLater === 'dumped' ||
          data.outcomeLater === 'unknown'
            ? data.outcomeLater
            : 'none',
        outcomeNotes: String(data.outcomeNotes || ''),
        outcomeUpdatedAt: String(data.outcomeUpdatedAt || data.scannedAt || ''),
        outcomeHistory: Array.isArray(data.outcomeHistory)
          ? (data.outcomeHistory as TrackRecordEntry['outcomeHistory'])
          : [],
        chainIndex: typeof data.chainIndex === 'number' ? data.chainIndex : undefined,
        prevHash: typeof data.prevHash === 'string' ? data.prevHash : undefined,
        hash: typeof data.hash === 'string' ? data.hash : undefined,
      });
    });
    return items;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function upsertCloudTrackRecordEntry(
  uid: string,
  entry: TrackRecordEntry,
  isUpdate = false,
): Promise<void> {
  const scanId = sanitizeFirestoreId(entry.scanId, `scan_${Date.now()}`);
  const path = `users/${uid}/trackRecord/${scanId}`;
  try {
    const ref = doc(db, 'users', uid, 'trackRecord', scanId);
    const boundedHistory = (entry.outcomeHistory || []).slice(-25).map((r) => ({
      id: sanitizeFirestoreId(r.id, 'rev'),
      outcome: r.outcome,
      notes: String(r.notes || '').slice(0, 500),
      updatedAt: String(r.updatedAt || new Date().toISOString()).slice(0, 64),
      ...(r.prevHash ? { prevHash: String(r.prevHash).slice(0, 128) } : {}),
      ...(r.hash ? { hash: String(r.hash).slice(0, 128) } : {}),
    }));

    const payload: Record<string, unknown> = {
      userId: uid,
      scanId,
      input: String(entry.input || 'unknown').slice(0, 240),
      verdictAtScan: normalizeVerdict(entry.verdictAtScan),
      scannedAt: String(entry.scannedAt || new Date().toISOString()).slice(0, 64),
      outcomeLater: entry.outcomeLater,
      outcomeNotes: String(entry.outcomeNotes || '').slice(0, 500),
      outcomeUpdatedAt: String(entry.outcomeUpdatedAt || entry.scannedAt).slice(0, 64),
      outcomeHistory: boundedHistory,
      updatedAt: serverTimestamp(),
    };
    if (!isUpdate) {
      payload.createdAt = serverTimestamp();
      if (entry.chain) payload.chain = String(entry.chain).slice(0, 40);
      if (entry.rulesVersion) payload.rulesVersion = String(entry.rulesVersion).slice(0, 24);
      if (typeof entry.scoreAtScan === 'number' && Number.isFinite(entry.scoreAtScan)) {
        payload.scoreAtScan = Math.round(clampNumber(entry.scoreAtScan, 0, 100));
      } else {
        payload.scoreAtScan = null;
      }
    }
    if (typeof entry.chainIndex === 'number' && entry.chainIndex >= 0) {
      payload.chainIndex = Math.round(clampNumber(entry.chainIndex, 0, 1_000_000));
    }
    if (entry.prevHash) payload.prevHash = String(entry.prevHash).slice(0, 128);
    if (entry.hash) payload.hash = String(entry.hash).slice(0, 128);

    await setDoc(ref, payload, { merge: isUpdate });
  } catch (err) {
    handleFirestoreError(err, isUpdate ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

// ---------------------------------------------------------------------------
// AVP100x Prompt Studio Presets & History
// ---------------------------------------------------------------------------

export async function fetchCloudPromptPresets(uid: string): Promise<PromptPreset[]> {
  const path = `users/${uid}/promptPresets`;
  try {
    const q = query(
      collection(db, path),
      where('userId', '==', uid),
      orderBy('updatedAt', 'desc'),
      limit(MAX_SYNC_ITEMS),
    );
    const snap = await getDocs(q);
    const items: PromptPreset[] = [];
    snap.forEach((d) => {
      const data = d.data();
      items.push({
        id: String(data.presetId || d.id),
        title: String(data.title || 'Untitled Preset'),
        category: String(data.category || 'Custom'),
        prompt: String(data.prompt || ''),
        model: normalizeModel(data.model),
        createdAt:
          data.createdAt?.toDate?.()?.toISOString?.() || new Date().toISOString(),
        updatedAt:
          data.updatedAt?.toDate?.()?.toISOString?.() || new Date().toISOString(),
      });
    });
    return items;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function upsertCloudPromptPreset(
  uid: string,
  preset: PromptPreset,
): Promise<void> {
  const presetId = sanitizeFirestoreId(preset.id, `preset_${Date.now()}`);
  const path = `users/${uid}/promptPresets/${presetId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'promptPresets', presetId), {
      userId: uid,
      presetId,
      title: String(preset.title || 'Untitled Preset').trim().slice(0, 80) || 'Untitled',
      category: String(preset.category || 'Custom').trim().slice(0, 40) || 'Custom',
      prompt: String(preset.prompt || '').trim().slice(0, 4000) || 'Prompt',
      model: normalizeModel(preset.model),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteCloudPromptPreset(uid: string, rawId: string): Promise<void> {
  const presetId = sanitizeFirestoreId(rawId);
  const path = `users/${uid}/promptPresets/${presetId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'promptPresets', presetId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function fetchCloudPromptHistory(uid: string): Promise<PromptHistoryEntry[]> {
  const path = `users/${uid}/promptHistory`;
  try {
    const q = query(
      collection(db, path),
      where('userId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(30),
    );
    const snap = await getDocs(q);
    const items: PromptHistoryEntry[] = [];
    snap.forEach((d) => {
      const data = d.data();
      items.push({
        id: String(data.entryId || d.id),
        prompt: String(data.prompt || ''),
        response: String(data.response || ''),
        model: normalizeModel(data.model),
        createdAt:
          data.createdAt?.toDate?.()?.toISOString?.() || new Date().toISOString(),
      });
    });
    return items;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createCloudPromptHistoryEntry(
  uid: string,
  entry: PromptHistoryEntry,
): Promise<void> {
  const entryId = sanitizeFirestoreId(entry.id, `run_${Date.now()}`);
  const path = `users/${uid}/promptHistory/${entryId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'promptHistory', entryId), {
      userId: uid,
      entryId,
      prompt: String(entry.prompt || '').trim().slice(0, 4000) || 'Prompt',
      response: String(entry.response || '').slice(0, 12000),
      model: normalizeModel(entry.model),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteCloudPromptHistoryEntry(uid: string, rawId: string): Promise<void> {
  const entryId = sanitizeFirestoreId(rawId);
  const path = `users/${uid}/promptHistory/${entryId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'promptHistory', entryId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------------------------
// Scanner Benchmarks (/users/{uid}/benchmarkCases & /users/{uid}/benchmarkRuns)
// ---------------------------------------------------------------------------

function sanitizeScanResultForBenchmark(scan?: ScanResult): ScanResult | null {
  if (!scan || typeof scan !== 'object') return null;
  return {
    id: sanitizeFirestoreId(scan.id || `scan_${Date.now()}`),
    input: String(scan.input || 'unknown').slice(0, 240),
    chain: String(scan.chain || 'unknown').slice(0, 40),
    scannedAt: String(scan.scannedAt || new Date().toISOString()).slice(0, 64),
    rulesVersion: String(scan.rulesVersion || RULES_VERSION).slice(0, 24),
    verdict: normalizeVerdict(scan.verdict),
    score:
      typeof scan.score === 'number' && Number.isFinite(scan.score)
        ? Math.round(clampNumber(scan.score, 0, 100))
        : null,
    stages: sanitizeStages(scan.stages),
  };
}

export async function fetchCloudBenchmarkCases(uid: string): Promise<BenchmarkCase[]> {
  const path = `users/${uid}/benchmarkCases`;
  try {
    const q = query(
      collection(db, path),
      where('userId', '==', uid),
      orderBy('updatedAt', 'desc'),
      limit(100),
    );
    const snap = await getDocs(q);
    const items: BenchmarkCase[] = [];
    snap.forEach((d) => {
      const data = d.data();
      items.push({
        id: String(data.caseId || d.id),
        label: String(data.label || ''),
        contractOrHandle: String(data.contractOrHandle || ''),
        expectedLabel: data.expectedLabel === 'LEGIT' ? 'LEGIT' : 'RUG',
        notes: String(data.notes || ''),
        ...(data.lastResult ? { lastResult: data.lastResult as ScanResult } : {}),
        ...(typeof data.correct === 'boolean' ? { correct: data.correct } : {}),
      });
    });
    return items;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function upsertCloudBenchmarkCase(
  uid: string,
  item: BenchmarkCase,
  isUpdate = false,
): Promise<void> {
  const caseId = sanitizeFirestoreId(item.id, `case_${Date.now()}`);
  const path = `users/${uid}/benchmarkCases/${caseId}`;
  try {
    const ref = doc(db, 'users', uid, 'benchmarkCases', caseId);
    const payload: Record<string, unknown> = {
      userId: uid,
      caseId,
      label: String(item.label || 'Case').trim().slice(0, 80) || 'Case',
      contractOrHandle: String(item.contractOrHandle || 'unknown').trim().slice(0, 200) || 'unknown',
      expectedLabel: item.expectedLabel === 'LEGIT' ? 'LEGIT' : 'RUG',
      notes: String(item.notes || '').slice(0, 400),
      lastResult: sanitizeScanResultForBenchmark(item.lastResult),
      correct: typeof item.correct === 'boolean' ? item.correct : null,
      updatedAt: serverTimestamp(),
    };
    if (!isUpdate) {
      payload.createdAt = serverTimestamp();
    }
    await setDoc(ref, payload, { merge: isUpdate });
  } catch (err) {
    handleFirestoreError(err, isUpdate ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteCloudBenchmarkCase(uid: string, rawId: string): Promise<void> {
  const caseId = sanitizeFirestoreId(rawId);
  const path = `users/${uid}/benchmarkCases/${caseId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'benchmarkCases', caseId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function fetchCloudBenchmarkRuns(uid: string): Promise<BenchmarkRun[]> {
  const path = `users/${uid}/benchmarkRuns`;
  try {
    const q = query(
      collection(db, path),
      where('userId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(40),
    );
    const snap = await getDocs(q);
    const items: BenchmarkRun[] = [];
    snap.forEach((d) => {
      const data = d.data();
      items.push({
        id: String(data.runId || d.id),
        name: String(data.name || 'Frozen Run'),
        createdAt: String(data.runCreatedAt || new Date().toISOString()),
        rulesVersion: String(data.rulesVersion || RULES_VERSION),
        casesHash: String(data.casesHash || ''),
        caseCount: typeof data.caseCount === 'number' ? data.caseCount : 0,
        metrics: data.metrics as BenchmarkMetricsSnapshot,
        results: Array.isArray(data.results)
          ? (data.results as BenchmarkRunCaseSnapshot[])
          : [],
      });
    });
    return items;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createCloudBenchmarkRun(uid: string, run: BenchmarkRun): Promise<void> {
  const runId = sanitizeFirestoreId(run.id, `run_${Date.now()}`);
  const path = `users/${uid}/benchmarkRuns/${runId}`;
  try {
    const boundedResults = (Array.isArray(run.results) ? run.results : [])
      .slice(0, 100)
      .map((r) => ({
        caseId: sanitizeFirestoreId(r.caseId || 'case'),
        label: String(r.label || '').slice(0, 80),
        contractOrHandle: String(r.contractOrHandle || '').slice(0, 200),
        expectedLabel: r.expectedLabel === 'LEGIT' ? 'LEGIT' : 'RUG',
        verdict: r.verdict ? normalizeVerdict(r.verdict) : null,
        score:
          typeof r.score === 'number' && Number.isFinite(r.score)
            ? Math.round(clampNumber(r.score, 0, 100))
            : null,
        correct: typeof r.correct === 'boolean' ? r.correct : null,
      }));

    await setDoc(doc(db, 'users', uid, 'benchmarkRuns', runId), {
      userId: uid,
      runId,
      name: String(run.name || 'Frozen Run').trim().slice(0, 80) || 'Frozen Run',
      runCreatedAt: String(run.createdAt || new Date().toISOString()).slice(0, 64),
      rulesVersion: String(run.rulesVersion || RULES_VERSION).slice(0, 24),
      casesHash: String(run.casesHash || 'pending').slice(0, 128),
      caseCount: Math.round(clampNumber(Number(run.caseCount) || 1, 1, 200)),
      metrics: {
        totalCases: Math.max(0, Number(run.metrics?.totalCases) || 0),
        evaluatedCount: Math.max(0, Number(run.metrics?.evaluatedCount) || 0),
        abstainedCount: Math.max(0, Number(run.metrics?.abstainedCount) || 0),
        tp: Math.max(0, Number(run.metrics?.tp) || 0),
        fn: Math.max(0, Number(run.metrics?.fn) || 0),
        fp: Math.max(0, Number(run.metrics?.fp) || 0),
        tn: Math.max(0, Number(run.metrics?.tn) || 0),
        rugAbstained: Math.max(0, Number(run.metrics?.rugAbstained) || 0),
        legitAbstained: Math.max(0, Number(run.metrics?.legitAbstained) || 0),
        accuracy:
          typeof run.metrics?.accuracy === 'number' ? run.metrics.accuracy : null,
        precision:
          typeof run.metrics?.precision === 'number' ? run.metrics.precision : null,
        recall:
          typeof run.metrics?.recall === 'number' ? run.metrics.recall : null,
        fpr: typeof run.metrics?.fpr === 'number' ? run.metrics.fpr : null,
        fnr: typeof run.metrics?.fnr === 'number' ? run.metrics.fnr : null,
      },
      results: boundedResults,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteCloudBenchmarkRun(uid: string, rawId: string): Promise<void> {
  const runId = sanitizeFirestoreId(rawId);
  const path = `users/${uid}/benchmarkRuns/${runId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'benchmarkRuns', runId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
