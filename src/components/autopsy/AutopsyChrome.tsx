import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Command,
  FlaskConical,
  GitBranch,
  HelpCircle,
  LogIn,
  LogOut,
  Search,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { AutopsyLane, RiskLevel } from '../../types/autopsy';

export type InputIntent = AutopsyLane | 'search';

export function detectClientLane(raw: string): AutopsyLane | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^(https?:\/\/)?(www\.)?github\.com\/[^/\s]+\/[^/\s]+/i.test(trimmed)) {
    return 'repo';
  }
  if (/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(trimmed)) {
    return 'token';
  }
  return null;
}

export function detectClientIntent(raw: string): InputIntent | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const lane = detectClientLane(trimmed);
  if (lane) return lane;
  if (trimmed.length >= 2) return 'search';
  return null;
}

export const RiskBadge: React.FC<{ level: RiskLevel; large?: boolean }> = ({ level, large }) => {
  const styles: Record<RiskLevel, string> = {
    High: 'border-[#E62B2B]/60 bg-[#E62B2B]/15 text-[#FF6B6B]',
    Elevated: 'border-amber-500/50 bg-amber-500/15 text-amber-300',
    'No major flags found': 'border-emerald-500/45 bg-emerald-500/12 text-emerald-300',
    Incomplete: 'border-zinc-500/50 bg-zinc-700/30 text-zinc-200',
  };
  const Icon =
    level === 'High'
      ? ShieldAlert
      : level === 'Elevated'
        ? AlertTriangle
        : level === 'No major flags found'
          ? ShieldCheck
          : HelpCircle;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border font-mono font-semibold uppercase tracking-wide ${
        large ? 'px-3.5 py-2 text-sm' : 'px-2.5 py-1 text-[11px]'
      } ${styles[level]}`}
    >
      <Icon className={large ? 'h-4 w-4 shrink-0' : 'h-3.5 w-3.5 shrink-0'} aria-hidden="true" />
      <span>{level}</span>
    </span>
  );
};

export const LaneBadge: React.FC<{ lane: AutopsyLane }> = ({ lane }) => {
  const isToken = lane === 'token';
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold uppercase tracking-wider ${
        isToken
          ? 'border-[#E62B2B]/45 bg-[#E62B2B]/12 text-[#FF6B6B]'
          : 'border-[#E06C47]/45 bg-[#E06C47]/12 text-[#F5A88C]'
      }`}
    >
      {isToken ? (
        <FlaskConical className="h-3 w-3" aria-hidden="true" />
      ) : (
        <GitBranch className="h-3 w-3" aria-hidden="true" />
      )}
      {isToken ? 'Toxicology' : 'Agent Lab'}
    </span>
  );
};

interface AutopsyInputFormProps {
  onRunStarted: (runId: string, cached: boolean, reportId: string | null) => void;
  onCoinSearch?: (query: string) => void;
  autoFocus?: boolean;
  compact?: boolean;
  inputId?: string;
}

export const AutopsyInputForm: React.FC<AutopsyInputFormProps> = ({
  onRunStarted,
  onCoinSearch,
  autoFocus = false,
  compact = false,
  inputId = 'autopsy-target-input',
}) => {
  const [value, setValue] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const detectedIntent = detectClientIntent(value);
  const detectedLane = detectedIntent === 'token' || detectedIntent === 'repo' ? detectedIntent : null;

  useEffect(() => {
    if (autoFocus && inputRef.current) {
      inputRef.current.focus();
    }
  }, [autoFocus]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = value.trim();
    if (!trimmed) {
      setError('Paste a Solana mint, a GitHub URL, or search a coin name / ticker.');
      return;
    }

    // Coin name / ticker search routes straight to /coins?q=...
    if (detectedIntent === 'search' && onCoinSearch) {
      setError(null);
      onCoinSearch(trimmed.replace(/^\$/, ''));
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const resp = await fetch('/api/autopsy/runs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ input: trimmed }),
      });
      const json = (await resp.json()) as {
        runId?: string;
        cached?: boolean;
        reportId?: string | null;
        error?: string;
      };
      if (!resp.ok || !json.runId) {
        setError(json.error || 'Could not start investigation. Check the address and try again.');
        setSubmitting(false);
        return;
      }
      setSubmitting(false);
      onRunStarted(json.runId, Boolean(json.cached), json.reportId ?? null);
    } catch {
      setError('Network error starting investigation. Please retry.');
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="w-full" noValidate>
      <div
        className={`relative flex flex-col gap-2 rounded-xl border bg-[#0E0E11] p-2 transition-colors sm:flex-row sm:items-center ${
          detectedLane === 'token'
            ? 'border-[#E62B2B]/65 focus-within:border-[#E62B2B]'
            : detectedLane === 'repo'
              ? 'border-[#E06C47]/65 focus-within:border-[#E06C47]'
              : detectedIntent === 'search'
                ? 'border-emerald-500/50 focus-within:border-emerald-400'
                : 'border-[#27272E] focus-within:border-zinc-400'
        }`}
      >
        <div className="flex min-w-0 flex-1 items-center gap-2.5 px-2">
          <Search className="h-4 w-4 shrink-0 text-zinc-400" aria-hidden="true" />
          <label htmlFor={inputId} className="sr-only">
            Solana mint address, GitHub repo URL, or coin name / ticker
          </label>
          <input
            ref={inputRef}
            id={inputId}
            type="text"
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              if (error) setError(null);
            }}
            placeholder="Paste Solana mint, GitHub URL, or search coin ticker (BONK, JUP, SOL)"
            autoComplete="off"
            spellCheck={false}
            className={`w-full min-w-0 bg-transparent font-mono text-white placeholder:font-sans placeholder:text-zinc-500 focus:outline-none ${
              compact ? 'py-2 text-sm' : 'py-2.5 text-sm sm:text-[15px]'
            }`}
          />
          {detectedLane ? (
            <span className="hidden shrink-0 sm:inline-flex">
              <LaneBadge lane={detectedLane} />
            </span>
          ) : detectedIntent === 'search' ? (
            <span className="hidden shrink-0 rounded-md border border-emerald-500/40 bg-emerald-500/12 px-2 py-0.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-emerald-300 sm:inline-flex">
              Coin Search
            </span>
          ) : null}
        </div>

        <button
          type="submit"
          disabled={submitting}
          className={`inline-flex shrink-0 items-center justify-center gap-2 rounded-lg px-5 font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
            compact ? 'py-2 text-sm' : 'py-2.5 text-sm'
          } ${
            detectedLane === 'repo'
              ? 'bg-[#E06C47] text-[#09090B] hover:bg-[#EA815F]'
              : detectedIntent === 'search'
                ? 'bg-emerald-500 text-[#06110B] hover:bg-emerald-400'
                : 'bg-[#E62B2B] text-white hover:bg-[#FF3D3D]'
          }`}
        >
          <span>
            {submitting
              ? 'Starting…'
              : detectedIntent === 'search'
                ? 'Search coin'
                : 'Investigate'}
          </span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 px-1 text-xs">
        <div className="flex items-center gap-2 text-zinc-400">
          {detectedLane ? (
            <>
              <span className="sm:hidden">
                <LaneBadge lane={detectedLane} />
              </span>
              <span>
                {detectedLane === 'token'
                  ? 'Detected Solana mint — routes to Toxicology.'
                  : 'Detected GitHub repo — Agent Lab lane opens in Phase 2.'}
              </span>
            </>
          ) : detectedIntent === 'search' ? (
            <span>Searches live DEX trading pairs, order flow, news & narrative brief.</span>
          ) : (
            <span>Paste a Solana mint, GitHub URL, or type any coin name / ticker.</span>
          )}
        </div>
        <span className="hidden items-center gap-1 font-mono text-[11px] text-zinc-500 md:inline-flex">
          <kbd className="rounded border border-zinc-700 bg-zinc-900 px-1.5 py-0.5 text-zinc-300">
            ⌘/Ctrl
          </kbd>
          <kbd className="rounded border border-zinc-700 bg-zinc-900 px-1.5 py-0.5 text-zinc-300">
            K
          </kbd>
        </span>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-3 rounded-lg border border-[#E62B2B]/45 bg-[#E62B2B]/10 px-3.5 py-2.5 text-sm text-[#FF9B9B]"
        >
          {error}
        </div>
      )}
    </form>
  );
};

interface AutopsyShellProps {
  currentPath: string;
  user: User | null;
  signingIn: boolean;
  onSignIn: () => void;
  onLogout: () => void;
  onNavigate: (path: string) => void;
  onRunStarted: (runId: string, cached: boolean, reportId: string | null) => void;
  children: React.ReactNode;
}

export const AutopsyShell: React.FC<AutopsyShellProps> = ({
  currentPath,
  user,
  signingIn,
  onSignIn,
  onLogout,
  onNavigate,
  onRunStarted,
  children,
}) => {
  const [paletteOpen, setPaletteOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setPaletteOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const isAdmin =
    Boolean(user?.email) &&
    user!.emailVerified &&
    user!.email!.toLowerCase() === 'sulaimanabduljalal@gmail.com';

  const navItems = [
    { label: 'Lab', path: '/' },
    { label: 'Coins', path: '/coins' },
    { label: 'Method', path: '/method' },
    ...(isAdmin ? [{ label: 'Admin', path: '/admin' }] : []),
    { label: 'Crossover', path: '/crossover' },
    { label: 'Avp100x', path: '/avp100x' },
    { label: 'Sandbox', path: '/lab' },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-[#060607] text-zinc-100">
      <header className="sticky top-0 z-40 border-b border-[#1E1E24] bg-[#060607]/92 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="flex items-center gap-2.5 text-left focus:outline-none"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E62B2B]/50 bg-[#E62B2B]/15 text-[#FF554A]">
              <FlaskConical className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="leading-tight">
              <span className="block font-heading text-sm font-bold tracking-tight text-white sm:text-base">
                Avp100x Lab
              </span>
              <span className="hidden font-mono text-[10px] uppercase tracking-widest text-zinc-400 sm:block">
                Paste it before you trust it
              </span>
            </span>
          </button>

          <nav className="flex items-center gap-1 sm:gap-2" aria-label="Primary navigation">
            {navItems.map((item) => {
              const active =
                item.path === '/'
                  ? currentPath === '/'
                  : currentPath === item.path || currentPath.startsWith(`${item.path}/`);
              return (
                <button
                  key={item.path}
                  type="button"
                  onClick={() => onNavigate(item.path)}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors sm:px-3 sm:text-sm ${
                    item.path === '/crossover' || item.path === '/avp100x' || item.path === '/lab'
                      ? 'hidden md:inline-flex'
                      : 'inline-flex'
                  } ${
                    active
                      ? 'bg-zinc-800 text-white'
                      : 'text-zinc-400 hover:bg-zinc-900 hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="hidden items-center gap-1.5 rounded-md border border-[#2A2A32] bg-[#101014] px-2.5 py-1.5 font-mono text-xs text-zinc-300 transition-colors hover:border-zinc-500 hover:text-white sm:inline-flex"
              aria-label="Open quick investigate shortcut"
            >
              <Command className="h-3.5 w-3.5" aria-hidden="true" />
              <span>K</span>
            </button>

            {user ? (
              <button
                type="button"
                onClick={onLogout}
                title={user.email || 'Sign out'}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#2A2A32] bg-[#101014] px-2.5 py-1.5 text-xs font-medium text-zinc-300 transition-colors hover:border-zinc-500 hover:text-white"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Sign out</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                disabled={signingIn}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#2A2A32] bg-[#101014] px-2.5 py-1.5 text-xs font-medium text-zinc-200 transition-colors hover:border-zinc-400 hover:text-white disabled:opacity-60"
              >
                <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{signingIn ? '…' : 'Sign in'}</span>
              </button>
            )}
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-12">{children}</main>

      <footer className="border-t border-[#1E1E24] bg-[#060607]">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-6 text-xs text-zinc-400 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="font-mono font-semibold text-zinc-200">
              Research, not financial advice.
            </span>
            <span className="text-zinc-500">
              Deterministic code checks · Gemini explains findings only.
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => onNavigate('/method')}
              className="hover:text-white"
            >
              Method & limits
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/crossover')}
              className="hover:text-white"
            >
              Crossover
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/avp100x')}
              className="hover:text-white"
            >
              Avp100x
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/lab')}
              className="hover:text-white"
            >
              Classic Lab
            </button>
          </div>
        </div>
      </footer>

      {paletteOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/75 px-4 pt-20 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Quick investigate"
          onClick={() => setPaletteOpen(false)}
        >
          <div
            className="w-full max-w-2xl rounded-2xl border border-[#2A2A32] bg-[#0C0C0F] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Command className="h-4 w-4 text-zinc-400" aria-hidden="true" />
                <h2 className="font-heading text-sm font-semibold text-white">
                  Quick Investigate
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setPaletteOpen(false)}
                aria-label="Close quick investigate"
                className="rounded-md p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <AutopsyInputForm
              autoFocus
              compact
              inputId="cmdk-autopsy-input"
              onCoinSearch={(q) => {
                setPaletteOpen(false);
                onNavigate(`/coins?q=${encodeURIComponent(q)}`);
              }}
              onRunStarted={(runId, cached, reportId) => {
                setPaletteOpen(false);
                onRunStarted(runId, cached, reportId);
              }}
            />
            <div className="mt-4 flex flex-wrap gap-2 border-t border-[#1E1E24] pt-3">
              {[
                { label: 'Coin Trade & Narrative Search', path: '/coins' },
                { label: 'Method & Limits', path: '/method' },
                { label: 'Crossover Home', path: '/crossover' },
                { label: 'Avp100x Workspace', path: '/avp100x' },
                { label: 'Classic Lab Sandbox', path: '/lab' },
              ].map((link) => (
                <button
                  key={link.path}
                  type="button"
                  onClick={() => {
                    setPaletteOpen(false);
                    onNavigate(link.path);
                  }}
                  className="rounded-md border border-[#27272E] bg-[#121216] px-2.5 py-1 text-xs text-zinc-300 hover:border-zinc-500 hover:text-white"
                >
                  {link.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
