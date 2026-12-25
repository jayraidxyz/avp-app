import React from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  Database,
  FileCode2,
  HelpCircle,
  Layers,
  Scale,
  ShieldAlert,
} from 'lucide-react';
import {
  RULES_CHANGELOG,
  RULES_CONFIG,
  RULES_VERSION,
} from '../lib/rules';
import { ClayCard } from '../components/ui/ClayCard';
import { CrownIcon } from '../components/ui/CrownIcon';
import { VerdictBadge } from '../components/ui/VerdictBadge';
import { VerdictFooter } from '../components/ui/VerdictFooter';

const STAGE_SPEC = [
  {
    num: '01',
    name: 'Identity & Duplicate Matches',
    sources: ['DexScreener Pairs/Search', 'CoinGecko Coin Metadata'],
    checks:
      'Resolves canonical token name, symbol, chain, DEX venue, pair age, FDV/market cap, and scans DexScreener for lookalike or duplicate tickers.',
    passRule: 'Pair age >= 24h and 0 duplicate ticker contracts observed.',
    warnFailRule: 'Warn if pair age < 24h or duplicate ticker contracts exist.',
  },
  {
    num: '02',
    name: 'Contract Safety',
    sources: ['RugCheck (Solana)', 'GoPlus Security (EVM chains)'],
    checks:
      'Solana: checks Mint Authority, Freeze Authority, metadata mutability, and RugCheck risk items. EVM: checks honeypot flags, buy/sell taxes, owner renouncement, proxy upgradeability, and open-source verification.',
    passRule: 'Solana authorities revoked + 0 risks; EVM verified, non-honeypot, renounced.',
    warnFailRule:
      'Fail on active Mint/Freeze authority, honeypot, blacklist, or >15% tax; Warn on mutable metadata or active owner.',
  },
  {
    num: '03',
    name: 'Liquidity, Holders & LP OHLC',
    sources: ['DexScreener', 'RugCheck / GoPlus Holders', 'Birdeye v3 Liquidity OHLC (optional key)'],
    checks:
      'Measures pool USD liquidity, LP lock/burn percentage, top-10 holder concentration, and 24h Birdeye liquidity OHLC candle drawdowns.',
    passRule: 'Liquidity >= $20K, LP lock detected, and top-10 concentration <= 35%.',
    warnFailRule:
      'Fail if liquidity < $5K, top-10 concentration >= 65%, or liquidity OHLC dropped >= 50%.',
  },
  {
    num: '04',
    name: 'Market Activity',
    sources: ['DexScreener Volume & Transactions'],
    checks:
      'Inspects 24h buy/sell transaction counts across timeframes and compares 24h volume against available pool liquidity to detect artificial turnover.',
    passRule: 'Organic non-zero 24h transaction flow without wash-trading spikes.',
    warnFailRule: 'Fail on zero 24h transactions or thin-liquidity volume churn.',
  },
  {
    num: '05',
    name: 'Narrative & Social Links',
    sources: ['DexScreener Links + DNS/HTTP Resolver', 'CryptoPanic / Google News RSS', 'X API v2 (optional key)'],
    checks:
      'Verifies whether claimed official website/social links resolve cleanly over DNS/HTTPS and gathers factual recent news or X mentions when configured.',
    passRule: 'Official links declared and all resolve cleanly.',
    warnFailRule: 'Warn when no official links are declared or any claimed link fails to resolve.',
  },
];

const DATA_SOURCES = [
  { name: 'DexScreener API', role: 'Pair resolution, liquidity, volume, tx counts, links', keyRequired: 'Public (rate limited)' },
  { name: 'RugCheck API', role: 'Solana mint/freeze authority, LP locks, top holders', keyRequired: 'Public' },
  { name: 'GoPlus Security API', role: 'EVM contract verification, honeypot, taxes, owners', keyRequired: 'Public' },
  { name: 'Birdeye Public v3 API', role: 'Solana/EVM pair liquidity OHLC drawdowns & holders', keyRequired: 'Optional server BIRDEYE_API_KEY' },
  { name: 'CoinGecko API', role: 'Market cap rank and canonical listing verification', keyRequired: 'Public / optional COINGECKO_API_KEY' },
  { name: 'CryptoPanic / News RSS', role: 'Token-related news headlines', keyRequired: 'Optional server key / RSS fallback' },
  { name: 'X API v2', role: 'Official handle account age & live mentions', keyRequired: 'Optional server X_BEARER_TOKEN' },
];

const KNOWN_LIMITS = [
  'Point-in-time snapshot: a SAFE-LOOKING token can still suffer governance exploits, private-key compromises, or team dumps after the scan timestamp.',
  'Optional server API keys: when BIRDEYE_API_KEY or X_BEARER_TOKEN are unset on the server, those specific enrichment checks abstain rather than guessing.',
  'Browser-local vs. bundled static persistence: visitors see the bundled published-record.json snapshot, while Owner tools & Benchmark cases persist locally in browser localStorage.',
  'Unsupported chains & novel DEXs: tokens outside Solana and GoPlus-supported EVM chains return UNABLE TO VERIFY on Stage 02 rather than guessing safety.',
  'Heuristic thresholds: liquidity floors, concentration ratios, and tax bounds are empirical screening rules and require human judgment before any capital decision.',
];

export const MethodologyPage: React.FC = () => {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
      className="space-y-8"
    >
      {/* Header */}
      <div className="space-y-2">
        <div className="flex items-center gap-2 text-xs font-heading font-bold uppercase tracking-wider text-[#FF554A]">
          <CrownIcon className="w-4 h-4" glow />
          <span>Scoring Spec &amp; Deterministic Rules v{RULES_VERSION}</span>
        </div>
        <h1 className="font-heading font-bold text-[28px] sm:text-[34px] text-white leading-tight">
          Screening Methodology &amp; Rules
        </h1>
        <p className="text-sm sm:text-base text-[#B3B3B3] max-w-3xl leading-relaxed">
          Every verdict in Toxicology Archive is derived strictly from deterministic rules over fetched upstream telemetry across five diagnostic stages. No LLM output ever sets or alters a stage status, score, or verdict.
        </p>
      </div>

      {/* Tri-State Verdict Model + What UNVERIFIED Means */}
      <section aria-labelledby="verdict-states-heading" className="space-y-4">
        <div className="flex items-center gap-2">
          <Scale className="w-4 h-4 text-[#FF554A]" />
          <h2
            id="verdict-states-heading"
            className="font-heading font-bold text-sm uppercase tracking-wider text-[#B3B3B3]"
          >
            Tri-State Verdict Model &amp; Meaning of UNABLE TO VERIFY
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <ClayCard className="p-5 space-y-3">
            <VerdictBadge verdict="SAFE_LOOKING" score={88} rulesVersion={RULES_VERSION} compact />
            <p className="text-sm text-[#D4D4D4] leading-relaxed">
              Assigned only when at least 4 of 5 stages resolved (&le; {RULES_CONFIG.maxUnknownStages} unknown), neither Contract Safety nor Liquidity failed, and the fixed-weight score is {RULES_CONFIG.safeScoreThreshold}+. Never a guarantee against future exploits.
            </p>
          </ClayCard>

          <ClayCard className="p-5 space-y-3">
            <VerdictBadge verdict="TOXIC" score={25} rulesVersion={RULES_VERSION} compact />
            <p className="text-sm text-[#D4D4D4] leading-relaxed">
              Triggered when Contract Safety fails (e.g., active Solana Mint/Freeze authority or EVM honeypot), Liquidity fails (&lt;$5K depth, &ge;65% top-10, or &ge;50% LP drain), {RULES_CONFIG.criticalFailCountForToxic}+ stages fail, or score drops below {RULES_CONFIG.safeScoreThreshold}.
            </p>
          </ClayCard>

          <ClayCard className="p-5 space-y-3 border-amber-400/40">
            <VerdictBadge verdict="UNVERIFIED" rulesVersion={RULES_VERSION} compact />
            <p className="text-sm text-[#D4D4D4] leading-relaxed">
              <strong>Abstained verdict:</strong> triggered automatically whenever more than {RULES_CONFIG.maxUnknownStages} of 5 stages return unknown, or both Contract Safety and Liquidity are unknown. We never average scores over missing telemetry.
            </p>
          </ClayCard>
        </div>
      </section>

      {/* 5 Lab Stages Breakdown */}
      <section aria-labelledby="stages-method-heading" className="space-y-4">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-[#FF554A]" />
          <h2
            id="stages-method-heading"
            className="font-heading font-bold text-sm uppercase tracking-wider text-[#B3B3B3]"
          >
            What Each Diagnostic Lab Stage Checks
          </h2>
        </div>

        <div className="space-y-3">
          {STAGE_SPEC.map((st) => (
            <ClayCard key={st.num} className="p-5 space-y-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="font-heading font-bold text-lg text-white">
                  <span className="text-[#FF554A] font-mono-handle mr-2">{st.num}</span>
                  {st.name}
                </h3>
                <span className="text-xs font-mono-handle text-[#B3B3B3]">
                  Sources: {st.sources.join(' · ')}
                </span>
              </div>

              <p className="text-sm text-[#D4D4D4] leading-relaxed">{st.checks}</p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#2A2A2A] text-sm">
                <div className="p-3 rounded-xl bg-[#050505] border border-[#2A2A2A]">
                  <span className="block text-xs font-heading font-bold uppercase tracking-wider text-emerald-300 mb-1">
                    Pass Criteria
                  </span>
                  <p className="text-sm text-[#D4D4D4]">{st.passRule}</p>
                </div>
                <div className="p-3 rounded-xl bg-[#050505] border border-[#2A2A2A]">
                  <span className="block text-xs font-heading font-bold uppercase tracking-wider text-[#FF554A] mb-1">
                    Warn / Fail Triggers
                  </span>
                  <p className="text-sm text-[#D4D4D4]">{st.warnFailRule}</p>
                </div>
              </div>
            </ClayCard>
          ))}
        </div>
      </section>

      {/* Data Sources Table */}
      <section aria-labelledby="sources-method-heading" className="space-y-4">
        <div className="flex items-center gap-2">
          <Database className="w-4 h-4 text-[#FF554A]" />
          <h2
            id="sources-method-heading"
            className="font-heading font-bold text-sm uppercase tracking-wider text-[#B3B3B3]"
          >
            Upstream Data Sources &amp; Server Proxy Architecture
          </h2>
        </div>

        <ClayCard className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#2A2A2A] text-xs font-heading uppercase tracking-wider text-[#B3B3B3]">
                  <th className="py-3 px-4">Provider</th>
                  <th className="py-3 px-4">Telemetry Provided</th>
                  <th className="py-3 px-4">Access Mode</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#2A2A2A]">
                {DATA_SOURCES.map((src) => (
                  <tr key={src.name}>
                    <td className="py-3 px-4 font-heading font-bold text-white whitespace-nowrap">
                      {src.name}
                    </td>
                    <td className="py-3 px-4 text-[#D4D4D4]">{src.role}</td>
                    <td className="py-3 px-4 font-mono-handle text-xs text-[#FF554A]">
                      {src.keyRequired}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </ClayCard>
      </section>

      {/* Deterministic Rules Engine Config & Changelog */}
      <section aria-labelledby="rules-config-heading" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FileCode2 className="w-4 h-4 text-[#FF554A]" />
            <h2
              id="rules-config-heading"
              className="font-heading font-bold text-sm uppercase tracking-wider text-[#B3B3B3]"
            >
              Rules Engine Config &amp; Changelog (v{RULES_VERSION})
            </h2>
          </div>
          <span className="font-mono-handle text-xs text-[#FF554A]">
            Max unknown stages: {RULES_CONFIG.maxUnknownStages} / 5
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <ClayCard className="lg:col-span-5 p-5 space-y-3">
            <h3 className="font-heading font-bold text-base text-white">
              Fixed Stage Weights &amp; Multipliers
            </h3>
            <p className="text-xs text-[#B3B3B3] leading-relaxed">
              Scores sum across all 100 weight points. Unknown stages contribute 0 (never averaged over fewer stages).
            </p>
            <div className="space-y-2 text-xs font-mono-handle">
              {[
                { label: '01 Identity', weight: RULES_CONFIG.weights.identity },
                { label: '02 Contract Safety', weight: RULES_CONFIG.weights.safety },
                { label: '03 Liquidity & Holders', weight: RULES_CONFIG.weights.liquidity },
                { label: '04 Market Activity', weight: RULES_CONFIG.weights.market },
                { label: '05 Narrative & Social', weight: RULES_CONFIG.weights.narrative },
              ].map((w) => (
                <div
                  key={w.label}
                  className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#050505] border border-[#2A2A2A]"
                >
                  <span className="text-[#D4D4D4]">{w.label}</span>
                  <span className="text-white font-bold tabular-nums">{w.weight} pts</span>
                </div>
              ))}
            </div>
            <p className="font-mono-handle text-xs text-[#B3B3B3]">
              Pass: 100% · Warn: {Math.round(RULES_CONFIG.statusMultipliers.warn * 100)}% · Fail/Unknown: 0% · Safe threshold: &ge;{RULES_CONFIG.safeScoreThreshold}
            </p>
          </ClayCard>

          <ClayCard className="lg:col-span-7 p-5 space-y-3">
            <h3 className="font-heading font-bold text-base text-white">
              Rules Changelog
            </h3>
            <div className="divide-y divide-[#2A2A2A]">
              {RULES_CHANGELOG.map((entry) => (
                <div key={entry.version} className="py-3 first:pt-0 last:pb-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-mono-handle">
                    <span className="px-2 py-0.5 rounded-full bg-[#161616] border border-[#E10000]/60 text-[#FF554A] font-bold">
                      v{entry.version}
                    </span>
                    <span className="text-[#B3B3B3]">{entry.date}</span>
                    {entry.breaking && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-500/10 border border-amber-400/50 text-amber-300">
                        Comparability break
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-[#D4D4D4] leading-relaxed">{entry.summary}</p>
                </div>
              ))}
            </div>
          </ClayCard>
        </div>
      </section>

      {/* Known Limits */}
      <section aria-labelledby="limits-heading" className="space-y-4">
        <div className="flex items-center gap-2">
          <HelpCircle className="w-4 h-4 text-[#FF554A]" />
          <h2
            id="limits-heading"
            className="font-heading font-bold text-sm uppercase tracking-wider text-[#B3B3B3]"
          >
            Known Limits &amp; Failure Modes
          </h2>
        </div>

        <ClayCard className="p-5">
          <ul className="space-y-3 text-sm text-[#D4D4D4] leading-relaxed">
            {KNOWN_LIMITS.map((limit, idx) => (
              <li key={idx} className="flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-1" />
                <span>{limit}</span>
              </li>
            ))}
          </ul>
        </ClayCard>
      </section>

      {/* Not Financial Advice Disclaimer Card */}
      <ClayCard className="p-5 border-[#E10000]/60 space-y-2">
        <div className="flex items-center gap-2 text-xs font-heading font-bold uppercase tracking-wider text-[#FF554A]">
          <ShieldAlert className="w-4 h-4" />
          <span>Research &amp; Disclaimer Notice</span>
        </div>
        <p className="text-sm text-white leading-relaxed">
          Toxicology Archive is an independent technical research and due-diligence interface. Nothing displayed in the Diagnostic Lab, 3-Step Filter, Benchmark, Track Record, or generated Report Cards constitutes investment, legal, or financial advice. Always verify raw on-chain contracts independently.
        </p>
      </ClayCard>

      <VerdictFooter />
    </motion.div>
  );
};
