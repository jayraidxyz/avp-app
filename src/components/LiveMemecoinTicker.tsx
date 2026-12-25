import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, TrendingDown, TrendingUp } from 'lucide-react';
import { useReducedMotion } from 'motion/react';
import type { SolanaTickerItem, SolanaTickerResponse } from '../types/lab';

interface LiveMemecoinTickerProps {
  onSelectCoin: (address: string, symbol: string) => void;
}

const POLL_INTERVAL_MS = 25_000;

function formatCompactPrice(price: number | null): string {
  if (price === null || !Number.isFinite(price) || price <= 0) return '—';
  if (price >= 1000) return `$${price.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
  if (price >= 1) return `$${price.toFixed(2)}`;
  if (price >= 0.01) return `$${price.toFixed(4)}`;
  if (price >= 0.0001) return `$${price.toFixed(5)}`;
  return `$${price.toExponential(2)}`;
}

function formatCompactUsd(amount: number | null): string {
  if (amount === null || !Number.isFinite(amount) || amount <= 0) return '—';
  if (amount >= 1_000_000) return `$${(amount / 1_000_000).toFixed(1)}M`;
  if (amount >= 1_000) return `$${(amount / 1_000).toFixed(0)}K`;
  return `$${amount.toFixed(0)}`;
}

function formatFreshAge(pairCreatedAt: number | null): string | null {
  if (!pairCreatedAt) return null;
  const ageMs = Date.now() - pairCreatedAt;
  if (ageMs < 0 || ageMs > 48 * 3600_000) return null;
  const mins = Math.max(1, Math.floor(ageMs / 60_000));
  if (mins < 60) return `${mins}m`;
  return `${Math.floor(mins / 60)}h`;
}

export const LiveMemecoinTicker: React.FC<LiveMemecoinTickerProps> = ({ onSelectCoin }) => {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [items, setItems] = useState<SolanaTickerItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchFeed = useCallback(async (isInitial = false) => {
    if (isInitial) setLoading(true);
    try {
      const resp = await fetch('/api/lab/solana-ticker');
      const data = (await resp.json()) as SolanaTickerResponse;
      if (data.ok && Array.isArray(data.items) && data.items.length > 0) {
        setItems(data.items);
        setErrorMsg(null);
      } else if (isInitial || items.length === 0) {
        setErrorMsg(data.error || 'Could not check live Solana feed.');
      }
    } catch {
      if (isInitial || items.length === 0) {
        setErrorMsg('Could not check live Solana feed.');
      }
    } finally {
      setLoading(false);
    }
  }, [items.length]);

  useEffect(() => {
    let active = true;
    const runFetch = async (initial = false) => {
      if (!active) return;
      await fetchFeed(initial);
    };

    void runFetch(true);
    const interval = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      void runFetch(false);
    }, POLL_INTERVAL_MS);

    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [fetchFeed]);

  const renderItem = (item: SolanaTickerItem, keyPrefix: string) => {
    const chg = item.priceChange24h;
    const isUp = chg !== null && chg >= 0;
    const freshAge = formatFreshAge(item.pairCreatedAt);

    return (
      <button
        key={`${keyPrefix}-${item.address}`}
        type="button"
        onClick={() => onSelectCoin(item.address, item.symbol)}
        title={`Inspect $${item.symbol} (${item.address}) in Toxicology Scanner`}
        className="group inline-flex min-h-[44px] shrink-0 items-center gap-2.5 border-r border-white/10 px-3.5 text-left font-mono-handle text-xs tabular-nums transition-colors hover:bg-white/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#E62B2B]"
      >
        <span className="font-semibold text-white group-hover:text-[#FF7A7A] whitespace-nowrap">
          ${item.symbol}
        </span>

        {freshAge && (
          <span className="text-[11px] font-semibold text-[#E06C47] whitespace-nowrap">
            {freshAge}
          </span>
        )}

        <span className="text-[#E4E4E7] whitespace-nowrap">{formatCompactPrice(item.priceUsd)}</span>

        {chg !== null && (
          <span
            className={`inline-flex items-center gap-0.5 whitespace-nowrap ${
              isUp ? 'text-emerald-400' : 'text-[#FF6B6B]'
            }`}
          >
            {isUp ? (
              <TrendingUp className="h-3 w-3 shrink-0" aria-hidden="true" />
            ) : (
              <TrendingDown className="h-3 w-3 shrink-0" aria-hidden="true" />
            )}
            <span>
              {isUp ? '+' : ''}
              {chg.toFixed(1)}%
            </span>
          </span>
        )}

        <span className="text-[#A1A1AA] whitespace-nowrap">
          Vol {formatCompactUsd(item.volume24hUsd)}
        </span>
      </button>
    );
  };

  return (
    <div
      aria-label="Live Solana memecoin ticker stream"
      className="relative z-20 w-full border-b border-white/10 bg-[#07070A]/95 backdrop-blur-md"
    >
      <div className="mx-auto flex max-w-7xl items-center">
        {/* Left Stream Anchor */}
        <div className="flex min-h-[44px] shrink-0 items-center gap-2 border-r border-white/10 bg-[#0B0B0F] px-3 sm:px-4">
          <span
            aria-hidden="true"
            className={`h-2 w-2 rounded-full ${
              errorMsg ? 'bg-zinc-500' : 'bg-[#E62B2B] animate-pulse'
            }`}
          />
          <span className="font-mono-handle text-[11px] font-semibold uppercase tracking-[0.14em] text-[#E4E4E7] whitespace-nowrap">
            Solana Live
          </span>
        </div>

        {/* Continuous Slideshow Feed */}
        {loading && items.length === 0 ? (
          <div className="flex min-h-[44px] flex-1 items-center gap-6 overflow-hidden px-4 font-mono-handle text-xs text-zinc-500">
            <span className="animate-pulse">Streaming live Solana pairs…</span>
          </div>
        ) : errorMsg && items.length === 0 ? (
          <div className="flex min-h-[44px] flex-1 items-center justify-between gap-3 px-4 font-mono-handle text-xs text-zinc-400">
            <span className="truncate">{errorMsg}</span>
            <button
              type="button"
              onClick={() => void fetchFeed(true)}
              className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded border border-white/15 px-2.5 text-xs text-white hover:border-[#E62B2B]"
            >
              <RefreshCw className="h-3 w-3" aria-hidden="true" />
              <span>Retry</span>
            </button>
          </div>
        ) : prefersReducedMotion ? (
          <div className="flex flex-1 items-center overflow-x-auto">
            {items.map((item) => renderItem(item, 'static'))}
          </div>
        ) : (
          <div className="relative flex-1 overflow-hidden">
            <div className="crossover-marquee-track">
              <div className="flex shrink-0 items-center">
                {items.map((item) => renderItem(item, 'a'))}
              </div>
              <div className="flex shrink-0 items-center" aria-hidden="true">
                {items.map((item) => renderItem(item, 'b'))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
