import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowLeftRight,
  Bookmark,
  Compass,
  FileDown,
  FileImage,
  FileJson,
  History,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  WifiOff,
} from 'lucide-react';
import {
  LabCandidatePair,
  Stage1IdentityData,
  Stage2SafetyData,
  Stage3LiquidityData,
  Stage4MarketData,
  Stage5NarrativeData,
  StageResponse,
  TerminalFinding,
  WatchlistItem,
} from '../types/lab';
import {
  buildDeterministicRecap,
  formatElapsedSince,
  formatPairAge,
  formatUsd,
  parseLabInput,
} from '../utils/labParser';
import type { ScanResult } from '../types/screening';
import { scanResultStore, trackRecordStore } from '../lib/storage';
import { useCloudVault } from '../context/CloudVaultContext';
import { buildScanResultFromStages } from '../utils/labScanner';
import {
  exportTokenScansAsJson,
  exportTokenScansAsPdf,
  type ScanAuditContext,
} from '../utils/auditExport';
import { updateScanMetaTags } from '../utils/metaTags';
import { ClayCard } from '../components/ui/ClayCard';
import { CrownIcon } from '../components/ui/CrownIcon';
import { ActionButton } from '../components/ui/ActionButton';
import { MascotMoment } from '../components/ui/MascotMoment';
import { VerdictBadge } from '../components/ui/VerdictBadge';
import { VerdictFooter } from '../components/ui/VerdictFooter';
import { LabScannerStage } from '../components/lab/LabScannerStage';
import { DiagnosticsTerminal } from '../components/lab/DiagnosticsTerminal';
import { NewsAndXPanel } from '../components/lab/NewsAndXPanel';
import { ReportCardModal } from '../components/lab/ReportCardModal';
import { TokenCompareModal } from '../components/lab/TokenCompareModal';

const WATCHLIST_KEY = 'toxicology_lab_watchlist_v1';

const EXAMPLE_CHIPS = [
  { label: 'BONK', query: 'BONK' },
  { label: 'PEPE', query: 'PEPE' },
  {
    label: 'Try a pasted contract',
    query: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',
  },
  { label: '@bonk_inu', query: '@bonk_inu' },
];

const STAGE_TITLES: Record<number, string> = {
  1: '01 · Scanning Identity & Duplicates',
  2: '02 · Inspecting Contract Safety',
  3: '03 · Measuring Liquidity & Holders',
  4: '04 · Analyzing Market Activity',
  5: '05 · Checking Narrative & Social Links',
};

interface DiagnosticLabPageProps {
  onOpenGuide?: () => void;
  deepLinkScanId?: string | null;
  deepLinkInput?: string | null;
}

export const DiagnosticLabPage: React.FC<DiagnosticLabPageProps> = ({
  onOpenGuide,
  deepLinkScanId,
  deepLinkInput,
}) => {
  const [inputText, setInputText] = useState(deepLinkInput || '');
  const [resolving, setResolving] = useState(false);
  const [resolveError, setResolveError] = useState<string | null>(null);
  const [resolveErrorKind, setResolveErrorKind] = useState<
    'empty' | 'invalid' | 'rate_limit' | 'network' | 'api' | null
  >(null);
  const [rateLimitCountdown, setRateLimitCountdown] = useState<number>(0);
  const [candidates, setCandidates] = useState<LabCandidatePair[]>([]);
  const [selectedPair, setSelectedPair] = useState<LabCandidatePair | null>(null);
  const [loadedSavedScan, setLoadedSavedScan] = useState<ScanResult | null>(null);
  const [reportModalOpen, setReportModalOpen] = useState(false);

  const [stage1, setStage1] = useState<StageResponse<Stage1IdentityData> | null>(null);
  const [stage2, setStage2] = useState<StageResponse<Stage2SafetyData> | null>(null);
  const [stage3, setStage3] = useState<StageResponse<Stage3LiquidityData> | null>(null);
  const [stage4, setStage4] = useState<StageResponse<Stage4MarketData> | null>(null);
  const [stage5, setStage5] = useState<StageResponse<Stage5NarrativeData> | null>(null);

  const [loadingStage, setLoadingStage] = useState<number | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<number | null>(null);
  const [elapsedLabel, setElapsedLabel] = useState('—');
  const [isOffline, setIsOffline] = useState(
    typeof navigator !== 'undefined' ? !navigator.onLine : false,
  );

  const [aiRecap, setAiRecap] = useState<string | null>(null);
  const [aiRecapLoading, setAiRecapLoading] = useState(false);
  const [aiRecapError, setAiRecapError] = useState<string | null>(null);

  const {
    scans: savedScans,
    watchlist,
    cloudSynced,
    saveScan,
    removeScan,
    saveWatchlistItem,
    removeWatchlistItem,
    syncTrackRecordEntry,
  } = useCloudVault();

  const [scanExportStatus, setScanExportStatus] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [compareOpen, setCompareOpen] = useState(false);
  const [compareLeftId, setCompareLeftId] = useState<string | null>(null);
  const [compareRightId, setCompareRightId] = useState<string | null>(null);

  const [watchlistError, setWatchlistError] = useState<string | null>(null);

  const reloadWatchlist = () => {
    setWatchlistError(null);
    try {
      const raw = localStorage.getItem(WATCHLIST_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        throw new Error('Malformed watchlist data');
      }
    } catch {
      setWatchlistError('Unable to read Saved Watchlist from local storage.');
    }
  };

  const scanTokenRef = useRef(0);
  const xHandleHintRef = useRef('');
  const lastQueryRef = useRef('');
  const parsedInput = useMemo(() => parseLabInput(inputText), [inputText]);

  // Network online/offline listeners
  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Freshness timer ticker ("Updated Xs ago")
  useEffect(() => {
    setElapsedLabel(formatElapsedSince(lastUpdatedAt));
    if (!lastUpdatedAt) return;
    const id = window.setInterval(() => {
      setElapsedLabel(formatElapsedSince(lastUpdatedAt));
    }, 1000);
    return () => window.clearInterval(id);
  }, [lastUpdatedAt]);

  // Live 1s countdown when rate-limited (HTTP 429 + Retry-After)
  useEffect(() => {
    if (rateLimitCountdown <= 0) return;
    const id = window.setInterval(() => {
      setRateLimitCountdown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [rateLimitCountdown]);

  const fetchSingleStage = useCallback(
    async (
      stageNum: number,
      pair: LabCandidatePair,
      xHandleHint = '',
    ): Promise<StageResponse<unknown>> => {
      const qs = new URLSearchParams({
        chain: pair.chainId,
        address: pair.baseToken.address,
        pairAddress: pair.pairAddress,
        symbol: pair.baseToken.symbol,
        name: pair.baseToken.name,
        ...(xHandleHint ? { xHandle: xHandleHint } : {}),
      });
      const resp = await fetch(`/api/lab/stage/${stageNum}?${qs.toString()}`);
      const json = (await resp.json()) as StageResponse<unknown>;
      return json;
    },
    [],
  );

  const runStagesForPair = useCallback(
    async (pair: LabCandidatePair, silentRefresh = false) => {
      const runId = ++scanTokenRef.current;
      setSelectedPair(pair);
      if (!silentRefresh) {
        setStage1(null);
        setStage2(null);
        setStage3(null);
        setStage4(null);
        setStage5(null);
        setAiRecap(null);
        setAiRecapError(null);
      }
      setIsScanning(true);

      const setters = [
        (r: StageResponse<unknown>) => setStage1(r as StageResponse<Stage1IdentityData>),
        (r: StageResponse<unknown>) => setStage2(r as StageResponse<Stage2SafetyData>),
        (r: StageResponse<unknown>) => setStage3(r as StageResponse<Stage3LiquidityData>),
        (r: StageResponse<unknown>) => setStage4(r as StageResponse<Stage4MarketData>),
        (r: StageResponse<unknown>) => setStage5(r as StageResponse<Stage5NarrativeData>),
      ];

      for (let s = 1; s <= 5; s++) {
        if (scanTokenRef.current !== runId) return;
        setLoadingStage(s);
        try {
          const result = await fetchSingleStage(s, pair, xHandleHintRef.current);
          if (scanTokenRef.current !== runId) return;
          setters[s - 1](result);
        } catch {
          if (scanTokenRef.current !== runId) return;
          setters[s - 1]({
            stage: s,
            title: STAGE_TITLES[s],
            ok: false,
            data: null,
            findings: [
              {
                id: `s${s}_net_err_${Date.now()}`,
                stage: s,
                timestamp: new Date().toTimeString().slice(0, 8),
                severity: 'ERR',
                label: `Stage ${s} network error`,
                summary: `Stage ${s} unavailable, source timed out`,
                rawValue: 'Network request failed',
                sourceName: 'Lab Proxy',
                sourceUrl: pair.url,
              },
            ],
            sources: [{ source: `Stage ${s}`, ok: false, latencyMs: 0, cached: false }],
            error: `Stage ${s} unavailable, source timed out`,
            fetchedAt: Date.now(),
          });
        }
      }

      if (scanTokenRef.current === runId) {
        setLoadingStage(null);
        setIsScanning(false);
        setLastUpdatedAt(Date.now());
      }
    },
    [fetchSingleStage],
  );

  // 30-second auto-poll while a pair is active & online
  useEffect(() => {
    if (!selectedPair || isScanning || isOffline) return;
    const id = window.setInterval(() => {
      runStagesForPair(selectedPair, true);
    }, 30_000);
    return () => window.clearInterval(id);
  }, [selectedPair, isScanning, isOffline, runStagesForPair]);

  const handleRetryStage = async (stageNum: number) => {
    if (!selectedPair) return;
    setLoadingStage(stageNum);
    try {
      const result = await fetchSingleStage(stageNum, selectedPair, xHandleHintRef.current);
      if (stageNum === 1) setStage1(result as StageResponse<Stage1IdentityData>);
      if (stageNum === 2) setStage2(result as StageResponse<Stage2SafetyData>);
      if (stageNum === 3) setStage3(result as StageResponse<Stage3LiquidityData>);
      if (stageNum === 4) setStage4(result as StageResponse<Stage4MarketData>);
      if (stageNum === 5) setStage5(result as StageResponse<Stage5NarrativeData>);
      setLastUpdatedAt(Date.now());
    } finally {
      setLoadingStage(null);
    }
  };

  const handleSubmit = async (queryOverride?: string) => {
    const queryValue = (queryOverride ?? inputText).trim();
    lastQueryRef.current = queryValue;
    const parsed = parseLabInput(queryValue);
    if (!queryValue) {
      setResolveErrorKind('empty');
      setResolveError('No target entered. Paste a contract address, ticker, @handle, or DEX link to start.');
      return;
    }
    if (!parsed.valid) {
      setResolveErrorKind('invalid');
      setResolveError(parsed.error || 'Invalid address or query. Check the EVM (42 chars) or Solana base58 format.');
      return;
    }

    if (isOffline) {
      setResolveErrorKind('network');
      setResolveError('You appear to be offline. Reconnect to query live sources and retry.');
      return;
    }

    xHandleHintRef.current = parsed.kind === 'x_handle' ? parsed.normalized : '';
    setLoadedSavedScan(null);
    setResolveError(null);
    setResolveErrorKind(null);
    setRateLimitCountdown(0);
    setResolving(true);
    setCandidates([]);

    try {
      const resp = await fetch(`/api/lab/resolve?q=${encodeURIComponent(queryValue)}`);
      const json = await resp.json();
      if (resp.status === 429 || json?.code === 'RATE_LIMITED') {
        const headerRetry = Number(resp.headers.get('Retry-After'));
        const retrySec = Math.max(
          1,
          Number(json?.retryAfterSeconds) || (Number.isFinite(headerRetry) ? headerRetry : 30),
        );
        setRateLimitCountdown(retrySec);
        setResolveErrorKind('rate_limit');
        setResolveError(
          json.error || `Rate limit reached (429). Retry available in ${retrySec}s.`,
        );
        setResolving(false);
        return;
      }
      if (!resp.ok) {
        setResolveErrorKind('api');
        setResolveError(json.error || 'Unable to resolve token query from upstream source.');
        setResolving(false);
        return;
      }

      const found: LabCandidatePair[] = json.candidates || [];
      if (found.length === 0) {
        setResolveErrorKind('api');
        setResolveError('No matching pairs returned from DexScreener for that input.');
        setResolving(false);
        return;
      }

      setCandidates(found);
      setResolving(false);

      if (found.length === 1 || parsed.kind === 'dexscreener_url') {
        runStagesForPair(found[0]);
      } else {
        if (parsed.kind === 'evm_address' || parsed.kind === 'solana_address' || parsed.kind === 'pumpfun_url') {
          runStagesForPair(found[0]);
        }
      }
    } catch {
      setResolveErrorKind('network');
      setResolveError('Network error resolving target. Check connection and retry.');
      setResolving(false);
    }
  };

  const allStages = [stage1, stage2, stage3, stage4, stage5];
  const completedStages = allStages.filter((s) => s !== null).length;
  const dataCoverageCount = allStages.filter((s) => s?.ok).length;
  const failedSources: string[] = [];
  allStages.forEach((st) => {
    if (!st) return;
    if (!st.ok) {
      const failedNames = (st.sources || [])
        .filter((src) => !src.ok)
        .map((src) => src.source);
      failedSources.push(
        failedNames.length > 0
          ? `${failedNames.join(', ')} (Stage ${st.stage})`
          : `Stage ${st.stage} (${st.title})`,
      );
    } else {
      (st.sources || []).forEach((src) => {
        if (!src.ok && src.statusCode !== 404 && !/Unsupported chain/i.test(src.error || '')) {
          failedSources.push(`${src.source} (Stage ${st.stage})`);
        }
      });
    }
  });
  const allFindings: TerminalFinding[] = allStages.flatMap((s) => s?.findings || []);
  const flagsObservedCount = allFindings.filter((f) => f.severity === 'FLAG').length;
  const scanPercent = (completedStages / 5) * 100;
  const scanFinished = completedStages === 5 && !isScanning;

  const computedScanResult: ScanResult | null = useMemo(() => {
    if (!scanFinished || !selectedPair) return null;
    return buildScanResultFromStages({
      input: inputText.trim() || selectedPair.baseToken.address,
      chain: selectedPair.chainId,
      stage1,
      stage2,
      stage3,
      stage4,
      stage5,
    });
  }, [scanFinished, selectedPair, inputText, stage1, stage2, stage3, stage4, stage5]);

  const activeScanResult: ScanResult | null = computedScanResult || loadedSavedScan;

  const savedScanKeyRef = useRef<string>('');
  useEffect(() => {
    if (!computedScanResult || !selectedPair) return;
    const key = `${selectedPair.pairAddress}:${lastUpdatedAt ?? 0}`;
    if (savedScanKeyRef.current === key) return;
    savedScanKeyRef.current = key;

    void saveScan(computedScanResult);
    void trackRecordStore.logScan(computedScanResult).then((entries) => {
      const logged = entries.find((e) => e.scanId === computedScanResult.id);
      if (logged) {
        void syncTrackRecordEntry(logged, false);
      }
    });

    // Automatic Scan Diff Tracking if this token is already on the Watchlist
    const wlKey = `${selectedPair.chainId}:${selectedPair.baseToken.address}`;
    const existingWl = watchlist.find((w) => w.key === wlKey);
    if (existingWl) {
      const updatedItem: WatchlistItem = {
        ...existingWl,
        pairAddress: selectedPair.pairAddress,
        symbol: selectedPair.baseToken.symbol,
        name: selectedPair.baseToken.name,
        savedAt: Date.now(),
        prevFlagsObserved: existingWl.flagsObserved,
        prevCoverage: existingWl.coverage,
        prevVerdict: existingWl.verdict ?? null,
        prevScore: existingWl.score ?? null,
        prevScannedAt: existingWl.lastScannedAt ?? new Date(existingWl.savedAt).toISOString(),
        flagsObserved: flagsObservedCount,
        coverage: `${dataCoverageCount}/5`,
        verdict: computedScanResult.verdict,
        score: computedScanResult.score,
        lastScannedAt: computedScanResult.scannedAt,
        rescanCount: (existingWl.rescanCount ?? 0) + 1,
      };
      void saveWatchlistItem(updatedItem);
    }

    if (typeof window !== 'undefined') {
      const nextUrl = `/lab?scan=${encodeURIComponent(computedScanResult.id)}&input=${encodeURIComponent(
        computedScanResult.input,
      )}`;
      window.history.replaceState({}, '', nextUrl);
    }
  }, [
    computedScanResult,
    selectedPair,
    lastUpdatedAt,
    saveScan,
    syncTrackRecordEntry,
    watchlist,
    flagsObservedCount,
    dataCoverageCount,
    saveWatchlistItem,
  ]);

  const activeScanContextMap = useMemo<Record<string, ScanAuditContext>>(() => {
    if (!activeScanResult || !selectedPair) return {};
    return {
      [activeScanResult.id]: {
        tokenName: selectedPair.baseToken.name,
        tokenSymbol: selectedPair.baseToken.symbol,
      },
    };
  }, [activeScanResult, selectedPair]);

  const handleExportScans = (
    scans: ScanResult[],
    format: 'json' | 'pdf',
  ) => {
    const res =
      format === 'json'
        ? exportTokenScansAsJson(scans, activeScanContextMap)
        : exportTokenScansAsPdf(scans, activeScanContextMap);
    setScanExportStatus({
      ok: res.ok,
      message: res.ok
        ? `Exported ${res.filename}`
        : res.error || `Unable to export ${format.toUpperCase()} report.`,
    });
  };

  const handleRemoveSavedScan = (scanId: string) => {
    void removeScan(scanId);
    if (loadedSavedScan?.id === scanId) {
      setLoadedSavedScan(null);
    }
  };

  const openCompareModal = (left?: string | null, right?: string | null) => {
    setCompareLeftId(left ?? savedScans[0]?.id ?? null);
    setCompareRightId(
      right ??
        savedScans.find((s) => s.id !== (left ?? savedScans[0]?.id))?.id ??
        savedScans[0]?.id ??
        null,
    );
    setCompareOpen(true);
  };

  // Dynamic document title & client-side meta tags per active scan
  useEffect(() => {
    const tokenDisplay = selectedPair
      ? `${selectedPair.baseToken.name} ($${selectedPair.baseToken.symbol})`
      : activeScanResult?.input;
    updateScanMetaTags(activeScanResult, tokenDisplay);
    return () => {
      updateScanMetaTags(null);
    };
  }, [activeScanResult, selectedPair]);

  // Deep link handling (?scan=<id> or ?input=<contract>)
  const deepLinkAppliedRef = useRef<string>('');
  useEffect(() => {
    const sig = `${deepLinkScanId || ''}|${deepLinkInput || ''}`;
    if (!sig || sig === '|' || deepLinkAppliedRef.current === sig) return;
    deepLinkAppliedRef.current = sig;

    if (deepLinkScanId) {
      const found = scanResultStore.list().find((s) => s.id === deepLinkScanId);
      if (found) {
        setLoadedSavedScan(found);
        setInputText(found.input);
        return;
      }
    }

    if (deepLinkInput && !isOffline) {
      setInputText(deepLinkInput);
      void handleSubmit(deepLinkInput);
    }
  }, [deepLinkScanId, deepLinkInput, isOffline]);

  const activeStageNum = loadingStage || (completedStages < 5 ? completedStages + 1 : 5);
  const stageLabel = isScanning
    ? STAGE_TITLES[activeStageNum] || 'Scanning...'
    : scanFinished
      ? `Scan Complete · ${selectedPair?.baseToken.symbol || 'Target'}`
      : selectedPair
        ? `Ready · ${selectedPair.baseToken.symbol}`
        : 'Scanner Standby';

  const pairKey = selectedPair
    ? `${selectedPair.chainId}:${selectedPair.baseToken.address}`
    : '';
  const isSavedInWatchlist = Boolean(
    pairKey && watchlist.some((w) => w.key === pairKey),
  );

  const handleToggleWatchlist = () => {
    if (!selectedPair) return;
    const exists = watchlist.some((item) => item.key === pairKey);
    if (exists) {
      void removeWatchlistItem(pairKey);
      return;
    }
    const item: WatchlistItem = {
      key: pairKey,
      chainId: selectedPair.chainId,
      address: selectedPair.baseToken.address,
      pairAddress: selectedPair.pairAddress,
      symbol: selectedPair.baseToken.symbol,
      name: selectedPair.baseToken.name,
      savedAt: Date.now(),
      flagsObserved: flagsObservedCount,
      coverage: `${dataCoverageCount}/5`,
      verdict: activeScanResult?.verdict ?? null,
      score: activeScanResult?.score ?? null,
      lastScannedAt: activeScanResult?.scannedAt ?? new Date().toISOString(),
      prevFlagsObserved: null,
      prevCoverage: null,
      prevVerdict: null,
      prevScore: null,
      prevScannedAt: null,
      rescanCount: 0,
    };
    void saveWatchlistItem(item);
  };

  const handleRemoveWatchlistItem = (key: string) => {
    void removeWatchlistItem(key);
  };

  const handleGenerateAiRecap = async () => {
    if (!selectedPair || !scanFinished) return;
    setAiRecapLoading(true);
    setAiRecapError(null);

    const summaryPayload = {
      token: selectedPair.baseToken,
      chain: selectedPair.chainId,
      identity: stage1?.data,
      safety: stage2?.data,
      liquidity: stage3?.data
        ? {
            liquidityUsd: stage3.data.liquidityUsd,
            lpLockedOrBurnedPct: stage3.data.lpLockedOrBurnedPct,
            top10HolderPct: stage3.data.top10HolderPct,
            holderCount: stage3.data.holderCount,
          }
        : null,
      market: stage4?.data,
      links: {
        claimedCount: stage5?.data?.links.length ?? 0,
        resolvedCount: stage5?.data?.links.filter((l) => l.resolves).length ?? 0,
      },
      flagsObserved: flagsObservedCount,
    };

    const deterministicFallback = buildDeterministicRecap(summaryPayload);

    try {
      const resp = await fetch('/api/lab/recap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ summaryPayload }),
      });
      const json = (await resp.json()) as {
        ok?: boolean;
        message?: string;
        recap?: string;
      };
      if (!resp.ok || json.ok === false) {
        setAiRecapError('Summary temporarily unavailable.');
        setAiRecap(json.recap || deterministicFallback);
      } else {
        setAiRecap(json.recap || deterministicFallback);
      }
    } catch {
      setAiRecapError('Summary temporarily unavailable.');
      setAiRecap(deterministicFallback);
    } finally {
      setAiRecapLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Offline Banner */}
      {isOffline && (
        <div
          role="alert"
          className="clay-card p-3.5 border-[#E10000] flex items-center gap-3 text-xs text-white"
        >
          <WifiOff className="w-4 h-4 text-[#FF554A] shrink-0" />
          <span>Network offline detected. Live token screening pauses until connection resumes.</span>
        </div>
      )}

      {/* Header + Positioning Copy */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-heading font-bold uppercase tracking-wider text-[#FF554A]">
            <CrownIcon className="w-4 h-4" glow />
            <span>Live 5-Stage Screening</span>
          </div>
          {onOpenGuide && (
            <button
              type="button"
              onClick={onOpenGuide}
              className="min-h-[44px] px-3.5 rounded-full bg-[#161616] border border-[#2A2A2A] hover:border-[#E10000] text-xs font-heading font-bold text-white inline-flex items-center gap-1.5 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A]"
            >
              <Compass className="w-3.5 h-3.5 text-[#FF554A]" />
              <span>App &amp; 3D Guide</span>
            </button>
          )}
        </div>
        <h1 className="font-heading font-bold text-[28px] sm:text-[36px] leading-tight text-white">
          Diagnostic Lab
        </h1>
        <p className="text-sm sm:text-base text-[#A3A3A3] max-w-3xl leading-relaxed">
          Most people don&apos;t lose in Web3 because they&apos;re early or late. They lose because they can&apos;t tell real infrastructure from packaged poison. This page is a live lab: security filters, narrative autopsies, and evidence-backed breakdowns. No paid groups. No hype.
        </p>
      </div>

      {/* Smart Single Input + Example Chips */}
      <ClayCard className="p-4 sm:p-5 space-y-3">
        <form
          autoComplete="off"
          onSubmit={(e) => {
            e.preventDefault();
            handleSubmit();
          }}
          className="flex flex-col sm:flex-row gap-3"
        >
          <div className="relative flex-1">
            <Search
              className="w-4 h-4 text-[#A3A3A3] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              autoComplete="off"
              value={inputText}
              onChange={(e) => {
                setInputText(e.target.value);
                if (resolveError) setResolveError(null);
              }}
              placeholder="Paste contract (0x... / Solana), ticker, @handle, DexScreener or Pump.fun link"
              aria-label="Token contract address, ticker, X handle, or DEX link"
              className="w-full min-h-[48px] rounded-full bg-[#050505] border-[1.5px] border-[#2A2A2A] pl-11 pr-4 text-sm text-white placeholder:text-[#B3B3B3] font-mono-handle focus:outline-none focus:ring-2 focus:ring-[#FF554A] focus:border-[#E10000]"
            />
          </div>

          <ActionButton
            type="submit"
            variant="primary"
            disabled={resolving || isOffline}
            className="sm:w-auto w-full shrink-0"
          >
            {resolving ? 'Resolving...' : 'Run Diagnosis'}
          </ActionButton>
        </form>

        {/* Auto-detect chip + Example chips */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            {inputText.trim().length > 0 && (
              <span
                className={`px-3 py-1 rounded-full text-xs font-mono-handle border ${
                  parsedInput.valid
                    ? 'bg-[#E10000]/15 border-[#E10000]/50 text-[#FF554A]'
                    : 'bg-[#161616] border-[#E10000] text-[#FF554A]'
                }`}
              >
                {parsedInput.label}
              </span>
            )}

            {EXAMPLE_CHIPS.map((chip) => (
              <button
                key={chip.label}
                type="button"
                onClick={() => {
                  setInputText(chip.query);
                  setResolveError(null);
                  setResolveErrorKind(null);
                  handleSubmit(chip.query);
                }}
                className="min-h-[44px] px-3.5 rounded-full bg-[#161616] border border-[#2A2A2A] hover:border-white text-xs font-mono-handle text-[#D4D4D4] hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A]"
              >
                {chip.label}
              </button>
            ))}
          </div>

          {selectedPair && (
            <div className="flex items-center gap-2 text-xs text-[#B3B3B3] font-mono-handle">
              <span>{elapsedLabel}</span>
              <button
                type="button"
                onClick={() => runStagesForPair(selectedPair, true)}
                disabled={isScanning || isOffline}
                aria-label="Refresh scan telemetry"
                className="min-h-[44px] px-3 rounded-full bg-[#161616] border border-[#2A2A2A] hover:border-white text-xs font-heading font-bold text-white inline-flex items-center gap-1.5 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A]"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isScanning ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            </div>
          )}
        </div>

        {resolveError && (
          <div
            role="alert"
            className="rounded-[14px] bg-[#050505] border border-[#E10000] px-4 py-3 flex flex-wrap items-center justify-between gap-3"
          >
            <div className="space-y-0.5">
              <span className="block text-xs font-heading font-bold uppercase tracking-wider text-[#FF554A]">
                {resolveErrorKind === 'rate_limit'
                  ? 'Rate Limit Reached (429)'
                  : resolveErrorKind === 'invalid'
                    ? 'Invalid Address / Input'
                    : resolveErrorKind === 'empty'
                      ? 'Input Required'
                      : resolveErrorKind === 'network'
                        ? 'Network Error'
                        : 'Upstream API Failure'}
              </span>
              <p className="text-sm text-[#D4D4D4]">
                {resolveErrorKind === 'rate_limit' && rateLimitCountdown > 0
                  ? `Rate limit reached (429). Retry available in ${rateLimitCountdown}s.`
                  : resolveError}
              </p>
            </div>

            <button
              type="button"
              disabled={resolveErrorKind === 'rate_limit' && rateLimitCountdown > 0}
              onClick={() => {
                if (resolveErrorKind === 'empty' || resolveErrorKind === 'invalid') {
                  const fallbackQuery = EXAMPLE_CHIPS[2].query;
                  setInputText(fallbackQuery);
                  setResolveError(null);
                  setResolveErrorKind(null);
                  void handleSubmit(fallbackQuery);
                } else {
                  void handleSubmit(lastQueryRef.current || inputText);
                }
              }}
              className="min-h-[44px] px-4 rounded-full bg-[#161616] border border-[#E10000] hover:bg-[#E10000] text-xs font-heading font-bold text-white inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A]"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>
                {resolveErrorKind === 'rate_limit' && rateLimitCountdown > 0
                  ? `Wait ${rateLimitCountdown}s`
                  : resolveErrorKind === 'empty' || resolveErrorKind === 'invalid'
                    ? 'Retry with Example'
                    : 'Retry'}
              </span>
            </button>
          </div>
        )}
      </ClayCard>

      {/* Candidate Picker (Anti-Fake-Ticker Selection Step) */}
      {candidates.length > 1 && (
        <motion.section
          initial={{ opacity: 0, y: 10, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
          aria-labelledby="candidate-picker-heading"
          className="space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <h2
              id="candidate-picker-heading"
              className="font-heading font-bold text-xs uppercase tracking-wider text-[#A3A3A3]"
            >
              Multiple matching pairs ({candidates.length}) — verify chain &amp; liquidity
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {candidates.slice(0, 6).map((pair) => {
              const isSelected = selectedPair?.pairAddress === pair.pairAddress;
              return (
                <button
                  key={`${pair.chainId}-${pair.pairAddress}`}
                  type="button"
                  onClick={() => runStagesForPair(pair)}
                  className={`min-h-[56px] p-3 rounded-[16px] border text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A] ${
                    isSelected
                      ? 'bg-[#E10000]/15 border-[#E10000]'
                      : 'bg-[#0E0E0E] border-[#2A2A2A] hover:border-white/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-heading font-bold text-sm text-white truncate">
                      {pair.baseToken.symbol}/{pair.quoteToken.symbol || 'USD'}
                    </span>
                    <span className="font-mono-handle text-xs text-[#FF554A] uppercase shrink-0">
                      {pair.chainId}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs text-[#B3B3B3] font-mono-handle mt-1">
                    <span>Liq: {formatUsd(pair.liquidityUsd)}</span>
                    <span>{formatPairAge(pair.pairCreatedAt)}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </motion.section>
      )}

      {/* Primary Workspace: Mobile Stacked / Desktop 2-Column (3D Scanner Left + Terminal Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7">
          <LabScannerStage
            completedStages={completedStages}
            activeStage={activeStageNum}
            stageLabel={stageLabel}
            scanPercent={scanPercent}
            dataCoverageCount={dataCoverageCount}
            failedSources={failedSources}
            flagsObservedCount={flagsObservedCount}
            scanFinished={scanFinished}
            onOpenGuide={onOpenGuide}
          />
        </div>

        <div className="lg:col-span-5">
          <DiagnosticsTerminal
            findings={allFindings}
            isScanning={isScanning}
            tokenSymbol={selectedPair?.baseToken.symbol || ''}
            tokenName={selectedPair?.baseToken.name || ''}
            chainId={selectedPair?.chainId || ''}
            address={selectedPair?.baseToken.address || ''}
            dataCoverageCount={dataCoverageCount}
            flagsObservedCount={flagsObservedCount}
            isSavedInWatchlist={isSavedInWatchlist}
            onSaveWatchlist={handleToggleWatchlist}
          />
        </div>
      </div>

      {/* Measured Breakdowns + News + X Snapshot */}
      {selectedPair ? (
        <div className="space-y-6">
          {activeScanResult && (
            <div className="space-y-2.5">
              <VerdictBadge
                verdict={activeScanResult.verdict}
                score={activeScanResult.score}
                rulesVersion={activeScanResult.rulesVersion}
                evidenceSummary={activeScanResult.stages
                  .slice(0, 3)
                  .map((s) => `${s.name}: ${s.status.toUpperCase()} (${s.evidence})`)
                  .join(' · ')}
              />
              <div className="flex flex-wrap items-center justify-end gap-2">
                {savedScans.length >= 2 && (
                  <button
                    type="button"
                    onClick={() => openCompareModal(activeScanResult.id)}
                    className="min-h-[44px] px-4 rounded-full bg-[#161616] border border-[#2A2A2A] hover:border-white text-xs font-heading font-bold text-white inline-flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A]"
                  >
                    <ArrowLeftRight className="w-4 h-4 text-[#FF554A]" />
                    <span>Compare</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleExportScans([activeScanResult], 'json')}
                  className="min-h-[44px] px-4 rounded-full bg-[#161616] border border-[#2A2A2A] hover:border-white text-xs font-heading font-bold text-white inline-flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A]"
                >
                  <FileJson className="w-4 h-4 text-[#FF554A]" />
                  <span>Export JSON</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleExportScans([activeScanResult], 'pdf')}
                  className="min-h-[44px] px-4 rounded-full bg-[#161616] border border-[#2A2A2A] hover:border-[#E10000] text-xs font-heading font-bold text-white inline-flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A]"
                >
                  <FileDown className="w-4 h-4 text-[#FF554A]" />
                  <span>Export PDF Summary</span>
                </button>
                <button
                  type="button"
                  onClick={() => setReportModalOpen(true)}
                  className="min-h-[44px] px-4 rounded-full bg-[#E10000] hover:bg-[#FF2A1F] text-xs font-heading font-bold text-white inline-flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A]"
                >
                  <FileImage className="w-4 h-4" />
                  <span>Create report card</span>
                </button>
              </div>
              {scanExportStatus && (
                <p
                  role={scanExportStatus.ok ? 'status' : 'alert'}
                  className={`text-right text-xs font-mono-handle ${
                    scanExportStatus.ok ? 'text-emerald-300' : 'text-[#FF554A]'
                  }`}
                >
                  {scanExportStatus.message}
                </p>
              )}
            </div>
          )}

          <NewsAndXPanel
            stage1={stage1}
            stage2={stage2}
            stage3={stage3}
            stage4={stage4}
            stage5={stage5}
            loadingStage={loadingStage}
            onRetryStage={handleRetryStage}
          />

          {/* Optional AI explanation (strictly excluded from deterministic verdict/scoring) */}
          {scanFinished && (
            <ClayCard className="p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[#FF554A]" />
                    <h3 className="font-heading font-bold text-sm text-white">
                      AI explanation (not part of verdict)
                    </h3>
                  </div>
                  <p className="text-xs text-[#B3B3B3]">
                    Read-only narrative summary of measured numbers. Never sets stage status, score, or verdict.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleGenerateAiRecap}
                  disabled={aiRecapLoading || isOffline}
                  className="min-h-[44px] px-4 rounded-full bg-[#161616] border border-[#2A2A2A] hover:border-white text-xs font-heading font-bold text-white disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A]"
                >
                  {aiRecapLoading ? 'Summarizing...' : 'Summarize Measured Facts'}
                </button>
              </div>
              {aiRecapError && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#FF554A] bg-[#050505] border border-[#E10000]/45 rounded-[14px] px-3.5 py-2.5">
                  <span>{aiRecapError}</span>
                  <button
                    type="button"
                    onClick={handleGenerateAiRecap}
                    disabled={aiRecapLoading || isOffline}
                    className="min-h-[44px] px-3.5 rounded-full bg-[#161616] border border-[#2A2A2A] hover:border-[#E10000] text-xs font-heading font-bold text-white inline-flex items-center gap-1.5 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A]"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 text-[#FF554A] ${aiRecapLoading ? 'animate-spin' : ''}`} />
                    <span>Retry</span>
                  </button>
                </div>
              )}
              {aiRecap && (
                <p className="text-sm text-[#D4D4D4] leading-relaxed bg-[#050505] p-3.5 rounded-[14px] border border-[#2A2A2A] font-mono-handle">
                  {aiRecap}
                </p>
              )}
            </ClayCard>
          )}
        </div>
      ) : loadedSavedScan ? (
        <ClayCard className="p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="font-mono-handle text-xs uppercase tracking-wider text-[#FF554A]">
                Loaded Saved Scan ({loadedSavedScan.id})
              </span>
              <h2 className="font-heading font-bold text-lg text-white break-all mt-0.5">
                {loadedSavedScan.input}
              </h2>
              <p className="font-mono-handle text-xs text-[#A3A3A3]">
                Chain: {loadedSavedScan.chain} · Scanned:{' '}
                {new Date(loadedSavedScan.scannedAt).toLocaleString()}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleExportScans([loadedSavedScan], 'json')}
                className="min-h-[44px] px-4 rounded-full bg-[#161616] border border-[#2A2A2A] hover:border-white text-xs font-heading font-bold text-white inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A]"
              >
                <FileJson className="w-4 h-4 text-[#FF554A]" />
                <span>Export JSON</span>
              </button>
              <button
                type="button"
                onClick={() => handleExportScans([loadedSavedScan], 'pdf')}
                className="min-h-[44px] px-4 rounded-full bg-[#161616] border border-[#2A2A2A] hover:border-[#E10000] text-xs font-heading font-bold text-white inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A]"
              >
                <FileDown className="w-4 h-4 text-[#FF554A]" />
                <span>Export PDF Summary</span>
              </button>
              <button
                type="button"
                onClick={() => setReportModalOpen(true)}
                className="min-h-[44px] px-4 rounded-full bg-[#E10000] hover:bg-[#FF2A1F] text-xs font-heading font-bold text-white inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A]"
              >
                <FileImage className="w-4 h-4" />
                <span>Create report card</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setLoadedSavedScan(null);
                  void handleSubmit(loadedSavedScan.input);
                }}
                className="min-h-[44px] px-4 rounded-full bg-[#161616] border border-[#2A2A2A] hover:border-white text-xs font-heading font-bold text-white inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A]"
              >
                <RefreshCw className="w-3.5 h-3.5 text-[#FF554A]" />
                <span>Re-scan Live</span>
              </button>
            </div>
          </div>

          <VerdictBadge
            verdict={loadedSavedScan.verdict}
            score={loadedSavedScan.score}
            rulesVersion={loadedSavedScan.rulesVersion}
            evidenceSummary={loadedSavedScan.stages
              .slice(0, 3)
              .map((s) => `${s.name}: ${s.status.toUpperCase()} (${s.evidence})`)
              .join(' · ')}
          />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {loadedSavedScan.stages.map((st) => (
              <div
                key={st.name}
                className="p-3 rounded-xl bg-[#050505] border border-[#2A2A2A] space-y-1 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-heading font-bold text-white">{st.name}</span>
                  <span className="font-mono-handle text-xs uppercase text-[#B3B3B3]">
                    {st.status}
                  </span>
                </div>
                <p className="font-mono-handle text-sm text-[#D4D4D4]">{st.evidence}</p>
                <p className="font-mono-handle text-xs text-[#B3B3B3] truncate">
                  Source: {st.source}
                </p>
              </div>
            ))}
          </div>
        </ClayCard>
      ) : (
        <MascotMoment
          mode="empty"
          title="DIAGNOSTIC LAB STANDBY"
          subtitle="Paste a token address, ticker, @handle, or DexScreener/Pump.fun URL above to run the 5-stage telemetry scan."
        />
      )}

      {/* Saved Token Audit Reports */}
      <section aria-labelledby="saved-token-reports-heading" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-[#FF554A]" />
            <h2
              id="saved-token-reports-heading"
              className="font-heading font-bold text-sm uppercase tracking-wider text-[#B3B3B3]"
            >
              Saved Token Audit Reports ({savedScans.length})
              {cloudSynced && (
                <span className="ml-2 text-xs font-mono-handle font-normal normal-case text-emerald-300">
                  · Synced
                </span>
              )}
            </h2>
          </div>

          {savedScans.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              {savedScans.length >= 2 && (
                <button
                  type="button"
                  onClick={() => openCompareModal()}
                  aria-label="Compare two saved token audit reports side by side"
                  className="min-h-[44px] px-3.5 rounded-full bg-[#161616] border border-[#E06C47]/60 hover:border-[#E06C47] text-xs font-heading font-bold text-white inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A]"
                >
                  <ArrowLeftRight className="w-3.5 h-3.5 text-[#E06C47]" />
                  <span>Compare Scans</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => handleExportScans(savedScans, 'json')}
                aria-label="Export all saved token audit reports as formatted JSON"
                className="min-h-[44px] px-3.5 rounded-full bg-[#161616] border border-[#2A2A2A] hover:border-white text-xs font-heading font-bold text-white inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A]"
              >
                <FileJson className="w-3.5 h-3.5 text-[#FF554A]" />
                <span>Export All JSON</span>
              </button>
              <button
                type="button"
                onClick={() => handleExportScans(savedScans, 'pdf')}
                aria-label="Export all saved token audit reports as PDF summary"
                className="min-h-[44px] px-3.5 rounded-full bg-[#E10000] hover:bg-[#FF2A1F] text-xs font-heading font-bold text-white inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A]"
              >
                <FileDown className="w-3.5 h-3.5" />
                <span>Export All PDF</span>
              </button>
            </div>
          )}
        </div>

        {scanExportStatus && (
          <p
            role={scanExportStatus.ok ? 'status' : 'alert'}
            className={`rounded-xl border px-3.5 py-2 text-xs font-mono-handle ${
              scanExportStatus.ok
                ? 'bg-[#050505] border-emerald-400/40 text-emerald-300'
                : 'bg-[#050505] border-[#E10000] text-[#FF554A]'
            }`}
          >
            {scanExportStatus.message}
          </p>
        )}

        {savedScans.length === 0 ? (
          <ClayCard className="p-4 text-sm text-[#B3B3B3]">
            No token audit reports saved in this browser yet. Complete a 5-stage diagnostic scan above to save it automatically and export formatted JSON or PDF summaries.
          </ClayCard>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {savedScans.slice(0, 12).map((scan) => (
              <ClayCard
                key={scan.id}
                className="p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <VerdictBadge
                      verdict={scan.verdict}
                      score={scan.score}
                      rulesVersion={scan.rulesVersion}
                      compact
                    />
                    <span className="font-mono-handle text-xs text-[#B3B3B3] uppercase">
                      {scan.chain}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedPair(null);
                      setLoadedSavedScan(scan);
                      setInputText(scan.input);
                    }}
                    className="text-left w-full rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A]"
                  >
                    <p className="font-mono-handle text-sm font-semibold text-white truncate hover:text-[#FF554A] transition-colors">
                      {scan.input}
                    </p>
                    <p className="font-mono-handle text-xs text-[#B3B3B3] mt-0.5">
                      {new Date(scan.scannedAt).toLocaleString()} · {scan.stages.length} stages
                    </p>
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#2A2A2A]">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedPair(null);
                        setLoadedSavedScan(scan);
                        setInputText(scan.input);
                      }}
                      className="min-h-[44px] px-3 rounded-full bg-[#161616] border border-[#2A2A2A] hover:border-white text-xs font-heading font-bold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A]"
                    >
                      Open Report
                    </button>
                    {savedScans.length >= 2 && (
                      <button
                        type="button"
                        onClick={() => openCompareModal(scan.id)}
                        aria-label={`Compare ${scan.input} side by side`}
                        className="min-h-[44px] px-3 rounded-full bg-[#161616] border border-[#2A2A2A] hover:border-[#E06C47] text-xs font-heading font-bold text-white inline-flex items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A]"
                      >
                        <ArrowLeftRight className="w-3.5 h-3.5 text-[#E06C47]" />
                        <span>Compare</span>
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleExportScans([scan], 'json')}
                      aria-label={`Export token audit report ${scan.input} as JSON`}
                      className="min-h-[44px] px-3 rounded-full bg-[#161616] border border-[#2A2A2A] hover:border-white text-xs font-mono-handle font-bold text-white inline-flex items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A]"
                    >
                      <FileJson className="w-3.5 h-3.5 text-[#FF554A]" />
                      <span>JSON</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleExportScans([scan], 'pdf')}
                      aria-label={`Export token audit report ${scan.input} as PDF summary`}
                      className="min-h-[44px] px-3 rounded-full bg-[#161616] border border-[#2A2A2A] hover:border-[#E10000] text-xs font-mono-handle font-bold text-white inline-flex items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A]"
                    >
                      <FileDown className="w-3.5 h-3.5 text-[#FF554A]" />
                      <span>PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveSavedScan(scan.id)}
                      aria-label={`Delete saved report ${scan.input}`}
                      className="min-h-[44px] min-w-[44px] rounded-full bg-[#161616] border border-[#2A2A2A] hover:border-[#E10000] text-[#B3B3B3] hover:text-[#FF554A] flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </ClayCard>
            ))}
          </div>
        )}
      </section>

      {/* Local Watchlist / Saved Vault */}
      <section aria-labelledby="watchlist-heading" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Bookmark className="w-4 h-4 text-[#FF554A]" />
            <h2
              id="watchlist-heading"
              className="font-heading font-bold text-sm uppercase tracking-wider text-[#B3B3B3]"
            >
              Saved Watchlist ({watchlist.length})
            </h2>
          </div>
          {watchlistError && (
            <button
              type="button"
              onClick={reloadWatchlist}
              className="min-h-[44px] px-3 rounded-full bg-[#161616] border border-[#E10000] text-xs font-heading font-bold text-white inline-flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5 text-[#FF554A]" />
              <span>Retry</span>
            </button>
          )}
        </div>

        {watchlistError ? (
          <MascotMoment
            mode="error"
            title="WATCHLIST STORAGE ERROR"
            subtitle={watchlistError}
            actionLabel="Retry Watchlist Load"
            onAction={reloadWatchlist}
          />
        ) : watchlist.length === 0 ? (
          <ClayCard className="p-4 text-sm text-[#B3B3B3]">
            No contracts saved to your Lab watchlist yet. Run any scan and tap <strong className="text-white">Save to Watchlist</strong> inside the Diagnostics Terminal.
          </ClayCard>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {watchlist.map((item) => {
              const hasPrev =
                item.prevFlagsObserved !== null && item.prevFlagsObserved !== undefined;
              const flagsDelta = hasPrev
                ? item.flagsObserved - (item.prevFlagsObserved ?? 0)
                : null;
              const scoreDelta =
                item.score !== null &&
                item.score !== undefined &&
                item.prevScore !== null &&
                item.prevScore !== undefined
                  ? item.score - item.prevScore
                  : null;
              const verdictChanged =
                Boolean(item.prevVerdict && item.verdict && item.prevVerdict !== item.verdict);

              return (
                <ClayCard key={item.key} className="p-4 flex flex-col justify-between gap-3">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-heading font-bold text-sm text-white truncate">
                          {item.symbol}
                        </span>
                        <span className="font-mono-handle text-xs text-[#FF554A] uppercase shrink-0">
                          {item.chainId}
                        </span>
                      </div>
                      {(item.rescanCount ?? 0) > 0 && (
                        <span className="font-mono-handle text-xs text-[#B3B3B3] shrink-0">
                          ×{item.rescanCount} re-scan{(item.rescanCount ?? 0) === 1 ? '' : 's'}
                        </span>
                      )}
                    </div>
                    <p className="font-mono-handle text-xs text-[#B3B3B3] truncate">
                      {item.address}
                    </p>
                    <p className="font-mono-handle text-xs text-[#D4D4D4]">
                      Flags: {item.flagsObserved} · Coverage: {item.coverage}
                      {typeof item.score === 'number' ? ` · ${item.score}/100` : ''}
                    </p>

                    {/* Scan Diff Indicator */}
                    {hasPrev ? (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        {flagsDelta !== null && flagsDelta !== 0 && (
                          <span
                            className={`px-2 py-0.5 rounded-full border text-xs font-mono-handle ${
                              flagsDelta > 0
                                ? 'bg-[#E10000]/15 border-[#E10000]/70 text-[#FF554A]'
                                : 'bg-emerald-500/15 border-emerald-400/50 text-emerald-300'
                            }`}
                          >
                            Flags {flagsDelta > 0 ? `+${flagsDelta}` : flagsDelta}
                          </span>
                        )}
                        {scoreDelta !== null && scoreDelta !== 0 && (
                          <span
                            className={`px-2 py-0.5 rounded-full border text-xs font-mono-handle ${
                              scoreDelta > 0
                                ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-300'
                                : 'bg-[#E10000]/15 border-[#E10000]/70 text-[#FF554A]'
                            }`}
                          >
                            Score {scoreDelta > 0 ? `+${scoreDelta}` : scoreDelta}
                          </span>
                        )}
                        {verdictChanged && (
                          <span className="px-2 py-0.5 rounded-full border border-amber-400/60 bg-amber-500/10 text-amber-300 text-xs font-mono-handle">
                            {item.prevVerdict} → {item.verdict}
                          </span>
                        )}
                        {!verdictChanged &&
                          (flagsDelta === null || flagsDelta === 0) &&
                          (scoreDelta === null || scoreDelta === 0) && (
                            <span className="px-2 py-0.5 rounded-full border border-[#2A2A2A] bg-[#050505] text-[#B3B3B3] text-xs font-mono-handle">
                              No change since last scan
                            </span>
                          )}
                      </div>
                    ) : (
                      <span className="inline-block px-2 py-0.5 rounded-full border border-[#2A2A2A] bg-[#050505] text-[#A3A3A3] text-xs font-mono-handle">
                        Baseline saved — re-scan for diff
                      </span>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#2A2A2A]">
                    <button
                      type="button"
                      onClick={() => {
                        setInputText(item.address);
                        void handleSubmit(item.address);
                      }}
                      className="flex-1 min-h-[44px] px-3 rounded-full bg-[#161616] border border-[#2A2A2A] hover:border-[#E10000] text-xs font-heading font-bold text-white inline-flex items-center justify-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A]"
                    >
                      <RefreshCw className="w-3.5 h-3.5 text-[#FF554A]" />
                      <span>Re-scan &amp; Diff</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveWatchlistItem(item.key)}
                      aria-label={`Remove ${item.symbol} from watchlist`}
                      className="min-h-[44px] min-w-[44px] rounded-full bg-[#161616] border border-[#2A2A2A] hover:border-[#E10000] text-[#B3B3B3] hover:text-[#FF554A] flex items-center justify-center shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </ClayCard>
              );
            })}
          </div>
        )}
      </section>

      {/* Shareable Canvas Report Card Modal */}
      {activeScanResult && (
        <ReportCardModal
          open={reportModalOpen}
          scan={activeScanResult}
          tokenName={selectedPair?.baseToken.name || activeScanResult.input}
          tokenSymbol={selectedPair?.baseToken.symbol || ''}
          onClose={() => setReportModalOpen(false)}
        />
      )}

      {/* Side-by-Side Token Comparison Modal */}
      <TokenCompareModal
        open={compareOpen}
        scans={savedScans}
        initialLeftId={compareLeftId}
        initialRightId={compareRightId}
        onClose={() => setCompareOpen(false)}
      />

      {/* Mandatory Result Screen Footer */}
      <VerdictFooter />
    </div>
  );
};
