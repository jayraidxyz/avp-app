import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  Archive,
  ChevronDown,
  ChevronUp,
  Download,
  FileText,
  FlaskConical,
  HelpCircle,
  Lock,
  Play,
  Plus,
  RefreshCw,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  BenchmarkCase,
  BenchmarkMetricsSnapshot,
  BenchmarkRun,
} from '../types/screening';
import { benchmarkRunStore, benchmarkStore } from '../lib/storage';
import { useCloudVault } from '../context/CloudVaultContext';
import { RULES_VERSION } from '../lib/rules';
import { hashBenchmarkCases } from '../lib/chain';
import {
  evaluateBenchmarkPrediction,
  formatVerdictLabel,
  runLabScanForInput,
} from '../utils/labScanner';
import { exportBenchmarkCsv, parseBenchmarkCsv } from '../utils/benchmarkCsv';
import { exportBenchmarkMarkdownReport } from '../utils/benchmarkReport';
import { ClayCard } from '../components/ui/ClayCard';
import { CrownIcon } from '../components/ui/CrownIcon';
import { ActionButton } from '../components/ui/ActionButton';
import { VerdictBadge } from '../components/ui/VerdictBadge';
import { VerdictFooter } from '../components/ui/VerdictFooter';
import { MascotMoment } from '../components/ui/MascotMoment';

function computeBenchmarkMetrics(cases: BenchmarkCase[]): BenchmarkMetricsSnapshot {
  let tp = 0;
  let fn = 0;
  let fp = 0;
  let tn = 0;
  let rugAbstained = 0;
  let legitAbstained = 0;

  for (const c of cases) {
    if (!c.lastResult) continue;
    const verdict = c.lastResult.verdict;
    if (verdict === 'UNVERIFIED') {
      if (c.expectedLabel === 'RUG') rugAbstained++;
      else legitAbstained++;
      continue;
    }

    if (c.expectedLabel === 'RUG') {
      if (verdict === 'TOXIC') tp++;
      else fn++;
    } else {
      if (verdict === 'TOXIC') fp++;
      else tn++;
    }
  }

  const evaluatedCount = tp + fn + fp + tn;
  const abstainedCount = rugAbstained + legitAbstained;

  const pct = (num: number, den: number): number | null =>
    den > 0 ? Number(((num / den) * 100).toFixed(1)) : null;

  return {
    totalCases: cases.length,
    evaluatedCount,
    abstainedCount,
    tp,
    fn,
    fp,
    tn,
    rugAbstained,
    legitAbstained,
    accuracy: pct(tp + tn, evaluatedCount),
    precision: pct(tp, tp + fp),
    recall: pct(tp, tp + fn),
    fpr: pct(fp, fp + tn),
    fnr: pct(fn, fn + tp),
  };
}

interface MetricCardItem {
  id: string;
  label: string;
  value: string;
  subtext: string;
  formula: string;
  accent?: boolean;
}

const MetricCard: React.FC<{ item: MetricCardItem }> = ({ item }) => (
  <div
    tabIndex={0}
    title={item.formula}
    className="group relative rounded-[16px] bg-[#0E0E0E] border-[1.5px] border-[#2A2A2A] hover:border-[#E10000]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A] p-4 space-y-1.5 transition-colors"
  >
    <div className="flex items-center justify-between gap-1.5">
      <span className="text-xs font-heading font-bold uppercase tracking-wider text-[#B3B3B3]">
        {item.label}
      </span>
      <HelpCircle className="w-3.5 h-3.5 text-[#B3B3B3] group-hover:text-[#FF554A] shrink-0" />
    </div>
    <p
      className={`font-heading font-bold text-2xl tabular-nums ${
        item.accent ? 'text-[#FF554A]' : 'text-white'
      }`}
    >
      {item.value}
    </p>
    <p className="font-mono-handle text-xs text-[#B3B3B3]">{item.subtext}</p>

    <div
      role="tooltip"
      className="pointer-events-none opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity duration-150 absolute left-0 right-0 -bottom-2 translate-y-full z-30 rounded-[12px] bg-[#050505] border border-[#E10000]/70 p-2.5 shadow-[0_8px_24px_rgba(0,0,0,0.85)]"
    >
      <span className="block font-heading font-bold text-xs uppercase tracking-wider text-[#FF554A] mb-0.5">
        Formula
      </span>
      <code className="font-mono-handle text-xs text-white break-words">
        {item.formula}
      </code>
    </div>
  </div>
);

export const BenchmarkPage: React.FC = () => {
  const {
    cloudSynced,
    benchmarkCases: cloudCases,
    benchmarkRuns: cloudRuns,
    saveBenchmarkCase,
    replaceBenchmarkCases,
    removeBenchmarkCase,
    clearBenchmarkCases,
    saveBenchmarkRun,
  } = useCloudVault();

  const initialRead = useMemo(() => benchmarkStore.tryList(), []);
  const [cases, setCases] = useState<BenchmarkCase[]>(() =>
    cloudCases.length > 0 ? cloudCases : initialRead.items,
  );
  const [frozenRuns, setFrozenRuns] = useState<BenchmarkRun[]>(() =>
    cloudRuns.length > 0 ? cloudRuns : benchmarkRunStore.list(),
  );
  const [currentCasesHash, setCurrentCasesHash] = useState<string>('');
  const [runNameInput, setRunNameInput] = useState('');
  const [freezeStatus, setFreezeStatus] = useState<string | null>(null);

  useEffect(() => {
    setCases(cloudCases);
  }, [cloudCases]);

  useEffect(() => {
    setFrozenRuns(cloudRuns);
  }, [cloudRuns]);

  const [benchError, setBenchError] = useState<string | null>(initialRead.error);
  const [failedRunIds, setFailedRunIds] = useState<string[]>([]);
  const [labelInput, setLabelInput] = useState('');
  const [contractInput, setContractInput] = useState('');
  const [expectedInput, setExpectedInput] = useState<'RUG' | 'LEGIT'>('RUG');
  const [notesInput, setNotesInput] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [csvStatus, setCsvStatus] = useState<string | null>(null);

  const [isRunningAll, setIsRunningAll] = useState(false);
  const [runningCaseId, setRunningCaseId] = useState<string | null>(null);
  const [progressDone, setProgressDone] = useState(0);
  const [progressTotal, setProgressTotal] = useState(0);
  const [currentRunLabel, setCurrentRunLabel] = useState('');
  const [expandedCaseIds, setExpandedCaseIds] = useState<Set<string>>(new Set());
  const [confirmClear, setConfirmClear] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    hashBenchmarkCases(cases)
      .then((digest) => {
        if (!cancelled) setCurrentCasesHash(digest);
      })
      .catch(() => {
        if (!cancelled) setCurrentCasesHash('');
      });
    return () => {
      cancelled = true;
    };
  }, [cases]);

  const updateCases = (updater: (prev: BenchmarkCase[]) => BenchmarkCase[]) => {
    setCases((prev) => {
      const next = updater(prev);
      const res = benchmarkStore.trySaveAll(next);
      if (!res.ok && res.error) {
        setBenchError(res.error);
      }
      return next;
    });
  };

  const handleReloadBenchmark = () => {
    const res = benchmarkStore.tryList();
    setCases(res.items);
    setBenchError(res.error);
  };

  const handleAddCase = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setCsvStatus(null);

    const cleanLabel = labelInput.trim();
    const cleanContract = contractInput.trim();
    const cleanNotes = notesInput.trim();

    if (!cleanLabel) {
      setFormError('Enter a token or case label.');
      return;
    }
    if (!cleanContract) {
      setFormError('Enter a contract address, ticker, @handle, or DEX URL.');
      return;
    }

    const newCase: BenchmarkCase = {
      id: `bench_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      label: cleanLabel.slice(0, 80),
      contractOrHandle: cleanContract.slice(0, 200),
      expectedLabel: expectedInput,
      notes: cleanNotes.slice(0, 400),
    };

    updateCases((prev) => [newCase, ...prev]);
    void saveBenchmarkCase(newCase, false);
    setLabelInput('');
    setContractInput('');
    setNotesInput('');
  };

  const handleDeleteCase = (id: string) => {
    updateCases((prev) => prev.filter((c) => c.id !== id));
    void removeBenchmarkCase(id);
  };

  const handleClearAll = () => {
    if (!confirmClear) {
      setConfirmClear(true);
      return;
    }
    void clearBenchmarkCases();
    setCases([]);
    setConfirmClear(false);
    setCsvStatus('Benchmark dataset cleared.');
  };

  const handleImportCsv = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const { cases: imported, skipped } = parseBenchmarkCsv(text);
      if (imported.length === 0) {
        setCsvStatus(
          `No valid rows found in ${file.name}. Expected columns: label,contractOrHandle,expectedLabel(RUG|LEGIT),notes`,
        );
        return;
      }
      const nextList = [...imported, ...cases];
      setCases(nextList);
      void replaceBenchmarkCases(nextList);
      setCsvStatus(
        `Imported ${imported.length} case(s) from ${file.name}${
          skipped > 0 ? ` (${skipped} invalid row(s) skipped)` : ''
        }.`,
      );
    } catch {
      setCsvStatus('Unable to read CSV file.');
    }
  };

  const triggerDownload = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleExportCsv = () => {
    if (cases.length === 0) return;
    triggerDownload(
      exportBenchmarkCsv(cases),
      `toxicology-benchmark-${new Date().toISOString().slice(0, 10)}.csv`,
      'text/csv;charset=utf-8;',
    );
  };

  const handleExportMarkdownReport = () => {
    if (cases.length === 0) return;
    const md = exportBenchmarkMarkdownReport({
      cases,
      metrics,
      casesHash: currentCasesHash || 'pending',
      activeRun: frozenRuns[0] || null,
    });
    triggerDownload(
      md,
      `toxicology-benchmark-report-v${RULES_VERSION}-${new Date().toISOString().slice(0, 10)}.md`,
      'text/markdown;charset=utf-8;',
    );
  };

  const handleFreezeRun = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cases.length === 0) return;
    const digest = currentCasesHash || (await hashBenchmarkCases(cases));
    const cleanName =
      runNameInput.trim() || `Run v${RULES_VERSION} (${new Date().toISOString().slice(0, 10)})`;

    const run: BenchmarkRun = {
      id: `run_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName.slice(0, 80),
      createdAt: new Date().toISOString(),
      rulesVersion: RULES_VERSION,
      casesHash: digest,
      caseCount: cases.length,
      metrics,
      results: cases.map((c) => ({
        caseId: c.id,
        label: c.label,
        contractOrHandle: c.contractOrHandle,
        expectedLabel: c.expectedLabel,
        verdict: c.lastResult?.verdict ?? null,
        score: c.lastResult?.score ?? null,
        correct: c.correct,
        rulesVersion: c.lastResult?.rulesVersion,
      })),
    };

    await saveBenchmarkRun(run);
    setRunNameInput('');
    setFreezeStatus(
      `Frozen snapshot "${run.name}" under Rules v${run.rulesVersion} (cases SHA-256 ${run.casesHash.slice(0, 10)}…).`,
    );
  };

  const handleRunSingle = async (target: BenchmarkCase) => {
    if (isRunningAll || runningCaseId) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setBenchError(`Network offline. Cannot scan "${target.label}".`);
      setFailedRunIds((prev) => (prev.includes(target.id) ? prev : [...prev, target.id]));
      return;
    }
    const controller = new AbortController();
    abortRef.current = controller;
    setBenchError(null);
    setRunningCaseId(target.id);
    try {
      const result = await runLabScanForInput(target.contractOrHandle, controller.signal);
      const correct = evaluateBenchmarkPrediction(target.expectedLabel, result.verdict);
      const updatedCase: BenchmarkCase = { ...target, lastResult: result, correct };
      updateCases((prev) =>
        prev.map((c) => (c.id === target.id ? updatedCase : c)),
      );
      void saveBenchmarkCase(updatedCase, true);
      if (result.verdict === 'UNVERIFIED') {
        setFailedRunIds((prev) => (prev.includes(target.id) ? prev : [...prev, target.id]));
      } else {
        setFailedRunIds((prev) => prev.filter((id) => id !== target.id));
      }
    } catch (err) {
      if (!controller.signal.aborted) {
        setBenchError(
          err instanceof Error
            ? `Scan failed for ${target.label}: ${err.message}`
            : `Scan failed for ${target.label}. Check connection and retry.`,
        );
        setFailedRunIds((prev) => (prev.includes(target.id) ? prev : [...prev, target.id]));
      }
    } finally {
      setRunningCaseId(null);
      abortRef.current = null;
    }
  };

  const runBatchSubset = async (subset: BenchmarkCase[]) => {
    if (subset.length === 0 || isRunningAll || runningCaseId) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setBenchError('Network offline. Reconnect to run benchmark scans.');
      return;
    }
    const controller = new AbortController();
    abortRef.current = controller;
    setIsRunningAll(true);
    setProgressDone(0);
    setProgressTotal(subset.length);
    setCsvStatus(null);
    setBenchError(null);
    const batchFailures: string[] = [];

    try {
      for (let i = 0; i < subset.length; i++) {
        if (controller.signal.aborted) break;
        const item = subset[i];
        setRunningCaseId(item.id);
        setCurrentRunLabel(item.label);

        try {
          const result = await runLabScanForInput(item.contractOrHandle, controller.signal);
          if (controller.signal.aborted) break;

          const correct = evaluateBenchmarkPrediction(item.expectedLabel, result.verdict);
          const updatedItem: BenchmarkCase = { ...item, lastResult: result, correct };
          updateCases((prev) =>
            prev.map((c) => (c.id === item.id ? updatedItem : c)),
          );
          void saveBenchmarkCase(updatedItem, true);
          if (result.verdict === 'UNVERIFIED') {
            batchFailures.push(item.id);
          }
        } catch {
          if (controller.signal.aborted) break;
          batchFailures.push(item.id);
        }
        setProgressDone(i + 1);
      }

      if (batchFailures.length > 0 && !controller.signal.aborted) {
        setFailedRunIds(batchFailures);
        setBenchError(
          `${batchFailures.length} case(s) returned UNABLE TO VERIFY or encountered upstream errors. You can retry those cases.`,
        );
      } else {
        setFailedRunIds([]);
      }
    } finally {
      setIsRunningAll(false);
      setRunningCaseId(null);
      setCurrentRunLabel('');
      abortRef.current = null;
    }
  };

  const handleRunAll = async () => {
    await runBatchSubset([...cases]);
  };

  const handleRetryFailed = async () => {
    const failedSet = new Set(failedRunIds);
    const subset = cases.filter((c) => failedSet.has(c.id));
    await runBatchSubset(subset.length > 0 ? subset : [...cases]);
  };

  const handleStopRun = () => {
    abortRef.current?.abort();
  };

  const toggleExpandEvidence = (id: string) => {
    setExpandedCaseIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const metrics = useMemo(() => computeBenchmarkMetrics(cases), [cases]);
  const rugCount = useMemo(
    () => cases.filter((c) => c.expectedLabel === 'RUG').length,
    [cases],
  );
  const legitCount = useMemo(
    () => cases.filter((c) => c.expectedLabel === 'LEGIT').length,
    [cases],
  );

  // Comparability checks (Upgrade G)
  const staleCaseRulesDetected = useMemo(
    () =>
      cases.some(
        (c) => c.lastResult && (c.lastResult.rulesVersion || '1.0.0') !== RULES_VERSION,
      ),
    [cases],
  );
  const staleFrozenRunRulesDetected = useMemo(
    () => frozenRuns.some((r) => r.rulesVersion !== RULES_VERSION),
    [frozenRuns],
  );
  const rulesChangedWarning = staleCaseRulesDetected || staleFrozenRunRulesDetected;

  const latestRun = frozenRuns[0] || null;
  const datasetChangedSinceLatestFreeze = Boolean(
    latestRun &&
      currentCasesHash &&
      latestRun.casesHash !== currentCasesHash,
  );

  const metricCards: MetricCardItem[] = [
    {
      id: 'total',
      label: 'Total Cases',
      value: String(metrics.totalCases),
      subtext: `${rugCount} RUG · ${legitCount} LEGIT`,
      formula: 'Total = count(all BenchmarkCase rows)',
    },
    {
      id: 'accuracy',
      label: 'Accuracy',
      value: metrics.accuracy !== null ? `${metrics.accuracy}%` : '—',
      subtext: `${metrics.evaluatedCount} verified runs`,
      formula: '(TP + TN) / (TP + TN + FP + FN) — excludes UNABLE TO VERIFY',
    },
    {
      id: 'precision',
      label: 'RUG Precision',
      value: metrics.precision !== null ? `${metrics.precision}%` : '—',
      subtext: `${metrics.tp} TP / ${metrics.tp + metrics.fp} flagged`,
      formula: 'Precision = TP / (TP + FP)',
      accent: true,
    },
    {
      id: 'recall',
      label: 'RUG Recall',
      value: metrics.recall !== null ? `${metrics.recall}%` : '—',
      subtext: `${metrics.tp} caught / ${metrics.tp + metrics.fn} rugs`,
      formula: 'Recall = TP / (TP + FN)',
      accent: true,
    },
    {
      id: 'fpr',
      label: 'False-Positive Rate',
      value: metrics.fpr !== null ? `${metrics.fpr}%` : '—',
      subtext: `${metrics.fp} legit flagged TOXIC`,
      formula: 'FPR = FP / (FP + TN) — LEGIT tokens flagged TOXIC',
    },
    {
      id: 'fnr',
      label: 'False-Negative Rate',
      value: metrics.fnr !== null ? `${metrics.fnr}%` : '—',
      subtext: `${metrics.fn} rug marked SAFE`,
      formula: 'FNR = FN / (FN + TP) — RUG tokens marked SAFE-LOOKING',
    },
    {
      id: 'abstained',
      label: 'Abstained',
      value: String(metrics.abstainedCount),
      subtext: 'UNABLE TO VERIFY (never correct)',
      formula: 'Abstained = count(lastResult.verdict === "UNVERIFIED")',
    },
  ];

  const progressPct =
    progressTotal > 0 ? Math.round((progressDone / progressTotal) * 100) : 0;

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
      className="space-y-6"
    >
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-xs font-heading font-bold uppercase tracking-wider text-[#FF554A]">
            <CrownIcon className="w-4 h-4" glow />
            <span>Empirical Validation · Rules v{RULES_VERSION}</span>
            {cloudSynced && (
              <span className="font-mono-handle font-normal text-emerald-300 border border-emerald-400/40 bg-emerald-500/10 rounded-full px-2 py-0.5 text-[11px] normal-case tracking-normal">
                Cloud Synced
              </span>
            )}
          </div>
          <h1 className="font-heading font-bold text-[28px] sm:text-[34px] text-white leading-tight">
            Scanner Benchmark
          </h1>
          <p className="text-sm sm:text-base text-[#B3B3B3] max-w-3xl">
            Test the live 5-stage scanner against labeled ground-truth cases, freeze versioned runs, and export explicit FP/FN reports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={cases.length === 0}
            onClick={handleExportMarkdownReport}
            className="min-h-[44px] px-4 rounded-full bg-[#161616] border border-[#2A2A2A] hover:border-white text-xs font-heading font-bold text-white inline-flex items-center gap-1.5 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A]"
          >
            <FileText className="w-3.5 h-3.5 text-[#FF554A]" />
            <span>Export benchmark report</span>
          </button>

          {isRunningAll ? (
            <ActionButton variant="secondary" onClick={handleStopRun}>
              <Square className="w-3.5 h-3.5 fill-current text-[#FF554A]" />
              <span>Stop ({progressDone}/{progressTotal})</span>
            </ActionButton>
          ) : (
            <ActionButton
              variant="primary"
              disabled={cases.length === 0 || runningCaseId !== null}
              onClick={handleRunAll}
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Run All ({cases.length})</span>
            </ActionButton>
          )}
        </div>
      </div>

      {/* Rules Changed / Dataset Mutated Comparability Warnings (Upgrade G) */}
      {rulesChangedWarning && (
        <div
          role="alert"
          className="rounded-[16px] bg-[#161616] border-[1.5px] border-[#E10000] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-sm text-[#FF554A]"
        >
          <div className="flex items-center gap-2.5 font-heading font-bold">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>Rules changed. Results are not comparable to earlier runs.</span>
          </div>
          <span className="font-mono-handle text-xs text-[#D4D4D4]">
            Current engine: v{RULES_VERSION}
          </span>
        </div>
      )}

      {datasetChangedSinceLatestFreeze && latestRun && (
        <div
          role="status"
          className="rounded-[16px] bg-[#161616] border border-amber-400/50 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-sm text-amber-200"
        >
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" />
            <span>
              Benchmark cases have changed since run &ldquo;{latestRun.name}&rdquo; was frozen (dataset hash changed). Re-run and freeze a new snapshot for an apples-to-apples comparison.
            </span>
          </div>
        </div>
      )}

      {/* Benchmark Error State with Retry */}
      {benchError && (
        <div
          role="alert"
          className="rounded-[16px] bg-[#161616] border-[1.5px] border-[#E10000] px-4 py-3 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 text-sm text-[#FF554A]">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{benchError}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {failedRunIds.length > 0 && !isRunningAll && (
              <button
                type="button"
                onClick={handleRetryFailed}
                className="min-h-[44px] px-4 rounded-full bg-[#E10000] hover:bg-[#FF2A1F] text-xs font-heading font-bold text-white inline-flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Retry Failed ({failedRunIds.length})</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleReloadBenchmark}
              className="min-h-[44px] px-4 rounded-full bg-[#0E0E0E] border border-[#2A2A2A] hover:border-white text-xs font-heading font-bold text-white inline-flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5 text-[#FF554A]" />
              <span>Retry Load</span>
            </button>
          </div>
        </div>
      )}

      {/* Warning Banner if cases < 40 */}
      {cases.length < 40 && (
        <div
          role="status"
          className="rounded-[16px] bg-[#161616] border-[1.5px] border-amber-400/50 px-4 py-3 flex flex-wrap items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2.5 text-sm text-amber-200 font-heading font-bold">
            <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" />
            <span>Sample too small to publish.</span>
          </div>
          <span className="font-mono-handle text-xs text-[#B3B3B3]">
            {cases.length}/40 total cases · {rugCount}/20 RUG · {legitCount}/20 LEGIT
          </span>
        </div>
      )}

      {/* Batch Progress Bar */}
      {(isRunningAll || progressTotal > 0) && (
        <ClayCard className="p-4 space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-heading font-bold text-white truncate">
              {isRunningAll
                ? `Scanning ${currentRunLabel || 'case'}... (${progressDone}/${progressTotal})`
                : `Batch completed (${progressDone}/${progressTotal})`}
            </span>
            <span className="font-mono-handle text-[#FF554A] tabular-nums shrink-0">
              {progressPct}%
            </span>
          </div>
          <div
            role="progressbar"
            aria-valuenow={progressPct}
            aria-valuemin={0}
            aria-valuemax={100}
            className="h-3 w-full rounded-full bg-[#050505] border border-[#2A2A2A] p-0.5 overflow-hidden"
          >
            <div
              className="h-full rounded-full bg-[#E10000] transition-all duration-200"
              style={{ width: `${Math.max(2, progressPct)}%` }}
            />
          </div>
        </ClayCard>
      )}

      {/* Metrics Panel */}
      <section aria-labelledby="benchmark-metrics-heading" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2
            id="benchmark-metrics-heading"
            className="font-heading font-bold text-sm uppercase tracking-wider text-[#B3B3B3]"
          >
            Detection Metrics (hover any metric for formula)
          </h2>
          <span className="font-mono-handle text-xs text-[#B3B3B3]">
            TOXIC → RUG · SAFE-LOOKING → LEGIT · UNABLE TO VERIFY → Abstained
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3">
          {metricCards.map((item) => (
            <MetricCard key={item.id} item={item} />
          ))}
        </div>
      </section>

      {/* Upgrade G: Freeze Run & Frozen Run Comparison Table */}
      <ClayCard className="p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-[#FF554A]" />
              <h2 className="font-heading font-bold text-base text-white">
                Frozen Benchmark Runs &amp; Comparability
              </h2>
            </div>
            <p className="text-xs font-mono-handle text-[#B3B3B3]">
              Active dataset SHA-256:{' '}
              <code className="text-white">
                {currentCasesHash ? `${currentCasesHash.slice(0, 16)}…` : 'computing…'}
              </code>{' '}
              · Rules v{RULES_VERSION}
            </p>
          </div>

          <form onSubmit={handleFreezeRun} className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 w-full lg:w-auto">
            <input
              type="text"
              maxLength={80}
              value={runNameInput}
              onChange={(e) => setRunNameInput(e.target.value)}
              placeholder={`Run name (e.g. Baseline v${RULES_VERSION})`}
              aria-label="Frozen run name"
              className="min-h-[44px] w-full sm:w-56 rounded-full bg-[#050505] border border-[#2A2A2A] px-3.5 text-base sm:text-xs text-white placeholder:text-[#B3B3B3] focus:outline-none focus:ring-2 focus:ring-[#FF554A]"
            />
            <button
              type="submit"
              disabled={cases.length === 0}
              className="min-h-[44px] px-4 rounded-full bg-[#E10000] hover:bg-[#FF2A1F] text-xs font-heading font-bold text-white inline-flex items-center gap-1.5 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A]"
            >
              <Archive className="w-3.5 h-3.5" />
              <span>Freeze run</span>
            </button>
          </form>
        </div>

        {freezeStatus && (
          <p
            role="status"
            className="rounded-xl bg-[#050505] border border-[#2A2A2A] px-3.5 py-2 text-xs font-mono-handle text-emerald-300"
          >
            {freezeStatus}
          </p>
        )}

        {frozenRuns.length === 0 ? (
          <p className="text-xs font-mono-handle text-[#B3B3B3]">
            No frozen runs yet. Run benchmark cases and click &ldquo;Freeze run&rdquo; to lock a timestamped snapshot bound to Rules v{RULES_VERSION} and the dataset SHA-256 hash.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs font-mono-handle">
              <thead>
                <tr className="border-b border-[#2A2A2A] text-[#B3B3B3]">
                  <th className="py-2 pr-3 font-normal">Run Name</th>
                  <th className="py-2 px-2 font-normal">Date</th>
                  <th className="py-2 px-2 font-normal">Rules</th>
                  <th className="py-2 px-2 font-normal">Cases Hash</th>
                  <th className="py-2 px-2 font-normal">Cases</th>
                  <th className="py-2 px-2 font-normal">Accuracy</th>
                  <th className="py-2 px-2 font-normal">Precision</th>
                  <th className="py-2 px-2 font-normal">Recall</th>
                  <th className="py-2 px-2 font-normal">FPR / FNR</th>
                  <th className="py-2 pl-2 font-normal">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#2A2A2A]/70">
                {frozenRuns.map((run) => {
                  const rulesMismatch = run.rulesVersion !== RULES_VERSION;
                  const hashMismatch =
                    Boolean(currentCasesHash) && run.casesHash !== currentCasesHash;

                  return (
                    <tr key={run.id} className="text-[#D4D4D4]">
                      <td className="py-2.5 pr-3 font-heading font-bold text-white">
                        {run.name}
                      </td>
                      <td className="py-2.5 px-2 whitespace-nowrap">
                        {new Date(run.createdAt).toLocaleDateString()}
                      </td>
                      <td className="py-2.5 px-2 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-full border ${
                            rulesMismatch
                              ? 'border-[#E10000] bg-[#E10000]/15 text-[#FF554A]'
                              : 'border-[#2A2A2A] bg-[#050505] text-white'
                          }`}
                        >
                          v{run.rulesVersion}
                        </span>
                      </td>
                      <td className="py-2.5 px-2 whitespace-nowrap">
                        {run.casesHash.slice(0, 10)}…
                      </td>
                      <td className="py-2.5 px-2 tabular-nums">
                        {run.caseCount} ({run.metrics.evaluatedCount} scored)
                      </td>
                      <td className="py-2.5 px-2 tabular-nums text-white">
                        {run.metrics.accuracy !== null ? `${run.metrics.accuracy}%` : '—'}
                      </td>
                      <td className="py-2.5 px-2 tabular-nums">
                        {run.metrics.precision !== null ? `${run.metrics.precision}%` : '—'}
                      </td>
                      <td className="py-2.5 px-2 tabular-nums">
                        {run.metrics.recall !== null ? `${run.metrics.recall}%` : '—'}
                      </td>
                      <td className="py-2.5 px-2 tabular-nums">
                        {run.metrics.fpr !== null ? `${run.metrics.fpr}%` : '—'} /{' '}
                        {run.metrics.fnr !== null ? `${run.metrics.fnr}%` : '—'}
                      </td>
                      <td className="py-2.5 pl-2 whitespace-nowrap">
                        {rulesMismatch ? (
                          <span className="text-[#FF554A]">Rules changed</span>
                        ) : hashMismatch ? (
                          <span className="text-amber-300">Cases edited</span>
                        ) : (
                          <span className="text-emerald-300">Comparable</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </ClayCard>

      {/* Confusion Matrix + Add Case & CSV Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start min-w-0">
        <ClayCard className="lg:col-span-5 min-w-0 p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-heading font-bold text-base text-white">Confusion Matrix</h2>
            <span className="font-mono-handle text-xs text-[#B3B3B3]">
              {metrics.evaluatedCount} scored · {metrics.abstainedCount} abstained
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs font-mono-handle">
              <thead>
                <tr className="border-b border-[#2A2A2A] text-[#B3B3B3]">
                  <th className="py-2 pr-2 font-normal">Actual \ Predicted</th>
                  <th className="py-2 px-2 text-[#FF554A]">TOXIC</th>
                  <th className="py-2 px-2 text-emerald-300">SAFE-LOOKING</th>
                  <th className="py-2 pl-2 text-amber-300">Abstained</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#2A2A2A]/70">
                <tr>
                  <td className="py-3 pr-2 font-heading font-bold text-white">
                    Expected RUG
                  </td>
                  <td className="py-3 px-2">
                    <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#E10000]/15 border border-[#E10000]/50 text-white font-bold tabular-nums">
                      {metrics.tp}
                      <span className="text-xs text-[#FF554A] font-normal">TP</span>
                    </span>
                  </td>
                  <td className="py-3 px-2">
                    <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#050505] border border-[#2A2A2A] text-[#D4D4D4] tabular-nums">
                      {metrics.fn}
                      <span className="text-xs text-[#B3B3B3]">FN</span>
                    </span>
                  </td>
                  <td className="py-3 pl-2 text-amber-300 tabular-nums">
                    {metrics.rugAbstained}
                  </td>
                </tr>
                <tr>
                  <td className="py-3 pr-2 font-heading font-bold text-white">
                    Expected LEGIT
                  </td>
                  <td className="py-3 px-2">
                    <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#050505] border border-[#2A2A2A] text-[#D4D4D4] tabular-nums">
                      {metrics.fp}
                      <span className="text-xs text-[#B3B3B3]">FP</span>
                    </span>
                  </td>
                  <td className="py-3 px-2">
                    <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-500/10 border border-emerald-400/40 text-white font-bold tabular-nums">
                      {metrics.tn}
                      <span className="text-xs text-emerald-300 font-normal">TN</span>
                    </span>
                  </td>
                  <td className="py-3 pl-2 text-amber-300 tabular-nums">
                    {metrics.legitAbstained}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </ClayCard>

        {/* Add Case Form + CSV Import/Export */}
        <ClayCard className="lg:col-span-7 min-w-0 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <FlaskConical className="w-4 h-4 text-[#FF554A]" />
              <h2 className="font-heading font-bold text-base text-white">Add Benchmark Case</h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,text/csv"
                onChange={handleImportCsv}
                className="hidden"
                aria-label="Import benchmark cases CSV"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[44px] px-3.5 rounded-full bg-[#161616] border border-[#2A2A2A] hover:border-white text-xs font-heading font-bold text-white inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A]"
              >
                <Upload className="w-3.5 h-3.5 text-[#FF554A]" />
                <span>Import CSV</span>
              </button>
              <button
                type="button"
                disabled={cases.length === 0}
                onClick={handleExportCsv}
                className="min-h-[44px] px-3.5 rounded-full bg-[#161616] border border-[#2A2A2A] hover:border-white text-xs font-heading font-bold text-white inline-flex items-center gap-1.5 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A]"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export CSV</span>
              </button>
            </div>
          </div>

          <form onSubmit={handleAddCase} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="bench-label" className="block text-xs text-[#B3B3B3] mb-1">
                  Label
                </label>
                <input
                  id="bench-label"
                  type="text"
                  maxLength={80}
                  value={labelInput}
                  onChange={(e) => setLabelInput(e.target.value)}
                  placeholder="e.g., Token name"
                  className="w-full min-h-[44px] rounded-full bg-[#050505] border border-[#2A2A2A] px-3.5 text-base sm:text-sm text-white placeholder:text-[#B3B3B3] focus:outline-none focus:ring-2 focus:ring-[#FF554A]"
                />
              </div>

              <div>
                <label htmlFor="bench-contract" className="block text-xs text-[#B3B3B3] mb-1">
                  Contract or Handle
                </label>
                <input
                  id="bench-contract"
                  type="text"
                  maxLength={200}
                  value={contractInput}
                  onChange={(e) => setContractInput(e.target.value)}
                  placeholder="Solana / 0x... / @handle"
                  className="w-full min-h-[44px] rounded-full bg-[#050505] border border-[#2A2A2A] px-3.5 text-base sm:text-sm text-white font-mono-handle placeholder:text-[#B3B3B3] focus:outline-none focus:ring-2 focus:ring-[#FF554A]"
                />
              </div>

              <div>
                <label htmlFor="bench-expected" className="block text-xs text-[#B3B3B3] mb-1">
                  Expected Truth
                </label>
                <select
                  id="bench-expected"
                  value={expectedInput}
                  onChange={(e) => setExpectedInput(e.target.value as 'RUG' | 'LEGIT')}
                  className="w-full min-h-[44px] rounded-full bg-[#050505] border border-[#2A2A2A] px-3.5 text-base sm:text-sm font-heading font-bold text-white focus:outline-none focus:ring-2 focus:ring-[#FF554A]"
                >
                  <option value="RUG">RUG</option>
                  <option value="LEGIT">LEGIT</option>
                </select>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
              <div className="flex-1">
                <label htmlFor="bench-notes" className="block text-xs text-[#B3B3B3] mb-1">
                  Notes (evidence why expected RUG or LEGIT)
                </label>
                <input
                  id="bench-notes"
                  type="text"
                  maxLength={400}
                  value={notesInput}
                  onChange={(e) => setNotesInput(e.target.value)}
                  placeholder="Optional provenance, post-mortem link, or date..."
                  className="w-full min-h-[44px] rounded-full bg-[#050505] border border-[#2A2A2A] px-3.5 text-base sm:text-sm text-white placeholder:text-[#B3B3B3] focus:outline-none focus:ring-2 focus:ring-[#FF554A]"
                />
              </div>

              <ActionButton type="submit" variant="primary" className="shrink-0">
                <Plus className="w-4 h-4" />
                <span>Add Case</span>
              </ActionButton>
            </div>
          </form>

          {formError && (
            <p role="alert" className="text-sm text-[#FF554A]">
              {formError}
            </p>
          )}
          {csvStatus && (
            <p role="status" className="text-sm font-mono-handle text-[#D4D4D4]">
              {csvStatus}
            </p>
          )}

          <p className="text-xs font-mono-handle text-[#B3B3B3]">
            CSV columns: <code className="text-white">label,contractOrHandle,expectedLabel,notes</code>
          </p>
        </ClayCard>
      </div>

      {/* Benchmark Cases Table */}
      <section aria-labelledby="benchmark-table-heading" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2
            id="benchmark-table-heading"
            className="font-heading font-bold text-sm uppercase tracking-wider text-[#B3B3B3]"
          >
            Benchmark Cases ({cases.length})
          </h2>

          {cases.length > 0 && (
            <button
              type="button"
              onClick={handleClearAll}
              onBlur={() => setConfirmClear(false)}
              className={`min-h-[44px] px-3.5 rounded-full border text-xs font-heading font-bold inline-flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A] ${
                confirmClear
                  ? 'bg-[#E10000] border-[#E10000] text-white'
                  : 'bg-[#161616] border-[#2A2A2A] text-[#B3B3B3] hover:text-white'
              }`}
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{confirmClear ? 'Click Again to Clear All' : 'Clear All'}</span>
            </button>
          )}
        </div>

        {cases.length === 0 ? (
          <MascotMoment
            mode="empty"
            title="BENCHMARK DATASET EMPTY"
            subtitle="Add at least 20 known rugs and 20 legitimate tokens above (or import a CSV) to evaluate scanner accuracy without fabricated metrics."
          />
        ) : (
          <ClayCard className="overflow-hidden">
            <div className="divide-y divide-[#2A2A2A]">
              {cases.map((item) => {
                const isRunningThis = runningCaseId === item.id;
                const expanded = expandedCaseIds.has(item.id);
                const last = item.lastResult;

                const matchBadge = !last ? (
                  <span className="font-mono-handle text-xs text-[#B3B3B3]">Not run</span>
                ) : last.verdict === 'UNVERIFIED' ? (
                  <span className="px-2 py-0.5 rounded-full border border-amber-400/50 bg-amber-500/10 text-amber-300 font-mono-handle text-xs">
                    Abstained
                  </span>
                ) : item.correct ? (
                  <span className="px-2 py-0.5 rounded-full border border-emerald-400/50 bg-emerald-500/10 text-emerald-300 font-mono-handle text-xs">
                    Match
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded-full border border-[#E10000]/70 bg-[#E10000]/15 text-[#FF554A] font-mono-handle text-xs">
                    Mismatch
                  </span>
                );

                return (
                  <div key={item.id} className="p-4 space-y-3">
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-heading font-bold text-sm text-white">
                            {item.label}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-xs font-mono-handle font-bold border ${
                              item.expectedLabel === 'RUG'
                                ? 'bg-[#E10000]/15 border-[#E10000]/60 text-[#FF554A]'
                                : 'bg-[#161616] border-[#2A2A2A] text-white'
                            }`}
                          >
                            Expected: {item.expectedLabel}
                          </span>
                          {matchBadge}
                        </div>

                        <p className="font-mono-handle text-xs text-[#B3B3B3] break-all">
                          {item.contractOrHandle}
                        </p>

                        {item.notes && (
                          <p className="text-sm text-[#D4D4D4] leading-relaxed">{item.notes}</p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {last && (
                          <VerdictBadge
                            verdict={last.verdict}
                            score={last.score}
                            rulesVersion={last.rulesVersion}
                            compact
                          />
                        )}

                        {last && last.stages.length > 0 && (
                          <button
                            type="button"
                            onClick={() => toggleExpandEvidence(item.id)}
                            aria-expanded={expanded}
                            className="min-h-[44px] px-3 rounded-full bg-[#161616] border border-[#2A2A2A] hover:border-white text-xs font-heading font-bold text-white inline-flex items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A]"
                          >
                            <span>Evidence</span>
                            {expanded ? (
                              <ChevronUp className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5" />
                            )}
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={isRunningAll || runningCaseId !== null}
                          onClick={() => handleRunSingle(item)}
                          aria-label={`Run scan for ${item.label}`}
                          className="min-h-[44px] px-3 rounded-full bg-[#161616] border border-[#2A2A2A] hover:border-white text-xs font-heading font-bold text-white inline-flex items-center gap-1.5 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A]"
                        >
                          <RefreshCw
                            className={`w-3.5 h-3.5 text-[#FF554A] ${
                              isRunningThis ? 'animate-spin' : ''
                            }`}
                          />
                          <span>{isRunningThis ? 'Scanning...' : last ? 'Re-run' : 'Run'}</span>
                        </button>

                        <button
                          type="button"
                          disabled={isRunningAll || isRunningThis}
                          onClick={() => handleDeleteCase(item.id)}
                          aria-label={`Delete ${item.label}`}
                          className="min-h-[44px] min-w-[44px] rounded-full bg-[#161616] border border-[#2A2A2A] hover:border-[#E10000] text-[#B3B3B3] hover:text-[#FF554A] flex items-center justify-center disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A]"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {expanded && last && (
                      <div className="rounded-[14px] bg-[#050505] border border-[#2A2A2A] p-3.5 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono-handle text-[#B3B3B3] pb-1 border-b border-[#2A2A2A]/70">
                          <span>
                            Chain: <strong className="text-white">{last.chain}</strong> · Verdict:{' '}
                            <strong className="text-white">{formatVerdictLabel(last.verdict)}</strong> ·
                            Rules: <strong className="text-white">v{last.rulesVersion || '1.0.0'}</strong>
                          </span>
                          <span>Scanned: {new Date(last.scannedAt).toLocaleString()}</span>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                          {last.stages.map((st) => (
                            <div
                              key={st.name}
                              className="p-2.5 rounded-xl bg-[#0E0E0E] border border-[#2A2A2A] space-y-1 text-xs"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-heading font-bold text-white">
                                  {st.name}
                                </span>
                                <span
                                  className={`font-mono-handle text-xs uppercase px-2 py-0.5 rounded-full border ${
                                    st.status === 'fail'
                                      ? 'text-[#FF554A] border-[#E10000]/60 bg-[#E10000]/10'
                                      : st.status === 'warn'
                                        ? 'text-amber-300 border-amber-400/50 bg-amber-500/10'
                                        : st.status === 'pass'
                                          ? 'text-emerald-300 border-emerald-400/50 bg-emerald-500/10'
                                          : 'text-[#B3B3B3] border-[#2A2A2A] bg-[#161616]'
                                  }`}
                                >
                                  {st.status}
                                </span>
                              </div>
                              <p className="font-mono-handle text-sm text-[#D4D4D4] leading-snug">
                                {st.evidence}
                              </p>
                              <p className="font-mono-handle text-xs text-[#B3B3B3] truncate">
                                Source: {st.source}
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </ClayCard>
        )}
      </section>

      <VerdictFooter />
    </motion.div>
  );
};
