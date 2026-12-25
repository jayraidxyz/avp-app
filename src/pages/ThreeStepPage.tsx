import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertCircle,
  Brain,
  CheckCircle2,
  Database,
  FileDown,
  FileJson,
  Sparkles,
  Trash2,
  Zap,
} from 'lucide-react';
import { THREE_STEP_PILLARS } from '../data/toxicologyData';
import { SavedAudit } from '../hooks/useToxicologyAuth';
import { RULES_VERSION } from '../lib/rules';
import {
  scorecardProvenanceStore,
  type ScorecardAxisMetadata,
  type ScorecardProvenanceRecord,
} from '../lib/storage';
import {
  exportProtocolAuditsAsJson,
  exportProtocolAuditsAsPdf,
} from '../utils/auditExport';
import { ClayCard } from '../components/ui/ClayCard';
import { CrownIcon } from '../components/ui/CrownIcon';
import { ActionButton } from '../components/ui/ActionButton';
import { MascotMoment } from '../components/ui/MascotMoment';
import { VerdictBadge } from '../components/ui/VerdictBadge';
import { VerdictFooter } from '../components/ui/VerdictFooter';
import type { ScanVerdict } from '../types/screening';

interface ThreeStepPageProps {
  audits: SavedAudit[];
  isSignedIn: boolean;
  syncLoading?: boolean;
  syncError?: string | null;
  onRetrySync?: () => void;
  onSaveAudit: (audit: Omit<SavedAudit, 'id' | 'userId'>) => Promise<void>;
  onDeleteAudit: (id: string) => Promise<void>;
  onSignIn: () => Promise<void>;
}

interface ProtocolMetricsApiResponse {
  ok: boolean;
  matchedName?: string;
  chainId: string | null;
  address: string | null;
  pairAddress: string | null;
  liquidityUsd: number | null;
  volume24hUsd: number | null;
  volumeToLiquidityRatio: number | null;
  floatRatioPct: number | null;
  tvlUsd: number | null;
  dailyFeesUsd: number | null;
  annualizedFeeYieldPct: number | null;
  error?: string;
}

const DEFAULT_AXIS_META: ScorecardProvenanceRecord = {
  incentives: { source: 'manual' },
  load: { source: 'manual' },
  usage: { source: 'manual' },
  updatedAt: new Date(0).toISOString(),
};

function formatCompactUsd(n: number): string {
  if (n >= 1_000_000_000) return `$${(n / 1_000_000_000).toFixed(2)}B`;
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `$${(n / 1_000).toFixed(1)}K`;
  return `$${Math.round(n).toLocaleString()}`;
}

const pillarListVariants = {
  hidden: {},
  show: {
    transition: {
      staggerChildren: 0.045,
      delayChildren: 0.01,
    },
  },
};

const auditListVariants = {
  hidden: {},
  show: {
    transition: {
      staggerChildren: 0.035,
      delayChildren: 0.02,
    },
  },
};

const slideUpItemVariants = {
  hidden: { opacity: 0, y: 12 },
  show: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.18,
      ease: [0.16, 1, 0.3, 1] as const,
    },
  },
};

export const ThreeStepPage: React.FC<ThreeStepPageProps> = ({
  audits,
  isSignedIn,
  syncLoading = false,
  syncError,
  onRetrySync,
  onSaveAudit,
  onDeleteAudit,
  onSignIn,
}) => {
  const [protocolName, setProtocolName] = useState('Solana 1.0');
  const [incentivesScore, setIncentivesScore] = useState(8);
  const [loadScore, setLoadScore] = useState(9);
  const [usageScore, setUsageScore] = useState(8);
  const [notes, setNotes] = useState(
    'Base fee 50% burn + priority fees; QUIC local fee markets isolate contention; strong organic USDC and DEX turnover.',
  );

  const [axisMeta, setAxisMeta] = useState<ScorecardProvenanceRecord>(() =>
    scorecardProvenanceStore.getForProtocol('Solana 1.0') || DEFAULT_AXIS_META,
  );
  const [suggestLoading, setSuggestLoading] = useState(false);
  const [suggestNotice, setSuggestNotice] = useState<string | null>(null);

  const [scanLoading, setScanLoading] = useState<'fast' | 'deep' | null>(null);
  const [lastScanMode, setLastScanMode] = useState<'fast' | 'deep'>('fast');
  const [scanError, setScanError] = useState<string | null>(null);
  const [aiExplanation, setAiExplanation] = useState<{
    mode: 'fast' | 'deep';
    text: string;
  } | null>(null);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [exportStatus, setExportStatus] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  useEffect(() => {
    const saved = scorecardProvenanceStore.getForProtocol(protocolName);
    setAxisMeta(saved || DEFAULT_AXIS_META);
  }, [protocolName]);

  const persistProvenance = (next: ScorecardProvenanceRecord) => {
    setAxisMeta(next);
    if (protocolName.trim()) {
      scorecardProvenanceStore.saveForProtocol(protocolName, next);
    }
  };

  const handleManualSliderChange = (
    axis: 'incentives' | 'load' | 'usage',
    val: number,
  ) => {
    if (axis === 'incentives') setIncentivesScore(val);
    if (axis === 'load') setLoadScore(val);
    if (axis === 'usage') setUsageScore(val);

    persistProvenance({
      ...axisMeta,
      [axis]: { source: 'manual' } satisfies ScorecardAxisMetadata,
      updatedAt: new Date().toISOString(),
    });
  };

  const avg = (incentivesScore + loadScore + usageScore) / 3;
  // Keep internal Firestore write value 'SIGNAL' | 'CAUTION' | 'TOXIC' for firestore.rules compatibility
  const computedVerdict: 'SIGNAL' | 'CAUTION' | 'TOXIC' =
    avg >= 7.5 ? 'SIGNAL' : avg >= 5 ? 'CAUTION' : 'TOXIC';

  const mapVerdictToTriState = (
    v: 'SIGNAL' | 'CAUTION' | 'TOXIC',
    hasNotes: boolean,
  ): ScanVerdict => {
    if (!hasNotes) return 'UNVERIFIED';
    if (v === 'SIGNAL') return 'SAFE_LOOKING';
    if (v === 'TOXIC') return 'TOXIC';
    return 'UNVERIFIED';
  };

  const formatAnalystLabel = (v: 'SIGNAL' | 'CAUTION' | 'TOXIC'): string => {
    if (v === 'SIGNAL') return 'ANALYST SCORE';
    if (v === 'CAUTION') return 'CAUTION';
    return 'TOXIC';
  };

  const uiVerdict = mapVerdictToTriState(computedVerdict, notes.trim().length > 0);

  const handleAutoSuggestFromData = async () => {
    const q = protocolName.trim();
    if (!q || suggestLoading) return;
    setSuggestLoading(true);
    setSuggestNotice(null);
    setScanError(null);

    try {
      const resp = await fetch(
        `/api/lab/protocol-metrics?q=${encodeURIComponent(q)}`,
      );
      const metrics = (await resp.json()) as ProtocolMetricsApiResponse;
      if (!resp.ok) {
        throw new Error(metrics.error || `Data lookup returned HTTP ${resp.status}`);
      }

      let top10HolderPct: number | null = null;
      let lpLockedOrBurnedPct: number | null = null;

      if (metrics.chainId && metrics.address) {
        try {
          const st3Resp = await fetch(
            `/api/lab/stage/3?chain=${encodeURIComponent(metrics.chainId)}&address=${encodeURIComponent(metrics.address)}${
              metrics.pairAddress
                ? `&pairAddress=${encodeURIComponent(metrics.pairAddress)}`
                : ''
            }`,
          );
          if (st3Resp.ok) {
            const st3Json = (await st3Resp.json()) as {
              data?: {
                top10HolderPct?: number | null;
                lpLockedOrBurnedPct?: number | null;
              } | null;
            };
            top10HolderPct = st3Json.data?.top10HolderPct ?? null;
            lpLockedOrBurnedPct = st3Json.data?.lpLockedOrBurnedPct ?? null;
          }
        } catch {
          // Stage 3 optional enrichment failed; fall back to DexScreener/DeFiLlama values
        }
      }

      const nextProvenance: ScorecardProvenanceRecord = {
        incentives: { source: 'manual', measuredLabel: 'no data' },
        load: { source: 'manual', measuredLabel: 'no data' },
        usage: { source: 'manual', measuredLabel: 'no data' },
        updatedAt: new Date().toISOString(),
      };

      const updatedSliders: string[] = [];

      // 01 Incentives: annualized fee yield (DeFiLlama) & circulating float ratio (DexScreener)
      if (
        metrics.annualizedFeeYieldPct !== null ||
        metrics.floatRatioPct !== null
      ) {
        let score = 5;
        const parts: string[] = [];
        if (metrics.annualizedFeeYieldPct !== null) {
          parts.push(`Fee yield ${metrics.annualizedFeeYieldPct}% APY`);
          if (metrics.annualizedFeeYieldPct >= 15) score += 3;
          else if (metrics.annualizedFeeYieldPct >= 4) score += 2;
          else if (metrics.annualizedFeeYieldPct >= 1) score += 1;
          else score -= 1;
        }
        if (metrics.floatRatioPct !== null) {
          parts.push(`Float ${metrics.floatRatioPct}%`);
          if (metrics.floatRatioPct >= 60) score += 2;
          else if (metrics.floatRatioPct >= 25) score += 1;
          else score -= 2;
        }
        const bounded = Math.max(0, Math.min(10, Math.round(score)));
        setIncentivesScore(bounded);
        nextProvenance.incentives = {
          source: 'data-suggested',
          provider:
            metrics.annualizedFeeYieldPct !== null && metrics.floatRatioPct !== null
              ? 'DeFiLlama + DexScreener'
              : metrics.annualizedFeeYieldPct !== null
                ? 'DeFiLlama'
                : 'DexScreener',
          measuredLabel: parts.join(' · '),
        };
        updatedSliders.push('Incentives');
      }

      // 02 Load: liquidity depth + LP lock % + Top-10 concentration
      if (
        metrics.liquidityUsd !== null ||
        top10HolderPct !== null ||
        lpLockedOrBurnedPct !== null
      ) {
        let score = 5;
        const parts: string[] = [];
        if (metrics.liquidityUsd !== null) {
          parts.push(`LP ${formatCompactUsd(metrics.liquidityUsd)}`);
          if (metrics.liquidityUsd >= 1_000_000) score += 2;
          else if (metrics.liquidityUsd >= 100_000) score += 1;
          else if (metrics.liquidityUsd < 25_000) score -= 2;
        }
        if (lpLockedOrBurnedPct !== null) {
          parts.push(`LP locked ${lpLockedOrBurnedPct}%`);
          if (lpLockedOrBurnedPct >= 80) score += 2;
          else if (lpLockedOrBurnedPct < 30) score -= 2;
        }
        if (top10HolderPct !== null) {
          parts.push(`Top-10 ${top10HolderPct}%`);
          if (top10HolderPct <= 25) score += 1;
          else if (top10HolderPct >= 50) score -= 2;
        }
        const bounded = Math.max(0, Math.min(10, Math.round(score)));
        setLoadScore(bounded);
        nextProvenance.load = {
          source: 'data-suggested',
          provider:
            top10HolderPct !== null || lpLockedOrBurnedPct !== null
              ? 'DexScreener + RugCheck/GoPlus'
              : 'DexScreener',
          measuredLabel: parts.join(' · '),
        };
        updatedSliders.push('Load');
      }

      // 03 Real Usage: 24h fees (DeFiLlama) + volume-to-liquidity ratio (DexScreener)
      if (
        metrics.dailyFeesUsd !== null ||
        metrics.volumeToLiquidityRatio !== null ||
        metrics.volume24hUsd !== null
      ) {
        let score = 5;
        const parts: string[] = [];
        if (metrics.dailyFeesUsd !== null) {
          parts.push(`24h fees ${formatCompactUsd(metrics.dailyFeesUsd)}`);
          if (metrics.dailyFeesUsd >= 250_000) score += 3;
          else if (metrics.dailyFeesUsd >= 25_000) score += 2;
          else if (metrics.dailyFeesUsd > 0) score += 1;
        }
        if (metrics.volumeToLiquidityRatio !== null) {
          parts.push(`Vol/LP ${metrics.volumeToLiquidityRatio}x`);
          if (
            metrics.volumeToLiquidityRatio >= 0.4 &&
            metrics.volumeToLiquidityRatio <= 6
          ) {
            score += 2;
          } else if (metrics.volumeToLiquidityRatio > 10) {
            score -= 2;
          } else if (metrics.volumeToLiquidityRatio < 0.05) {
            score -= 1;
          }
        } else if (metrics.volume24hUsd !== null) {
          parts.push(`24h vol ${formatCompactUsd(metrics.volume24hUsd)}`);
        }
        const bounded = Math.max(0, Math.min(10, Math.round(score)));
        setUsageScore(bounded);
        nextProvenance.usage = {
          source: 'data-suggested',
          provider:
            metrics.dailyFeesUsd !== null && metrics.volume24hUsd !== null
              ? 'DeFiLlama + DexScreener'
              : metrics.dailyFeesUsd !== null
                ? 'DeFiLlama'
                : 'DexScreener',
          measuredLabel: parts.join(' · '),
        };
        updatedSliders.push('Real Usage');
      }

      persistProvenance(nextProvenance);

      setSuggestNotice(
        updatedSliders.length > 0
          ? `Suggested ${updatedSliders.join(', ')} from live data (${metrics.matchedName || q}). Missing axes labeled "no data" and left unchanged.`
          : `No live DeFiLlama or DexScreener metrics found for "${q}". All axes kept at manual values.`,
      );
    } catch (err) {
      setScanError(
        err instanceof Error ? err.message : 'Unable to fetch protocol metrics.',
      );
    } finally {
      setSuggestLoading(false);
    }
  };

  const runAiScan = async (mode: 'fast' | 'deep') => {
    if (!protocolName.trim() || scanLoading) return;
    setLastScanMode(mode);
    setScanLoading(mode);
    setScanError(null);
    setSaveMessage(null);

    try {
      const res = await fetch('/api/gemini/quick-scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          protocolName: protocolName.trim(),
          incentivesNotes: notes,
          mode,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gemini explanation unavailable.');
      }

      // HARD GUARD: LLM output never sets status, score, sliders, or verdict.
      if (data.summary) {
        setAiExplanation({
          mode,
          text: String(data.summary),
        });
      }
    } catch (err) {
      setScanError(err instanceof Error ? err.message : 'AI explanation failed.');
    } finally {
      setScanLoading(null);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveMessage(null);
    if (protocolName.trim()) {
      scorecardProvenanceStore.saveForProtocol(protocolName, axisMeta);
    }
    await onSaveAudit({
      protocolName: protocolName.trim() || 'Untitled Protocol',
      incentivesScore,
      loadScore,
      usageScore,
      verdict: computedVerdict,
      notes,
    });
    if (isSignedIn) {
      setSaveMessage('Saved analyst scorecard to Firestore vault.');
    }
  };

  const provenanceMap = scorecardProvenanceStore.getMap();

  const handleExportAudits = (
    targetAudits: SavedAudit[],
    format: 'json' | 'pdf',
  ) => {
    const res =
      format === 'json'
        ? exportProtocolAuditsAsJson(targetAudits, provenanceMap)
        : exportProtocolAuditsAsPdf(targetAudits, provenanceMap);
    if (res.ok) {
      setExportStatus({
        ok: true,
        message: `Exported ${res.filename}`,
      });
    } else {
      setExportStatus({
        ok: false,
        message: res.error || `Unable to export ${format.toUpperCase()} report.`,
      });
    }
  };

  return (
    <div className="space-y-8">
      <div className="space-y-1.5">
        <div className="flex items-center gap-2 text-xs font-heading font-bold uppercase tracking-wider text-[#FF554A]">
          <CrownIcon className="w-4 h-4" />
          <span>Protocol Triage</span>
        </div>
        <h1 className="font-heading font-bold text-[28px] sm:text-[34px] text-white leading-tight">
          3-Step Toxicology Filter
        </h1>
        <p className="text-sm sm:text-base text-[#B3B3B3]">
          Score any Web3 protocol across Incentives, Load, and Real Usage. Optionally auto-suggest axes from live DeFiLlama &amp; DexScreener telemetry.
        </p>
      </div>

      {/* Big 01 / 02 / 03 Rubric Cards */}
      <motion.div
        variants={pillarListVariants}
        initial="hidden"
        animate="show"
        className="grid grid-cols-1 md:grid-cols-3 gap-4"
      >
        {THREE_STEP_PILLARS.map((pillar) => (
          <motion.div key={pillar.num} variants={slideUpItemVariants} className="flex">
            <ClayCard className="w-full p-5 sm:p-6 space-y-4">
              <div className="flex items-baseline justify-between">
                <span className="font-heading font-bold text-[28px] text-[#FF554A] tabular-nums leading-none">
                  {pillar.num}
                </span>
                <CrownIcon className="w-4 h-4 opacity-70" />
              </div>
              <div>
                <h2 className="font-heading font-bold text-lg text-white">{pillar.title}</h2>
                <p className="text-sm text-[#B3B3B3] mt-1.5 leading-relaxed">{pillar.summary}</p>
              </div>
              <ul className="space-y-2 pt-2 border-t border-[#2A2A2A]">
                {pillar.checks.map((chk, idx) => (
                  <li key={idx} className="flex items-start gap-2 text-sm text-[#F2F2F2] leading-relaxed">
                    <CheckCircle2 className="w-4 h-4 text-[#FF554A] shrink-0 mt-1" />
                    <span>{chk}</span>
                  </li>
                ))}
              </ul>
            </ClayCard>
          </motion.div>
        ))}
      </motion.div>

      {/* Analyst Scorecard + Saved Audits */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start min-w-0">
        <ClayCard className="lg:col-span-7 min-w-0 p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-heading font-bold text-xl text-white">
                Analyst Scorecard (manual opinion)
              </h2>
              <p className="text-xs text-[#B3B3B3] mt-0.5">
                Manual analyst scoring, not an automated measurement.
              </p>
            </div>
            <div className="text-right space-y-1">
              <span className="text-xs font-mono-handle text-[#D4D4D4] block">
                {formatAnalystLabel(computedVerdict)} · {avg.toFixed(1)}/10
              </span>
              <VerdictBadge
                verdict={uiVerdict}
                score={Math.round(avg * 10)}
                rulesVersion={RULES_VERSION}
                compact
              />
            </div>
          </div>

          <form onSubmit={handleSave} className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-end gap-2.5">
              <div className="flex-1">
                <label htmlFor="protocol-name" className="block text-xs text-[#B3B3B3] mb-1.5">
                  Protocol / Asset Name or Contract
                </label>
                <input
                  id="protocol-name"
                  type="text"
                  maxLength={80}
                  value={protocolName}
                  onChange={(e) => setProtocolName(e.target.value)}
                  placeholder="e.g., Solana, Jito, Ethena, or token address..."
                  className="w-full min-h-[48px] rounded-full bg-[#161616] border border-[#2A2A2A] px-4 text-base sm:text-sm text-white placeholder:text-[#B3B3B3] focus:outline-none focus:ring-2 focus:ring-[#FF554A]"
                />
              </div>

              <button
                type="button"
                disabled={suggestLoading || !protocolName.trim()}
                onClick={handleAutoSuggestFromData}
                className="min-h-[48px] px-4 rounded-full bg-[#161616] border border-[#2A2A2A] hover:border-[#E10000] text-xs font-heading font-bold text-white inline-flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A]"
              >
                <Database className="w-4 h-4 text-[#FF554A]" />
                <span>
                  {suggestLoading ? 'Fetching metrics...' : 'Auto-suggest from data'}
                </span>
              </button>
            </div>

            {suggestNotice && (
              <p
                role="status"
                className="rounded-xl bg-[#050505] border border-[#2A2A2A] px-3.5 py-2 text-xs font-mono-handle text-[#D4D4D4]"
              >
                {suggestNotice}
              </p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                {
                  key: 'incentives' as const,
                  label: '01 Incentives',
                  val: incentivesScore,
                  meta: axisMeta.incentives,
                },
                {
                  key: 'load' as const,
                  label: '02 Load',
                  val: loadScore,
                  meta: axisMeta.load,
                },
                {
                  key: 'usage' as const,
                  label: '03 Real Usage',
                  val: usageScore,
                  meta: axisMeta.usage,
                },
              ].map((s) => (
                <div
                  key={s.key}
                  className="p-3.5 rounded-[16px] bg-[#161616] border border-[#2A2A2A] space-y-2"
                >
                  <div className="flex items-center justify-between text-xs gap-1">
                    <span className="font-heading font-bold text-white">{s.label}</span>
                    <span className="font-heading font-bold text-[#FF554A] tabular-nums">
                      {s.val}/10
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={10}
                    value={s.val}
                    onChange={(e) =>
                      handleManualSliderChange(s.key, Number(e.target.value))
                    }
                    aria-label={s.label}
                    className="w-full min-h-[44px] accent-[#E10000] cursor-pointer"
                  />
                  <div className="space-y-1 pt-1 border-t border-[#2A2A2A]/70">
                    <span
                      className={`inline-block px-2 py-0.5 rounded-full border text-xs font-mono-handle ${
                        s.meta.source === 'data-suggested'
                          ? 'border-emerald-400/50 bg-emerald-500/10 text-emerald-300'
                          : 'border-[#2A2A2A] bg-[#050505] text-[#D4D4D4]'
                      }`}
                    >
                      {s.meta.source}
                    </span>
                    {s.meta.measuredLabel && (
                      <p className="font-mono-handle text-xs text-[#B3B3B3] leading-snug break-words">
                        {s.meta.provider ? `${s.meta.provider}: ` : ''}
                        {s.meta.measuredLabel}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div>
              <label htmlFor="audit-notes" className="block text-xs text-[#B3B3B3] mb-1.5">
                Research Notes
              </label>
              <textarea
                id="audit-notes"
                rows={3}
                maxLength={2000}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full rounded-[16px] bg-[#161616] border border-[#2A2A2A] p-3.5 text-base sm:text-sm text-white focus:outline-none focus:ring-2 focus:ring-[#FF554A]"
              />
            </div>

            {aiExplanation && (
              <div className="rounded-[16px] bg-[#050505] border border-[#2A2A2A] p-3.5 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-heading font-bold uppercase tracking-wider text-[#FF554A] inline-flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>AI explanation (not part of verdict)</span>
                  </span>
                  <span className="font-mono-handle text-[#B3B3B3]">
                    {aiExplanation.mode === 'deep'
                      ? 'gemini-4-carbon'
                      : 'gemini-3.1-flash-lite'}
                  </span>
                </div>
                <p className="text-sm text-[#D4D4D4] leading-relaxed">
                  {aiExplanation.text}
                </p>
              </div>
            )}

            {scanError && (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-[#161616] border border-[#E10000] text-sm text-[#FF554A]"
              >
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{scanError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => runAiScan(lastScanMode)}
                  className="min-h-[44px] px-3.5 rounded-full bg-[#050505] border border-[#E10000] text-xs font-heading font-bold text-white"
                >
                  Retry
                </button>
              </div>
            )}

            {saveMessage && (
              <p className="text-sm text-white font-medium">{saveMessage}</p>
            )}

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <ActionButton
                type="submit"
                variant="primary"
                className="flex-1 sm:flex-none"
              >
                {isSignedIn ? 'Save Audit to Vault' : 'Sign In & Save Audit'}
              </ActionButton>
              <ActionButton
                type="button"
                variant="secondary"
                disabled={scanLoading !== null || !protocolName.trim()}
                onClick={() => runAiScan('fast')}
              >
                <Zap className="w-4 h-4" />
                {scanLoading === 'fast' ? 'Explaining...' : 'AI Fast Explain'}
              </ActionButton>
              <ActionButton
                type="button"
                variant="ghost"
                disabled={scanLoading !== null || !protocolName.trim()}
                onClick={() => runAiScan('deep')}
              >
                <Brain className="w-4 h-4 text-[#FF554A]" />
                {scanLoading === 'deep' ? 'Thinking...' : 'AI Deep Explain'}
              </ActionButton>
            </div>
          </form>
        </ClayCard>

        {/* Saved Protocol Audits from Firestore */}
        <div className="lg:col-span-5 min-w-0 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-heading font-bold text-sm uppercase tracking-wider text-[#B3B3B3]">
              Saved Protocol Audits (Saved Vault)
            </h2>
            {audits.length > 0 && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleExportAudits(audits, 'json')}
                  aria-label="Export all saved protocol audits as formatted JSON"
                  className="min-h-[44px] px-3 rounded-full bg-[#161616] border border-[#2A2A2A] hover:border-white text-xs font-heading font-bold text-white inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A]"
                >
                  <FileJson className="w-3.5 h-3.5 text-[#FF554A]" />
                  <span>Export JSON</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleExportAudits(audits, 'pdf')}
                  aria-label="Export all saved protocol audits as PDF summary"
                  className="min-h-[44px] px-3 rounded-full bg-[#E10000] hover:bg-[#FF2A1F] text-xs font-heading font-bold text-white inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A]"
                >
                  <FileDown className="w-3.5 h-3.5" />
                  <span>Export PDF</span>
                </button>
              </div>
            )}
          </div>

          {exportStatus && (
            <p
              role={exportStatus.ok ? 'status' : 'alert'}
              className={`rounded-xl border px-3 py-2 text-xs font-mono-handle ${
                exportStatus.ok
                  ? 'bg-[#050505] border-emerald-400/40 text-emerald-300'
                  : 'bg-[#050505] border-[#E10000] text-[#FF554A]'
              }`}
            >
              {exportStatus.message}
            </p>
          )}

          {!isSignedIn ? (
            <MascotMoment
              mode="empty"
              title="Sign In to Sync Audits"
              subtitle="Connect with Google to store your 3-Step analyst scorecards and archive bookmarks in Firestore."
              actionLabel="Sign In with Google"
              onAction={onSignIn}
            />
          ) : syncError ? (
            <MascotMoment
              mode="error"
              title="SAVED VAULT UNAVAILABLE"
              subtitle={syncError}
              actionLabel={onRetrySync ? 'Retry Sync' : undefined}
              onAction={onRetrySync}
            />
          ) : syncLoading ? (
            <div className="space-y-3" aria-busy="true" aria-label="Loading saved audits">
              {[1, 2].map((n) => (
                <ClayCard key={n} className="p-4 space-y-2 animate-pulse">
                  <div className="h-4 w-32 bg-[#161616] rounded" />
                  <div className="h-5 w-3/4 bg-[#161616] rounded" />
                  <div className="h-4 w-full bg-[#161616] rounded" />
                </ClayCard>
              ))}
            </div>
          ) : audits.length === 0 ? (
            <MascotMoment
              mode="empty"
              title="SAVED VAULT EMPTY"
              subtitle="No saved audits yet. Evaluate a protocol on the left and save it to your private vault."
            />
          ) : (
            <motion.div
              variants={auditListVariants}
              initial="hidden"
              animate="show"
              className="space-y-3"
            >
              {audits.map((a) => {
                const prov =
                  provenanceMap[a.protocolName.trim().toLowerCase()] || null;
                return (
                  <motion.div key={a.id} variants={slideUpItemVariants}>
                    <ClayCard className="p-4 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-[#B3B3B3]">
                            <VerdictBadge
                              verdict={mapVerdictToTriState(
                                a.verdict,
                                a.notes.trim().length > 0,
                              )}
                              compact
                            />
                            <span className="px-2 py-0.5 rounded-full border border-[#2A2A2A] bg-[#050505] font-mono-handle text-xs text-[#D4D4D4]">
                              {formatAnalystLabel(a.verdict)}
                            </span>
                            <span className="tabular-nums font-mono-handle">
                              {a.incentivesScore}/{a.loadScore}/{a.usageScore}
                            </span>
                          </div>
                          <h3 className="font-heading font-bold text-base text-white mt-0.5">
                            {a.protocolName}
                          </h3>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleExportAudits([a], 'json')}
                            aria-label={`Export audit for ${a.protocolName} as JSON`}
                            title="Export JSON"
                            className="min-h-[44px] px-2.5 rounded-full bg-[#161616] border border-[#2A2A2A] text-[#D4D4D4] hover:text-white hover:border-white text-xs font-mono-handle font-bold inline-flex items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A]"
                          >
                            <FileJson className="w-3.5 h-3.5 text-[#FF554A]" />
                            <span>JSON</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleExportAudits([a], 'pdf')}
                            aria-label={`Export audit for ${a.protocolName} as PDF summary`}
                            title="Export PDF Summary"
                            className="min-h-[44px] px-2.5 rounded-full bg-[#161616] border border-[#2A2A2A] text-[#D4D4D4] hover:text-white hover:border-[#E10000] text-xs font-mono-handle font-bold inline-flex items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A]"
                          >
                            <FileDown className="w-3.5 h-3.5 text-[#FF554A]" />
                            <span>PDF</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteAudit(a.id)}
                            aria-label={`Delete audit for ${a.protocolName}`}
                            className="min-h-[44px] min-w-[44px] rounded-full bg-[#161616] border border-[#2A2A2A] text-[#B3B3B3] hover:text-[#FF554A] hover:border-[#E10000] flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A]"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                      <p className="text-sm text-[#D4D4D4] leading-relaxed">{a.notes}</p>
                      {prov && (
                        <div className="flex flex-wrap gap-1.5 pt-1 text-xs font-mono-handle text-[#B3B3B3]">
                          <span>Inc: {prov.incentives.source}</span>
                          <span>·</span>
                          <span>Load: {prov.load.source}</span>
                          <span>·</span>
                          <span>Usage: {prov.usage.source}</span>
                        </div>
                      )}
                    </ClayCard>
                  </motion.div>
                );
              })}
            </motion.div>
          )}
        </div>
      </div>

      <VerdictFooter />
    </div>
  );
};
