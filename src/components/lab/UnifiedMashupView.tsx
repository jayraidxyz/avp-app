import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Bookmark,
  BookmarkCheck,
  Check,
  Copy,
  ExternalLink,
  Layers,
  RefreshCw,
  Share2,
  ShieldAlert,
  Sparkles,
  Wrench,
} from 'lucide-react';
import type {
  LabCandidatePair,
  MashupNarrativeData,
  Stage1IdentityData,
  Stage2SafetyData,
  Stage3LiquidityData,
  Stage4MarketData,
  Stage5NarrativeData,
  StageResponse,
  WalletLookupResult,
} from '../../types/lab';
import type { ScanResult } from '../../types/screening';
import { formatUsd } from '../../utils/labParser';
import { VerdictBadge } from '../ui/VerdictBadge';

interface UnifiedMashupViewProps {
  selectedPair: LabCandidatePair | null;
  walletLookup: WalletLookupResult | null;
  activeScanResult: ScanResult | null;
  stage1: StageResponse<Stage1IdentityData> | null;
  stage2: StageResponse<Stage2SafetyData> | null;
  stage3: StageResponse<Stage3LiquidityData> | null;
  stage4: StageResponse<Stage4MarketData> | null;
  stage5: StageResponse<Stage5NarrativeData> | null;
  flagsObservedCount: number;
  isScanning: boolean;
  scanFinished: boolean;
  narrative: MashupNarrativeData | null;
  narrativeLoading: boolean;
  onRefreshNarrative: () => void;
  isSavedInWatchlist: boolean;
  onToggleWatchlist: () => void;
}

export const UnifiedMashupView: React.FC<UnifiedMashupViewProps> = ({
  selectedPair,
  walletLookup,
  activeScanResult,
  stage1,
  stage2,
  stage3,
  stage4,
  stage5,
  flagsObservedCount,
  isScanning,
  scanFinished,
  narrative,
  narrativeLoading,
  onRefreshNarrative,
  isSavedInWatchlist,
  onToggleWatchlist,
}) => {
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [sharedOk, setSharedOk] = useState(false);

  const isWalletMode = Boolean(walletLookup && !selectedPair);

  // Build explicit "Could not check" honest gaps list
  const couldNotCheckItems = useMemo(() => {
    const gaps: string[] = [];
    if (isWalletMode && walletLookup) {
      if (!walletLookup.ok) gaps.push('Solana RPC balances timed out');
      gaps.push('Individual held token authorities require tapping a token card');
      return gaps;
    }

    if (stage2 && !stage2.ok) gaps.push('Contract security feed');
    if (stage3 && !stage3.ok) gaps.push('Liquidity & holder distribution');
    if (stage3?.data) {
      if (stage3.data.top10HolderPct === null) gaps.push('Top-10 holder %');
      if (stage3.data.lpLockedOrBurnedPct === null) gaps.push('LP lock verification');
      if (stage3.data.bubblemaps && !stage3.data.bubblemaps.checked) {
        gaps.push('Bubblemaps bundling graph');
      }
    }
    if (stage5?.data && !stage5.data.xConfigured) {
      gaps.push('Live X API feed (search links ready)');
    }
    return gaps;
  }, [isWalletMode, walletLookup, stage2, stage3, stage5]);

  if (!selectedPair && !walletLookup) {
    return null;
  }

  const s1 = stage1?.data;
  const s2 = stage2?.data;
  const s3 = stage3?.data;
  const s4 = stage4?.data;

  const targetLabel = isWalletMode
    ? `Wallet ${walletLookup!.address.slice(0, 6)}…${walletLookup!.address.slice(-4)}`
    : `${selectedPair!.baseToken.name} ($${selectedPair!.baseToken.symbol})`;

  const shareText = [
    `${targetLabel} — Toxicology × Avp100x Unified Report`,
    activeScanResult
      ? `Verdict: ${activeScanResult.verdict === 'SAFE_LOOKING' ? 'SAFE-LOOKING' : activeScanResult.verdict}${activeScanResult.score !== null ? ` (${activeScanResult.score}/100)` : ''}`
      : isWalletMode && walletLookup
        ? `SOL Balance: ${walletLookup.solBalance ?? 'Could not check'} SOL · Held Accounts: ${walletLookup.tokenCount}`
        : 'Live Scan in Progress',
    narrative?.combinedTakeaway ? `Takeaway: ${narrative.combinedTakeaway}` : '',
    couldNotCheckItems.length > 0
      ? `Could not check: ${couldNotCheckItems.join(', ')}`
      : '',
  ]
    .filter(Boolean)
    .join('\n');

  const handleCopySummary = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      setCopiedSummary(true);
      window.setTimeout(() => setCopiedSummary(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleShare = async () => {
    const shareUrl =
      typeof window !== 'undefined' ? window.location.href : '';
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({
          title: `${targetLabel} · Toxicology × Avp100x`,
          text: shareText,
          url: shareUrl,
        });
      } else {
        await navigator.clipboard.writeText(`${shareText}\n${shareUrl}`);
      }
      setSharedOk(true);
      window.setTimeout(() => setSharedOk(false), 1800);
    } catch {
      // User dismissed or clipboard blocked
    }
  };

  return (
    <section
      aria-label="Unified Cross-Engine Mashup Results"
      className="space-y-4 min-w-0"
    >
      {/* Combined Verdict Strip at Top */}
      <div className="relative overflow-hidden rounded-[22px] bg-[#0D0D12] border border-white/15 p-4 sm:p-5 space-y-4">
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-[#E10000] via-[#EF4444] to-[#F97316]"
        />

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-1">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono-handle text-[11px] uppercase tracking-[0.16em] text-[#EF4444]">
                @toxicologyavp
              </span>
              <span className="text-white/30 text-xs">×</span>
              <span className="font-mono-handle text-[11px] uppercase tracking-[0.16em] text-[#F97316]">
                @Avp100x
              </span>
              <span className="font-mono-handle text-[11px] text-[#A1A1AA]">
                · Unified Signal Strip
              </span>
            </div>

            {activeScanResult ? (
              <VerdictBadge
                verdict={activeScanResult.verdict}
                score={activeScanResult.score}
                rulesVersion={activeScanResult.rulesVersion}
              />
            ) : isWalletMode && walletLookup ? (
              <div className="inline-flex flex-wrap items-center gap-2 rounded-full border border-[#F97316]/45 bg-[#F97316]/10 px-3.5 py-1.5 text-xs font-mono-handle text-[#FDBA74]">
                <span className="font-bold text-white">WALLET INSPECTED</span>
                <span>·</span>
                <span>
                  {walletLookup.solBalance !== null
                    ? `${walletLookup.solBalance} SOL`
                    : 'Could not check SOL'}
                </span>
                <span>·</span>
                <span>{walletLookup.tokenCount} SPL account(s)</span>
              </div>
            ) : (
              <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-[#050507] px-3.5 py-1.5 text-xs font-mono-handle text-[#D4D4D8]">
                <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#EF4444]" />
                <span>
                  {isScanning
                    ? `Synthesizing ${targetLabel} evidence…`
                    : `Preparing ${targetLabel} verdict…`}
                </span>
              </div>
            )}
          </div>

          {/* Quick Actions: Save to Vault, Copy Summary, Share */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {selectedPair && (
              <button
                type="button"
                onClick={onToggleWatchlist}
                className={`min-h-[44px] px-3.5 rounded-full border text-xs font-jakarta font-bold inline-flex items-center gap-1.5 transition-colors ${
                  isSavedInWatchlist
                    ? 'bg-[#E10000]/20 border-[#E10000] text-white'
                    : 'bg-[#050507] border-white/15 hover:border-[#E10000] text-white'
                }`}
              >
                {isSavedInWatchlist ? (
                  <>
                    <BookmarkCheck className="w-3.5 h-3.5 text-[#EF4444]" />
                    <span>Saved to Vault</span>
                  </>
                ) : (
                  <>
                    <Bookmark className="w-3.5 h-3.5 text-[#EF4444]" />
                    <span>Save to Vault</span>
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={handleCopySummary}
              className="min-h-[44px] px-3.5 rounded-full bg-[#050507] border border-white/15 hover:border-white/40 text-xs font-jakarta font-semibold text-white inline-flex items-center gap-1.5 transition-colors"
            >
              {copiedSummary ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-[#F97316]" />
                  <span>Copy Summary</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleShare}
              className="min-h-[44px] px-3.5 rounded-full bg-[#F97316] hover:bg-[#EA580C] text-[#09090B] text-xs font-jakarta font-bold inline-flex items-center gap-1.5 transition-colors"
            >
              {sharedOk ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>Shared</span>
                </>
              ) : (
                <>
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Share</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Combined Takeaway Line */}
        <div className="rounded-xl bg-[#050507] border border-white/10 px-3.5 py-3 text-sm text-[#E4E4E7] leading-relaxed">
          {narrativeLoading && !narrative ? (
            <span className="font-mono-handle text-xs text-[#A1A1AA] animate-pulse">
              Merging Toxicology telemetry and Avp100x narrative takeaway…
            </span>
          ) : (
            narrative?.combinedTakeaway ||
            (isWalletMode
              ? `Wallet holds ${walletLookup?.solBalance ?? 'unknown'} SOL across ${walletLookup?.tokenCount ?? 0} SPL token account(s). Tap any held token below to run contract checks.`
              : `${targetLabel} telemetry screening ${isScanning ? 'in progress' : 'ready'} — ${flagsObservedCount} flag(s) observed across live sources.`)
          )}
        </div>
      </div>

      {/* Dual-Engine Mashup Grid: Toxicology Evidence (Crimson) + Avp100x Narrative (Burnt Orange) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch min-w-0">
        {/* LEFT: Toxicology Evidence Panel (Crimson Accent) */}
        <div className="rounded-[20px] bg-[#0D0D12] border border-[#E10000]/45 p-4 sm:p-5 flex flex-col justify-between gap-4 min-w-0">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <ShieldAlert className="w-4 h-4 text-[#EF4444] shrink-0" />
                <h2 className="font-heading font-bold text-sm uppercase tracking-wider text-white truncate">
                  Toxicology Evidence
                </h2>
              </div>
              <span className="font-mono-handle text-[11px] px-2.5 py-0.5 rounded-full bg-[#E10000]/15 border border-[#E10000]/40 text-[#EF4444] shrink-0">
                @toxicologyavp
              </span>
            </div>

            {isWalletMode && walletLookup ? (
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-xl bg-[#050507] border border-white/10 p-3">
                  <span className="block font-mono-handle text-[11px] text-[#A1A1AA]">
                    SOL Balance
                  </span>
                  <span className="text-sm font-mono-handle font-bold text-white tabular-nums">
                    {walletLookup.solBalance !== null
                      ? `${walletLookup.solBalance} SOL`
                      : 'Could not check'}
                  </span>
                </div>
                <div className="rounded-xl bg-[#050507] border border-white/10 p-3">
                  <span className="block font-mono-handle text-[11px] text-[#A1A1AA]">
                    SPL Token Accounts
                  </span>
                  <span className="text-sm font-mono-handle font-bold text-white tabular-nums">
                    {walletLookup.ok ? walletLookup.tokenCount : 'Could not check'}
                  </span>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-xl bg-[#050507] border border-white/10 p-3">
                  <span className="block font-mono-handle text-[11px] text-[#A1A1AA]">
                    Contract Authority
                  </span>
                  <span
                    className={`text-xs sm:text-sm font-mono-handle font-bold ${
                      s2?.mintAuthorityStatus === 'Active' ||
                      s2?.freezeAuthorityStatus === 'Active' ||
                      s2?.isHoneypot === true
                        ? 'text-[#EF4444]'
                        : 'text-white'
                    }`}
                  >
                    {!s2
                      ? isScanning
                        ? 'Checking…'
                        : 'Could not check'
                      : !s2.supported
                        ? 'Unsupported chain'
                        : s2.chainType === 'solana'
                          ? `Mint ${s2.mintAuthorityStatus ?? '?'} · Freeze ${s2.freezeAuthorityStatus ?? '?'}`
                          : s2.isHoneypot
                            ? 'Honeypot Flag'
                            : s2.ownershipRenounced
                              ? 'Renounced'
                              : 'Active owner'}
                  </span>
                </div>

                <div className="rounded-xl bg-[#050507] border border-white/10 p-3">
                  <span className="block font-mono-handle text-[11px] text-[#A1A1AA]">
                    Liquidity &amp; LP Lock
                  </span>
                  <span className="text-xs sm:text-sm font-mono-handle font-bold text-white tabular-nums">
                    {s3
                      ? `${formatUsd(s3.liquidityUsd)} · ${
                          s3.lpLockedOrBurnedPct !== null
                            ? `${s3.lpLockedOrBurnedPct}% locked`
                            : 'Lock unverified'
                        }`
                      : selectedPair
                        ? formatUsd(selectedPair.liquidityUsd)
                        : 'Could not check'}
                  </span>
                </div>

                <div className="rounded-xl bg-[#050507] border border-white/10 p-3">
                  <span className="block font-mono-handle text-[11px] text-[#A1A1AA]">
                    Top-10 Concentration
                  </span>
                  <span
                    className={`text-xs sm:text-sm font-mono-handle font-bold tabular-nums ${
                      s3?.top10HolderPct !== null &&
                      s3?.top10HolderPct !== undefined &&
                      s3.top10HolderPct > 35
                        ? 'text-[#EF4444]'
                        : 'text-white'
                    }`}
                  >
                    {!s3
                      ? isScanning
                        ? 'Checking…'
                        : 'Could not check'
                      : s3.top10HolderPct !== null
                        ? `${s3.top10HolderPct}%${s1?.duplicateTickerCount ? ` · ${s1.duplicateTickerCount} dup ticker(s)` : ''}`
                        : 'Could not check'}
                  </span>
                </div>

                <div className="rounded-xl bg-[#050507] border border-white/10 p-3">
                  <span className="block font-mono-handle text-[11px] text-[#A1A1AA]">
                    Bubblemaps Bundling
                  </span>
                  {s3?.bubblemaps ? (
                    s3.bubblemaps.checked ? (
                      <a
                        href={s3.bubblemaps.mapUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`text-xs sm:text-sm font-mono-handle font-bold inline-flex items-center gap-1 hover:underline ${
                          (s3.bubblemaps.topClusterPct ?? 0) >= 15
                            ? 'text-[#EF4444]'
                            : 'text-emerald-300'
                        }`}
                      >
                        <span>
                          {s3.bubblemaps.bundledClustersCount ?? 0} cluster(s) ·{' '}
                          {s3.bubblemaps.topClusterPct ?? 0}%
                        </span>
                        <ExternalLink className="w-3 h-3 shrink-0" />
                      </a>
                    ) : (
                      <a
                        href={s3.bubblemaps.mapUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs font-mono-handle text-amber-300 hover:underline inline-flex items-center gap-1"
                      >
                        <span>Could not check</span>
                        <ExternalLink className="w-3 h-3 shrink-0" />
                      </a>
                    )
                  ) : (
                    <span className="text-xs font-mono-handle text-[#A1A1AA]">
                      {isScanning ? 'Checking…' : 'Could not check'}
                    </span>
                  )}
                </div>
              </div>
            )}

            {/* Toxic Flags & Market Snapshot */}
            {!isWalletMode && s4 && (
              <div className="rounded-xl bg-[#050507] border border-white/10 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-mono-handle">
                <span className="text-[#B4B4BE]">
                  24h Vol:{' '}
                  <strong className="text-white">{formatUsd(s4.volume24hUsd)}</strong>
                </span>
                <span className="text-[#B4B4BE]">
                  Flags observed:{' '}
                  <strong
                    className={
                      flagsObservedCount > 0 ? 'text-[#EF4444]' : 'text-emerald-300'
                    }
                  >
                    {flagsObservedCount}
                  </strong>
                </span>
              </div>
            )}
          </div>

          {/* Honest "Could Not Check" Gap Badges */}
          <div className="space-y-2 pt-2 border-t border-white/10">
            <div className="flex items-center gap-1.5 text-[11px] font-mono-handle uppercase tracking-wider text-amber-300">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>Honest &ldquo;Could Not Check&rdquo; Gaps</span>
            </div>
            {couldNotCheckItems.length === 0 ? (
              <p className="text-xs font-mono-handle text-emerald-300">
                All queried telemetry sources returned verifiable responses.
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {couldNotCheckItems.map((gap) => (
                  <span
                    key={gap}
                    className="px-2.5 py-1 rounded-full border border-amber-400/40 bg-amber-500/10 text-[11px] font-mono-handle text-amber-200"
                  >
                    Could not check: {gap}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT: Avp100x Narrative Panel (Burnt Orange Accent) */}
        <div className="rounded-[20px] bg-[#0D0D12] border border-[#F97316]/45 p-4 sm:p-5 flex flex-col justify-between gap-4 min-w-0">
          <div className="space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Sparkles className="w-4 h-4 text-[#F97316] shrink-0" />
                <h2 className="font-jakarta font-bold text-sm uppercase tracking-wider text-white truncate">
                  Avp100x Narrative &amp; Context
                </h2>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span className="font-mono-handle text-[11px] px-2.5 py-0.5 rounded-full bg-[#F97316]/15 border border-[#F97316]/40 text-[#F97316]">
                  @Avp100x
                </span>
                {(scanFinished || isWalletMode) && (
                  <button
                    type="button"
                    onClick={onRefreshNarrative}
                    disabled={narrativeLoading}
                    aria-label="Refresh Avp100x AI narrative"
                    className="min-h-[36px] px-2.5 rounded-full border border-white/15 hover:border-[#F97316] text-[11px] font-mono-handle text-[#E4E4E7] inline-flex items-center gap-1 disabled:opacity-45"
                  >
                    <RefreshCw
                      className={`w-3 h-3 text-[#F97316] ${
                        narrativeLoading ? 'animate-spin' : ''
                      }`}
                    />
                    <span>Refresh</span>
                  </button>
                )}
              </div>
            </div>

            {narrativeLoading && !narrative ? (
              <div className="space-y-2.5 animate-pulse py-2">
                <div className="h-4 w-3/4 rounded bg-white/10" />
                <div className="h-14 w-full rounded-xl bg-white/5" />
                <div className="h-14 w-full rounded-xl bg-white/5" />
              </div>
            ) : narrative ? (
              <div className="space-y-3">
                <div className="rounded-xl bg-[#050507] border border-white/10 p-3 space-y-1">
                  <span className="block font-mono-handle text-[11px] uppercase tracking-wider text-[#F97316]">
                    AI-Curated Narrative
                  </span>
                  <p className="text-sm text-[#E4E4E7] leading-relaxed">
                    {narrative.narrativeSummary}
                  </p>
                </div>

                <div className="rounded-xl bg-[#050507] border border-white/10 p-3 space-y-1">
                  <span className="block font-mono-handle text-[11px] uppercase tracking-wider text-[#FDBA74]">
                    Plain-English Context for Learners
                  </span>
                  <p className="text-xs sm:text-sm text-[#D4D4D8] leading-relaxed">
                    {narrative.plainEnglishContext}
                  </p>
                </div>

                <div className="space-y-1.5">
                  <span className="flex items-center gap-1.5 font-mono-handle text-[11px] uppercase tracking-wider text-[#A1A1AA]">
                    <Layers className="w-3.5 h-3.5 text-[#F97316]" />
                    <span>Agent-Assisted Findings</span>
                  </span>
                  <ul className="space-y-1.5">
                    {narrative.agentFindings.map((finding, idx) => (
                      <li
                        key={`${idx}-${finding.slice(0, 16)}`}
                        className="flex items-start gap-2 rounded-lg bg-[#050507] border border-white/10 px-3 py-2 text-xs text-[#E4E4E7]"
                      >
                        <span className="font-mono-handle font-bold text-[#F97316] shrink-0">
                          0{idx + 1}
                        </span>
                        <span className="min-w-0 leading-snug">{finding}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            ) : (
              <p className="text-xs font-mono-handle text-[#A1A1AA] py-3">
                Waiting for stage telemetry to finish before generating the Avp100x narrative breakdown…
              </p>
            )}
          </div>

          {narrative && (
            <div className="rounded-xl bg-[#F97316]/10 border border-[#F97316]/35 px-3.5 py-2.5 flex items-start gap-2.5">
              <Wrench className="w-4 h-4 text-[#F97316] shrink-0 mt-0.5" />
              <div className="min-w-0 space-y-0.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-handle text-[11px] uppercase tracking-wider text-[#F97316]">
                    Builder Takeaway
                  </span>
                  <span className="font-mono-handle text-[10px] text-[#A1A1AA]">
                    {narrative.source === 'gemini'
                      ? 'Gemini Narrative Engine'
                      : 'Measured Telemetry'}
                  </span>
                </div>
                <p className="text-xs text-[#E4E4E7] leading-relaxed">
                  {narrative.builderTakeaway}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
