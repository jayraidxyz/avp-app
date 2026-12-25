import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArrowRight,
  BookOpen,
  Briefcase,
  Check,
  Command,
  Copy,
  FlaskConical,
  GitBranch,
  HelpCircle,
  LogIn,
  LogOut,
  Search,
  Shield,
  ShieldAlert,
  Sparkles,
  User as UserIcon,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { AutopsyLane, RiskLevel } from '../../types/autopsy';

export type InputIntent = AutopsyLane | 'search' | 'invalid';

export const ADMIN_EMAIL = 'sulaimanabduljalal@gmail.com';

export function shortenAddress(raw: string, head = 4, tail = 4): string {
  const s = String(raw || '').trim();
  if (s.length <= head + tail + 3) return s;
  return `${s.slice(0, head)}…${s.slice(-tail)}`;
}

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
  // Non-GitHub URLs are not supported
  if (/^https?:\/\//i.test(trimmed) || /^www\./i.test(trimmed)) {
    return 'invalid';
  }
  // Coin names/tickers: 2–40 chars containing letters/numbers (strip leading $)
  const clean = trimmed.replace(/^\$/, '');
  if (clean.length >= 2 && clean.length <= 40 && /^[a-zA-Z0-9][a-zA-Z0-9 ._-]*$/.test(clean)) {
    return 'search';
  }
  return 'invalid';
}

export const CopyAddressButton: React.FC<{
  value: string;
  short?: boolean;
  className?: string;
}> = ({ value, short = true, className = '' }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <button
      type="button"
      onClick={(e) => void handleCopy(e)}
      aria-label={copied ? 'Address copied' : `Copy address ${value}`}
      title={value}
      className={`inline-flex min-h-[36px] max-w-full items-center gap-1.5 rounded-md border border-[#27272E] bg-[#121216] px-2.5 py-1 font-mono text-xs text-zinc-300 transition-colors hover:border-zinc-500 hover:text-white ${className}`}
    >
      <span className="truncate">{short ? shortenAddress(value, 5, 4) : value}</span>
      {copied ? (
        <Check className="h-3.5 w-3.5 shrink-0 text-zinc-100" aria-hidden="true" />
      ) : (
        <Copy className="h-3.5 w-3.5 shrink-0 text-zinc-400" aria-hidden="true" />
      )}
    </button>
  );
};

export const RiskBadge: React.FC<{ level: RiskLevel; large?: boolean }> = ({ level, large }) => {
  // Neutral styling for "No major flags found" — never styled as proof of safety
  const styles: Record<RiskLevel, string> = {
    High: 'border-[#E62B2B]/60 bg-[#E62B2B]/15 text-[#FF7A7A]',
    Elevated: 'border-amber-500/50 bg-amber-500/15 text-amber-300',
    'No major flags found': 'border-zinc-500/50 bg-zinc-800/60 text-zinc-200',
    Incomplete: 'border-zinc-600/60 bg-zinc-800/40 text-zinc-300',
  };
  const Icon =
    level === 'High'
      ? ShieldAlert
      : level === 'Elevated'
        ? AlertTriangle
        : level === 'No major flags found'
          ? Shield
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
          ? 'border-[#E62B2B]/45 bg-[#E62B2B]/12 text-[#FF7A7A]'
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
  const detectedLane =
    detectedIntent === 'token' || detectedIntent === 'repo' ? detectedIntent : null;
  const isRepoComingSoon = detectedIntent === 'repo';

  useEffect(() => {
    if (autoFocus && inputRef.current) {
      inputRef.current.focus();
    }
  }, [autoFocus]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = value.trim();
    if (!trimmed) {
      setError('Accepted: a Solana mint address, or a coin name/ticker (e.g. JUP, BONK).');
      return;
    }

    if (detectedIntent === 'repo') {
      setError('GitHub repo checks are coming soon. Paste a Solana mint address or coin ticker.');
      return;
    }

    if (detectedIntent === 'invalid') {
      setError(
        'Not recognized. Accepted inputs: a Solana mint address (32–44 base58 chars) or a coin name/ticker (2+ letters, e.g. SOL, JUP). GitHub links are coming soon.',
      );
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
        setError(
          json.error ||
            'Could not start check. Accepted: a valid Solana mint address or coin ticker.',
        );
        setSubmitting(false);
        return;
      }
      setSubmitting(false);
      onRunStarted(json.runId, Boolean(json.cached), json.reportId ?? null);
    } catch {
      setError('Network error starting check. Please retry.');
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
              : 'border-[#27272E] focus-within:border-zinc-400'
        }`}
      >
        <div className="flex min-w-0 flex-1 items-center gap-2.5 px-2">
          <Search className="h-4 w-4 shrink-0 text-zinc-400" aria-hidden="true" />
          <label htmlFor={inputId} className="sr-only">
            Solana mint address, coin name or ticker, or GitHub URL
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
            placeholder="Mint address or coin ticker (e.g. JUP)"
            autoComplete="off"
            spellCheck={false}
            className="min-h-[44px] w-full min-w-0 bg-transparent font-mono text-base text-white placeholder:font-sans placeholder:text-zinc-500 focus:outline-none"
          />
          {detectedLane === 'token' ? (
            <span className="hidden shrink-0 sm:inline-flex">
              <LaneBadge lane="token" />
            </span>
          ) : isRepoComingSoon ? (
            <span className="hidden shrink-0 rounded-md border border-[#E06C47]/50 bg-[#E06C47]/15 px-2 py-0.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#F5A88C] sm:inline-flex">
              Coming soon
            </span>
          ) : detectedIntent === 'search' ? (
            <span className="hidden shrink-0 rounded-md border border-zinc-600 bg-zinc-800/70 px-2 py-0.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-200 sm:inline-flex">
              Coin lookup
            </span>
          ) : null}
        </div>

        <button
          type="submit"
          disabled={submitting || isRepoComingSoon}
          className={`inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-lg px-5 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
            isRepoComingSoon
              ? 'bg-[#261A16] text-[#F5A88C] border border-[#E06C47]/40'
              : 'bg-[#E62B2B] text-white hover:bg-[#FF3D3D]'
          } ${compact ? 'sm:px-4' : ''}`}
        >
          <span>
            {submitting
              ? 'Checking…'
              : isRepoComingSoon
                ? 'Coming soon'
                : detectedIntent === 'search'
                  ? 'Find coin'
                  : 'Investigate'}
          </span>
          {!isRepoComingSoon && <ArrowRight className="h-4 w-4" aria-hidden="true" />}
        </button>
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 px-1 text-xs">
        <div className="flex flex-wrap items-center gap-2 text-zinc-400">
          {isRepoComingSoon ? (
            <span className="text-[#F5A88C]">
              GitHub repo checks are coming soon. Paste a Solana mint address or coin ticker.
            </span>
          ) : detectedLane === 'token' ? (
            <span>Solana mint detected — starts Toxicology check.</span>
          ) : detectedIntent === 'search' ? (
            <span>Shows matching coins on /coins — you pick the exact contract.</span>
          ) : detectedIntent === 'invalid' ? (
            <span className="text-amber-300">
              Accepted: Solana mint address or coin name/ticker.
            </span>
          ) : (
            <span>Paste a Solana mint address or type a coin name/ticker.</span>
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

const PRIMARY_NAV = [
  { label: 'Investigate', path: '/', accent: 'red' as const, Icon: Search },
  { label: 'Archive', path: '/archive', accent: 'red' as const, Icon: Archive },
  { label: 'Workspace', path: '/avp100x', accent: 'orange' as const, Icon: Briefcase },
  { label: 'Method', path: '/method', accent: 'neutral' as const, Icon: BookOpen },
];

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
  const [accountOpen, setAccountOpen] = useState(false);
  const accountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        const homeInput = document.getElementById('hero-autopsy-input') as HTMLInputElement | null;
        if (currentPath === '/' && homeInput) {
          homeInput.focus();
          homeInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
        } else {
          setPaletteOpen((prev) => !prev);
        }
      } else if (e.key === 'Escape') {
        setPaletteOpen(false);
        setAccountOpen(false);
      }
    };
    const onClickOutside = (e: MouseEvent) => {
      if (accountRef.current && !accountRef.current.contains(e.target as Node)) {
        setAccountOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onClickOutside);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onClickOutside);
    };
  }, [currentPath]);

  const isAdmin =
    Boolean(user?.email) &&
    user!.emailVerified &&
    user!.email!.toLowerCase() === ADMIN_EMAIL;

  const isActive = (path: string) => {
    if (path === '/') {
      return (
        currentPath === '/' ||
        currentPath.startsWith('/run/') ||
        currentPath.startsWith('/report/') ||
        currentPath === '/coins'
      );
    }
    return currentPath === path || currentPath.startsWith(`${path}/`);
  };

  return (
    <div className="flex min-h-screen flex-col overflow-x-hidden bg-[#060607] text-zinc-100">
      {/* Slim Header (one-line logo + desktop 4 items + account menu) */}
      <header className="sticky top-0 z-40 border-b border-[#1E1E24] bg-[#060607]/95 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-2 px-4 sm:h-16 sm:px-6">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="flex min-h-[44px] min-w-0 shrink items-center gap-2 text-left whitespace-nowrap focus:outline-none"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#E62B2B]/50 bg-[#E62B2B]/15 text-[#FF554A]">
              <FlaskConical className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="truncate font-heading text-base font-bold tracking-tight text-white">
              Avp100x Lab
            </span>
          </button>

          {/* Desktop Primary Nav (same 4 items as mobile bottom tab bar) */}
          <nav className="hidden items-center gap-1 md:flex" aria-label="Primary navigation">
            {PRIMARY_NAV.map((item) => {
              const active = isActive(item.path);
              const activeClass =
                item.accent === 'orange'
                  ? 'bg-[#E06C47]/15 text-[#F5A88C]'
                  : item.accent === 'red'
                    ? 'bg-[#E62B2B]/15 text-[#FF7A7A]'
                    : 'bg-zinc-800 text-white';
              return (
                <button
                  key={item.path}
                  type="button"
                  onClick={() => onNavigate(item.path)}
                  aria-current={active ? 'page' : undefined}
                  className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-3.5 text-sm font-medium transition-colors ${
                    active ? activeClass : 'text-zinc-400 hover:bg-zinc-900 hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Right Controls: Cmd+K (desktop) + Account Menu */}
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const homeInput = document.getElementById(
                  'hero-autopsy-input',
                ) as HTMLInputElement | null;
                if (currentPath === '/' && homeInput) {
                  homeInput.focus();
                  homeInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
                } else {
                  setPaletteOpen(true);
                }
              }}
              className="hidden min-h-[44px] items-center gap-1.5 rounded-lg border border-[#2A2A32] bg-[#101014] px-3 font-mono text-xs text-zinc-300 transition-colors hover:border-zinc-500 hover:text-white md:inline-flex"
              aria-label="Focus search shortcut"
            >
              <Command className="h-3.5 w-3.5" aria-hidden="true" />
              <span>K</span>
            </button>

            <div className="relative" ref={accountRef}>
              <button
                type="button"
                onClick={() => setAccountOpen((prev) => !prev)}
                aria-expanded={accountOpen}
                aria-haspopup="menu"
                aria-label="Account menu"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-2 rounded-lg border border-[#2A2A32] bg-[#101014] px-2.5 text-xs font-medium text-zinc-200 transition-colors hover:border-zinc-500 hover:text-white sm:px-3"
              >
                <UserIcon className="h-4 w-4 shrink-0 text-zinc-300" aria-hidden="true" />
                <span className="hidden max-w-[110px] truncate sm:inline">
                  {user ? user.displayName?.split(' ')[0] || 'Account' : 'Account'}
                </span>
              </button>

              {accountOpen && (
                <div
                  role="menu"
                  aria-label="Account options"
                  className="absolute right-0 mt-2 w-56 rounded-xl border border-[#27272E] bg-[#0E0E12] p-1.5 shadow-2xl"
                >
                  {user && (
                    <div className="border-b border-[#1E1E24] px-3 py-2">
                      <p className="truncate text-xs font-medium text-white">
                        {user.displayName || 'Signed in'}
                      </p>
                      <p className="truncate font-mono text-[11px] text-zinc-400">{user.email}</p>
                    </div>
                  )}

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setAccountOpen(false);
                      onNavigate('/avp100x?tab=releases');
                    }}
                    className="flex min-h-[44px] w-full items-center gap-2.5 rounded-lg px-3 text-left text-sm text-zinc-200 transition-colors hover:bg-zinc-800 hover:text-white"
                  >
                    <Sparkles className="h-4 w-4 text-[#E06C47]" aria-hidden="true" />
                    <span>Releases</span>
                  </button>

                  {isAdmin && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setAccountOpen(false);
                        onNavigate('/admin');
                      }}
                      className="flex min-h-[44px] w-full items-center gap-2.5 rounded-lg px-3 text-left text-sm text-zinc-200 transition-colors hover:bg-zinc-800 hover:text-white"
                    >
                      <ShieldAlert className="h-4 w-4 text-[#E62B2B]" aria-hidden="true" />
                      <span>Admin</span>
                    </button>
                  )}

                  {user ? (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setAccountOpen(false);
                        onLogout();
                      }}
                      className="flex min-h-[44px] w-full items-center gap-2.5 rounded-lg px-3 text-left text-sm text-zinc-300 transition-colors hover:bg-zinc-800 hover:text-white"
                    >
                      <LogOut className="h-4 w-4 text-zinc-400" aria-hidden="true" />
                      <span>Sign out</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      role="menuitem"
                      disabled={signingIn}
                      onClick={() => {
                        setAccountOpen(false);
                        onSignIn();
                      }}
                      className="flex min-h-[44px] w-full items-center gap-2.5 rounded-lg px-3 text-left text-sm text-white transition-colors hover:bg-zinc-800 disabled:opacity-60"
                    >
                      <LogIn className="h-4 w-4 text-zinc-300" aria-hidden="true" />
                      <span>{signingIn ? 'Signing in…' : 'Sign in'}</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-[calc(6rem+env(safe-area-inset-bottom))] sm:px-6 sm:pt-10 md:pb-12">
        {children}
      </main>

      <footer className="mb-[calc(4.5rem+env(safe-area-inset-bottom))] border-t border-[#1E1E24] bg-[#060607] md:mb-0">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-5 text-xs text-zinc-400 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <span className="font-mono font-semibold text-zinc-200">
            Research, not financial advice.
          </span>
          <span className="text-zinc-500">
            Code checks calculate risk levels · Gemini explains findings only.
          </span>
        </div>
      </footer>

      {/* Mobile Bottom Tab Bar (4 items, safe-area aware, >=44px tap targets) */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-[#1E1E24] bg-[#060607]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
      >
        <div className="grid grid-cols-4">
          {PRIMARY_NAV.map((item) => {
            const active = isActive(item.path);
            const Icon = item.Icon;
            const colorClass = active
              ? item.accent === 'orange'
                ? 'text-[#E06C47]'
                : item.accent === 'red'
                  ? 'text-[#FF554A]'
                  : 'text-white'
              : 'text-zinc-400';
            return (
              <button
                key={item.path}
                type="button"
                onClick={() => onNavigate(item.path)}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-[56px] flex-col items-center justify-center gap-1 px-1 text-[11px] font-medium transition-colors ${colorClass}`}
              >
                <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Desktop Cmd/Ctrl+K Quick Search Modal */}
      {paletteOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/75 px-4 pt-20 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Quick search"
          onClick={() => setPaletteOpen(false)}
        >
          <div
            className="w-full max-w-2xl rounded-2xl border border-[#2A2A32] bg-[#0C0C0F] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Command className="h-4 w-4 text-zinc-400" aria-hidden="true" />
                <h2 className="font-heading text-sm font-semibold text-white">Search or Check</h2>
              </div>
              <button
                type="button"
                onClick={() => setPaletteOpen(false)}
                aria-label="Close search dialog"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md text-zinc-400 hover:bg-zinc-800 hover:text-white"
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
          </div>
        </div>
      )}
    </div>
  );
};
