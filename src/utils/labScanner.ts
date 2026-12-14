import type {
  LabCandidatePair,
  Stage1IdentityData,
  Stage2SafetyData,
  Stage3LiquidityData,
  Stage4MarketData,
  Stage5NarrativeData,
  StageResponse,
} from '../types/lab';
import type {
  ScanResult,
  ScanStageResult,
  ScanVerdict,
  StageStatus,
} from '../types/screening';
import {
  RULES_CONFIG,
  RULES_VERSION,
  evaluateVerdictFromStatuses,
} from '../lib/rules';
import { formatPairAge, formatUsd, parseLabInput } from './labParser';

// Security note: All third-party API keys (Birdeye, Gemini, X, News) are read exclusively
// from server environment variables inside /api/lab/* proxy routes — never exposed in client code.
export function formatVerdictLabel(verdict: ScanVerdict): string {
  switch (verdict) {
    case 'SAFE_LOOKING':
      return 'SAFE-LOOKING';
    case 'TOXIC':
      return 'TOXIC';
    case 'UNVERIFIED':
    default:
      return 'UNABLE TO VERIFY';
  }
}

export function evaluateBenchmarkPrediction(
  expectedLabel: 'RUG' | 'LEGIT',
  verdict: ScanVerdict,
): boolean | undefined {
  if (verdict === 'UNVERIFIED') return undefined;
  const predicted: 'RUG' | 'LEGIT' = verdict === 'TOXIC' ? 'RUG' : 'LEGIT';
  return predicted === expectedLabel;
}

function pickPrimarySource(stage: StageResponse<unknown> | null, fallback: string): string {
  const firstFinding = stage?.findings?.find((f) => f.sourceUrl || f.sourceName);
  if (firstFinding?.sourceUrl) return firstFinding.sourceUrl;
  const okSrc = stage?.sources?.find((s) => s.ok);
  if (okSrc?.source) return okSrc.source;
  return stage?.sources?.[0]?.source || fallback;
}

function stageTimestampIso(stage: StageResponse<unknown> | null): string {
  return stage?.fetchedAt ? new Date(stage.fetchedAt).toISOString() : new Date().toISOString();
}

export function buildScanResultFromStages(params: {
  input: string;
  chain: string;
  stage1: StageResponse<Stage1IdentityData> | null;
  stage2: StageResponse<Stage2SafetyData> | null;
  stage3: StageResponse<Stage3LiquidityData> | null;
  stage4: StageResponse<Stage4MarketData> | null;
  stage5: StageResponse<Stage5NarrativeData> | null;
}): ScanResult {
  const { input, chain, stage1, stage2, stage3, stage4, stage5 } = params;
  const nowIso = new Date().toISOString();

  const stages: ScanStageResult[] = [];

  // Stage 1: Identity
  if (!stage1 || !stage1.ok || !stage1.data) {
    stages.push({
      name: '01 Identity',
      status: 'unknown',
      evidence: stage1?.error || 'Identity source did not respond.',
      source: pickPrimarySource(stage1, 'DexScreener'),
      checkedAt: stageTimestampIso(stage1),
      rawValues: { error: stage1?.error || 'unavailable' },
    });
  } else {
    const d = stage1.data;
    const isFresh = d.ageHours !== null && d.ageHours < RULES_CONFIG.stage1.minAgeHoursPass;
    const hasDupes = d.duplicateTickerCount > RULES_CONFIG.stage1.maxDuplicatesPass;
    const status: StageStatus = isFresh || hasDupes ? 'warn' : 'pass';
    const evidenceParts = [
      `${d.name} (${d.symbol}) on ${d.chainId}`,
      `Age ${formatPairAge(d.pairCreatedAt)}`,
      hasDupes
        ? `${d.duplicateTickerCount} duplicate ticker contract(s) observed`
        : 'No duplicate ticker matches',
    ];
    stages.push({
      name: '01 Identity',
      status,
      evidence: evidenceParts.join(' · '),
      source: pickPrimarySource(stage1, 'DexScreener'),
      checkedAt: stageTimestampIso(stage1),
      rawValues: {
        ageHours: d.ageHours,
        duplicateTickerCount: d.duplicateTickerCount,
        coingeckoId: d.coingeckoId,
        coingeckoRank: d.coingeckoRank,
        fdv: d.fdv,
        marketCap: d.marketCap,
      },
    });
  }

  // Stage 2: Contract safety
  if (!stage2 || !stage2.ok || !stage2.data || !stage2.data.supported) {
    stages.push({
      name: '02 Contract safety',
      status: 'unknown',
      evidence:
        stage2?.data?.unsupportedReason ||
        stage2?.error ||
        'Contract safety telemetry unavailable.',
      source: pickPrimarySource(stage2, chain === 'solana' ? 'RugCheck' : 'GoPlus Security'),
      checkedAt: stageTimestampIso(stage2),
      rawValues: {
        supported: stage2?.data?.supported ?? false,
        reason: stage2?.data?.unsupportedReason || stage2?.error || 'unavailable',
      },
    });
  } else {
    const d = stage2.data;
    if (d.chainType === 'solana') {
      const mintActive = d.mintAuthorityStatus === 'Active';
      const freezeActive = d.freezeAuthorityStatus === 'Active';
      const hasRisks = (d.rugcheckRisks?.length ?? 0) > 0;
      const status: StageStatus =
        mintActive || freezeActive
          ? 'fail'
          : d.mutableMetadata === true || hasRisks
            ? 'warn'
            : 'pass';
      const evidence = [
        `Mint: ${d.mintAuthorityStatus ?? 'Unknown'}`,
        `Freeze: ${d.freezeAuthorityStatus ?? 'Unknown'}`,
        d.mutableMetadata === true
          ? 'Mutable metadata'
          : d.mutableMetadata === false
            ? 'Immutable metadata'
            : 'Metadata mutability unreported',
        hasRisks ? `${d.rugcheckRisks?.length} RugCheck risk(s)` : '0 RugCheck risks',
      ].join(' · ');
      stages.push({
        name: '02 Contract safety',
        status,
        evidence,
        source: pickPrimarySource(stage2, 'RugCheck'),
        checkedAt: stageTimestampIso(stage2),
        rawValues: {
          chainType: d.chainType,
          mintAuthorityStatus: d.mintAuthorityStatus,
          freezeAuthorityStatus: d.freezeAuthorityStatus,
          mutableMetadata: d.mutableMetadata,
          rugcheckScore: d.rugcheckScore,
          rugcheckRisksCount: d.rugcheckRisks?.length ?? 0,
        },
      });
    } else {
      const highTax =
        (d.buyTaxPct ?? 0) > RULES_CONFIG.stage2.maxTaxPctToxic ||
        (d.sellTaxPct ?? 0) > RULES_CONFIG.stage2.maxTaxPctToxic;
      const modTax =
        (d.buyTaxPct ?? 0) > RULES_CONFIG.stage2.maxTaxPctWarn ||
        (d.sellTaxPct ?? 0) > RULES_CONFIG.stage2.maxTaxPctWarn;
      const criticalFail = d.isHoneypot === true || highTax || d.isBlacklisted === true;
      const warnCond =
        !d.ownershipRenounced ||
        d.isProxy === true ||
        d.isOpenSource === false ||
        modTax ||
        d.isMintable === true;
      const status: StageStatus = criticalFail ? 'fail' : warnCond ? 'warn' : 'pass';
      const evidence = [
        d.isHoneypot ? 'Honeypot observed' : 'No honeypot detected',
        `Tax ${d.buyTaxPct ?? 'N/A'}%/${d.sellTaxPct ?? 'N/A'}%`,
        d.ownershipRenounced ? 'Owner renounced' : 'Active owner',
        d.isProxy ? 'Proxy detected' : 'Non-proxy',
      ].join(' · ');
      stages.push({
        name: '02 Contract safety',
        status,
        evidence,
        source: pickPrimarySource(stage2, 'GoPlus Security'),
        checkedAt: stageTimestampIso(stage2),
        rawValues: {
          chainType: d.chainType,
          isOpenSource: d.isOpenSource,
          isHoneypot: d.isHoneypot,
          buyTaxPct: d.buyTaxPct,
          sellTaxPct: d.sellTaxPct,
          ownershipRenounced: d.ownershipRenounced,
          isProxy: d.isProxy,
          isBlacklisted: d.isBlacklisted,
          isMintable: d.isMintable,
        },
      });
    }
  }

  // Stage 3: Liquidity and holders
  if (!stage3 || !stage3.ok || !stage3.data) {
    stages.push({
      name: '03 Liquidity & holders',
      status: 'unknown',
      evidence: stage3?.error || 'Liquidity & holder telemetry unavailable.',
      source: pickPrimarySource(stage3, 'DexScreener'),
      checkedAt: stageTimestampIso(stage3),
      rawValues: { error: stage3?.error || 'unavailable' },
    });
  } else {
    const d = stage3.data;
    const ohlcDrop =
      d.liquidityOhlc?.changePct !== null &&
      d.liquidityOhlc?.changePct !== undefined &&
      d.liquidityOhlc.changePct <= -RULES_CONFIG.stage3.maxLiquidityOhlcDropPctToxic;
    const severeLiq = d.liquidityUsd < RULES_CONFIG.stage3.minLiquidityUsdToxic;
    const extremeConc =
      d.top10HolderPct !== null &&
      d.top10HolderPct >= RULES_CONFIG.stage3.maxTop10HolderPctToxic;
    const warnCond =
      d.liquidityUsd < RULES_CONFIG.stage3.minLiquidityUsdSafe ||
      d.lpLockDetected === false ||
      (d.top10HolderPct !== null &&
        d.top10HolderPct > RULES_CONFIG.stage3.maxTop10HolderPctPass);

    const status: StageStatus =
      severeLiq || extremeConc || ohlcDrop ? 'fail' : warnCond ? 'warn' : 'pass';
    const evidence = [
      `Liquidity ${formatUsd(d.liquidityUsd)}`,
      d.lpLockedOrBurnedPct !== null
        ? `LP locked ${d.lpLockedOrBurnedPct}%`
        : 'LP lock not detected',
      d.top10HolderPct !== null
        ? `Top-10 concentration ${d.top10HolderPct}%`
        : 'Top-10 concentration unreported',
    ].join(' · ');
    stages.push({
      name: '03 Liquidity & holders',
      status,
      evidence,
      source: pickPrimarySource(stage3, d.holderSourceUrl || 'DexScreener'),
      checkedAt: stageTimestampIso(stage3),
      rawValues: {
        liquidityUsd: d.liquidityUsd,
        lpLockedOrBurnedPct: d.lpLockedOrBurnedPct,
        lpLockDetected: d.lpLockDetected,
        top10HolderPct: d.top10HolderPct,
        holderCount: d.holderCount,
        ohlcChangePct: d.liquidityOhlc?.changePct ?? null,
      },
    });
  }

  // Stage 4: Market activity
  if (!stage4 || !stage4.ok || !stage4.data) {
    stages.push({
      name: '04 Market activity',
      status: 'unknown',
      evidence: stage4?.error || 'Market activity unavailable.',
      source: pickPrimarySource(stage4, 'DexScreener'),
      checkedAt: stageTimestampIso(stage4),
      rawValues: { error: stage4?.error || 'unavailable' },
    });
  } else {
    const d = stage4.data;
    const h24 = d.txns.find((t) => t.window === '24h');
    const totalTxns24h = (h24?.buys ?? 0) + (h24?.sells ?? 0);
    const status: StageStatus =
      totalTxns24h < RULES_CONFIG.stage4.minTxns24hPass ||
      (d.washTradingHint && d.liquidityUsd < RULES_CONFIG.stage4.thinLiquidityWashUsd)
        ? 'fail'
        : d.washTradingHint
          ? 'warn'
          : 'pass';
    const evidence = [
      `24h Vol ${formatUsd(d.volume24hUsd)}`,
      d.volumeToLiquidityRatio !== null ? `${d.volumeToLiquidityRatio}x liquidity` : 'Ratio N/A',
      `${totalTxns24h.toLocaleString()} txns (24h)`,
    ].join(' · ');
    stages.push({
      name: '04 Market activity',
      status,
      evidence,
      source: pickPrimarySource(stage4, 'DexScreener'),
      checkedAt: stageTimestampIso(stage4),
      rawValues: {
        priceUsd: d.priceUsd,
        volume24hUsd: d.volume24hUsd,
        liquidityUsd: d.liquidityUsd,
        volumeToLiquidityRatio: d.volumeToLiquidityRatio,
        washTradingHint: d.washTradingHint,
        totalTxns24h,
        buySellRatio24h: d.buySellRatio24h,
      },
    });
  }

  // Stage 5: Narrative & links
  if (!stage5 || !stage5.ok || !stage5.data) {
    stages.push({
      name: '05 Narrative & social',
      status: 'unknown',
      evidence: stage5?.error || 'Narrative & links telemetry unavailable.',
      source: pickPrimarySource(stage5, 'DexScreener Links'),
      checkedAt: stageTimestampIso(stage5),
      rawValues: { error: stage5?.error || 'unavailable' },
    });
  } else {
    const d = stage5.data;
    const broken = d.links.filter((l) => !l.resolves).length;
    const status: StageStatus =
      (RULES_CONFIG.stage5.requireOfficialLinksPass && d.links.length === 0) || broken > 0
        ? 'warn'
        : 'pass';
    const evidence = [
      d.links.length === 0
        ? 'No official links claimed'
        : `${d.links.length - broken}/${d.links.length} official link(s) resolved`,
      `${d.news.length} news headline(s)`,
    ].join(' · ');
    stages.push({
      name: '05 Narrative & social',
      status,
      evidence,
      source: pickPrimarySource(stage5, 'DexScreener Links'),
      checkedAt: stageTimestampIso(stage5),
      rawValues: {
        linksClaimed: d.links.length,
        linksBroken: broken,
        newsHeadlines: d.news.length,
        xConfigured: d.xConfigured,
        xPostsCount: d.xPosts.length,
      },
    });
  }

  // Deterministic rules evaluation — NEVER overwritten by any LLM output
  const evaluated = evaluateVerdictFromStatuses(stages.map((s) => s.status));

  return {
    id: `scan_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    input,
    chain: chain || 'unknown',
    scannedAt: nowIso,
    rulesVersion: RULES_VERSION,
    verdict: evaluated.verdict,
    score: evaluated.score,
    stages,
  };
}

export class RateLimitError extends Error {
  readonly retryAfterSeconds: number;
  constructor(message: string, retryAfterSeconds: number) {
    super(message);
    this.name = 'RateLimitError';
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export async function runLabScanForInput(
  rawInput: string,
  signal?: AbortSignal,
): Promise<ScanResult> {
  const input = rawInput.trim();
  const parsed = parseLabInput(input);
  const nowIso = new Date().toISOString();

  if (!parsed.valid) {
    return {
      id: `scan_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      input,
      chain: 'unknown',
      scannedAt: nowIso,
      rulesVersion: RULES_VERSION,
      verdict: 'UNVERIFIED',
      score: null,
      stages: [
        {
          name: '00 Input resolution',
          status: 'unknown',
          evidence: parsed.error || 'Invalid contract address, ticker, or handle.',
          source: 'Input parser',
          checkedAt: nowIso,
        },
      ],
    };
  }

  try {
    const resolveResp = await fetch(`/api/lab/resolve?q=${encodeURIComponent(input)}`, {
      signal,
    });
    const resolveJson = await resolveResp.json();
    if (resolveResp.status === 429) {
      const retryHeader = Number(resolveResp.headers.get('Retry-After'));
      const retrySec = Number(resolveJson?.retryAfterSeconds) || retryHeader || 30;
      throw new RateLimitError(
        resolveJson?.error || `Rate limit reached (429). Retry in ${retrySec}s.`,
        retrySec,
      );
    }
    const candidates: LabCandidatePair[] = resolveJson?.candidates || [];

    if (!resolveResp.ok || candidates.length === 0) {
      return {
        id: `scan_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        input,
        chain: 'unknown',
        scannedAt: nowIso,
        rulesVersion: RULES_VERSION,
        verdict: 'UNVERIFIED',
        score: null,
        stages: [
          {
            name: '01 Identity',
            status: 'unknown',
            evidence:
              resolveJson?.error ||
              'No matching pairs returned from DexScreener for this contract or handle.',
            source: 'DexScreener',
            checkedAt: nowIso,
          },
        ],
      };
    }

    const pair = candidates[0];
    const xHandleHint = parsed.kind === 'x_handle' ? parsed.normalized : '';
    const qs = new URLSearchParams({
      chain: pair.chainId,
      address: pair.baseToken.address,
      pairAddress: pair.pairAddress,
      symbol: pair.baseToken.symbol,
      name: pair.baseToken.name,
      ...(xHandleHint ? { xHandle: xHandleHint } : {}),
    }).toString();

    const fetchStage = async <T,>(num: number): Promise<StageResponse<T> | null> => {
      try {
        const res = await fetch(`/api/lab/stage/${num}?${qs}`, { signal });
        return (await res.json()) as StageResponse<T>;
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') throw err;
        return null;
      }
    };

    const stage1 = await fetchStage<Stage1IdentityData>(1);
    const stage2 = await fetchStage<Stage2SafetyData>(2);
    const stage3 = await fetchStage<Stage3LiquidityData>(3);
    const stage4 = await fetchStage<Stage4MarketData>(4);
    const stage5 = await fetchStage<Stage5NarrativeData>(5);

    return buildScanResultFromStages({
      input,
      chain: pair.chainId,
      stage1,
      stage2,
      stage3,
      stage4,
      stage5,
    });
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') throw err;
    if (err instanceof RateLimitError) throw err;
    return {
      id: `scan_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      input,
      chain: 'unknown',
      scannedAt: nowIso,
      rulesVersion: RULES_VERSION,
      verdict: 'UNVERIFIED',
      score: null,
      stages: [
        {
          name: '00 Scanner request',
          status: 'unknown',
          evidence: 'Network or upstream timeout prevented verification.',
          source: 'Lab API',
          checkedAt: nowIso,
        },
      ],
    };
  }
}
