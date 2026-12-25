import React, { useEffect } from 'react';
import {
  Archive,
  ArrowLeftRight,
  Cpu,
  Radar,
  RefreshCw,
  Scale,
} from 'lucide-react';
import { CrownIcon } from './ui/CrownIcon';
import { PWAInstallButton } from './PWAInstallButton';
import { AccountMenuButton, ADMIN_EMAIL } from './AccountMenuButton';
import { LiveMemecoinTicker } from './LiveMemecoinTicker';
import type { UnifiedShellTab, ViewingMode } from '../types';

export { ADMIN_EMAIL };

interface UnifiedShellProps {
  side: 'lab' | 'avp';
  activeTab: UnifiedShellTab;
  onSelectTab: (tab: UnifiedShellTab) => void;
  onSwitchSide: (target: 'lab' | 'avp') => void;
  onGoLanding: () => void;
  onSelectTickerCoin: (address: string) => void;
  onOpenGuide?: () => void;
  viewingMode: ViewingMode;
  onChangeViewingMode: (mode: ViewingMode) => void;
  isLight?: boolean;
  onToggleLight?: () => void;
  user: {
    displayName?: string | null;
    email?: string | null;
    photoURL?: string | null;
  } | null;
  signingIn: boolean;
  onSignIn: () => Promise<void> | void;
  onLogout: () => Promise<void> | void;
  authError?: string | null;
  syncError?: string | null;
  cloudError?: string | null;
  onRetrySync?: () => void;
  vaultCounts: {
    scans: number;
    watchlist: number;
    bookmarks: number;
    audits: number;
  };
  banner?: React.ReactNode;
  children: React.ReactNode;
}

const BOTTOM_TABS: {
  id: Extract<UnifiedShellTab, 'investigate' | 'archive' | 'workspace' | 'method'>;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'investigate', label: 'Investigate', Icon: Radar },
  { id: 'archive', label: 'Archive', Icon: Archive },
  { id: 'workspace', label: 'Workspace', Icon: Cpu },
  { id: 'method', label: 'Method', Icon: Scale },
];

export const UnifiedShell: React.FC<UnifiedShellProps> = ({
  side,
  activeTab,
  onSelectTab,
  onSwitchSide,
  onGoLanding,
  onSelectTickerCoin,
  onOpenGuide,
  viewingMode,
  onChangeViewingMode,
  isLight = false,
  onToggleLight,
  user,
  signingIn,
  onSignIn,
  onLogout,
  authError,
  syncError,
  cloudError,
  onRetrySync,
  vaultCounts,
  banner,
  children,
}) => {
  const isLab = side === 'lab';
  // Strictly synced brand tokens: Toxicology (#E10000 / #EF4444) vs Avp100x (#F97316 / #EA580C)
  const accentHex = isLab ? '#E10000' : '#F97316';
  const accentGlow = isLab ? 'rgba(225, 0, 0, 0.38)' : 'rgba(249, 115, 22, 0.38)';

  // Global desktop shortcut: Cmd/Ctrl + K opens Investigate & focuses search input
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (activeTab !== 'investigate') {
          onSelectTab('investigate');
        }
        window.setTimeout(() => {
          const inputEl = document.getElementById('investigate-search-input') as
            | HTMLInputElement
            | null;
          if (inputEl) {
            inputEl.focus();
            inputEl.select();
          }
        }, 60);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [activeTab, onSelectTab]);

  return (
    <div
      className={`min-h-screen w-full max-w-full overflow-x-hidden bg-[#050507] text-white font-dm flex flex-col transition-colors duration-300 ${
        !isLab && isLight ? 'avp-light' : ''
      }`}
    >
      {/* Compact Sticky Top Bar: Left = Quick Brand Switcher (Toxicology ⇄ Avp100x), Right = Account Dropdown */}
      <header className="sticky top-0 z-40 h-16 bg-[#050507]/95 backdrop-blur-md border-b border-white/10 transition-colors duration-300">
        <div className="max-w-7xl mx-auto h-full px-3 sm:px-6 flex items-center justify-between gap-2">
          {/* Left: Crossover Home Crest + Quick Brand Switcher */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onGoLanding}
              aria-label="Return to Crossover Gate Home"
              title="Crossover Gate"
              className="min-h-[44px] min-w-[44px] rounded-full border border-white/10 bg-[#0D0D12] hover:border-white/30 flex items-center justify-center shrink-0 transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F97316]"
            >
              <CrownIcon
                className={`w-5 h-5 transition-colors duration-300 ${
                  isLab ? 'stroke-[#E10000]' : 'stroke-[#F97316]'
                }`}
                glow
              />
            </button>

            <div
              role="group"
              aria-label="Quick brand switcher between Toxicology and Avp100x"
              className={`inline-flex items-center p-0.5 rounded-full border min-w-0 transition-colors duration-300 ${
                !isLab && isLight
                  ? 'bg-[#EFEDE9] border-[#D6D3CE]'
                  : 'bg-[#0D0D12] border-white/15'
              }`}
            >
              <button
                type="button"
                onClick={() => onSwitchSide('lab')}
                aria-pressed={isLab}
                className={`min-h-[40px] px-2.5 sm:px-3.5 rounded-full text-xs sm:text-[13px] font-jakarta font-bold whitespace-nowrap transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EF4444] ${
                  isLab
                    ? 'bg-[#E10000] text-white shadow-[0_0_16px_rgba(225,0,0,0.4)]'
                    : !isLab && isLight
                      ? 'text-[#52525B] hover:text-[#18181B]'
                      : 'text-[#B4B4BE] hover:text-white'
                }`}
              >
                Toxicology
              </button>

              <button
                type="button"
                onClick={() => onSwitchSide(isLab ? 'avp' : 'lab')}
                aria-label="Toggle between Toxicology and Avp100x"
                className="min-h-[40px] min-w-[28px] px-1 inline-flex items-center justify-center text-[#A1A1AA] hover:text-white transition-colors shrink-0"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => onSwitchSide('avp')}
                aria-pressed={!isLab}
                className={`min-h-[40px] px-2.5 sm:px-3.5 rounded-full text-xs sm:text-[13px] font-jakarta font-bold whitespace-nowrap transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F97316] ${
                  !isLab
                    ? 'bg-[#F97316] text-[#09090B] shadow-[0_0_16px_rgba(249,115,22,0.4)]'
                    : 'text-[#B4B4BE] hover:text-white'
                }`}
              >
                Avp100x
              </button>
            </div>
          </div>

          {/* Right: Desktop Tab Bar + Clean Account Dropdown */}
          <div className="flex items-center gap-2 shrink-0">
            <nav
              aria-label="Desktop primary navigation"
              className="hidden lg:flex items-center gap-1 mr-1 rounded-full bg-[#0D0D12] border border-white/10 p-1"
            >
              {BOTTOM_TABS.map(({ id, label }) => {
                const isActive = activeTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onSelectTab(id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`min-h-[36px] px-3.5 rounded-full text-xs font-jakarta font-bold transition-all duration-300 ${
                      isActive
                        ? isLab
                          ? 'bg-[#E10000] text-white'
                          : 'bg-[#F97316] text-[#09090B]'
                        : 'text-[#A1A1AA] hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </nav>

            <div className="hidden md:flex items-center">
              <PWAInstallButton compact light={!isLab && isLight} />
            </div>

            <AccountMenuButton
              accentHex={accentHex}
              isLab={isLab}
              isLight={isLight}
              user={user}
              signingIn={signingIn}
              onSignIn={onSignIn}
              onLogout={onLogout}
              onOpenReleases={() => onSelectTab('releases')}
              onOpenAdmin={() => onSelectTab('admin')}
              onOpenGuide={onOpenGuide}
              activeMenuSection={
                activeTab === 'releases' || activeTab === 'admin' ? activeTab : null
              }
              viewingMode={viewingMode}
              onChangeViewingMode={onChangeViewingMode}
              onToggleLight={onToggleLight}
              vaultCounts={vaultCounts}
            />
          </div>
        </div>
      </header>

      {/* Live Memecoin Ticker Stream immediately below the sticky top bar on BOTH sides */}
      <LiveMemecoinTicker onSelectCoin={(address) => onSelectTickerCoin(address)} />

      {/* Optional compact status/error strip */}
      {(authError || syncError || cloudError || banner) && (
        <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 pt-3 space-y-2">
          {banner}
          {(authError || syncError || cloudError) && (
            <div
              role="alert"
              className="rounded-xl border border-[#EF4444]/60 bg-[#0E0E12] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#FCA5A5]"
            >
              <span className="min-w-0 break-words">
                {authError || syncError || cloudError}
              </span>
              {onRetrySync && (syncError || cloudError) && (
                <button
                  type="button"
                  onClick={onRetrySync}
                  className="min-h-[44px] px-3.5 rounded-full border border-[#EF4444]/60 text-white font-jakarta font-semibold inline-flex items-center gap-1.5 shrink-0"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Retry Sync</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Main Content Area — 16px mobile padding, generous desktop max-width, safe-area bottom clearance */}
      <main
        id="main-content"
        className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-5 sm:pt-7 pb-[calc(6.25rem+env(safe-area-inset-bottom,0px))] min-w-0"
      >
        {children}
      </main>

      {/* Sticky Safe-Area Padded 4-Tab Bottom Navigation Bar on BOTH Sides */}
      <nav
        aria-label="Primary bottom navigation"
        className={`fixed bottom-0 inset-x-0 z-40 border-t backdrop-blur-md pb-safe transition-colors duration-300 ${
          !isLab && isLight
            ? 'bg-[#faf9f7]/95 border-[#DCD8D2]'
            : 'bg-[#050507]/95 border-white/10'
        }`}
      >
        <div className="max-w-3xl mx-auto grid grid-cols-4 px-1 sm:px-4">
          {BOTTOM_TABS.map(({ id, label, Icon }) => {
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  onSelectTab(id);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                aria-current={isActive ? 'page' : undefined}
                className="relative min-h-[56px] px-1 py-1.5 flex flex-col items-center justify-center gap-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#F97316]"
              >
                {/* Theme-colored active top indicator bar */}
                <span
                  aria-hidden="true"
                  className="absolute top-0 h-[3px] w-10 rounded-b-full transition-all duration-300"
                  style={{
                    backgroundColor: isActive ? accentHex : 'transparent',
                    opacity: isActive ? 1 : 0,
                    boxShadow: isActive ? `0 0 12px ${accentGlow}` : 'none',
                  }}
                />

                <span
                  className="inline-flex items-center justify-center rounded-full px-3 py-0.5 transition-all duration-300"
                  style={{
                    backgroundColor: isActive
                      ? isLab
                        ? 'rgba(225,0,0,0.16)'
                        : 'rgba(249,115,22,0.18)'
                      : 'transparent',
                    color: isActive
                      ? accentHex
                      : !isLab && isLight
                        ? '#52525B'
                        : '#A1A1AA',
                  }}
                >
                  <Icon className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
                </span>

                <span
                  className="text-[11px] sm:text-xs font-jakarta font-semibold leading-none tracking-tight truncate max-w-full transition-colors duration-300"
                  style={{
                    color: isActive
                      ? !isLab && isLight
                        ? '#18181B'
                        : '#FFFFFF'
                      : !isLab && isLight
                        ? '#52525B'
                        : '#A1A1AA',
                  }}
                >
                  {label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
