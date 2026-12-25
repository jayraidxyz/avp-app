import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  Compass,
  History,
  LogIn,
  LogOut,
  Moon,
  ShieldCheck,
  Sun,
  UserCircle2,
} from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';
import type { ViewingMode } from '../types';

export const ADMIN_EMAIL = 'sulaimanabduljalal@gmail.com';

export interface AccountMenuButtonProps {
  accentHex: string;
  isLab?: boolean;
  isLight?: boolean;
  user: {
    displayName?: string | null;
    email?: string | null;
    photoURL?: string | null;
  } | null;
  signingIn: boolean;
  onSignIn: () => Promise<void> | void;
  onLogout: () => Promise<void> | void;
  onOpenReleases: () => void;
  onOpenAdmin: () => void;
  onOpenGuide?: () => void;
  activeMenuSection?: 'releases' | 'admin' | null;
  viewingMode?: ViewingMode;
  onChangeViewingMode?: (mode: ViewingMode) => void;
  onToggleLight?: () => void;
  vaultCounts?: {
    scans: number;
    watchlist: number;
    bookmarks: number;
    audits: number;
  };
}

export const AccountMenuButton: React.FC<AccountMenuButtonProps> = ({
  accentHex,
  isLab = true,
  isLight = false,
  user,
  signingIn,
  onSignIn,
  onLogout,
  onOpenReleases,
  onOpenAdmin,
  onOpenGuide,
  activeMenuSection = null,
  viewingMode,
  onChangeViewingMode,
  onToggleLight,
  vaultCounts,
}) => {
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const isVerifiedAdmin =
    Boolean(user?.email) &&
    user!.email!.trim().toLowerCase() === ADMIN_EMAIL.toLowerCase();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && accountMenuOpen) {
        setAccountMenuOpen(false);
      }
    };
    const onMouseDown = (e: MouseEvent) => {
      if (
        accountMenuOpen &&
        menuRef.current &&
        !menuRef.current.contains(e.target as Node)
      ) {
        setAccountMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onMouseDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onMouseDown);
    };
  }, [accountMenuOpen]);

  return (
    <div className="relative" ref={menuRef}>
      <button
        type="button"
        onClick={() => setAccountMenuOpen((prev) => !prev)}
        aria-expanded={accountMenuOpen}
        aria-haspopup="menu"
        aria-label="Account and platform menu"
        className={`min-h-[44px] px-2.5 sm:px-3.5 rounded-full border inline-flex items-center gap-2 text-xs font-jakarta font-semibold transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 ${
          isLight
            ? 'bg-white border-[#D6D3CE] text-[#18181B] hover:border-[#F97316]'
            : 'bg-[#0E0E12] border-white/15 text-white hover:border-white/35'
        }`}
        style={{
          outlineColor: accentHex,
        }}
      >
        {user?.photoURL ? (
          <img
            src={user.photoURL}
            alt={user.displayName || 'Account avatar'}
            referrerPolicy="no-referrer"
            className="w-6 h-6 rounded-full object-cover shrink-0"
          />
        ) : (
          <UserCircle2
            className="w-5 h-5 shrink-0 transition-colors duration-300"
            style={{ color: accentHex }}
          />
        )}
        <span className="hidden sm:inline max-w-[100px] truncate">
          {user ? user.displayName?.split(' ')[0] || 'Account' : 'Account'}
        </span>
        {isVerifiedAdmin && (
          <span
            className="w-2 h-2 rounded-full shrink-0 transition-colors duration-300"
            style={{ backgroundColor: accentHex }}
            title="Verified Admin"
          />
        )}
        <ChevronDown
          className={`w-3.5 h-3.5 transition-transform duration-200 ${
            accountMenuOpen ? 'rotate-180' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {accountMenuOpen && (
        <div
          role="menu"
          aria-label="Account menu"
          className="absolute right-0 mt-2 w-[min(calc(100vw-1.5rem),296px)] rounded-2xl bg-[#0D0D12] border border-white/15 p-2 shadow-[0_20px_56px_rgba(0,0,0,0.85)] z-50 space-y-1 text-left"
        >
          {/* Profile Status Block */}
          <div className="px-3 py-2.5 rounded-xl bg-[#060608] border border-white/10 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-jakarta font-bold text-white truncate">
                {user
                  ? user.displayName || 'Researcher Vault'
                  : 'Local Research Session'}
              </span>
              {isVerifiedAdmin && (
                <span
                  className="px-2 py-0.5 rounded-full text-[10px] font-mono-handle font-bold uppercase tracking-wider shrink-0"
                  style={{
                    backgroundColor: isLab
                      ? 'rgba(225,0,0,0.20)'
                      : 'rgba(249,115,22,0.20)',
                    color: accentHex,
                  }}
                >
                  Admin
                </span>
              )}
            </div>
            <p className="text-[11px] font-mono-handle text-[#A1A1AA] truncate">
              {user?.email || 'Sign in with Google to verify & sync'}
            </p>
            {vaultCounts && (
              <p className="text-[11px] font-mono-handle text-[#D4D4D8] pt-0.5 tabular-nums">
                {vaultCounts.scans} scans · {vaultCounts.watchlist} watched ·{' '}
                {vaultCounts.bookmarks} saved
              </p>
            )}
          </div>

          {/* Releases */}
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setAccountMenuOpen(false);
              onOpenReleases();
            }}
            className={`w-full min-h-[44px] px-3 rounded-xl text-sm font-medium flex items-center justify-between gap-2 transition-colors ${
              activeMenuSection === 'releases'
                ? 'bg-white/10 text-white'
                : 'text-[#D4D4D8] hover:bg-white/5 hover:text-white'
            }`}
          >
            <span className="inline-flex items-center gap-2.5">
              <History className="w-4 h-4 shrink-0" style={{ color: accentHex }} />
              <span>Releases</span>
            </span>
            <span className="text-[11px] font-mono-handle text-[#71717A]">
              Changelog
            </span>
          </button>

          {/* Admin */}
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setAccountMenuOpen(false);
              onOpenAdmin();
            }}
            className={`w-full min-h-[44px] px-3 rounded-xl text-sm font-medium flex items-center justify-between gap-2 transition-colors ${
              activeMenuSection === 'admin'
                ? 'bg-white/10 text-white'
                : 'text-[#D4D4D8] hover:bg-white/5 hover:text-white'
            }`}
          >
            <span className="inline-flex items-center gap-2.5">
              <ShieldCheck
                className="w-4 h-4 shrink-0"
                style={{ color: accentHex }}
              />
              <span>Admin</span>
            </span>
            <span className="text-[11px] font-mono-handle text-[#71717A]">
              {isVerifiedAdmin ? 'Daily X & Bench' : 'Locked'}
            </span>
          </button>

          {/* App & 3D Guide */}
          {onOpenGuide && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setAccountMenuOpen(false);
                onOpenGuide();
              }}
              className="w-full min-h-[44px] px-3 rounded-xl text-sm font-medium text-[#D4D4D8] hover:bg-white/5 hover:text-white flex items-center gap-2.5 transition-colors"
            >
              <Compass className="w-4 h-4 shrink-0" style={{ color: accentHex }} />
              <span>App &amp; 3D Guide</span>
            </button>
          )}

          {/* Optional Shell Mode & Theme controls */}
          {(onChangeViewingMode || (!isLab && onToggleLight)) && (
            <div className="px-2 py-1.5 space-y-1.5 border-t border-white/10 mt-1">
              {onChangeViewingMode && viewingMode && (
                <div className="flex items-center justify-between gap-2 px-1">
                  <span className="text-xs font-mono-handle text-[#A1A1AA]">
                    Shell Mode
                  </span>
                  <div className="inline-flex items-center rounded-lg bg-[#060608] border border-white/10 p-0.5">
                    {(['here', 'there'] as ViewingMode[]).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => onChangeViewingMode(m)}
                        className={`min-h-[36px] px-2.5 rounded-md text-[11px] font-mono-handle uppercase transition-colors ${
                          viewingMode === m
                            ? isLab
                              ? 'bg-[#E10000] text-white font-bold'
                              : 'bg-[#F97316] text-[#09090B] font-bold'
                            : 'text-[#A1A1AA] hover:text-white'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {!isLab && onToggleLight && (
                <button
                  type="button"
                  onClick={onToggleLight}
                  className="w-full min-h-[44px] px-3 rounded-xl text-sm font-medium text-[#D4D4D8] hover:bg-white/5 hover:text-white flex items-center justify-between gap-2 transition-colors"
                >
                  <span className="inline-flex items-center gap-2.5">
                    {isLight ? (
                      <Moon className="w-4 h-4 text-[#F97316]" />
                    ) : (
                      <Sun className="w-4 h-4 text-[#F97316]" />
                    )}
                    <span>{isLight ? 'Dark Theme' : 'Light Theme'}</span>
                  </span>
                  <span className="text-[11px] font-mono-handle text-[#71717A]">
                    AVP
                  </span>
                </button>
              )}
            </div>
          )}

          <div className="md:hidden px-1 pt-0.5">
            <PWAInstallButton light={!isLab && isLight} />
          </div>

          {/* Sign in / Sign out */}
          <div className="pt-1 border-t border-white/10">
            {user ? (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setAccountMenuOpen(false);
                  void onLogout();
                }}
                className="w-full min-h-[44px] px-3 rounded-xl text-sm font-medium text-[#EF4444] hover:bg-[#E10000]/15 flex items-center gap-2.5 transition-colors"
              >
                <LogOut className="w-4 h-4 shrink-0" />
                <span>Sign out</span>
              </button>
            ) : (
              <button
                type="button"
                role="menuitem"
                disabled={signingIn}
                onClick={() => {
                  setAccountMenuOpen(false);
                  void onSignIn();
                }}
                className="w-full min-h-[44px] px-3 rounded-xl text-sm font-bold text-white flex items-center gap-2.5 transition-colors"
                style={{
                  backgroundColor: isLab
                    ? 'rgba(225,0,0,0.22)'
                    : 'rgba(249,115,22,0.22)',
                }}
              >
                <LogIn className="w-4 h-4 shrink-0" style={{ color: accentHex }} />
                <span>
                  {signingIn ? 'Signing in...' : 'Sign in with Google'}
                </span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
