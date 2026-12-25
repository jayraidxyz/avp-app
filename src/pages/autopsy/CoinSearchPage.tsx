import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  ExternalLink,
  FlaskConical,
  Globe,
  Newspaper,
  Search,
  Sparkles,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import type { CoinNewsItem, CoinSearchItem } from '../../../server/autopsy/coinRoutes';

interface CoinSearchPageProps {
  initialQuery: string;
  onNavigate: (path: string) => void;
  onRunStarted: (runId: string, cached: boolean, reportId: string | null) => void;
}

interface CoinIntelPayload {
  query: string;
  pair: CoinSearchItem | null;
  news: CoinNewsItem[];
  coingecko: {
    rank: number | null;
    categories: string[];
    description: string | null;
    homepage: string | null;
    xHandle: string | null;
  } | null;
  narrative: {
    summary: string;
    keyDrivers: string[];
    watchPoints: string[];
    provider: 'gemini' | 'deterministic';
  };
  sources: { source: string; ok: boolean; label: string; error?: string }[];
  fetchedAt: string;
}

const STARTER_QUERIES = ['SOL', 'JUP', 'BONK', 'WIF', 'RAY', 'RENDER'];

function formatPrice(val: string | null): string {
  if (!val) return '—';
  const n = Number(val);
  if (!Number.isFinite(n)) return '—';
  if (n >= 1000) return `$${n.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
  if (n >= 1) return `$${n.toFixed(4)}`;
  if (n >= 0.0001) return `$${n.toFixed(6)}`;
  return `$${n.toPrecision(3)}`;
}

function formatCompactUsd(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return '—';
  if (val >= 1_000_000_000) return `$${(val / 1_000_000_000).toFixed(2)}B`;
  if (val >= 1_000_000) return `$${(val / 1_000_000).toFixed(2)}M`;
  if (val >= 1_000) return `$${(val / 1_000).toFixed(1)}K`;
  return `$${Math.round(val).toLocaleString()}`;
}

function formatPct(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return '—';
  return `${val > 0 ? '+' : ''}${val.toFixed(2)}%`;
}

function formatAge(ageHours: number | null): string {
  if (ageHours === null) return '—';
  if (ageHours < 48) return `${ageHours}h`;
  const days = Math.floor(ageHours / 24);
  if (days >= 365) return `${(days / 365).toFixed(1)}y`;
  return `${days}d`;
}

export const CoinSearchPage: React.FC<CoinSearchPageProps> = ({
  initialQuery,
  onRunStarted,
}) => {
  const [queryInput, setQueryInput] = useState(initialQuery);
  const [activeQuery, setActiveQuery] = useState(initialQuery);
  const [chainFilter, setChainFilter] = useState<'all' | 'solana'>('all');
  const [sortBy, setSortBy] = useState<'liquidity' | 'volume' | 'change'>('volume');
  const [items, setItems] = useState<CoinSearchItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  const [selectedCoin, setSelectedCoin] = useState<CoinSearchItem | null>(null);
  const [intel, setIntel] = useState<CoinIntelPayload | null>(null);
  const [intelLoading, setIntelLoading] = useState(false);
  const [intelError, setIntelError] = useState<string | null>(null);
  const [startingAutopsyMint, setStartingAutopsyMint] = useState<string | null>(null);

  const runSearch = useCallback(async (q: string, chain: 'all' | 'solana') => {
    const clean = q.trim().replace(/^\$/, '');
    if (!clean) return;
    setLoading(true);
    setSearchError(null);
    setActiveQuery(clean);
    try {
      const url = `/api/autopsy/coins/search?q=${encodeURIComponent(clean)}&chain=${chain}`;
      const resp = await fetch(url);
      const json = (await resp.json()) as {
        items?: CoinSearchItem[];
        sourceStatus?: { ok: boolean; error?: string };
        error?: string;
      };
      if (!resp.ok || json.sourceStatus?.ok === false) {
        setItems([]);
        setSearchError(
          json.sourceStatus?.error || json.error || 'Could not check DexScreener search.',
        );
      } else {
        setItems(json.items || []);
      }
    } catch {
      setItems([]);
      setSearchError('Network error searching coins. Please retry.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialQuery.trim()) {
      setQueryInput(initialQuery);
      void runSearch(initialQuery, chainFilter);
    }
  }, [initialQuery, chainFilter, runSearch]);

  const sortedItems = useMemo(() => {
    const copy = [...items];
    copy.sort((a, b) => {
      if (sortBy === 'volume') return b.volume24hUsd - a.volume24hUsd;
      if (sortBy === 'change') return (b.priceChangeH24 ?? -9999) - (a.priceChangeH24 ?? -9999);
      return b.liquidityUsd - a.liquidityUsd;
    });
    return copy;
  }, [items, sortBy]);

  const loadIntel = async (coin: CoinSearchItem) => {
    setSelectedCoin(coin);
    setIntel(null);
    setIntelError(null);
    setIntelLoading(true);
    try {
      const params = new URLSearchParams({
        q: coin.symbol || coin.name,
        mint: coin.mint,
        chain: coin.chainId,
      });
      const resp = await fetch(`/api/autopsy/coins/intel?${params.toString()}`);
      const json = (await resp.json()) as CoinIntelPayload & { error?: string };
      if (!resp.ok) {
        setIntelError(json.error || 'Could not load narrative brief.');
      } else {
        setIntel(json);
      }
    } catch {
      setIntelError('Network error loading coin narrative.');
    } finally {
      setIntelLoading(false);
    }
  };

  const handleRunToxicology = async (mint: string) => {
    setStartingAutopsyMint(mint);
    try {
      const resp = await fetch('/api/autopsy/runs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ input: mint }),
      });
      const json = (await resp.json()) as {
        runId?: string;
        cached?: boolean;
        reportId?: string | null;
      };
      if (resp.ok && json.runId) {
        onRunStarted(json.runId, Boolean(json.cached), json.reportId ?? null);
      }
    } finally {
      setStartingAutopsyMint(null);
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = queryInput.trim().replace(/^\$/, '');
    if (!cleaned) return;
    if (typeof window !== 'undefined') {
      window.history.replaceState({}, '', `/coins?q=${encodeURIComponent(cleaned)}`);
    }
    void runSearch(cleaned, chainFilter);
  };

  return (
    <div className="space-y-8">
      {/* Header + Search Bar */}
      <header className="space-y-4 border-b border-[#1E1E24] pb-6">
        <div>
          <p className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-emerald-400">
            Trade & Narrative Desk
          </p>
          <h1 className="mt-2 font-heading text-3xl font-bold tracking-tight text-white sm:text-4xl">
            Search coins, market flow & narrative
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-zinc-400">
            Live DEX pairs, order flow, recent reporting headlines, and narrative briefs. Launch a
            full Toxicology autopsy on any Solana coin in one click.
          </p>
        </div>

        <form onSubmit={handleFormSubmit} className="flex flex-col gap-2 sm:flex-row">
          <div className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl border border-[#272730] bg-[#0D0D10] px-3.5 focus-within:border-emerald-400">
            <Search className="h-4 w-4 shrink-0 text-zinc-400" aria-hidden="true" />
            <label htmlFor="coin-search-input" className="sr-only">
              Search coin name, ticker, or address
            </label>
            <input
              id="coin-search-input"
              type="text"
              value={queryInput}
              onChange={(e) => setQueryInput(e.target.value)}
              placeholder="Search coin name, ticker, or contract (e.g. BONK, JUP, SOL, AI agent)"
              autoComplete="off"
              className="w-full bg-transparent py-3 font-mono text-sm text-white placeholder:font-sans placeholder:text-zinc-500 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-500 px-6 py-3 text-sm font-semibold text-[#06110B] transition-colors hover:bg-emerald-400 disabled:opacity-60"
          >
            <span>{loading ? 'Searching…' : 'Search'}</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </form>

        {/* Quick lookup chips + filters */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 font-mono text-[11px] text-zinc-500">Quick lookup:</span>
            {STARTER_QUERIES.map((ticker) => (
              <button
                key={ticker}
                type="button"
                onClick={() => {
                  setQueryInput(ticker);
                  if (typeof window !== 'undefined') {
                    window.history.replaceState({}, '', `/coins?q=${encodeURIComponent(ticker)}`);
                  }
                  void runSearch(ticker, chainFilter);
                }}
                className="rounded-md border border-[#272730] bg-[#101014] px-2.5 py-1 font-mono text-xs text-zinc-300 hover:border-zinc-400 hover:text-white"
              >
                {ticker}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-[#25252E] bg-[#0B0B0E] p-0.5 text-xs">
              {(['all', 'solana'] as const).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => {
                    setChainFilter(c);
                    if (activeQuery) void runSearch(activeQuery, c);
                  }}
                  className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                    chainFilter === c ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {c === 'all' ? 'All chains' : 'Solana only'}
                </button>
              ))}
            </div>

            <select
              aria-label="Sort results"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'liquidity' | 'volume' | 'change')}
              className="rounded-lg border border-[#25252E] bg-[#0B0B0E] px-2.5 py-1.5 text-xs text-zinc-200 focus:border-zinc-400 focus:outline-none"
            >
              <option value="liquidity">Sort: Liquidity</option>
              <option value="volume">Sort: 24h Volume</option>
              <option value="change">Sort: 24h Change</option>
            </select>
          </div>
        </div>
      </header>

      {/* Error State */}
      {searchError && (
        <div
          role="alert"
          className="rounded-xl border border-[#E62B2B]/45 bg-[#E62B2B]/10 p-4 text-sm text-[#FF9B9B]"
        >
          {searchError}
        </div>
      )}

      {/* Selected Coin Narrative & Trade Info Panel */}
      {selectedCoin && (
        <section className="overflow-hidden rounded-2xl border border-emerald-500/35 bg-[#0C0C10]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E1E26] bg-[#09090C] px-5 py-4">
            <div>
              <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] uppercase tracking-wider">
                <span className="text-emerald-400">Narrative & Trade Brief</span>
                <span className="rounded border border-zinc-700 bg-zinc-900 px-1.5 py-0.5 text-zinc-300">
                  {selectedCoin.chainId} · {selectedCoin.dexId}
                </span>
              </div>
              <h2 className="mt-1 font-heading text-xl font-bold text-white">
                {selectedCoin.name}{' '}
                <span className="font-mono text-sm font-normal text-zinc-400">
                  {selectedCoin.symbol}
                </span>
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {selectedCoin.isSolana && (
                <button
                  type="button"
                  disabled={startingAutopsyMint === selectedCoin.mint}
                  onClick={() => void handleRunToxicology(selectedCoin.mint)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#E62B2B] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#FF3D3D] disabled:opacity-60"
                >
                  <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {startingAutopsyMint === selectedCoin.mint
                      ? 'Launching…'
                      : 'Run Toxicology'}
                  </span>
                </button>
              )}
              <a
                href={selectedCoin.pairUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#2D2D38] bg-[#14141A] px-3 py-2 text-xs font-medium text-zinc-200 hover:border-zinc-400"
              >
                <span>Chart</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
              <button
                type="button"
                aria-label="Close narrative panel"
                onClick={() => {
                  setSelectedCoin(null);
                  setIntel(null);
                }}
                className="rounded-lg border border-[#2D2D38] p-2 text-zinc-400 hover:text-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="p-5 sm:p-6">
            {intelLoading ? (
              <div className="space-y-3">
                <div className="h-16 animate-pulse rounded-xl bg-[#14141A]" />
                <div className="grid gap-3 md:grid-cols-2">
                  <div className="h-28 animate-pulse rounded-xl bg-[#14141A]" />
                  <div className="h-28 animate-pulse rounded-xl bg-[#14141A]" />
                </div>
              </div>
            ) : intelError ? (
              <p className="text-sm text-[#FF9B9B]">{intelError}</p>
            ) : intel ? (
              <div className="space-y-6">
                {/* Summary */}
                <div className="rounded-xl border border-[#202029] bg-[#08080A] p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-300">
                      <Sparkles className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                      {intel.narrative.provider === 'gemini'
                        ? 'Narrative brief (grounded in fetched data)'
                        : 'Deterministic market brief'}
                    </span>
                    <div className="flex flex-wrap gap-2 font-mono text-[10px]">
                      {intel.sources.map((s) => (
                        <span
                          key={s.source}
                          className={s.ok ? 'text-emerald-400' : 'text-zinc-500'}
                        >
                          {s.source}: {s.label}
                        </span>
                      ))}
                    </div>
                  </div>
                  <p className="mt-2.5 text-sm leading-relaxed text-zinc-200">
                    {intel.narrative.summary}
                  </p>
                </div>

                {/* Drivers + Watch Points */}
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="rounded-xl border border-[#22222B] bg-[#0B0B0F] p-4">
                    <h3 className="flex items-center gap-1.5 font-heading text-sm font-bold text-white">
                      <Activity className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                      Observed market & narrative drivers
                    </h3>
                    <ul className="mt-2.5 space-y-2 text-xs leading-relaxed text-zinc-300">
                      {intel.narrative.keyDrivers.map((d, i) => (
                        <li key={i} className="flex gap-2">
                          <span className="font-mono text-emerald-400">·</span>
                          <span>{d}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="rounded-xl border border-[#22222B] bg-[#0B0B0F] p-4">
                    <h3 className="flex items-center gap-1.5 font-heading text-sm font-bold text-white">
                      <AlertTriangle className="h-4 w-4 text-amber-400" aria-hidden="true" />
                      Watch points before acting
                    </h3>
                    <ul className="mt-2.5 space-y-2 text-xs leading-relaxed text-zinc-300">
                      {intel.narrative.watchPoints.map((w, i) => (
                        <li key={i} className="flex gap-2">
                          <span className="font-mono text-amber-400">·</span>
                          <span>{w}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                {/* CoinGecko Profile + Claimed Links */}
                {(intel.coingecko || selectedCoin.websites.length > 0 || selectedCoin.socials.length > 0) && (
                  <div className="rounded-xl border border-[#22222B] bg-[#0B0B0F] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="flex items-center gap-1.5 font-heading text-sm font-bold text-white">
                        <Globe className="h-4 w-4 text-zinc-400" aria-hidden="true" />
                        Project info & claimed links
                      </h3>
                      {intel.coingecko?.rank && (
                        <span className="font-mono text-xs text-zinc-400">
                          CoinGecko rank #{intel.coingecko.rank}
                        </span>
                      )}
                    </div>
                    {intel.coingecko?.categories && intel.coingecko.categories.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {intel.coingecko.categories.map((cat) => (
                          <span
                            key={cat}
                            className="rounded border border-[#292933] bg-[#14141A] px-2 py-0.5 font-mono text-[11px] text-zinc-300"
                          >
                            {cat}
                          </span>
                        ))}
                      </div>
                    )}
                    {intel.coingecko?.description && (
                      <p className="mt-2.5 text-xs leading-relaxed text-zinc-400">
                        {intel.coingecko.description}
                      </p>
                    )}
                    <div className="mt-3 flex flex-wrap gap-2">
                      {selectedCoin.websites.map((w) => (
                        <a
                          key={w.url}
                          href={w.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 font-mono text-[11px] text-amber-200 hover:border-amber-400"
                        >
                          Claimed: {w.label}
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                      ))}
                      {selectedCoin.socials.map((s) => (
                        <a
                          key={s.url}
                          href={s.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded border border-[#2A2A34] bg-[#14141A] px-2.5 py-1 font-mono text-[11px] text-zinc-300 hover:border-zinc-400"
                        >
                          Claimed: {s.type}
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                      ))}
                    </div>
                  </div>
                )}

                {/* Recent News Coverage */}
                <div className="rounded-xl border border-[#22222B] bg-[#0B0B0F] p-4">
                  <h3 className="flex items-center gap-1.5 font-heading text-sm font-bold text-white">
                    <Newspaper className="h-4 w-4 text-zinc-400" aria-hidden="true" />
                    Recent reporting & narrative coverage
                  </h3>
                  {intel.news.length === 0 ? (
                    <p className="mt-2 text-xs text-zinc-500">
                      No recent reporting headlines matched for this coin.
                    </p>
                  ) : (
                    <ul className="mt-3 divide-y divide-[#1C1C24]">
                      {intel.news.map((item, idx) => (
                        <li key={idx} className="py-2.5 first:pt-0 last:pb-0">
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="group flex items-start justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-medium text-zinc-200 group-hover:text-white">
                                {item.title}
                              </p>
                              <p className="mt-0.5 font-mono text-[11px] text-zinc-500">
                                {item.source} · {item.publishedAt}
                              </p>
                            </div>
                            <ExternalLink
                              className="mt-0.5 h-3.5 w-3.5 shrink-0 text-zinc-500 group-hover:text-white"
                              aria-hidden="true"
                            />
                          </a>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            ) : null}
          </div>
        </section>
      )}

      {/* Results List */}
      <section className="space-y-3">
        {loading ? (
          <div className="grid gap-3 md:grid-cols-2">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-40 animate-pulse rounded-xl border border-[#1E1E24] bg-[#0D0D10]"
              />
            ))}
          </div>
        ) : !activeQuery ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#2A2A33] bg-[#0B0B0E] px-6 py-14 text-center">
            <Search className="h-6 w-6 text-zinc-500" aria-hidden="true" />
            <p className="mt-3 font-heading text-base font-semibold text-zinc-200">
              Search any coin for trade data & narrative
            </p>
            <p className="mt-1 max-w-md text-sm text-zinc-400">
              Type a ticker, project name, or contract address above — or pick a quick lookup chip
              to pull live DEX pools, 24h buy/sell flow, and recent reporting.
            </p>
          </div>
        ) : sortedItems.length === 0 ? (
          <div className="rounded-xl border border-[#24242E] bg-[#0D0D10] p-8 text-center">
            <p className="font-heading text-base font-semibold text-white">
              No trading pairs matched &ldquo;{activeQuery}&rdquo;
            </p>
            <p className="mt-1 text-xs text-zinc-400">
              Try a different symbol, switch off Solana only, or paste the exact contract address.
            </p>
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {sortedItems.map((coin) => {
              const totalTxns = coin.buys24h + coin.sells24h;
              const buyPct = totalTxns > 0 ? Math.round((coin.buys24h / totalTxns) * 100) : 50;
              const posChange = (coin.priceChangeH24 ?? 0) >= 0;

              return (
                <article
                  key={`${coin.chainId}:${coin.pairAddress}`}
                  className="flex flex-col justify-between rounded-xl border border-[#22222B] bg-[#0D0D10] p-5 transition-colors hover:border-zinc-500"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider">
                          <span
                            className={`rounded border px-1.5 py-0.5 ${
                              coin.isSolana
                                ? 'border-[#E62B2B]/40 bg-[#E62B2B]/12 text-[#FF7A7A]'
                                : 'border-zinc-700 bg-zinc-900 text-zinc-300'
                            }`}
                          >
                            {coin.chainId}
                          </span>
                          <span className="text-zinc-500">{coin.dexId}</span>
                          {coin.ageHours !== null && (
                            <span className="text-zinc-500">· {formatAge(coin.ageHours)}</span>
                          )}
                          {coin.liquidityUsd > 100_000 && coin.volume24hUsd < 500 && (
                            <span className="rounded border border-amber-500/45 bg-amber-500/12 px-1.5 py-0.5 text-amber-300">
                              Low vol / liq
                            </span>
                          )}
                        </div>
                        <h3 className="mt-2 truncate font-heading text-lg font-bold text-white">
                          {coin.name}{' '}
                          <span className="font-mono text-xs font-normal text-zinc-400">
                            {coin.symbol}
                          </span>
                        </h3>
                      </div>

                      <div className="shrink-0 text-right font-mono">
                        <span className="block text-base font-bold text-white">
                          {formatPrice(coin.priceUsd)}
                        </span>
                        <span
                          className={`inline-flex items-center gap-0.5 text-xs font-semibold ${
                            coin.priceChangeH24 === null
                              ? 'text-zinc-500'
                              : posChange
                                ? 'text-emerald-400'
                                : 'text-[#FF6B6B]'
                          }`}
                        >
                          {coin.priceChangeH24 !== null &&
                            (posChange ? (
                              <TrendingUp className="h-3 w-3" aria-hidden="true" />
                            ) : (
                              <TrendingDown className="h-3 w-3" aria-hidden="true" />
                            ))}
                          {formatPct(coin.priceChangeH24)}
                        </span>
                      </div>
                    </div>

                    <div className="mt-4 grid grid-cols-3 gap-2 rounded-lg border border-[#1B1B23] bg-[#08080A] p-2.5 font-mono text-[11px]">
                      <div>
                        <span className="block text-[10px] uppercase text-zinc-500">Liquidity</span>
                        <span className="text-zinc-100">{formatCompactUsd(coin.liquidityUsd)}</span>
                      </div>
                      <div>
                        <span className="block text-[10px] uppercase text-zinc-500">24h Vol</span>
                        <span className="text-zinc-100">{formatCompactUsd(coin.volume24hUsd)}</span>
                      </div>
                      <div>
                        <span className="block text-[10px] uppercase text-zinc-500">FDV</span>
                        <span className="text-zinc-100">{formatCompactUsd(coin.fdv)}</span>
                      </div>
                    </div>

                    {totalTxns > 0 && (
                      <div className="mt-3 space-y-1 font-mono text-[10px]">
                        <div className="flex justify-between text-zinc-400">
                          <span className="text-emerald-400">
                            {coin.buys24h.toLocaleString()} buys ({buyPct}%)
                          </span>
                          <span className="text-[#FF6B6B]">
                            {coin.sells24h.toLocaleString()} sells ({100 - buyPct}%)
                          </span>
                        </div>
                        <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                          <div
                            className="bg-emerald-500"
                            style={{ width: `${buyPct}%` }}
                          />
                          <div
                            className="bg-[#E62B2B]"
                            style={{ width: `${100 - buyPct}%` }}
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="mt-4 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void loadIntel(coin)}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-300 hover:border-emerald-400 hover:bg-emerald-500/15"
                    >
                      <Newspaper className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Narrative & info</span>
                    </button>

                    {coin.isSolana ? (
                      <button
                        type="button"
                        disabled={startingAutopsyMint === coin.mint}
                        onClick={() => void handleRunToxicology(coin.mint)}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#E62B2B] px-3 py-2 text-xs font-semibold text-white hover:bg-[#FF3D3D] disabled:opacity-60"
                      >
                        <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {startingAutopsyMint === coin.mint ? 'Launching…' : 'Toxicology'}
                        </span>
                      </button>
                    ) : (
                      <a
                        href={coin.pairUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#2D2D38] bg-[#14141A] px-3 py-2 text-xs font-medium text-zinc-200 hover:border-zinc-400"
                      >
                        <span>DexScreener</span>
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
