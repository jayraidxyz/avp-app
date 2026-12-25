import type {
  AutopsyFinding,
  EvidenceStatement,
  RiskLevel,
} from '../../src/types/autopsy';
import type { TokenHunterResult } from './tokenHunter';

export interface TokenSkepticOutput {
  riskLevel: RiskLevel;
  riskReason: string;
  headline: string;
  deterministicSummary: string;
  findings: AutopsyFinding[];
  verified: EvidenceStatement[];
  claimed: EvidenceStatement[];
  unknown: EvidenceStatement[];
}

function formatUsd(val: number): string {
  if (val >= 1_000_000_000) return `$${(val / 1_000_000_000).toFixed(2)}B`;
  if (val >= 1_000_000) return `$${(val / 1_000_000).toFixed(2)}M`;
  if (val >= 1_000) return `$${(val / 1_000).toFixed(1)}K`;
  return `$${Math.round(val).toLocaleString()}`;
}

function shortAddr(addr: string): string {
  if (addr.length <= 12) return addr;
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}

/**
 * Skeptic stage for Solana tokens.
 * 100% deterministic code checks — computes findings, risk level, and Verified/Claimed/Unknown splits.
 * Never calls an LLM and never uses confidence scores or "safe" / "buy" / "sell".
 */
export function runTokenSkeptic(hunter: TokenHunterResult): TokenSkepticOutput {
  const { snapshot, sources, rpcAvailable, dexAvailable, mintAccountExists } = hunter;
  const ts = new Date().toISOString();
  const solscanUrl = `https://solscan.io/token/${encodeURIComponent(snapshot.mint)}`;
  const dexUrl =
    snapshot.primaryPair?.url ||
    `https://dexscreener.com/solana/${encodeURIComponent(snapshot.mint)}`;

  const findings: AutopsyFinding[] = [];
  const verified: EvidenceStatement[] = [];
  const claimed: EvidenceStatement[] = [];
  const unknown: EvidenceStatement[] = [];

  const mintSrc = sources.find((s) => s.source.includes('getAccountInfo'));
  const supplySrc = sources.find((s) => s.source.includes('getTokenSupply'));
  const largestSrc = sources.find((s) => s.source.includes('getTokenLargestAccounts'));
  const dexSrc = sources.find((s) => s.source.includes('DexScreener'));

  // 1. On-chain Mint Account Existence & Authorities
  if (!mintSrc?.ok) {
    findings.push({
      id: 'tok_rpc_mint_unknown',
      severity: 'unknown',
      category: 'On-chain authorities',
      title: 'Mint and freeze authorities: Could not check',
      meaning:
        'Solana RPC did not respond or is not configured, so mint authority, freeze authority, and Token-2022 extensions could not be verified directly on-chain.',
      evidence: mintSrc?.error || 'Could not check Solana RPC getAccountInfo.',
      sourceName: mintSrc?.source || 'Solana RPC',
      sourceUrl: solscanUrl,
      timestamp: ts,
      lane: 'token',
    });
    unknown.push({
      id: 'unk_authorities',
      status: 'Unknown',
      label: 'Mint & freeze authorities',
      detail: mintSrc?.error || 'Could not check via Solana RPC.',
    });
  } else if (mintAccountExists === false) {
    findings.push({
      id: 'tok_mint_not_found',
      severity: 'high',
      category: 'Identity',
      title: 'Mint account not found on Solana mainnet',
      meaning:
        'The RPC returned no account for this address. Double-check the mint address before trusting any market listing.',
      evidence: JSON.stringify({ mint: snapshot.mint, exists: false }),
      sourceName: mintSrc.source,
      sourceUrl: solscanUrl,
      timestamp: ts,
      lane: 'token',
    });
    unknown.push({
      id: 'unk_no_mint',
      status: 'Unknown',
      label: 'On-chain mint account',
      detail: 'No account found at this address on Solana mainnet.',
    });
  } else {
    // Mint Authority
    if (snapshot.mintAuthority) {
      findings.push({
        id: 'tok_mint_auth_active',
        severity: 'high',
        category: 'Authority',
        title: 'Mint authority is still active',
        meaning:
          'The holder of this authority can create new tokens at any time, diluting existing holders.',
        evidence: JSON.stringify({ mintAuthority: snapshot.mintAuthority }),
        sourceName: mintSrc.source,
        sourceUrl: solscanUrl,
        timestamp: ts,
        lane: 'token',
      });
      verified.push({
        id: 'ver_mint_auth',
        status: 'Verified',
        label: 'Mint authority active',
        detail: `Controlled by ${shortAddr(snapshot.mintAuthority)}.`,
        sourceName: mintSrc.source,
        sourceUrl: solscanUrl,
      });
    } else {
      findings.push({
        id: 'tok_mint_auth_revoked',
        severity: 'info',
        category: 'Authority',
        title: 'Mint authority is revoked',
        meaning: 'On-chain mint data shows mintAuthority is null, so new supply cannot be minted.',
        evidence: JSON.stringify({ mintAuthority: null }),
        sourceName: mintSrc.source,
        sourceUrl: solscanUrl,
        timestamp: ts,
        lane: 'token',
      });
      verified.push({
        id: 'ver_mint_auth',
        status: 'Verified',
        label: 'Mint authority revoked',
        detail: 'On-chain mintAuthority is null.',
        sourceName: mintSrc.source,
        sourceUrl: solscanUrl,
      });
    }

    // Freeze Authority
    if (snapshot.freezeAuthority) {
      findings.push({
        id: 'tok_freeze_auth_active',
        severity: 'high',
        category: 'Authority',
        title: 'Freeze authority is still active',
        meaning:
          'The authority wallet can freeze holder token accounts, blocking transfers or exits.',
        evidence: JSON.stringify({ freezeAuthority: snapshot.freezeAuthority }),
        sourceName: mintSrc.source,
        sourceUrl: solscanUrl,
        timestamp: ts,
        lane: 'token',
      });
      verified.push({
        id: 'ver_freeze_auth',
        status: 'Verified',
        label: 'Freeze authority active',
        detail: `Controlled by ${shortAddr(snapshot.freezeAuthority)}.`,
        sourceName: mintSrc.source,
        sourceUrl: solscanUrl,
      });
    } else {
      findings.push({
        id: 'tok_freeze_auth_revoked',
        severity: 'info',
        category: 'Authority',
        title: 'Freeze authority is revoked',
        meaning: 'On-chain mint data shows freezeAuthority is null.',
        evidence: JSON.stringify({ freezeAuthority: null }),
        sourceName: mintSrc.source,
        sourceUrl: solscanUrl,
        timestamp: ts,
        lane: 'token',
      });
      verified.push({
        id: 'ver_freeze_auth',
        status: 'Verified',
        label: 'Freeze authority revoked',
        detail: 'On-chain freezeAuthority is null.',
        sourceName: mintSrc.source,
        sourceUrl: solscanUrl,
      });
    }

    // Token-2022 Extensions
    if (snapshot.isToken2022) {
      if (snapshot.extensions.length === 0) {
        findings.push({
          id: 'tok_t22_none',
          severity: 'info',
          category: 'Token-2022',
          title: 'Token-2022 mint with no active extensions reported',
          meaning: 'Uses the Token-2022 program without transfer fees, transfer hooks, or permanent delegate.',
          evidence: JSON.stringify({ programOwner: snapshot.programOwner, extensions: [] }),
          sourceName: mintSrc.source,
          sourceUrl: solscanUrl,
          timestamp: ts,
          lane: 'token',
        });
      } else {
        for (const ext of snapshot.extensions) {
          findings.push({
            id: `tok_ext_${ext.name}`,
            severity: ext.risk,
            category: 'Token-2022',
            title: `Token-2022 extension: ${ext.name}`,
            meaning: ext.detail,
            evidence: JSON.stringify(ext.raw || { extension: ext.name }),
            sourceName: mintSrc.source,
            sourceUrl: solscanUrl,
            timestamp: ts,
            lane: 'token',
          });
          verified.push({
            id: `ver_ext_${ext.name}`,
            status: 'Verified',
            label: `Extension: ${ext.name}`,
            detail: ext.detail,
            sourceName: mintSrc.source,
            sourceUrl: solscanUrl,
          });
        }
      }
    } else {
      verified.push({
        id: 'ver_program',
        status: 'Verified',
        label: 'Token program',
        detail: snapshot.programOwner
          ? `Standard program ${shortAddr(snapshot.programOwner)} (not Token-2022).`
          : 'Program owner verified.',
        sourceName: mintSrc.source,
        sourceUrl: solscanUrl,
      });
    }
  }

  // 2. Supply
  if (!supplySrc?.ok) {
    unknown.push({
      id: 'unk_supply',
      status: 'Unknown',
      label: 'Total supply',
      detail: supplySrc?.error || 'Could not check via Solana RPC.',
    });
  } else if (snapshot.supplyUi !== null) {
    verified.push({
      id: 'ver_supply',
      status: 'Verified',
      label: 'Total supply',
      detail: `${snapshot.supplyUi.toLocaleString(undefined, { maximumFractionDigits: 4 })} tokens (${snapshot.decimals ?? '?'} decimals).`,
      sourceName: supplySrc.source,
      sourceUrl: solscanUrl,
    });
  }

  // 3. Largest Token Accounts & Concentration
  if (!largestSrc?.ok || snapshot.topHolders.length === 0) {
    findings.push({
      id: 'tok_holders_unknown',
      severity: 'unknown',
      category: 'Distribution',
      title: 'Largest token accounts: Could not check',
      meaning: 'Could not retrieve the largest token accounts from Solana RPC.',
      evidence: largestSrc?.error || 'Could not check getTokenLargestAccounts.',
      sourceName: largestSrc?.source || 'Solana RPC',
      sourceUrl: solscanUrl,
      timestamp: ts,
      lane: 'token',
    });
    unknown.push({
      id: 'unk_holders',
      status: 'Unknown',
      label: 'Top holder concentration',
      detail: largestSrc?.error || 'Could not check largest accounts.',
    });
  } else {
    const top10Pct = snapshot.top10ConcentrationPct ?? 0;
    const nonPoolPct = snapshot.top10NonPoolPct ?? top10Pct;
    const severity =
      nonPoolPct >= 60 ? 'high' : nonPoolPct >= 30 ? 'elevated' : 'info';
    findings.push({
      id: 'tok_top10',
      severity,
      category: 'Distribution',
      title: `Top 10 accounts hold ${top10Pct.toFixed(2)}% of supply (${nonPoolPct.toFixed(2)}% unlabeled/non-pool)`,
      meaning: snapshot.holderCaveat,
      evidence: JSON.stringify(
        snapshot.topHolders.slice(0, 5).map((h) => ({
          account: shortAddr(h.address),
          pct: h.pctOfSupply,
          label: h.knownLabel || 'unlabeled',
        })),
      ),
      sourceName: largestSrc.source,
      sourceUrl: solscanUrl,
      timestamp: ts,
      lane: 'token',
    });
    verified.push({
      id: 'ver_holders',
      status: 'Verified',
      label: 'Top-10 account share',
      detail: `${top10Pct.toFixed(2)}% total (${nonPoolPct.toFixed(2)}% excluding matched pools/exchanges). ${snapshot.holderCaveat}`,
      sourceName: largestSrc.source,
      sourceUrl: solscanUrl,
    });
  }

  // 4. Market Liquidity, Volume & Pair Age (DexScreener v1)
  if (!dexSrc?.ok) {
    findings.push({
      id: 'tok_dex_unknown',
      severity: 'unknown',
      category: 'Market',
      title: 'Liquidity and market pairs: Could not check',
      meaning: 'DexScreener v1 did not return a valid response.',
      evidence: dexSrc?.error || 'Could not check DexScreener v1.',
      sourceName: 'DexScreener v1',
      sourceUrl: dexUrl,
      timestamp: ts,
      lane: 'token',
    });
    unknown.push({
      id: 'unk_dex',
      status: 'Unknown',
      label: 'Liquidity, volume & pair age',
      detail: dexSrc?.error || 'Could not check DexScreener v1.',
    });
  } else if (!snapshot.primaryPair) {
    findings.push({
      id: 'tok_no_pairs',
      severity: 'elevated',
      category: 'Market',
      title: 'No active Solana DEX pairs indexed',
      meaning: 'DexScreener returned zero pairs for this mint. It may have no live liquidity or may not yet be indexed.',
      evidence: JSON.stringify({ mint: snapshot.mint, pairCount: 0 }),
      sourceName: 'DexScreener v1',
      sourceUrl: dexUrl,
      timestamp: ts,
      lane: 'token',
    });
    unknown.push({
      id: 'unk_no_pairs',
      status: 'Unknown',
      label: 'DEX liquidity & trading activity',
      detail: 'No Solana pools returned by DexScreener v1.',
    });
  } else {
    const totalLiq = snapshot.totalLiquidityUsd ?? 0;
    const liqSeverity = totalLiq < 5_000 ? 'high' : totalLiq < 50_000 ? 'elevated' : 'info';
    findings.push({
      id: 'tok_liquidity',
      severity: liqSeverity,
      category: 'Market',
      title: `Total indexed liquidity: ${formatUsd(totalLiq)} across ${snapshot.pairCount} pair(s)`,
      meaning:
        totalLiq < 5_000
          ? 'Very shallow liquidity increases slippage and exit risk.'
          : totalLiq < 50_000
            ? 'Relatively thin liquidity; larger trades can move price sharply.'
            : 'Indexed DEX liquidity exceeds $50K across reported pairs.',
      evidence: JSON.stringify({
        totalLiquidityUsd: totalLiq,
        primaryDex: snapshot.primaryPair.dexId,
        primaryPairLiquidityUsd: snapshot.primaryPair.liquidityUsd,
        volume24hUsd: snapshot.primaryPair.volume24hUsd,
      }),
      sourceName: 'DexScreener v1',
      sourceUrl: snapshot.primaryPair.url,
      timestamp: ts,
      lane: 'token',
    });
    verified.push({
      id: 'ver_liquidity',
      status: 'Verified',
      label: 'Indexed liquidity & 24h volume',
      detail: `${formatUsd(totalLiq)} total liquidity · ${formatUsd(snapshot.primaryPair.volume24hUsd)} 24h volume on primary ${snapshot.primaryPair.dexId} pair.`,
      sourceName: 'DexScreener v1',
      sourceUrl: snapshot.primaryPair.url,
    });

    if (snapshot.primaryPair.ageHours !== null) {
      const ageH = snapshot.primaryPair.ageHours;
      const ageLabel = ageH < 48 ? `${ageH}h` : `${Math.floor(ageH / 24)}d`;
      findings.push({
        id: 'tok_pair_age',
        severity: ageH < 48 ? 'elevated' : 'info',
        category: 'Market',
        title: `Primary pair age: ${ageLabel}`,
        meaning:
          ageH < 48
            ? 'Pair is less than 48 hours old, giving very little observable trading history.'
            : 'Primary indexed pool has been active for at least 48 hours.',
        evidence: JSON.stringify({
          pairCreatedAt: snapshot.primaryPair.pairCreatedAt,
          ageHours: ageH,
        }),
        sourceName: 'DexScreener v1',
        sourceUrl: snapshot.primaryPair.url,
        timestamp: ts,
        lane: 'token',
      });
    } else {
      unknown.push({
        id: 'unk_pair_age',
        status: 'Unknown',
        label: 'Primary pair age',
        detail: 'DexScreener did not report pairCreatedAt.',
      });
    }

    // Challenge self-reported metadata: websites & socials are CLAIMED, never verified facts
    for (const site of snapshot.claimedWebsites) {
      claimed.push({
        id: `clm_web_${site.label}`,
        status: 'Claimed',
        label: `Listed website: ${site.label}`,
        detail: `Submitted in token listing metadata (${site.url}). Ownership and claims were not independently verified.`,
        sourceName: 'DexScreener metadata',
        sourceUrl: site.url,
      });
    }
    for (const soc of snapshot.claimedSocials) {
      claimed.push({
        id: `clm_soc_${soc.type}`,
        status: 'Claimed',
        label: `Listed social: ${soc.type}`,
        detail: `Linked in listing metadata (${soc.url}). Handle ownership and announcements were not independently verified.`,
        sourceName: 'DexScreener metadata',
        sourceUrl: soc.url,
      });
    }
    if (claimed.length === 0) {
      unknown.push({
        id: 'unk_project_links',
        status: 'Unknown',
        label: 'Official links & claims',
        detail: 'No websites or social profiles listed on the primary DexScreener pair.',
      });
    }
  }

  // Deterministic Risk Level calculation (NO confidence scores, NO "safe"/"buy"/"sell")
  const hasHigh = findings.some((f) => f.severity === 'high');
  const hasElevated = findings.some((f) => f.severity === 'elevated');
  const criticalSourceMissing = !rpcAvailable || !dexAvailable;

  let riskLevel: RiskLevel;
  let riskReason: string;
  if (hasHigh) {
    riskLevel = 'High';
    const topHigh = findings.filter((f) => f.severity === 'high').map((f) => f.title);
    riskReason = `One or more high-severity deterministic flags observed: ${topHigh.slice(0, 2).join('; ')}.${criticalSourceMissing ? ' Some additional checks could not be completed.' : ''}`;
  } else if (criticalSourceMissing) {
    riskLevel = 'Incomplete';
    const missingNames = [
      !rpcAvailable ? 'Solana RPC (on-chain authorities & holders)' : null,
      !dexAvailable ? 'DexScreener v1 (liquidity & market data)' : null,
    ]
      .filter(Boolean)
      .join(' and ');
    riskReason = `Could not check ${missingNames}. Report is incomplete and should not be treated as clear.`;
  } else if (hasElevated) {
    riskLevel = 'Elevated';
    const topElev = findings.filter((f) => f.severity === 'elevated').map((f) => f.title);
    riskReason = `Elevated risk signals detected without high-severity authority flags: ${topElev.slice(0, 2).join('; ')}.`;
  } else {
    riskLevel = 'No major flags found';
    riskReason =
      'Checked on-chain authorities, Token-2022 extensions, largest accounts, and DEX liquidity without triggering deterministic high or elevated flags.';
  }

  const headline = `${snapshot.symbol} — ${riskLevel}`;
  const checkedCount = sources.filter((s) => s.ok).length;
  const deterministicSummary = `${snapshot.name} (${snapshot.symbol}) returned ${riskLevel.toLowerCase()} across ${checkedCount}/${sources.length} checked source call(s). ${riskReason} ${snapshot.holderCaveat}`;

  return {
    riskLevel,
    riskReason,
    headline,
    deterministicSummary,
    findings,
    verified,
    claimed,
    unknown,
  };
}
