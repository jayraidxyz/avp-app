import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  Archive,
  ArrowLeft,
  ArrowLeftRight,
  BookOpen,
  ChevronDown,
  ClipboardList,
  Compass,
  FlaskConical,
  Home,
  Layers,
  LogIn,
  LogOut,
  Menu,
  Play,
  Terminal,
  Users,
  X,
} from 'lucide-react';
import { ASSETS } from '../tokens';
import type { ArchiveDoc } from '../data/toxicologyData';
import type { NavTab, ViewingMode } from '../types';
import { useEnvironment } from '../context/EnvironmentContext';
import { useCloudVault } from '../context/CloudVaultContext';
import { CrownIcon } from '../components/ui/CrownIcon';
import { ActionButton } from '../components/ui/ActionButton';
import { HomePage } from '../pages/HomePage';
import { ArchivePage } from '../pages/ArchivePage';
import { ThreeStepPage } from '../pages/ThreeStepPage';
import { DiagnosticLabPage } from '../pages/DiagnosticLabPage';
import { BenchmarkPage } from '../pages/BenchmarkPage';
import { RecordPage } from '../pages/RecordPage';
import { MethodologyPage } from '../pages/MethodologyPage';
import { PartnersPage } from '../pages/PartnersPage';
import { CrossoverPage } from '../pages/CrossoverPage';
import type { AvpModalView } from '../components/crossover/AvpHubModal';
import type { SavedAudit } from '../hooks/useToxicologyAuth';

interface LabNavEntry {
  id: NavTab;
  label: string;
  description: string;
  Icon: React.FC<{ className?: string }>;
}

interface LabNavGroup {
  id: 'research' | 'verify' | 'ecosystem';
  label: string;
  items: LabNavEntry[];
}

const SCANNER_ITEM: LabNavEntry = {
  id: 'lab',
  label: 'Scanner',
  description: '5-stage live token diagnostics',
  Icon: Terminal,
};

const LAB_NAV_GROUPS: LabNavGroup[] = [
  {
    id: 'research',
    label: 'Research',
    items: [
      {
        id: 'archive',
        label: 'Archive',
        description: 'Briefs, checklists & architecture notes',
        Icon: Archive,
      },
      {
        id: 'three-step',
        label: '3-Step Filter',
        description: 'Incentives, load & real usage scorecard',
        Icon: Layers,
      },
      {
        id: 'home',
        label: 'Lab Home',
        description: 'Overview of Toxicology modules',
        Icon: Home,
      },
      {
        id: 'methodology',
        label: 'Methodology',
        description: 'Deterministic screening rules & limits',
        Icon: BookOpen,
      },
    ],
  },
  {
    id: 'verify',
    label: 'Verify',
    items: [
      {
        id: 'record',
        label: 'Track Record',
        description: 'Public snapshot & hash-chained log',
        Icon: ClipboardList,
      },
      {
        id: 'benchmark',
        label: 'Benchmark',
        description: 'Regression harness for rule accuracy',
        Icon: FlaskConical,
      },
    ],
  },
  {
    id: 'ecosystem',
    label: 'Ecosystem',
    items: [
      {
        id: 'partners',
        label: 'Partners',
        description: 'Research tooling & integrations',
        Icon: Users,
      },
      {
        id: 'crossover',
        label: 'Crossover',
        description: 'Return to Crossover home stage',
        Icon: ArrowLeftRight,
      },
    ],
  },
];

function getActiveMeta(tab: NavTab): { groupLabel: string; itemLabel: string } {
  if (tab === 'lab') {
    return { groupLabel: 'Diagnostics', itemLabel: '3D Scanner' };
  }
  for (const grp of LAB_NAV_GROUPS) {
    const found = grp.items.find((item) => item.id === tab);
    if (found) return { groupLabel: grp.label, itemLabel: found.label };
  }
  return { groupLabel: 'Lab', itemLabel: tab };
}

interface LabEnvironmentProps {
  user: { displayName?: string | null; email?: string | null; photoURL?: string | null } | null;
  bookmarkedIds: Set<string>;
  audits: SavedAudit[];
  authError: string | null;
  syncError: string | null;
  signingIn: boolean;
  syncLoading: boolean;
  signIn: () => Promise<void>;
  logout: () => Promise<void>;
  retrySync: () => void;
  toggleBookmark: (doc: ArchiveDoc) => void;
  saveAudit: (audit: Omit<SavedAudit, 'id' | 'userId'>) => Promise<void>;
  deleteAudit: (id: string) => Promise<void>;
  onSelectDoc: (doc: ArchiveDoc) => void;
  onOpenGuide: () => void;
  onOpenAvpModal: (view: AvpModalView) => void;
}

export const LabEnvironment: React.FC<LabEnvironmentProps> = ({
  user,
  bookmarkedIds,
  audits,
  authError,
  syncError,
  signingIn,
  syncLoading,
  signIn,
  logout,
  retrySync,
  toggleBookmark,
  saveAudit,
  deleteAudit,
  onSelectDoc,
  onOpenGuide,
  onOpenAvpModal,
}) => {
  const {
    labTab,
    setLabTab,
    isPublicRecordView,
    setPublicRecordView,
    deepLinkScanId,
    deepLinkInput,
    viewingMode,
    setViewingMode,
    handoffReason,
    clearHandoffReason,
    switchEnvironment,
  } = useEnvironment();

  const { cloudError, refreshCloudVault, scans, watchlist } = useCloudVault();

  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openGroup, setOpenGroup] = useState<LabNavGroup['id'] | null>(null);
  const menuToggleRef = useRef<HTMLButtonElement | null>(null);
  const navContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (openGroup) setOpenGroup(null);
        if (mobileMenuOpen) {
          setMobileMenuOpen(false);
          menuToggleRef.current?.focus();
        }
        if (accountMenuOpen) setAccountMenuOpen(false);
      }
    };
    const onClickOutside = (e: MouseEvent) => {
      if (
        openGroup &&
        navContainerRef.current &&
        !navContainerRef.current.contains(e.target as Node)
      ) {
        setOpenGroup(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onClickOutside);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onClickOutside);
    };
  }, [mobileMenuOpen, accountMenuOpen, openGroup]);

  const handleLabTabSelect = (next: NavTab) => {
    setAccountMenuOpen(false);
    setMobileMenuOpen(false);
    setOpenGroup(null);
    if (next === 'crossover') {
      switchEnvironment('landing');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setLabTab(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const activeMeta = getActiveMeta(labTab);

  return (
    <div className="min-h-screen bg-[#050505] text-white flex flex-col">
      {/* Unified Journey Bridge Strip */}
      <div className="bg-[#12080A] border-b border-[#E62B2B]/35 px-3 sm:px-6 py-2">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0">
            <button
              type="button"
              onClick={() => switchEnvironment('avp', { reason: undefined })}
              className="font-jakarta font-bold text-[#E06C47] hover:underline whitespace-nowrap"
            >
              AVP100x
            </button>
            <span aria-hidden="true" className="text-[#71717A]">
              /
            </span>
            <span className="font-mono-handle font-bold text-[#FF554A] uppercase tracking-wider whitespace-nowrap">
              Lab
            </span>
            <span aria-hidden="true" className="text-[#71717A]">
              /
            </span>
            <span className="text-[#B4B4BE] whitespace-nowrap">{activeMeta.groupLabel}</span>
            <span aria-hidden="true" className="text-[#71717A]">
              /
            </span>
            <span className="text-white font-semibold truncate">{activeMeta.itemLabel}</span>
            {handoffReason && (
              <span className="hidden md:inline-flex items-center gap-1.5 ml-2 pl-2 border-l border-white/15 text-[#D4D4D8]">
                <span className="truncate max-w-[260px]">{handoffReason}</span>
                <button
                  type="button"
                  onClick={clearHandoffReason}
                  aria-label="Dismiss handoff context"
                  className="text-[#B4B4BE] hover:text-white underline"
                >
                  dismiss
                </button>
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div
              role="group"
              aria-label="Lab viewing mode"
              className="hidden sm:inline-flex items-center p-0.5 rounded-lg bg-[#09090C] border border-white/10"
            >
              {(
                [
                  { id: 'here', label: 'HERE' },
                  { id: 'there', label: 'THERE' },
                ] as { id: ViewingMode; label: string }[]
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setViewingMode(m.id)}
                  className={`px-2 py-0.5 rounded text-[11px] font-mono-handle transition-colors ${
                    viewingMode === m.id
                      ? 'bg-[#E06C47] text-[#09090B] font-bold'
                      : 'text-[#B4B4BE] hover:text-white'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => switchEnvironment('avp', { reason: undefined })}
              className="min-h-[34px] px-3.5 rounded-full bg-[#E06C47] hover:bg-[#ea7d5a] text-[#09090B] font-jakarta font-bold text-xs inline-flex items-center gap-1.5 whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Return to AVP100x</span>
            </button>
          </div>
        </div>
      </div>

      {/* Streamlined Toxicology Lab Header (4 Top-Level Controls) */}
      <header className="sticky top-0 z-40 h-[64px] bg-[#050505]/95 border-b border-[#2A2A2A]">
        <div
          ref={navContainerRef}
          className="max-w-7xl mx-auto h-full px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-4"
        >
          {/* Brand Mark */}
          <button
            type="button"
            onClick={() => handleLabTabSelect('lab')}
            aria-label="Toxicology Lab Home"
            className="min-h-[44px] flex items-center gap-1.5 sm:gap-2 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A] rounded-lg px-1"
          >
            <CrownIcon className="w-5 h-5 sm:w-6 sm:h-6" glow />
            <span className="font-heading font-bold text-xs sm:text-base tracking-tight text-white">
              TOXICOLOGY <span className="text-[#E62B2B]">LAB</span>
            </span>
          </button>

          {/* Grouped Desktop Navigation (Scanner + Research + Verify + Ecosystem) */}
          <nav aria-label="Lab navigation" className="hidden md:flex items-center gap-1 lg:gap-2">
            <button
              type="button"
              onClick={() => handleLabTabSelect(SCANNER_ITEM.id)}
              aria-current={labTab === SCANNER_ITEM.id ? 'page' : undefined}
              className={`min-h-[44px] px-3 text-sm font-heading font-bold whitespace-nowrap shrink-0 border-b-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A] ${
                labTab === SCANNER_ITEM.id
                  ? 'text-[#FF554A] border-[#E10000]'
                  : 'text-[#D4D4D4] border-transparent hover:text-white'
              }`}
            >
              {SCANNER_ITEM.label}
            </button>

            {LAB_NAV_GROUPS.map((group) => {
              const groupActive = group.items.some((item) => item.id === labTab);
              const isOpen = openGroup === group.id;
              return (
                <div key={group.id} className="relative">
                  <button
                    type="button"
                    aria-haspopup="menu"
                    aria-expanded={isOpen}
                    onClick={() => setOpenGroup((prev) => (prev === group.id ? null : group.id))}
                    className={`min-h-[44px] px-3 text-sm font-heading font-bold whitespace-nowrap shrink-0 border-b-2 inline-flex items-center gap-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A] ${
                      groupActive
                        ? 'text-[#FF554A] border-[#E10000]'
                        : 'text-[#D4D4D4] border-transparent hover:text-white'
                    }`}
                  >
                    <span>{group.label}</span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform ${isOpen ? 'rotate-180' : ''}`}
                    />
                  </button>

                  {isOpen && (
                    <div
                      role="menu"
                      aria-label={`${group.label} navigation`}
                      className="absolute left-0 top-[56px] w-72 rounded-2xl bg-[#0E0E10] border border-[#2A2A2A] shadow-[0_18px_40px_rgba(0,0,0,0.85)] p-2 space-y-1 z-50"
                    >
                      {group.items.map((item) => {
                        const active = labTab === item.id;
                        const ItemIcon = item.Icon;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            role="menuitem"
                            onClick={() => handleLabTabSelect(item.id)}
                            aria-current={active ? 'page' : undefined}
                            className={`w-full min-h-[48px] px-3 py-2 rounded-xl text-left flex items-start gap-2.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A] ${
                              active
                                ? 'bg-[#E10000]/15 border border-[#E10000]/70 text-white'
                                : 'border border-transparent hover:bg-[#16161A] text-[#E4E4E7]'
                            }`}
                          >
                            <ItemIcon
                              className={`w-4 h-4 mt-0.5 shrink-0 ${
                                active ? 'text-[#FF554A]' : 'text-[#A1A1AA]'
                              }`}
                            />
                            <div className="min-w-0">
                              <div className="font-heading font-bold text-sm leading-tight">
                                {item.label}
                              </div>
                              <div className="text-xs text-[#A3A3A3] mt-0.5 leading-snug">
                                {item.description}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </nav>

          {/* Right Action Zone */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 relative">
            <button
              type="button"
              onClick={onOpenGuide}
              aria-label="Open app navigation guide"
              className="hidden sm:inline-flex min-h-[44px] px-3 rounded-full bg-[#161616] border border-[#2A2A2A] hover:border-white text-xs font-heading font-bold text-[#D4D4D4] hover:text-white items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <Compass className="w-3.5 h-3.5 text-[#FF554A]" />
              <span>Guide</span>
            </button>

            <ActionButton
              variant="primary"
              size="compact"
              onClick={() => handleLabTabSelect('lab')}
              className="px-3 sm:px-4"
            >
              <Play className="w-3.5 h-3.5 fill-current shrink-0" />
              <span className="sm:hidden">Scan</span>
              <span className="hidden sm:inline">3D Scanner</span>
            </ActionButton>

            {user ? (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setOpenGroup(null);
                  setAccountMenuOpen((prev) => !prev);
                }}
                aria-label="Open researcher account menu"
                aria-expanded={accountMenuOpen}
                className="min-h-[44px] min-w-[44px] px-1.5 sm:pr-3 flex items-center justify-center gap-2 rounded-full bg-[#161616] border border-[#2A2A2A] hover:border-[#E10000]"
              >
                <span className="w-8 h-8 rounded-full p-[2px] bg-[#050505] ring-2 ring-[#E10000] overflow-hidden block shrink-0">
                  <img
                    src={user.photoURL || ASSETS.mascotAvatar}
                    alt={`${user.displayName || 'Researcher'} avatar`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full rounded-full object-cover"
                  />
                </span>
                <span className="hidden sm:inline text-xs font-heading font-bold text-white max-w-[90px] truncate">
                  {user.displayName?.split(' ')[0] || 'Account'}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={signIn}
                disabled={signingIn}
                aria-label="Sign in with Google"
                className="min-h-[44px] px-2.5 sm:px-3.5 rounded-full bg-[#161616] border-[1.5px] border-[#E10000]/80 hover:border-[#E10000] hover:bg-[#1E1E1E] text-xs sm:text-sm font-heading font-bold text-white inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors disabled:opacity-60"
              >
                <LogIn className="w-3.5 h-3.5 text-[#FF554A] shrink-0" />
                <span>{signingIn ? '...' : 'Sign in'}</span>
              </button>
            )}

            <button
              ref={menuToggleRef}
              type="button"
              onClick={() => {
                setAccountMenuOpen(false);
                setOpenGroup(null);
                setMobileMenuOpen((prev) => !prev);
              }}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              aria-controls="lab-mobile-nav-drawer"
              className="md:hidden min-h-[44px] min-w-[44px] rounded-full bg-[#161616] border border-[#2A2A2A] hover:border-[#E10000] text-white flex items-center justify-center shrink-0"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>

            {accountMenuOpen && user && (
              <div
                role="menu"
                className="absolute right-0 top-[56px] w-64 clay-card p-4 space-y-3 z-50"
              >
                <div className="border-b border-[#2A2A2A] pb-3">
                  <p className="font-heading font-bold text-sm text-white truncate">
                    {user.displayName || 'Researcher'}
                  </p>
                  <p className="font-mono-handle text-xs text-[#B3B3B3] truncate mt-0.5">
                    {user.email}
                  </p>
                </div>
                <div className="text-xs text-[#B3B3B3] flex justify-between">
                  <span>Saved Briefs</span>
                  <span className="font-heading font-bold text-white tabular-nums">
                    {bookmarkedIds.size}
                  </span>
                </div>
                <div className="text-xs text-[#B3B3B3] flex justify-between">
                  <span>Saved Audits</span>
                  <span className="font-heading font-bold text-white tabular-nums">
                    {audits.length}
                  </span>
                </div>
                <div className="text-xs text-[#B3B3B3] flex justify-between">
                  <span>Synced Scans</span>
                  <span className="font-heading font-bold text-white tabular-nums">
                    {scans.length}
                  </span>
                </div>
                <div className="text-xs text-[#B3B3B3] flex justify-between">
                  <span>Watchlist</span>
                  <span className="font-heading font-bold text-white tabular-nums">
                    {watchlist.length}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={logout}
                  className="w-full min-h-[44px] rounded-full bg-[#161616] border border-[#2A2A2A] hover:border-[#E10000] text-xs font-heading font-bold text-white flex items-center justify-center gap-2"
                >
                  <LogOut className="w-4 h-4 text-[#FF554A]" />
                  Sign Out
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Grouped Mobile Drawer */}
        {mobileMenuOpen && (
          <nav
            id="lab-mobile-nav-drawer"
            aria-label="Lab mobile navigation"
            className="md:hidden bg-[#0E0E0E] border-b border-[#2A2A2A] px-3 py-4 shadow-[0_16px_32px_rgba(0,0,0,0.9)] max-h-[80vh] overflow-y-auto"
          >
            <div className="space-y-4 max-w-2xl mx-auto">
              <div>
                <p className="text-xs font-mono-handle uppercase tracking-wider text-[#B3B3B3] mb-2 px-1">
                  Diagnostics
                </p>
                <button
                  type="button"
                  onClick={() => handleLabTabSelect(SCANNER_ITEM.id)}
                  aria-current={labTab === SCANNER_ITEM.id ? 'page' : undefined}
                  className={`w-full min-h-[44px] px-3.5 rounded-xl border text-left text-sm font-heading font-bold flex items-center gap-2.5 ${
                    labTab === SCANNER_ITEM.id
                      ? 'bg-[#E10000]/15 border-[#E10000] text-white'
                      : 'bg-[#161616] border-[#2A2A2A] text-[#D4D4D4]'
                  }`}
                >
                  <Terminal className="w-4 h-4 text-[#FF554A]" />
                  <span>3D Token Scanner</span>
                </button>
              </div>

              {LAB_NAV_GROUPS.map((group) => (
                <div key={group.id}>
                  <p className="text-xs font-mono-handle uppercase tracking-wider text-[#B3B3B3] mb-2 px-1">
                    {group.label}
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {group.items.map((item) => {
                      const active = labTab === item.id;
                      const NavIcon = item.Icon;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleLabTabSelect(item.id)}
                          aria-current={active ? 'page' : undefined}
                          className={`min-h-[44px] px-3.5 rounded-xl border text-left text-sm font-heading font-bold flex items-center gap-2 transition-colors ${
                            active
                              ? 'bg-[#E10000]/15 border-[#E10000] text-white'
                              : 'bg-[#161616] border-[#2A2A2A] text-[#D4D4D4] hover:text-white'
                          }`}
                        >
                          <NavIcon className="w-4 h-4 text-[#FF554A] shrink-0" />
                          <span className="truncate">{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}

              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  switchEnvironment('avp');
                }}
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#E06C47]/60 bg-[#E06C47]/15 text-sm font-jakarta font-bold text-[#E06C47] flex items-center justify-center gap-2"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Return to AVP100x Primary Platform</span>
              </button>
            </div>
          </nav>
        )}
      </header>

      {(authError || cloudError) && (
        <div
          role="alert"
          className="max-w-6xl w-full mx-auto px-4 pt-3 flex flex-wrap items-center justify-between gap-2 text-sm text-[#FF554A]"
        >
          <span>{authError || cloudError}</span>
          <button
            type="button"
            onClick={authError ? signIn : refreshCloudVault}
            className="min-h-[44px] px-3 rounded-full bg-[#161616] border border-[#E10000] text-xs font-heading font-bold text-white"
          >
            {authError ? 'Retry Sign In' : 'Retry Sync'}
          </button>
        </div>
      )}

      {/* Lab Main Content */}
      <main
        className={
          labTab === 'crossover'
            ? 'flex-1 w-full'
            : 'flex-1 w-full max-w-6xl mx-auto px-3 sm:px-6 py-5 sm:py-8 pb-12'
        }
      >
        {labTab === 'home' && (
          <HomePage
            bookmarkedIds={bookmarkedIds}
            onToggleBookmark={toggleBookmark}
            onOpenDoc={onSelectDoc}
            onNavigate={handleLabTabSelect}
            onOpenGuide={onOpenGuide}
          />
        )}
        {labTab === 'archive' && (
          <ArchivePage
            bookmarkedIds={bookmarkedIds}
            syncLoading={syncLoading}
            syncError={syncError}
            onRetrySync={retrySync}
            onToggleBookmark={toggleBookmark}
            onOpenDoc={onSelectDoc}
            onOpenLab={() => handleLabTabSelect('lab')}
          />
        )}
        {labTab === 'three-step' && (
          <ThreeStepPage
            audits={audits}
            isSignedIn={Boolean(user)}
            syncLoading={syncLoading}
            syncError={syncError}
            onRetrySync={retrySync}
            onSaveAudit={saveAudit}
            onDeleteAudit={deleteAudit}
            onSignIn={signIn}
          />
        )}
        {labTab === 'lab' && (
          <motion.div
            key="lab-drawer"
            initial={{ opacity: 0, y: 20, scale: 0.965 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{
              type: 'spring',
              stiffness: 520,
              damping: 34,
              mass: 0.65,
            }}
            style={{ transformOrigin: '50% 0%' }}
          >
            <DiagnosticLabPage
              onOpenGuide={onOpenGuide}
              deepLinkScanId={deepLinkScanId}
              deepLinkInput={deepLinkInput}
            />
          </motion.div>
        )}
        {labTab === 'benchmark' && <BenchmarkPage />}
        {labTab === 'record' && (
          <RecordPage
            isPublicView={isPublicRecordView}
            onSetPublicView={setPublicRecordView}
          />
        )}
        {labTab === 'methodology' && <MethodologyPage />}
        {labTab === 'partners' && <PartnersPage />}
        {labTab === 'crossover' && (
          <CrossoverPage
            onSelectTab={(tab) => onOpenAvpModal(tab)}
            onOpenWizard={() => onOpenAvpModal('wizard')}
            onOpenToxicology={(targetRoute = 'archive') => handleLabTabSelect(targetRoute)}
          />
        )}
      </main>
    </div>
  );
};
