import React, { useState } from 'react';
import {
  ArrowRight,
  BookMarked,
  BookmarkPlus,
  Bot,
  Check,
  Clock,
  Copy,
  Download,
  FlaskConical,
  History,
  Loader2,
  Lock,
  Megaphone,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Terminal,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import type { ArchiveDoc } from '../data/toxicologyData';
import type { SavedAudit } from '../hooks/useToxicologyAuth';
import type { AvpSection, NavTab, PromptModel, UnifiedShellTab } from '../types';
import { useEnvironment } from '../context/EnvironmentContext';
import { useCloudVault } from '../context/CloudVaultContext';
import { CrownIcon } from './ui/CrownIcon';
import { ADMIN_EMAIL } from './UnifiedShell';
import { AdminDailyPostStudio } from './AdminDailyPostStudio';
import { HomePage } from '../pages/HomePage';
import { ArchivePage } from '../pages/ArchivePage';
import { DiagnosticLabPage } from '../pages/DiagnosticLabPage';
import { ThreeStepPage } from '../pages/ThreeStepPage';
import { BenchmarkPage } from '../pages/BenchmarkPage';
import { RecordPage } from '../pages/RecordPage';
import { MethodologyPage } from '../pages/MethodologyPage';
import { PartnersPage } from '../pages/PartnersPage';
import { RULES_VERSION } from '../lib/rules';

export const WORKFLOW_TEMPLATES = [
  {
    id: 'sol-triage',
    category: 'On-Chain Verification',
    title: '01. Solana Authority & Liquidity Triage',
    summary:
      'Deterministic token screening checklist separating verified facts from unverified flags.',
    sandboxScanExample: 'BONK',
    prompt: `Evaluate this Web3 asset using strict non-hallucination rules:
1. Authority state (mint & freeze status)
2. Pool depth relative to 24h volume
3. Top-10 holder distribution
Mark missing metrics UNABLE TO VERIFY and never invent scores.`,
  },
  {
    id: 'protocol-memo',
    category: 'Research Architecture',
    title: '02. Incentives, Load & Usage Synthesis',
    summary:
      'Compresses whitepapers and governance proposals into an analytical 3-Step risk memo.',
    sandboxScanExample: 'PEPE',
    prompt: `Produce a three-part research brief:
- Incentives: Emission schedule, lockups, insider cliff pressure.
- Load: Throughput bottlenecks and oracle single points of failure.
- Real Usage: Organic protocol revenue vs temporary liquidity mining.`,
  },
  {
    id: 'agent-guardrails',
    category: 'Engineering Workflow',
    title: '03. Production Deployment Gate',
    summary:
      'Pre-ship verification guardrails for TypeScript API routes, secrets, and strict UI states.',
    sandboxScanExample: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',
    prompt: `Inspect the deployment readiness checklist:
- Server secrets stay in process.env only
- Explicit empty, loading, and error states on all routes
- Zero breaking changes to existing navigation routes.`,
  },
];

export const RELEASE_LOG = [
  {
    tag: 'PART 2 · UNIFIED SHELL',
    title: 'Shared 4-Tab Mobile-First Forensic Layout',
    summary:
      'Unified Toxicology Archive and Avp100x Lab onto one responsive template with Investigate, Archive, Workspace, and Method tabs plus live Solana wallet inspection.',
  },
  {
    tag: 'SYSTEM V1.0',
    title: 'Dual-Environment Crossover Gate Architecture',
    summary:
      'Separated Toxicology Archive (/lab) and Avp100x Lab (/avp100x) via the interactive swipe Crossover gate, live Solana memecoin ticker stream, and Three.js veil.',
  },
  {
    tag: 'HERE / THERE MODES',
    title: 'Unified Shell & Independent Route Destination Support',
    summary:
      'Supports switching inside a cohesive single-shell flow (HERE Mode) or transitioning across independent environment routes (THERE Mode) without state loss.',
  },
  {
    tag: 'PROMPT STUDIO',
    title: 'Live Server-Proxied Gemini Workspace',
    summary:
      'Executes production workflow prompts securely through /api/gemini/chat while keeping session drafts, presets, and history intact across side switches.',
  },
];

export interface SharedAuthVaultProps {
  user: {
    displayName?: string | null;
    email?: string | null;
    photoURL?: string | null;
  } | null;
  bookmarkedIds: Set<string>;
  audits: SavedAudit[];
  syncError: string | null;
  syncLoading: boolean;
  signIn: () => Promise<void>;
  retrySync: () => void;
  toggleBookmark: (doc: ArchiveDoc) => void;
  saveAudit: (audit: Omit<SavedAudit, 'id' | 'userId'>) => Promise<void>;
  deleteAudit: (id: string) => Promise<void>;
  onSelectDoc: (doc: ArchiveDoc) => void;
  onOpenGuide: () => void;
}

interface PendingLabHandoff {
  title: string;
  description: string;
  labTab: NavTab;
  scanInput?: string;
}

export type ArchiveSubTab = 'vault' | 'record';
export type WorkspaceSubTab =
  | 'overview'
  | 'workflows'
  | 'prompt-studio'
  | 'agent-setup'
  | 'benchmarks'
  | 'partners';
export type MethodSubTab = 'policy' | 'three-step';

interface UnifiedViewsProps extends SharedAuthVaultProps {
  side: 'lab' | 'avp';
  activeTab: UnifiedShellTab;
  onSelectTab: (tab: UnifiedShellTab) => void;
  archiveSubTab: ArchiveSubTab;
  onSelectArchiveSubTab: (sub: ArchiveSubTab) => void;
  workspaceSubTab: WorkspaceSubTab;
  onSelectWorkspaceSubTab: (sub: WorkspaceSubTab) => void;
  methodSubTab: MethodSubTab;
  onSelectMethodSubTab: (sub: MethodSubTab) => void;
  investigateSubView: 'scanner' | 'briefs';
  onSelectInvestigateSubView: (sub: 'scanner' | 'briefs') => void;
}

export const UnifiedViews: React.FC<UnifiedViewsProps> = ({
  side,
  activeTab,
  onSelectTab,
  archiveSubTab,
  onSelectArchiveSubTab,
  workspaceSubTab,
  onSelectWorkspaceSubTab,
  methodSubTab,
  onSelectMethodSubTab,
  investigateSubView,
  onSelectInvestigateSubView,
  user,
  bookmarkedIds,
  audits,
  syncError,
  syncLoading,
  signIn,
  retrySync,
  toggleBookmark,
  saveAudit,
  deleteAudit,
  onSelectDoc,
  onOpenGuide,
}) => {
  const {
    viewingMode,
    setAvpSection,
    deepLinkScanId,
    deepLinkInput,
    isPublicRecordView,
    setPublicRecordView,
    promptDraft,
    setPromptDraft,
    wizardStep,
    setWizardStep,
    switchEnvironment,
    setLabTab,
  } = useEnvironment();

  const {
    cloudSynced,
    scans,
    watchlist,
    promptPresets,
    promptHistory,
    savePromptPreset,
    removePromptPreset,
    recordPromptRun,
    removePromptRun,
    clearPromptHistory,
    refreshCloudVault,
  } = useCloudVault();

  const isLab = side === 'lab';
  const accentHex = isLab ? '#E10000' : '#F97316';
  const isVerifiedAdmin =
    Boolean(user?.email) &&
    user!.email!.trim().toLowerCase() === ADMIN_EMAIL.toLowerCase();
  const [adminSubTab, setAdminSubTab] = useState<'posts' | 'benchmark'>('posts');

  // Prompt Studio & Agent Setup local states (preserved seamlessly)
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [model, setModel] = useState<PromptModel>('gemini-4-hydrogen');
  const [studioOutput, setStudioOutput] = useState('');
  const [studioError, setStudioError] = useState<string | null>(null);
  const [studioLoading, setStudioLoading] = useState(false);

  const [presetSaveOpen, setPresetSaveOpen] = useState(false);
  const [presetTitle, setPresetTitle] = useState('');
  const [presetCategory, setPresetCategory] = useState('Custom');
  const [presetNotice, setPresetNotice] = useState<string | null>(null);
  const [studioSideTab, setStudioSideTab] = useState<'presets' | 'history'>('presets');

  const [workspaceName, setWorkspaceName] = useState('AVP100x Production Team');
  const [targetStack, setTargetStack] = useState<
    'TypeScript + React' | 'Next.js App Router' | 'Solana Web3'
  >('TypeScript + React');
  const [strictRules, setStrictRules] = useState(true);
  const [labVerifyEnabled, setLabVerifyEnabled] = useState(true);

  const [sandboxTokenInput, setSandboxTokenInput] = useState('BONK');
  const [pendingHandoff, setPendingHandoff] = useState<PendingLabHandoff | null>(null);
  const [skipHandoffConfirm, setSkipHandoffConfirm] = useState<boolean>(() => {
    try {
      return window.sessionStorage.getItem('avp_skip_lab_confirm') === '1';
    } catch {
      return false;
    }
  });
  const [brandKitFailed, setBrandKitFailed] = useState(false);

  const latestScan = scans[0] ?? null;

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleRunStudio = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!promptDraft.trim() || studioLoading) return;
    setStudioLoading(true);
    setStudioError(null);
    try {
      const res = await fetch('/api/gemini/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          systemInstruction:
            'You are AVP100x.ai — an executive-grade engineering & AI workflow architect. Keep answers crisp, structured, and immediately actionable.',
          messages: [{ role: 'user', text: promptDraft.trim() }],
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStudioError(data?.error || 'Prompt execution returned an error.');
      } else {
        const outputText = data?.text || '';
        setStudioOutput(outputText);
        if (outputText) {
          void recordPromptRun({
            prompt: promptDraft.trim(),
            response: outputText,
            model,
          });
        }
      }
    } catch {
      setStudioError('Unable to reach /api/gemini/chat.');
    } finally {
      setStudioLoading(false);
    }
  };

  const handleSavePreset = async () => {
    if (!promptDraft.trim()) return;
    const saved = await savePromptPreset({
      title: presetTitle.trim() || `Preset ${promptPresets.length + 1}`,
      category: presetCategory.trim() || 'Custom',
      prompt: promptDraft.trim(),
      model,
    });
    setPresetTitle('');
    setPresetSaveOpen(false);
    setStudioSideTab('presets');
    setPresetNotice(`Saved "${saved.title}"${cloudSynced ? ' to cloud vault' : ' locally'}.`);
    window.setTimeout(() => setPresetNotice(null), 2600);
  };

  const generatedSpec = `# CLAUDE.md — ${workspaceName || 'AVP100x Workspace'}
# Runtime: ${targetStack}

## Environment Policy
- Primary Destination: /avp100x
- Experimental Sandbox: /lab
${strictRules ? '- Zero invented telemetry or fabricated metrics; label unknown values clearly.\n' : ''}${labVerifyEnabled ? '- Route live on-chain screening and 3D diagnostics through Companion Lab (/lab).\n' : ''}- Keep API keys strictly server-side (process.env.GEMINI_API_KEY).
`;

  const handleDownloadSpec = () => {
    const blob = new Blob([generatedSpec], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'CLAUDE.md';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const executeLabTransition = (target: PendingLabHandoff) => {
    switchEnvironment('lab', {
      labTab: target.labTab,
      scanInput: target.scanInput,
      reason: `Launched from AVP100x · ${target.title}`,
    });
  };

  const requestLabTransition = (handoff: PendingLabHandoff) => {
    if (skipHandoffConfirm) {
      executeLabTransition(handoff);
      return;
    }
    setPendingHandoff(handoff);
  };

  const confirmLabTransition = () => {
    if (!pendingHandoff) return;
    const target = pendingHandoff;
    setPendingHandoff(null);
    executeLabTransition(target);
  };

  const activePillClass = isLab
    ? 'bg-[#E10000] text-white transition-colors duration-300'
    : 'bg-[#F97316] text-[#050507] transition-colors duration-300';

  const handleLegacyHomeNavigate = (route: NavTab) => {
    if (route === 'lab') {
      onSelectInvestigateSubView('scanner');
      onSelectTab('investigate');
    } else if (route === 'home') {
      onSelectInvestigateSubView('briefs');
      onSelectTab('investigate');
    } else if (route === 'archive') {
      onSelectArchiveSubTab('vault');
      onSelectTab('archive');
    } else if (route === 'record') {
      onSelectArchiveSubTab('record');
      onSelectTab('archive');
    } else if (route === 'three-step') {
      onSelectMethodSubTab('three-step');
      onSelectTab('method');
    } else if (route === 'methodology') {
      onSelectMethodSubTab('policy');
      onSelectTab('method');
    } else if (route === 'benchmark') {
      onSelectWorkspaceSubTab('benchmarks');
      onSelectTab('workspace');
    } else if (route === 'partners') {
      onSelectWorkspaceSubTab('partners');
      onSelectTab('workspace');
    } else if (route === 'crossover') {
      switchEnvironment('landing');
    }
    if (isLab && route !== 'crossover') {
      setLabTab(route);
    }
  };

  const syncWorkspaceSection = (sec: WorkspaceSubTab) => {
    onSelectWorkspaceSubTab(sec);
    if (
      sec === 'overview' ||
      sec === 'workflows' ||
      sec === 'prompt-studio' ||
      sec === 'agent-setup'
    ) {
      setAvpSection(sec as AvpSection);
    }
  };

  return (
    <div className="space-y-6 min-w-0 max-w-full">
      {/* 1. INVESTIGATE TAB (Home / Paste & Scan Lab) */}
      {activeTab === 'investigate' && (
        <div className="space-y-6 min-w-0">
          {/* Compact Sub-View Toggle so Investigate is Hero-first while keeping HomePage briefs 1 tap away */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              role="tablist"
              aria-label="Investigate mode"
              className="inline-flex items-center p-1 rounded-full bg-[#111115] border border-white/10"
            >
              <button
                type="button"
                role="tab"
                aria-selected={investigateSubView === 'scanner'}
                onClick={() => onSelectInvestigateSubView('scanner')}
                className={`min-h-[44px] px-4 rounded-full text-xs font-jakarta font-bold whitespace-nowrap transition-colors ${
                  investigateSubView === 'scanner'
                    ? activePillClass
                    : 'text-[#B4B4BE] hover:text-white'
                }`}
              >
                Live Token &amp; Wallet Scanner
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={investigateSubView === 'briefs'}
                onClick={() => onSelectInvestigateSubView('briefs')}
                className={`min-h-[44px] px-4 rounded-full text-xs font-jakarta font-bold whitespace-nowrap transition-colors ${
                  investigateSubView === 'briefs'
                    ? activePillClass
                    : 'text-[#B4B4BE] hover:text-white'
                }`}
              >
                Research Overview
              </button>
            </div>

            {!isLab && (
              <button
                type="button"
                onClick={() => {
                  syncWorkspaceSection('prompt-studio');
                  onSelectTab('workspace');
                }}
                className="min-h-[44px] px-4 rounded-full border border-[#E06C47]/50 bg-[#E06C47]/10 hover:bg-[#E06C47]/20 text-xs font-jakarta font-bold text-[#F5B099] inline-flex items-center gap-1.5 transition-colors"
              >
                <Terminal className="w-3.5 h-3.5 text-[#E06C47]" />
                <span>Open Agent Studio</span>
              </button>
            )}
          </div>

          {investigateSubView === 'scanner' ? (
            <DiagnosticLabPage
              accentSide={side}
              onOpenGuide={onOpenGuide}
              deepLinkScanId={deepLinkScanId}
              deepLinkInput={deepLinkInput}
            />
          ) : (
            <HomePage
              bookmarkedIds={bookmarkedIds}
              onToggleBookmark={toggleBookmark}
              onOpenDoc={onSelectDoc}
              onNavigate={handleLegacyHomeNavigate}
              onOpenGuide={onOpenGuide}
            />
          )}
        </div>
      )}

      {/* 2. ARCHIVE TAB (Vault, Saved Teardowns, Track Record) */}
      {activeTab === 'archive' && (
        <div className="space-y-6 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              role="tablist"
              aria-label="Archive sections"
              className="inline-flex items-center p-1 rounded-full bg-[#111115] border border-white/10"
            >
              <button
                type="button"
                role="tab"
                aria-selected={archiveSubTab === 'vault'}
                onClick={() => onSelectArchiveSubTab('vault')}
                className={`min-h-[44px] px-4 rounded-full text-xs font-jakarta font-bold whitespace-nowrap transition-colors ${
                  archiveSubTab === 'vault'
                    ? activePillClass
                    : 'text-[#B4B4BE] hover:text-white'
                }`}
              >
                Vault &amp; Teardowns
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={archiveSubTab === 'record'}
                onClick={() => onSelectArchiveSubTab('record')}
                className={`min-h-[44px] px-4 rounded-full text-xs font-jakarta font-bold whitespace-nowrap transition-colors ${
                  archiveSubTab === 'record'
                    ? activePillClass
                    : 'text-[#B4B4BE] hover:text-white'
                }`}
              >
                Track Record Log
              </button>
            </div>
          </div>

          {archiveSubTab === 'vault' ? (
            <ArchivePage
              bookmarkedIds={bookmarkedIds}
              syncLoading={syncLoading}
              syncError={syncError}
              onRetrySync={retrySync}
              onToggleBookmark={toggleBookmark}
              onOpenDoc={onSelectDoc}
              onOpenLab={() => {
                onSelectInvestigateSubView('scanner');
                onSelectTab('investigate');
              }}
            />
          ) : (
            <RecordPage
              isPublicView={isPublicRecordView}
              onSetPublicView={setPublicRecordView}
            />
          )}
        </div>
      )}

      {/* 3. WORKSPACE TAB (Builders, AI Agents, Benchmarks, Ecosystem/Bot) */}
      {activeTab === 'workspace' && (
        <div className="space-y-6 min-w-0">
          {/* Sub-navigation bar across all Workspace modules */}
          <div
            role="tablist"
            aria-label="Workspace modules"
            className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-2xl bg-[#111115] border border-white/10"
          >
            {(
              [
                { id: 'overview', label: 'Agent Overview' },
                { id: 'workflows', label: 'Workflows' },
                { id: 'prompt-studio', label: 'Prompt Studio' },
                { id: 'agent-setup', label: 'Agent Setup' },
                { id: 'benchmarks', label: 'Benchmarks' },
                { id: 'partners', label: 'Ecosystem & Bot' },
              ] as { id: WorkspaceSubTab; label: string }[]
            ).map((sub) => {
              const active = workspaceSubTab === sub.id;
              return (
                <button
                  key={sub.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => syncWorkspaceSection(sub.id)}
                  className={`min-h-[44px] px-3.5 rounded-xl text-xs font-jakarta font-bold whitespace-nowrap transition-colors ${
                    active ? activePillClass : 'text-[#B4B4BE] hover:text-white'
                  }`}
                >
                  {sub.label}
                </button>
              );
            })}
          </div>

          {/* AGENT OVERVIEW SUB-VIEW */}
          {workspaceSubTab === 'overview' && (
            <div className="space-y-8 min-w-0">
              <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                <div className="lg:col-span-7 rounded-[24px] avp-grid-bg bg-[#111115] border border-white/10 p-5 sm:p-8 flex flex-col justify-between gap-6 min-w-0">
                  <div className="space-y-3 min-w-0">
                    <p
                      className="font-mono-handle text-xs uppercase tracking-[0.18em]"
                      style={{ color: accentHex }}
                    >
                      Avp100x.ai · Agent Workspace
                    </p>
                    <h1 className="font-jakarta font-extrabold text-[clamp(1.75rem,4vw,3rem)] leading-[1.08] tracking-tight text-white [text-wrap:balance]">
                      Production agent systems with an isolated forensic lab.
                    </h1>
                    <p className="text-sm sm:text-base text-[#D4D4D8] leading-relaxed max-w-2xl">
                      Design repeatable AI workflows, test live prompts against the Gemini API proxy, and generate workspace specifications—then screen contracts on Investigate without losing your draft.
                    </p>
                  </div>

                  <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3">
                    <button
                      type="button"
                      onClick={() => syncWorkspaceSection('prompt-studio')}
                      className="min-h-[46px] px-6 rounded-full bg-[#E06C47] hover:bg-[#ea7d5a] text-[#09090B] font-jakarta font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                    >
                      <Terminal className="w-4 h-4" />
                      <span>Open Prompt Studio</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => syncWorkspaceSection('agent-setup')}
                      className="min-h-[46px] px-5 rounded-full border border-white/20 hover:border-[#E06C47] text-white font-medium text-sm inline-flex items-center justify-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E06C47]"
                    >
                      <Wand2 className="w-4 h-4 text-[#E06C47]" />
                      <span>Configure Agent Setup</span>
                    </button>
                  </div>
                </div>

                {/* Sandbox Bridge Visual Card */}
                <div className="lg:col-span-5 rounded-[24px] bg-[#111115] border border-white/10 overflow-hidden flex flex-col min-w-0">
                  <div className="relative h-44 sm:h-52 bg-[#070709] border-b border-white/10 overflow-hidden">
                    {!brandKitFailed ? (
                      <img
                        src="/assets/aistudio/1797266601174_5974abcb.jpg"
                        alt="AVP100x and Toxicology Archive Brand System"
                        referrerPolicy="no-referrer"
                        onError={() => setBrandKitFailed(true)}
                        className="w-full h-full object-cover object-center"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-gradient-to-r from-[#1A0E0B] to-[#1A0808]">
                        <CrownIcon className="w-14 h-14 stroke-[#E06C47]" />
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-[#111115] via-transparent to-transparent" />
                  </div>

                  <div className="p-5 sm:p-6 flex-1 flex flex-col justify-between gap-4 min-w-0">
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#B4B4BE]">
                        <span className="font-medium" style={{ color: accentHex }}>
                          Forensic Handoff · {viewingMode === 'here' ? 'HERE Mode' : 'THERE Mode'}
                        </span>
                        {(scans.length > 0 || watchlist.length > 0) && (
                          <span className="font-mono-handle text-[11px] text-[#D4D4D8]">
                            {scans.length} scans · {watchlist.length} watched
                          </span>
                        )}
                      </div>
                      <h2 className="font-jakarta font-bold text-xl text-white">
                        Controlled Scanner &amp; Benchmark Handoff
                      </h2>
                      <p className="text-sm text-[#D4D4D8] leading-relaxed">
                        Resume token checks, verify benchmark precision/recall, or review public hash-chained records seamlessly.
                      </p>
                    </div>

                    {latestScan && (
                      <button
                        type="button"
                        onClick={() =>
                          requestLabTransition({
                            title: `Resume "${latestScan.input}" in Investigate`,
                            description:
                              'Re-open your latest saved token scan inside the 5-stage scanner workspace.',
                            labTab: 'lab',
                            scanInput: latestScan.input,
                          })
                        }
                        className="w-full min-h-[44px] rounded-xl bg-[#070709] border border-white/15 hover:border-[#E62B2B]/65 px-3.5 py-2.5 flex items-center justify-between gap-3 text-left transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="text-[11px] font-mono-handle text-[#B4B4BE]">
                            Latest Scan ·{' '}
                            {latestScan.verdict === 'SAFE_LOOKING'
                              ? 'SAFE-LOOKING'
                              : latestScan.verdict}
                          </div>
                          <div className="text-sm font-semibold text-white truncate">
                            {latestScan.input}
                          </div>
                        </div>
                        <span className="text-xs font-mono-handle text-[#FF554A] inline-flex items-center gap-1 shrink-0">
                          <span>Resume</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </span>
                      </button>
                    )}

                    <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          onSelectInvestigateSubView('scanner');
                          onSelectTab('investigate');
                        }}
                        className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#191920] border border-[#E62B2B]/55 hover:bg-[#E62B2B] text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                      >
                        <FlaskConical className="w-4 h-4 shrink-0" />
                        <span>Open Investigate</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => syncWorkspaceSection('benchmarks')}
                        className="min-h-[44px] px-4 rounded-xl bg-white/5 border border-white/15 hover:border-white/40 text-white text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <span>Benchmarks</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </section>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <button
                  type="button"
                  onClick={() => syncWorkspaceSection('workflows')}
                  className="text-left rounded-2xl bg-[#111115] border border-white/10 hover:border-[#E06C47]/60 p-5 space-y-2.5 transition-colors"
                >
                  <BookMarked className="w-5 h-5 text-[#E06C47]" />
                  <h3 className="font-jakarta font-bold text-lg text-white">
                    01. Production Workflows
                  </h3>
                  <p className="text-sm text-[#B4B4BE] leading-relaxed">
                    Reusable agent blueprints ready to load into Prompt Studio or verify live.
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => syncWorkspaceSection('prompt-studio')}
                  className="text-left rounded-2xl bg-[#111115] border border-white/10 hover:border-[#E06C47]/60 p-5 space-y-2.5 transition-colors"
                >
                  <Terminal className="w-5 h-5 text-[#E06C47]" />
                  <h3 className="font-jakarta font-bold text-lg text-white">
                    02. Live Prompt Studio
                  </h3>
                  <p className="text-sm text-[#B4B4BE] leading-relaxed">
                    Draft, run, save presets, and inspect history via server-side Gemini inference.
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => syncWorkspaceSection('agent-setup')}
                  className="text-left rounded-2xl bg-[#111115] border border-white/10 hover:border-[#E06C47]/60 p-5 space-y-2.5 transition-colors"
                >
                  <Wand2 className="w-5 h-5 text-[#E06C47]" />
                  <h3 className="font-jakarta font-bold text-lg text-white">
                    03. Agent Configurator
                  </h3>
                  <p className="text-sm text-[#B4B4BE] leading-relaxed">
                    Three-step workspace spec generator producing structured CLAUDE.md rules.
                  </p>
                </button>
              </div>
            </div>
          )}

          {/* WORKFLOWS SUB-VIEW */}
          {workspaceSubTab === 'workflows' && (
            <section className="space-y-6 min-w-0">
              <div className="space-y-1.5">
                <h1 className="font-jakarta font-bold text-2xl sm:text-3xl text-white">
                  Production Agent Workflows
                </h1>
                <p className="text-sm sm:text-base text-[#B4B4BE]">
                  Load any workflow directly into Prompt Studio or launch its sandbox check inside Investigate.
                </p>
              </div>

              <div className="space-y-4">
                {WORKFLOW_TEMPLATES.map((wf) => (
                  <div
                    key={wf.id}
                    className="rounded-2xl bg-[#111115] border border-white/10 p-4 sm:p-6 space-y-4 min-w-0"
                  >
                    <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                      <div className="space-y-1 min-w-0">
                        <div className="text-xs font-mono-handle" style={{ color: accentHex }}>
                          {wf.category}
                        </div>
                        <h2 className="font-jakarta font-bold text-xl text-white">{wf.title}</h2>
                        <p className="text-sm text-[#D4D4D8]">{wf.summary}</p>
                      </div>

                      <div className="flex flex-wrap gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleCopy(wf.id, wf.prompt)}
                          className="min-h-[44px] px-4 rounded-full border border-white/15 hover:border-white/40 text-xs font-medium text-white inline-flex items-center gap-1.5"
                        >
                          {copiedId === wf.id ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-[#E06C47]" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5 text-[#E06C47]" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setPromptDraft(wf.prompt);
                            syncWorkspaceSection('prompt-studio');
                          }}
                          className="min-h-[44px] px-4 rounded-full bg-[#E06C47] hover:bg-[#ea7d5a] text-[#09090B] text-xs font-bold inline-flex items-center gap-1.5"
                        >
                          <span>Load in Studio</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            requestLabTransition({
                              title: `Verify ${wf.sandboxScanExample} in Scanner`,
                              description: `Initiate transition into live diagnostics for ${wf.sandboxScanExample}.`,
                              labTab: 'lab',
                              scanInput: wf.sandboxScanExample,
                            })
                          }
                          className="min-h-[44px] px-4 rounded-full bg-[#191920] border border-[#E62B2B]/55 hover:bg-[#E62B2B] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                        >
                          <FlaskConical className="w-3.5 h-3.5" />
                          <span>Test in Scanner</span>
                        </button>
                      </div>
                    </div>

                    <pre className="text-xs font-mono-handle text-[#D4D4D8] bg-[#070709] border border-white/10 rounded-xl p-4 overflow-x-auto whitespace-pre-wrap break-words">
                      {wf.prompt}
                    </pre>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* PROMPT STUDIO SUB-VIEW */}
          {workspaceSubTab === 'prompt-studio' && (
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start min-w-0">
              <form
                onSubmit={handleRunStudio}
                className="lg:col-span-8 rounded-2xl bg-[#111115] border border-white/10 p-4 sm:p-6 space-y-5 min-w-0"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h1 className="font-jakarta font-bold text-2xl text-white">Prompt Studio</h1>
                    <p className="text-sm text-[#B4B4BE] mt-0.5">
                      Draft stays saved in your session across Toxicology and Avp100x switches.
                    </p>
                  </div>

                  <label className="flex items-center gap-2 text-xs text-[#D4D4D8]">
                    <span className="font-mono-handle shrink-0">Model</span>
                    <select
                      value={model}
                      onChange={(e) => setModel(e.target.value as PromptModel)}
                      className="min-h-[44px] rounded-lg bg-[#070709] border border-white/15 px-3 text-base sm:text-xs text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E06C47]"
                    >
                      <option value="gemini-4-hydrogen">gemini-4-hydrogen</option>
                      <option value="gemini-3.1-flash-lite">gemini-3.1-flash-lite</option>
                    </select>
                  </label>
                </div>

                <textarea
                  value={promptDraft}
                  onChange={(e) => setPromptDraft(e.target.value)}
                  rows={6}
                  aria-label="Prompt Studio system instruction"
                  className="w-full min-w-0 rounded-xl bg-[#070709] border border-white/15 p-4 text-base sm:text-sm text-white placeholder:text-[#71717A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E06C47]"
                  placeholder="Write a structured prompt or workflow test..."
                />

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex flex-wrap gap-2">
                    {WORKFLOW_TEMPLATES.map((wf) => (
                      <button
                        key={wf.id}
                        type="button"
                        onClick={() => setPromptDraft(wf.prompt)}
                        className="min-h-[44px] px-3 rounded-lg bg-white/5 border border-white/10 hover:border-[#E06C47]/60 text-xs text-[#D4D4D8]"
                      >
                        {wf.category}
                      </button>
                    ))}
                    <button
                      type="button"
                      disabled={!promptDraft.trim()}
                      onClick={() => setPresetSaveOpen((prev) => !prev)}
                      className="min-h-[44px] px-3 rounded-lg border border-[#E06C47]/50 hover:bg-[#E06C47]/15 disabled:opacity-40 text-xs font-medium text-[#F5B099] inline-flex items-center gap-1.5"
                    >
                      <BookmarkPlus className="w-3.5 h-3.5" />
                      <span>Save Preset</span>
                    </button>
                  </div>

                  <button
                    type="submit"
                    disabled={studioLoading || !promptDraft.trim()}
                    className="w-full sm:w-auto min-h-[48px] px-6 rounded-full bg-[#E06C47] hover:bg-[#ea7d5a] disabled:opacity-50 text-[#09090B] font-jakarta font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors"
                  >
                    {studioLoading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Executing...</span>
                      </>
                    ) : (
                      <>
                        <Send className="w-4 h-4" />
                        <span>Run Prompt</span>
                      </>
                    )}
                  </button>
                </div>

                {presetSaveOpen && (
                  <div className="rounded-xl bg-[#070709] border border-[#E06C47]/40 p-4 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <input
                        type="text"
                        value={presetTitle}
                        onChange={(e) => setPresetTitle(e.target.value)}
                        placeholder="Preset title..."
                        aria-label="Preset title"
                        className="sm:col-span-2 min-h-[44px] rounded-lg bg-[#111115] border border-white/15 px-3 text-base sm:text-sm text-white placeholder:text-[#71717A]"
                      />
                      <input
                        type="text"
                        value={presetCategory}
                        onChange={(e) => setPresetCategory(e.target.value)}
                        placeholder="Category"
                        aria-label="Preset category"
                        className="min-h-[44px] rounded-lg bg-[#111115] border border-white/15 px-3 text-base sm:text-sm text-white placeholder:text-[#71717A]"
                      />
                    </div>
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setPresetSaveOpen(false)}
                        className="min-h-[44px] px-4 rounded-lg border border-white/15 text-xs text-[#D4D4D8] hover:text-white"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleSavePreset()}
                        className="min-h-[44px] px-4 rounded-lg bg-[#E06C47] hover:bg-[#ea7d5a] text-[#09090B] text-xs font-bold"
                      >
                        Save Preset
                      </button>
                    </div>
                  </div>
                )}

                {presetNotice && (
                  <p role="status" className="text-xs font-mono-handle text-[#F5B099]">
                    {presetNotice}
                  </p>
                )}

                {studioError && (
                  <div
                    role="alert"
                    className="rounded-xl border border-[#E06C47]/50 bg-[#E06C47]/10 p-3.5 text-sm text-[#FDB8A1]"
                  >
                    {studioError}
                  </div>
                )}

                {studioOutput && (
                  <div className="rounded-xl bg-[#070709] border border-white/15 p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-handle text-xs text-[#E06C47]">Response</span>
                      <button
                        type="button"
                        onClick={() => handleCopy('studio-out', studioOutput)}
                        className="min-h-[44px] px-3.5 rounded-full border border-white/15 text-xs text-white inline-flex items-center gap-1.5"
                      >
                        {copiedId === 'studio-out' ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-[#E06C47]" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5 text-[#E06C47]" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    </div>
                    <div className="text-sm text-[#E4E4E7] whitespace-pre-wrap leading-relaxed break-words">
                      {studioOutput}
                    </div>
                  </div>
                )}
              </form>

              <aside className="lg:col-span-4 space-y-5 min-w-0">
                <div className="rounded-2xl bg-[#111115] border border-white/10 p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div
                      role="tablist"
                      aria-label="Prompt Studio library"
                      className="inline-flex rounded-lg bg-[#070709] p-0.5 border border-white/10"
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={studioSideTab === 'presets'}
                        onClick={() => setStudioSideTab('presets')}
                        className={`min-h-[44px] px-3 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                          studioSideTab === 'presets'
                            ? 'bg-[#E06C47] text-[#09090B] font-semibold'
                            : 'text-[#B4B4BE] hover:text-white'
                        }`}
                      >
                        <BookMarked className="w-3.5 h-3.5" />
                        <span>Presets ({promptPresets.length})</span>
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={studioSideTab === 'history'}
                        onClick={() => setStudioSideTab('history')}
                        className={`min-h-[44px] px-3 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                          studioSideTab === 'history'
                            ? 'bg-[#E06C47] text-[#09090B] font-semibold'
                            : 'text-[#B4B4BE] hover:text-white'
                        }`}
                      >
                        <History className="w-3.5 h-3.5" />
                        <span>History ({promptHistory.length})</span>
                      </button>
                    </div>

                    {studioSideTab === 'history' && promptHistory.length > 0 && (
                      <button
                        type="button"
                        onClick={() => void clearPromptHistory()}
                        className="min-h-[44px] px-2.5 text-xs text-[#B4B4BE] hover:text-[#F5B099]"
                      >
                        Clear
                      </button>
                    )}
                  </div>

                  {studioSideTab === 'presets' ? (
                    promptPresets.length === 0 ? (
                      <p className="text-xs text-[#B4B4BE] leading-relaxed py-2">
                        No saved presets yet. Click <span className="text-white">Save Preset</span>{' '}
                        to keep reusable prompts{' '}
                        {cloudSynced ? 'synced across devices' : 'in this browser'}.
                      </p>
                    ) : (
                      <ul className="space-y-2 max-h-[280px] overflow-y-auto pr-1">
                        {promptPresets.map((preset) => (
                          <li
                            key={preset.id}
                            className="rounded-xl bg-[#070709] border border-white/10 hover:border-[#E06C47]/50 p-3 flex items-start justify-between gap-2"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setPromptDraft(preset.prompt);
                                setModel(preset.model);
                                setPresetNotice(`Loaded preset "${preset.title}".`);
                                window.setTimeout(() => setPresetNotice(null), 2000);
                              }}
                              className="min-w-0 flex-1 text-left"
                            >
                              <div className="text-[11px] font-mono-handle text-[#E06C47] truncate">
                                {preset.category} · {preset.model}
                              </div>
                              <div className="text-sm font-medium text-white truncate mt-0.5">
                                {preset.title}
                              </div>
                              <div className="text-xs text-[#B4B4BE] line-clamp-2 mt-0.5">
                                {preset.prompt}
                              </div>
                            </button>
                            <button
                              type="button"
                              aria-label={`Delete preset ${preset.title}`}
                              onClick={() => void removePromptPreset(preset.id)}
                              className="min-h-[44px] min-w-[44px] rounded-lg border border-white/10 hover:border-[#E06C47]/60 flex items-center justify-center text-[#B4B4BE] hover:text-[#F5B099] shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </li>
                        ))}
                      </ul>
                    )
                  ) : promptHistory.length === 0 ? (
                    <p className="text-xs text-[#B4B4BE] leading-relaxed py-2">
                      Executed prompts appear here so you can inspect or restore past runs.
                    </p>
                  ) : (
                    <ul className="space-y-2 max-h-[280px] overflow-y-auto pr-1">
                      {promptHistory.map((item) => (
                        <li
                          key={item.id}
                          className="rounded-xl bg-[#070709] border border-white/10 hover:border-[#E06C47]/50 p-3 flex items-start justify-between gap-2"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setPromptDraft(item.prompt);
                              setStudioOutput(item.response);
                              setModel(item.model);
                            }}
                            className="min-w-0 flex-1 text-left"
                          >
                            <div className="flex items-center gap-1.5 text-[11px] font-mono-handle text-[#B4B4BE]">
                              <Clock className="w-3 h-3 text-[#E06C47] shrink-0" />
                              <span className="truncate">
                                {new Date(item.createdAt).toLocaleString([], {
                                  month: 'short',
                                  day: 'numeric',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </span>
                            </div>
                            <div className="text-xs font-medium text-white line-clamp-2 mt-1">
                              {item.prompt}
                            </div>
                          </button>
                          <button
                            type="button"
                            aria-label="Delete history entry"
                            onClick={() => void removePromptRun(item.id)}
                            className="min-h-[44px] min-w-[44px] rounded-lg border border-white/10 hover:border-[#E06C47]/60 flex items-center justify-center text-[#B4B4BE] hover:text-[#F5B099] shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* Controlled Sandbox Handoff */}
                <div className="rounded-2xl bg-[#111115] border border-white/10 p-5 sm:p-6 space-y-4">
                  <div className="flex items-center gap-2 text-xs font-mono-handle text-[#FF554A] uppercase tracking-wider">
                    <FlaskConical className="w-4 h-4" />
                    <span>Scanner Handoff</span>
                  </div>
                  <h2 className="font-jakarta font-bold text-lg text-white">
                    Need live on-chain verification?
                  </h2>
                  <p className="text-sm text-[#B4B4BE] leading-relaxed">
                    Launch Investigate with any Solana mint, wallet, ticker, or handle without losing your prompt draft.
                  </p>

                  <label className="block space-y-1.5">
                    <span className="text-xs font-medium text-[#D4D4D8]">
                      Mint, Wallet, Ticker, or Handle
                    </span>
                    <input
                      type="text"
                      value={sandboxTokenInput}
                      onChange={(e) => setSandboxTokenInput(e.target.value)}
                      className="w-full min-h-[44px] rounded-xl bg-[#070709] border border-white/15 px-3 text-base sm:text-sm text-white"
                      placeholder="BONK or Solana mint / wallet"
                    />
                  </label>

                  <button
                    type="button"
                    onClick={() =>
                      requestLabTransition({
                        title: `Screen "${sandboxTokenInput || 'BONK'}" in Scanner`,
                        description:
                          'Pre-load your input inside the 5-stage 3D diagnostic scanner.',
                        labTab: 'lab',
                        scanInput: sandboxTokenInput.trim() || 'BONK',
                      })
                    }
                    className="w-full min-h-[44px] px-4 rounded-full bg-[#191920] border border-[#E62B2B]/70 hover:bg-[#E62B2B] text-white font-jakarta font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors"
                  >
                    <span>Open in Scanner</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </aside>
            </section>
          )}

          {/* AGENT SETUP SUB-VIEW */}
          {workspaceSubTab === 'agent-setup' && (
            <section className="max-w-3xl space-y-6 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="font-jakarta font-bold text-2xl sm:text-3xl text-white">
                    Agent Workspace Setup
                  </h1>
                  <p className="text-sm text-[#B4B4BE] mt-1">
                    Configure dual-environment rules and export a ready CLAUDE.md specification.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {([1, 2, 3] as const).map((step) => (
                    <button
                      key={step}
                      type="button"
                      onClick={() => setWizardStep(step)}
                      aria-label={`Wizard step ${step}`}
                      className={`min-h-[44px] px-3.5 rounded-full text-xs font-mono-handle font-bold transition-colors ${
                        wizardStep === step
                          ? 'bg-[#E06C47] text-[#09090B]'
                          : 'bg-[#151519] text-[#B4B4BE] border border-white/10'
                      }`}
                    >
                      Step 0{step}
                    </button>
                  ))}
                </div>
              </div>

              {wizardStep === 1 && (
                <div className="rounded-2xl bg-[#111115] border border-white/10 p-5 sm:p-6 space-y-5">
                  <label className="block space-y-2">
                    <span className="text-sm font-medium text-white">Workspace Title</span>
                    <input
                      type="text"
                      value={workspaceName}
                      onChange={(e) => setWorkspaceName(e.target.value)}
                      className="w-full min-h-[44px] rounded-xl bg-[#070709] border border-white/15 px-3.5 text-base sm:text-sm text-white"
                    />
                  </label>

                  <div className="space-y-2">
                    <span className="text-sm font-medium text-white block">Runtime Stack</span>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      {(['TypeScript + React', 'Next.js App Router', 'Solana Web3'] as const).map(
                        (stack) => (
                          <button
                            key={stack}
                            type="button"
                            onClick={() => setTargetStack(stack)}
                            className={`min-h-[44px] px-3.5 rounded-xl border text-xs font-medium text-left transition-colors ${
                              targetStack === stack
                                ? 'border-[#E06C47] bg-[#E06C47]/15 text-white'
                                : 'border-white/15 bg-[#070709] text-[#D4D4D8]'
                            }`}
                          >
                            {stack}
                          </button>
                        ),
                      )}
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => setWizardStep(2)}
                      className="min-h-[44px] px-5 rounded-full bg-[#E06C47] text-[#09090B] font-jakarta font-bold text-sm"
                    >
                      Next: Guardrails
                    </button>
                  </div>
                </div>
              )}

              {wizardStep === 2 && (
                <div className="rounded-2xl bg-[#111115] border border-white/10 p-5 sm:p-6 space-y-4">
                  <label className="min-h-[44px] flex items-center gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={strictRules}
                      onChange={(e) => setStrictRules(e.target.checked)}
                      className="w-5 h-5 accent-[#E06C47] shrink-0"
                    />
                    <span className="text-sm text-[#E4E4E7]">
                      Enforce strict non-hallucination abstention when telemetry is missing
                    </span>
                  </label>

                  <label className="min-h-[44px] flex items-center gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={labVerifyEnabled}
                      onChange={(e) => setLabVerifyEnabled(e.target.checked)}
                      className="w-5 h-5 accent-[#E06C47] shrink-0"
                    />
                    <span className="text-sm text-[#E4E4E7]">
                      Route adversarial contract diagnostics through Companion Lab (/lab)
                    </span>
                  </label>

                  <div className="flex justify-between pt-2">
                    <button
                      type="button"
                      onClick={() => setWizardStep(1)}
                      className="min-h-[44px] px-4 rounded-full border border-white/15 text-sm text-[#D4D4D8]"
                    >
                      Back
                    </button>
                    <button
                      type="button"
                      onClick={() => setWizardStep(3)}
                      className="min-h-[44px] px-5 rounded-full bg-[#E06C47] text-[#09090B] font-jakarta font-bold text-sm"
                    >
                      Generate Specification
                    </button>
                  </div>
                </div>
              )}

              {wizardStep === 3 && (
                <div className="rounded-2xl bg-[#111115] border border-white/10 p-5 sm:p-6 space-y-4">
                  <pre className="text-xs font-mono-handle text-[#E4E4E7] bg-[#070709] border border-white/10 rounded-xl p-4 overflow-x-auto whitespace-pre-wrap break-words">
                    {generatedSpec}
                  </pre>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => setWizardStep(2)}
                      className="min-h-[44px] px-4 rounded-full border border-white/15 text-sm text-[#D4D4D8]"
                    >
                      Edit Guardrails
                    </button>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => handleCopy('wizard-spec', generatedSpec)}
                        className="min-h-[44px] px-4 rounded-full border border-white/15 text-sm text-white inline-flex items-center gap-1.5"
                      >
                        {copiedId === 'wizard-spec' ? (
                          <>
                            <Check className="w-4 h-4 text-[#E06C47]" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-4 h-4 text-[#E06C47]" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={handleDownloadSpec}
                        className="min-h-[44px] px-5 rounded-full bg-[#E06C47] text-[#09090B] font-jakarta font-bold text-sm inline-flex items-center gap-2"
                      >
                        <Download className="w-4 h-4" />
                        <span>Download CLAUDE.md</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </section>
          )}

          {/* BENCHMARKS SUB-VIEW */}
          {workspaceSubTab === 'benchmarks' && <BenchmarkPage />}

          {/* ECOSYSTEM & BOT SUB-VIEW */}
          {workspaceSubTab === 'partners' && <PartnersPage />}
        </div>
      )}

      {/* 4. METHOD TAB (3-Step Filter & "Could Not Check" Policy) */}
      {activeTab === 'method' && (
        <div className="space-y-6 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              role="tablist"
              aria-label="Methodology and filter sections"
              className="inline-flex items-center p-1 rounded-full bg-[#111115] border border-white/10"
            >
              <button
                type="button"
                role="tab"
                aria-selected={methodSubTab === 'policy'}
                onClick={() => onSelectMethodSubTab('policy')}
                className={`min-h-[44px] px-4 rounded-full text-xs font-jakarta font-bold whitespace-nowrap transition-colors ${
                  methodSubTab === 'policy'
                    ? activePillClass
                    : 'text-[#B4B4BE] hover:text-white'
                }`}
              >
                &ldquo;Could Not Check&rdquo; &amp; Rules
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={methodSubTab === 'three-step'}
                onClick={() => onSelectMethodSubTab('three-step')}
                className={`min-h-[44px] px-4 rounded-full text-xs font-jakarta font-bold whitespace-nowrap transition-colors ${
                  methodSubTab === 'three-step'
                    ? activePillClass
                    : 'text-[#B4B4BE] hover:text-white'
                }`}
              >
                3-Step Filter &amp; Scorecard
              </button>
            </div>
          </div>

          {methodSubTab === 'policy' ? (
            <MethodologyPage />
          ) : (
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
        </div>
      )}

      {/* RELEASES VIEW (Opened from Account Dropdown) */}
      {activeTab === 'releases' && (
        <section className="max-w-3xl space-y-5 min-w-0">
          <div className="space-y-1">
            <p className="font-mono-handle text-xs uppercase tracking-wider" style={{ color: accentHex }}>
              Platform Changelog · Rules v{RULES_VERSION}
            </p>
            <h1 className="font-jakarta font-bold text-2xl sm:text-3xl text-white">
              Platform Releases
            </h1>
            <p className="text-sm text-[#B4B4BE]">
              Toxicology Archive and Avp100x Lab architecture milestones.
            </p>
          </div>
          <div className="space-y-3">
            {RELEASE_LOG.map((entry) => (
              <div
                key={entry.title}
                className="rounded-2xl bg-[#111115] border border-white/10 p-5 space-y-1.5"
              >
                <div className="flex items-center gap-2 text-xs font-mono-handle" style={{ color: accentHex }}>
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  <span>{entry.tag}</span>
                </div>
                <h2 className="font-jakarta font-bold text-lg text-white">{entry.title}</h2>
                <p className="text-sm text-[#D4D4D8] leading-relaxed">{entry.summary}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* ADMIN VIEW (Strictly gated behind verified admin login) */}
      {activeTab === 'admin' && (
        <section className="space-y-4 sm:space-y-5 min-w-0">
          {!isVerifiedAdmin ? (
            <div className="max-w-lg mx-auto rounded-2xl bg-[#0D0D12] border border-white/10 p-6 sm:p-8 text-center space-y-4">
              <div
                className="w-12 h-12 rounded-2xl mx-auto flex items-center justify-center border border-white/15 bg-[#050507]"
                style={{ color: accentHex }}
              >
                <Lock className="w-5 h-5" />
              </div>
              <div className="space-y-1.5">
                <p
                  className="font-mono-handle text-[11px] uppercase tracking-wider font-bold"
                  style={{ color: accentHex }}
                >
                  Admin Access Required
                </p>
                <h1 className="font-jakarta font-bold text-xl sm:text-2xl text-white">
                  {user ? 'Account Not Authorized' : 'Sign in to Open Admin Studio'}
                </h1>
                <p className="text-sm text-[#A1A1AA] leading-relaxed">
                  {user
                    ? `Signed in as ${user.email}. Daily X Post Studio and Admin Benchmark tools are restricted to the verified admin account.`
                    : 'Sign in with the verified admin Google account to access the context-aware Daily X Post Studio and Benchmark Console.'}
                </p>
              </div>
              <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-1">
                {!user && (
                  <button
                    type="button"
                    onClick={() => void signIn()}
                    className={`w-full sm:w-auto min-h-[44px] px-5 rounded-xl font-jakarta font-bold text-xs inline-flex items-center justify-center gap-2 ${
                      isLab ? 'text-white' : 'text-[#050507]'
                    }`}
                    style={{ backgroundColor: accentHex }}
                  >
                    Sign in with Google
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onSelectTab('investigate')}
                  className="w-full sm:w-auto min-h-[44px] px-5 rounded-xl border border-white/15 hover:border-white/35 text-xs font-jakarta font-semibold text-white"
                >
                  Return to Investigate
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Compact Admin Header (hides long description on mobile) */}
              <div className="rounded-2xl bg-[#0D0D12] border border-white/10 p-4 sm:p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-0.5 min-w-0">
                    <div
                      className="flex items-center gap-1.5 text-[11px] font-mono-handle uppercase tracking-wider font-bold"
                      style={{ color: accentHex }}
                    >
                      <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                      <span>Admin Studio · {user?.email}</span>
                    </div>
                    <h1 className="font-jakarta font-bold text-xl sm:text-2xl text-white">
                      Control &amp; Publishing Desk
                    </h1>
                    <p className="hidden sm:block text-xs text-[#A1A1AA]">
                      Publish context-aware 3-slot daily X campaigns for @toxicologyavp and @Avp100x, or audit benchmark precision and Cloud Vault records.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={refreshCloudVault}
                      className="min-h-[44px] px-3.5 rounded-xl border border-white/15 hover:border-white/35 bg-[#050507] text-xs font-jakarta font-semibold text-white inline-flex items-center gap-1.5"
                    >
                      <span>Refresh Vault</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectArchiveSubTab('record');
                        onSelectTab('archive');
                      }}
                      className="hidden sm:inline-flex min-h-[44px] px-3.5 rounded-xl border border-white/15 hover:border-white/35 bg-[#050507] text-xs font-jakarta font-semibold text-white items-center gap-1.5"
                    >
                      <span>Track Record</span>
                    </button>
                  </div>
                </div>

                {/* Compact Vault Counters */}
                <div className="grid grid-cols-4 gap-2 pt-1">
                  {[
                    { label: 'Scans', val: scans.length },
                    { label: 'Watch', val: watchlist.length },
                    { label: 'Saved', val: bookmarkedIds.size },
                    { label: 'Audits', val: audits.length },
                  ].map((stat) => (
                    <div
                      key={stat.label}
                      className="rounded-xl bg-[#050507] border border-white/10 px-2.5 py-2 text-center sm:text-left"
                    >
                      <span className="text-[10px] font-mono-handle uppercase text-[#A1A1AA] block">
                        {stat.label}
                      </span>
                      <span className="text-base sm:text-lg font-jakarta font-bold text-white tabular-nums">
                        {stat.val}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Two-Tab Admin Board: Daily X Posts | Benchmark */}
              <div className="flex items-center justify-between gap-2">
                <div
                  role="tablist"
                  aria-label="Admin sections"
                  className="inline-flex items-center p-1 rounded-2xl bg-[#0D0D12] border border-white/10"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={adminSubTab === 'posts'}
                    onClick={() => setAdminSubTab('posts')}
                    className={`min-h-[44px] px-4 rounded-xl text-xs font-jakarta font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors duration-300 ${
                      adminSubTab === 'posts'
                        ? activePillClass
                        : 'text-[#B4B4BE] hover:text-white'
                    }`}
                  >
                    <Megaphone className="w-3.5 h-3.5" />
                    <span>Daily X Posts</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={adminSubTab === 'benchmark'}
                    onClick={() => setAdminSubTab('benchmark')}
                    className={`min-h-[44px] px-4 rounded-xl text-xs font-jakarta font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors duration-300 ${
                      adminSubTab === 'benchmark'
                        ? activePillClass
                        : 'text-[#B4B4BE] hover:text-white'
                    }`}
                  >
                    <Bot className="w-3.5 h-3.5" />
                    <span>Benchmark</span>
                  </button>
                </div>
              </div>

              {adminSubTab === 'posts' ? (
                <AdminDailyPostStudio
                  side={side}
                  onSyncSide={(target) => {
                    switchEnvironment(target, { unifiedTab: 'admin' });
                  }}
                />
              ) : (
                <BenchmarkPage />
              )}
            </>
          )}
        </section>
      )}

      {/* Controlled Lab Handoff Confirmation Dialog */}
      {pendingHandoff && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="handoff-title"
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setPendingHandoff(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-[#0D0D11] border border-[#E62B2B]/55 p-6 space-y-4 shadow-[0_0_50px_rgba(230,43,43,0.2)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-mono-handle text-[#FF554A] uppercase tracking-wider">
                <ShieldAlert className="w-4 h-4" />
                <span>Switching to Scanner</span>
              </div>
              <button
                type="button"
                onClick={() => setPendingHandoff(null)}
                aria-label="Cancel transition"
                className="min-h-[44px] min-w-[44px] rounded-full border border-white/15 flex items-center justify-center text-[#B4B4BE] hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <h2 id="handoff-title" className="font-jakarta font-bold text-xl text-white">
                {pendingHandoff.title}
              </h2>
              <p className="text-sm text-[#D4D4D8] leading-relaxed">
                {pendingHandoff.description}
              </p>
            </div>

            <label className="min-h-[44px] flex items-center gap-2.5 text-xs text-[#D4D4D8] cursor-pointer">
              <input
                type="checkbox"
                checked={skipHandoffConfirm}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setSkipHandoffConfirm(checked);
                  try {
                    if (checked) window.sessionStorage.setItem('avp_skip_lab_confirm', '1');
                    else window.sessionStorage.removeItem('avp_skip_lab_confirm');
                  } catch {
                    // Ignore storage restriction
                  }
                }}
                className="w-4 h-4 accent-[#E62B2B]"
              />
              <span>Skip this confirmation for the rest of this session</span>
            </label>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setPendingHandoff(null)}
                className="min-h-[44px] px-4 rounded-full border border-white/15 text-xs font-medium text-[#D4D4D8] hover:text-white"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmLabTransition}
                className="min-h-[44px] px-5 rounded-full bg-[#E62B2B] hover:bg-[#ff3b3b] text-white font-heading font-bold text-xs sm:text-sm inline-flex items-center gap-2"
              >
                <FlaskConical className="w-4 h-4" />
                <span>Open Scanner</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
