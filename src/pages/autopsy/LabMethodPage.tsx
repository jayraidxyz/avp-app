import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  FlaskConical,
  GitBranch,
  ShieldCheck,
} from 'lucide-react';
import { RULES_CHANGELOG, RULES_CONFIG, RULES_VERSION } from '../../lib/rules';

interface LabMethodPageProps {
  onNavigate: (path: string) => void;
}

const LEGACY_STAGES = [
  {
    num: '01',
    name: 'Identity & Duplicate Matches',
    sources: 'DexScreener Pairs/Search · CoinGecko Coin Metadata',
    checks:
      'Resolves canonical token name, symbol, chain, DEX venue, pair age, FDV/market cap, and scans DexScreener for lookalike or duplicate tickers.',
    passRule: 'Pair age >= 24h and 0 duplicate ticker contracts observed.',
    warnFailRule: 'Warn if pair age < 24h or duplicate ticker contracts exist.',
  },
  {
    num: '02',
    name: 'Contract Safety',
    sources: 'RugCheck (Solana) · GoPlus Security (EVM chains)',
    checks:
      'Solana: checks Mint Authority, Freeze Authority, metadata mutability, and RugCheck risk items. EVM: checks honeypot flags, buy/sell taxes, owner renouncement, proxy upgradeability, and open-source verification.',
    passRule: 'Solana authorities revoked + 0 risks; EVM verified, non-honeypot, renounced.',
    warnFailRule:
      'Fail on active Mint/Freeze authority, honeypot, blacklist, or >15% tax; Warn on mutable metadata or active owner.',
  },
  {
    num: '03',
    name: 'Liquidity, Holders & LP OHLC',
    sources: 'DexScreener · RugCheck / GoPlus Holders · Birdeye v3 (optional)',
    checks:
      'Measures pool USD liquidity, LP lock/burn percentage, top-10 holder concentration, and 24h Birdeye liquidity OHLC candle drawdowns.',
    passRule: 'Liquidity >= $20K, LP lock detected, and top-10 concentration <= 35%.',
    warnFailRule:
      'Fail if liquidity < $5K, top-10 concentration >= 65%, or liquidity OHLC dropped >= 50%.',
  },
  {
    num: '04',
    name: 'Market Activity',
    sources: 'DexScreener Volume & Transactions',
    checks:
      'Inspects 24h buy/sell transaction counts across timeframes and compares 24h volume against available pool liquidity to detect artificial turnover.',
    passRule: 'Organic non-zero 24h transaction flow without wash-trading spikes.',
    warnFailRule: 'Fail on zero 24h transactions or thin-liquidity volume churn.',
  },
  {
    num: '05',
    name: 'Narrative & Social Links',
    sources: 'DexScreener Links + DNS/HTTP · News RSS · X API v2 (optional)',
    checks:
      'Verifies whether claimed official website/social links resolve cleanly over DNS/HTTPS and gathers factual recent news or X mentions when configured.',
    passRule: 'Official links declared and all resolve cleanly.',
    warnFailRule: 'Warn when no official links are declared or any claimed link fails to resolve.',
  },
];

const DATA_SOURCES = [
  {
    name: 'DexScreener API',
    role: 'Pair resolution, liquidity, volume, tx counts, links',
    keyRequired: 'Public (rate limited)',
  },
  {
    name: 'RugCheck API',
    role: 'Solana mint/freeze authority, LP locks, top holders',
    keyRequired: 'Public',
  },
  {
    name: 'GoPlus Security API',
    role: 'EVM contract verification, honeypot, taxes, owners',
    keyRequired: 'Public',
  },
  {
    name: 'Birdeye Public v3 API',
    role: 'Solana/EVM pair liquidity OHLC drawdowns & holders',
    keyRequired: 'Optional BIRDEYE_API_KEY',
  },
  {
    name: 'CoinGecko API',
    role: 'Market cap rank and canonical listing verification',
    keyRequired: 'Public / optional key',
  },
  {
    name: 'CryptoPanic / News RSS',
    role: 'Token-related news headlines',
    keyRequired: 'Optional key / RSS fallback',
  },
  {
    name: 'X API v2',
    role: 'Official handle account age & live mentions',
    keyRequired: 'Optional X_BEARER_TOKEN',
  },
];

const KNOWN_LIMITS = [
  'Point-in-time snapshot: a token with no major flags can still suffer governance exploits, private-key compromises, or team dumps after the check timestamp.',
  'Optional server API keys: when optional enrichment keys are unset on the server, those specific checks report unknown rather than guessing.',
  'Persistence: published track-record snapshots are read-only public files, while browser-local drafts and research notes stay in localStorage unless synced to your account.',
  'Unsupported chains & novel DEXs: tokens outside Solana and GoPlus-supported EVM chains return incomplete / unable to verify instead of guessing.',
  'Heuristic thresholds: liquidity floors, concentration ratios, and tax bounds are empirical screening rules and require independent verification.',
];

export const LabMethodPage: React.FC<LabMethodPageProps> = ({ onNavigate }) => {
  const [legacyOpen, setLegacyOpen] = useState(false);

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <button
        type="button"
        onClick={() => onNavigate('/')}
        className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-medium text-zinc-400 hover:text-white"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Back to Investigate</span>
      </button>

      <header className="space-y-2 border-b border-[#1E1E24] pb-6">
        <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[#FF554A]">
          Method &amp; limits
        </p>
        <h1 className="font-heading text-3xl font-bold tracking-tight text-white sm:text-4xl">
          How Avp100x Lab works
        </h1>
        <p className="text-sm leading-relaxed text-zinc-400">
          Every report separates deterministic code checks from narrative explanation so you can
          inspect raw evidence yourself.
        </p>
      </header>

      <section className="space-y-3">
        <h2 className="font-heading text-xl font-bold text-white">Three-stage pipeline</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          {[
            {
              title: '1. Hunter',
              desc: 'Validates the pasted input and collects raw data in parallel where independent (for tokens: Helius RPC calls and DexScreener v1 simultaneously).',
            },
            {
              title: '2. Skeptic',
              desc: 'Runs deterministic code checks, labels known pool/exchange accounts, separates Verified / Claimed / Unknown facts, and computes the risk level.',
            },
            {
              title: '3. Verdict',
              desc: 'Gemini explains the deterministic findings in plain English. Untrusted metadata is fenced as data only; it cannot alter risk levels or invent numbers.',
            },
          ].map((item) => (
            <div key={item.title} className="rounded-xl border border-[#22222A] bg-[#0D0D10] p-4">
              <h3 className="font-heading text-sm font-bold text-white">{item.title}</h3>
              <p className="mt-2 text-xs leading-relaxed text-zinc-400">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="font-heading text-xl font-bold text-white">
          Risk levels (no confidence scores)
        </h2>
        <div className="space-y-2.5 text-sm">
          {[
            {
              level: 'High',
              desc: 'Triggered by confirmed high-severity flags such as active mint authority, active freeze authority, Token-2022 permanent delegate, active transfer hook, transfer fee >= 5%, unlabeled top-10 concentration >= 60%, or indexed liquidity under $5,000.',
            },
            {
              level: 'Elevated',
              desc: 'Triggered by signals such as transfer fee under 5%, mutable fee/hook authority, pair age under 48 hours, liquidity under $50,000, or unlabeled top-10 concentration >= 30%.',
            },
            {
              level: 'No major flags found',
              desc: 'All required sources responded and triggered no high or elevated rules. This is never proof of safety or a recommendation to buy or sell.',
            },
            {
              level: 'Incomplete',
              desc: 'One or more required sources failed or could not be checked (shown explicitly as "Could not check"), with no high-severity flag already confirmed.',
            },
          ].map((row) => (
            <div key={row.level} className="rounded-xl border border-[#22222A] bg-[#0D0D10] p-4">
              <span className="font-mono text-xs font-bold uppercase tracking-wider text-white">
                {row.level}
              </span>
              <p className="mt-1 text-xs leading-relaxed text-zinc-400">{row.desc}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-[#E62B2B]/30 bg-[#0D0D10] p-5">
          <h3 className="flex items-center gap-2 font-heading text-sm font-bold text-white">
            <FlaskConical className="h-4 w-4 text-[#E62B2B]" aria-hidden="true" />
            <span>Toxicology scope &amp; limits</span>
          </h3>
          <p className="mt-2 text-xs leading-relaxed text-zinc-400">
            Holder concentration labels match DexScreener pair addresses and verified public
            program/exchange wallets. Any account outside that set is marked unlabeled with the
            caveat that it may include pools, bridges, or exchanges.
          </p>
        </div>

        <div className="rounded-xl border border-[#E06C47]/30 bg-[#0D0D10] p-5">
          <h3 className="flex items-center gap-2 font-heading text-sm font-bold text-white">
            <GitBranch className="h-4 w-4 text-[#E06C47]" aria-hidden="true" />
            <span>Agent Lab (Coming soon)</span>
          </h3>
          <p className="mt-2 text-xs leading-relaxed text-zinc-400">
            Public GitHub repo checks are planned next. They will read files via the GitHub API
            only — never executing repository code.
          </p>
        </div>
      </section>

      {/* Known limits */}
      <section className="rounded-xl border border-[#22222A] bg-[#0D0D10] p-5">
        <h2 className="font-heading text-base font-bold text-white">
          Known limits &amp; failure modes
        </h2>
        <ul className="mt-3 space-y-2.5 text-xs leading-relaxed text-zinc-400">
          {KNOWN_LIMITS.map((limit, idx) => (
            <li key={idx} className="flex items-start gap-2.5">
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0 text-amber-300"
                aria-hidden="true"
              />
              <span>{limit}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* Merged /methodology reference */}
      <section className="rounded-xl border border-[#22222A] bg-[#0D0D10]">
        <button
          type="button"
          aria-expanded={legacyOpen}
          onClick={() => setLegacyOpen((v) => !v)}
          className="flex min-h-[52px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-[#141419] sm:px-5"
        >
          <div className="min-w-0">
            <span className="block font-heading text-sm font-bold text-white">
              Legacy 5-stage rules &amp; data sources (v{RULES_VERSION})
            </span>
            <span className="block text-xs text-zinc-400">
              Scoring weights, upstream providers, and rules changelog merged from /methodology
            </span>
          </div>
          {legacyOpen ? (
            <ChevronUp className="h-4 w-4 shrink-0 text-zinc-400" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-4 w-4 shrink-0 text-zinc-400" aria-hidden="true" />
          )}
        </button>

        {legacyOpen && (
          <div className="space-y-6 border-t border-[#1E1E24] p-4 sm:p-5">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-lg border border-[#1E1E24] bg-[#08080A] p-3.5 text-xs">
                <span className="font-mono font-bold uppercase text-zinc-200">
                  No major flags (legacy threshold)
                </span>
                <p className="mt-1.5 text-zinc-400">
                  Assigned only when at least 4 of 5 stages resolved (&le;{' '}
                  {RULES_CONFIG.maxUnknownStages} unknown), neither Contract Safety nor Liquidity
                  failed, and fixed-weight score &ge; {RULES_CONFIG.safeScoreThreshold}.
                </p>
              </div>
              <div className="rounded-lg border border-[#E62B2B]/30 bg-[#08080A] p-3.5 text-xs">
                <span className="font-mono font-bold uppercase text-[#FF7A7A]">
                  High risk / Toxic
                </span>
                <p className="mt-1.5 text-zinc-400">
                  Triggered when Contract Safety fails, Liquidity fails,{' '}
                  {RULES_CONFIG.criticalFailCountForToxic}+ stages fail, or score drops below{' '}
                  {RULES_CONFIG.safeScoreThreshold}.
                </p>
              </div>
              <div className="rounded-lg border border-amber-500/30 bg-[#08080A] p-3.5 text-xs">
                <span className="font-mono font-bold uppercase text-amber-300">
                  Unable to verify
                </span>
                <p className="mt-1.5 text-zinc-400">
                  Abstained when more than {RULES_CONFIG.maxUnknownStages} of 5 stages are unknown,
                  or both Contract Safety and Liquidity are unknown.
                </p>
              </div>
            </div>

            <div className="space-y-2.5">
              <h3 className="font-heading text-sm font-bold text-white">5-stage rule breakdown</h3>
              {LEGACY_STAGES.map((st) => (
                <div
                  key={st.num}
                  className="rounded-lg border border-[#1E1E24] bg-[#08080A] p-3.5 text-xs"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="font-heading text-sm font-bold text-white">
                      <span className="mr-1.5 font-mono text-[#FF554A]">{st.num}</span>
                      {st.name}
                    </span>
                    <span className="font-mono text-[11px] text-zinc-500">{st.sources}</span>
                  </div>
                  <p className="mt-1.5 leading-relaxed text-zinc-400">{st.checks}</p>
                  <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
                    <div className="rounded border border-[#1E1E24] bg-[#0D0D10] p-2.5">
                      <span className="block font-mono text-[10px] uppercase text-zinc-300">
                        Pass criteria
                      </span>
                      <span className="mt-0.5 block text-zinc-400">{st.passRule}</span>
                    </div>
                    <div className="rounded border border-[#1E1E24] bg-[#0D0D10] p-2.5">
                      <span className="block font-mono text-[10px] uppercase text-[#FF7A7A]">
                        Warn / fail triggers
                      </span>
                      <span className="mt-0.5 block text-zinc-400">{st.warnFailRule}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="space-y-2.5">
              <h3 className="font-heading text-sm font-bold text-white">Upstream data sources</h3>
              {/* Mobile stacked cards */}
              <div className="space-y-2 sm:hidden">
                {DATA_SOURCES.map((src) => (
                  <div
                    key={src.name}
                    className="rounded-lg border border-[#1E1E24] bg-[#08080A] p-3 text-xs"
                  >
                    <p className="font-semibold text-white">{src.name}</p>
                    <p className="mt-1 text-zinc-400">{src.role}</p>
                    <p className="mt-1 font-mono text-[11px] text-[#FF7A7A]">{src.keyRequired}</p>
                  </div>
                ))}
              </div>
              {/* Desktop table */}
              <div className="hidden overflow-x-auto rounded-lg border border-[#1E1E24] bg-[#08080A] sm:block">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#1E1E24] font-mono text-[11px] uppercase text-zinc-500">
                      <th className="px-3 py-2.5 font-medium">Provider</th>
                      <th className="px-3 py-2.5 font-medium">Telemetry</th>
                      <th className="px-3 py-2.5 font-medium">Access</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#17171C]">
                    {DATA_SOURCES.map((src) => (
                      <tr key={src.name}>
                        <td className="whitespace-nowrap px-3 py-2.5 font-semibold text-white">
                          {src.name}
                        </td>
                        <td className="px-3 py-2.5 text-zinc-400">{src.role}</td>
                        <td className="px-3 py-2.5 font-mono text-[#FF7A7A]">{src.keyRequired}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2 rounded-lg border border-[#1E1E24] bg-[#08080A] p-3.5 text-xs">
                <h3 className="font-heading text-sm font-bold text-white">
                  Fixed stage weights (100 pts)
                </h3>
                {[
                  { label: '01 Identity', weight: RULES_CONFIG.weights.identity },
                  { label: '02 Contract Safety', weight: RULES_CONFIG.weights.safety },
                  { label: '03 Liquidity & Holders', weight: RULES_CONFIG.weights.liquidity },
                  { label: '04 Market Activity', weight: RULES_CONFIG.weights.market },
                  { label: '05 Narrative & Social', weight: RULES_CONFIG.weights.narrative },
                ].map((w) => (
                  <div
                    key={w.label}
                    className="flex items-center justify-between border-t border-[#17171C] pt-1.5 font-mono"
                  >
                    <span className="text-zinc-400">{w.label}</span>
                    <span className="font-semibold text-white">{w.weight} pts</span>
                  </div>
                ))}
                <p className="pt-1 font-mono text-[11px] text-zinc-500">
                  Pass 100% · Warn {Math.round(RULES_CONFIG.statusMultipliers.warn * 100)}% ·
                  Fail/Unknown 0%
                </p>
              </div>

              <div className="space-y-2 rounded-lg border border-[#1E1E24] bg-[#08080A] p-3.5 text-xs">
                <h3 className="font-heading text-sm font-bold text-white">Rules changelog</h3>
                <div className="space-y-2.5">
                  {RULES_CHANGELOG.map((entry) => (
                    <div key={entry.version} className="border-t border-[#17171C] pt-2 first:border-0 first:pt-0">
                      <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                        <span className="text-[#FF7A7A]">v{entry.version}</span>
                        <span className="text-zinc-500">{entry.date}</span>
                        {entry.breaking && (
                          <span className="text-amber-300">Comparability break</span>
                        )}
                      </div>
                      <p className="mt-1 text-zinc-400">{entry.summary}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </section>

      <section className="rounded-xl border border-[#22222A] bg-[#0D0D10] p-5 text-xs leading-relaxed text-zinc-400">
        <h2 className="flex items-center gap-2 font-heading text-sm font-bold text-white">
          <ShieldCheck className="h-4 w-4 text-zinc-300" aria-hidden="true" />
          <span>Immutability, caching &amp; storage</span>
        </h2>
        <ul className="mt-2.5 list-disc space-y-1.5 pl-4">
          <li>Reports are cached server-side for 10 minutes and rate-limited per IP.</li>
          <li>
            Published reports are never silently edited. Updates are appended as dated corrections
            or linked re-scans.
          </li>
          <li>
            Signed-in verified users can persist immutable reports to public-read Firestore
            collections (no updates or deletes permitted).
          </li>
          <li className="font-semibold text-zinc-200">Research, not financial advice.</li>
        </ul>
      </section>
    </div>
  );
};
