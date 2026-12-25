import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookmarkPlus,
  BookMarked,
  Check,
  Clock,
  Compass,
  Copy,
  Download,
  FlaskConical,
  History,
  Loader2,
  Moon,
  Send,
  ShieldAlert,
  Sparkles,
  Sun,
  Terminal,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import { useEnvironment } from '../context/EnvironmentContext';
import { useCloudVault } from '../context/CloudVaultContext';
import { CrownIcon } from '../components/ui/CrownIcon';
import { EnvironmentQuickSwitcher } from '../components/EnvironmentQuickSwitcher';
import { PWAInstallButton } from '../components/PWAInstallButton';
import type { AvpSection, NavTab, PromptModel, ViewingMode } from '../types';

interface AvpEnvironmentProps {
  onOpenGuide?: () => void;
}

interface PendingLabHandoff {
  title: string;
  description: string;
  labTab: NavTab;
  scanInput?: string;
}

const AVP_SECTIONS: { id: AvpSection; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'workflows', label: 'Workflows' },
  { id: 'prompt-studio', label: 'Prompt Studio' },
  { id: 'agent-setup', label: 'Agent Setup' },
  { id: 'releases', label: 'Releases' },
];

const WORKFLOW_TEMPLATES = [
  {
    id: 'sol-triage',
    category: 'On-Chain Verification',
    title: '01. Solana Authority & Liquidity Triage',
    summary: 'Deterministic token screening checklist separating verified facts from unverified flags.',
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
    summary: 'Compresses whitepapers and governance proposals into an analytical 3-Step risk memo.',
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
    summary: 'Pre-ship verification guardrails for TypeScript API routes, secrets, and strict UI states.',
    sandboxScanExample: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',
    prompt: `Inspect the deployment readiness checklist:
- Server secrets stay in process.env only
- Explicit empty, loading, and error states on all routes
- Zero breaking changes to existing navigation routes.`,
  },
];

const RELEASE_LOG = [
  {
    tag: 'SYSTEM V1.0',
    title: 'Dual-Environment Split-Screen Architecture',
    summary:
      'Separated AVP100x (/avp100x primary destination) from Companion Lab (/lab experimental sandbox) via the interactive Crest and Three.js veil.',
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
      'Executes production workflow prompts securely through /api/gemini/chat while keeping session drafts intact across Lab handoffs.',
  },
];

export const AvpEnvironment: React.FC<AvpEnvironmentProps> = ({ onOpenGuide }) => {
  const {
    avpSection,
    setAvpSection,
    viewingMode,
    setViewingMode,
    promptDraft,
    setPromptDraft,
    wizardStep,
    setWizardStep,
    switchEnvironment,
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
  } = useCloudVault();

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [model, setModel] = useState<PromptModel>('gemini-4-hydrogen');
  const [studioOutput, setStudioOutput] = useState<string>('');
  const [studioError, setStudioError] = useState<string | null>(null);
  const [studioLoading, setStudioLoading] = useState(false);

  const [presetSaveOpen, setPresetSaveOpen] = useState(false);
  const [presetTitle, setPresetTitle] = useState('');
  const [presetCategory, setPresetCategory] = useState('Custom');
  const [presetNotice, setPresetNotice] = useState<string | null>(null);
  const [studioSideTab, setStudioSideTab] = useState<'presets' | 'history'>('presets');

  const [workspaceName, setWorkspaceName] = useState('AVP100x Production Team');
  const [targetStack, setTargetStack] = useState<'TypeScript + React' | 'Next.js App Router' | 'Solana Web3'>('TypeScript + React');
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
  const [avpTheme, setAvpTheme] = useState<'dark' | 'light'>(() => {
    try {
      return window.localStorage.getItem('avp100x_theme_v1') === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });
  const isLight = avpTheme === 'light';

  const toggleAvpTheme = () => {
    setAvpTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      try {
        window.localStorage.setItem('avp100x_theme_v1', next);
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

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

  return (
    <div
      className={`min-h-screen bg-[#0A0A0B] text-white font-dm flex flex-col transition-colors duration-200 ${
        isLight ? 'avp-light' : ''
      }`}
    >
      {/* AVP Dedicated Top Navigation Header (Clean 3-Zone Contract) */}
      <header className="sticky top-0 z-40 h-16 bg-[#0A0A0B]/95 border-b border-white/10">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4 sm:gap-8">
          {/* Zone 1: Brand Wordmark (returns to split landing or overview) */}
          <button
            type="button"
            onClick={() => switchEnvironment('landing')}
            aria-label="Return to Crossover home"
            className="min-h-[44px] flex items-center gap-2 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E06C47] rounded-lg px-1"
          >
            <CrownIcon className="w-5 h-5 stroke-[#E06C47]" />
            <span className="font-jakarta font-extrabold text-base sm:text-lg tracking-tight text-white">
              Avp100x<span className="text-[#E06C47]">.ai</span>
            </span>
          </button>

          {/* Zone 2: Clean Text Navigation Links */}
          <nav aria-label="AVP primary navigation" className="hidden md:flex items-center gap-6">
            {AVP_SECTIONS.map((sec) => {
              const active = avpSection === sec.id;
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => setAvpSection(sec.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`min-h-[44px] text-sm font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E06C47] ${
                    active
                      ? 'text-white border-[#E06C47]'
                      : 'text-[#B4B4BE] border-transparent hover:text-white'
                  }`}
                >
                  {sec.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Theme Toggle, Install CTA & Controlled Lab Sandbox Action */}
          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton compact light={isLight} />
            <button
              type="button"
              onClick={toggleAvpTheme}
              aria-label={isLight ? 'Switch AVP100x to dark mode' : 'Switch AVP100x to light mode'}
              title={isLight ? 'Switch to dark mode' : 'Switch to light mode'}
              className="min-h-[40px] min-w-[40px] rounded-full border border-white/15 hover:border-[#E06C47] bg-[#151519] text-[#D4D4D8] hover:text-white inline-flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E06C47]"
            >
              {isLight ? (
                <Moon className="w-4 h-4 text-[#E06C47]" />
              ) : (
                <Sun className="w-4 h-4 text-[#E06C47]" />
              )}
            </button>
            <button
              type="button"
              onClick={() =>
                requestLabTransition({
                  title: 'Companion Lab Sandbox',
                  description:
                    'You are leaving the primary AVP100x workspace to enter the experimental Toxicology Lab sandbox. Your active draft and AVP tab state will be preserved.',
                  labTab: 'lab',
                })
              }
              className="min-h-[40px] px-3 sm:px-4 rounded-full bg-[#151519] border border-[#E62B2B]/65 hover:bg-[#E62B2B] text-white font-jakarta font-semibold text-xs sm:text-sm whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E62B2B]"
            >
              <FlaskConical className="w-3.5 h-3.5 text-[#FF554A]" />
              <span className="hidden sm:inline">Open Lab Sandbox</span>
              <span className="sm:hidden">Lab</span>
            </button>
          </div>
        </div>
      </header>

      {/* Secondary Environment & Viewing Mode Bar (Below Header) */}
      <div className="avp-subbar border-b border-white/10 bg-[#0D0D10]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2.5 text-[#D4D4D8]">
            <EnvironmentQuickSwitcher
              active="avp"
              compact
              light={isLight}
              onSwitch={(target) => switchEnvironment(target)}
            />
            <span className="hidden sm:inline text-[#B4B4BE] font-mono-handle">/avp100x</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Mobile Section Switcher */}
            <div className="flex md:hidden items-center gap-1 overflow-x-auto max-w-full pb-0.5">
              {AVP_SECTIONS.map((sec) => {
                const active = avpSection === sec.id;
                return (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => setAvpSection(sec.id)}
                    className={`min-h-[36px] px-2.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[#E06C47] text-[#09090B] font-semibold'
                        : 'bg-white/5 text-[#D4D4D8]'
                    }`}
                  >
                    {sec.label}
                  </button>
                );
              })}
            </div>

            {/* HERE vs THERE Solution Switcher */}
            <div
              role="group"
              aria-label="Viewing mode"
              className="inline-flex items-center p-0.5 rounded-lg bg-[#16161B] border border-white/10"
            >
              {(
                [
                  { id: 'here', label: 'HERE Mode' },
                  { id: 'there', label: 'THERE Mode' },
                ] as { id: ViewingMode; label: string }[]
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setViewingMode(m.id)}
                  aria-pressed={viewingMode === m.id}
                  className={`min-h-[32px] px-2.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                    viewingMode === m.id
                      ? 'bg-[#E06C47] text-[#09090B] font-semibold'
                      : 'text-[#B4B4BE] hover:text-white'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {onOpenGuide && (
              <button
                type="button"
                onClick={onOpenGuide}
                className="min-h-[32px] px-2.5 rounded-lg border border-white/15 hover:border-white/40 text-xs text-[#D4D4D8] hover:text-white inline-flex items-center gap-1 whitespace-nowrap"
              >
                <Compass className="w-3.5 h-3.5 text-[#E06C47]" />
                <span>Guide</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Content Viewport */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-10">
        {/* OVERVIEW SECTION */}
        {avpSection === 'overview' && (
          <div className="space-y-10">
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
              {/* Hero Proposition Column */}
              <div className="lg:col-span-7 rounded-[24px] avp-grid-bg bg-[#111115] border border-white/10 p-6 sm:p-10 flex flex-col justify-between gap-8">
                <div className="space-y-4">
                  <p className="font-mono-handle text-xs uppercase tracking-[0.18em] text-[#E06C47]">
                    Avp100x.ai · Primary Environment
                  </p>
                  <h1 className="font-jakarta font-extrabold text-[clamp(2rem,3.6vw,3.25rem)] leading-[1.08] tracking-tight text-white [text-wrap:balance]">
                    Production agent systems with an isolated experimental lab.
                  </h1>
                  <p className="text-base sm:text-lg text-[#D4D4D8] leading-relaxed max-w-2xl">
                    Design repeatable AI workflows, test live prompts against the Gemini API proxy, and generate workspace configurations—then hand off experimental checks into the Companion Lab without losing your state.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setAvpSection('prompt-studio')}
                    className="min-h-[46px] px-6 rounded-full bg-[#E06C47] hover:bg-[#ea7d5a] text-[#09090B] font-jakarta font-bold text-sm inline-flex items-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                  >
                    <Terminal className="w-4 h-4" />
                    <span>Open Prompt Studio</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setAvpSection('agent-setup')}
                    className="min-h-[46px] px-5 rounded-full border border-white/20 hover:border-[#E06C47] text-white font-medium text-sm inline-flex items-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E06C47]"
                  >
                    <Wand2 className="w-4 h-4 text-[#E06C47]" />
                    <span>Configure Agent Setup</span>
                  </button>
                </div>
              </div>

              {/* Dual-Environment Visual Architecture Card */}
              <div className="lg:col-span-5 rounded-[24px] bg-[#111115] border border-white/10 overflow-hidden flex flex-col">
                <div className="relative h-48 sm:h-56 bg-[#070709] border-b border-white/10 overflow-hidden">
                  {!brandKitFailed ? (
                    <img
                      src="/assets/aistudio/1797266601174_5974abcb.jpg"
                      alt="AVP100x and Toxicology Archive Crossover Brand System"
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

                <div className="p-6 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs text-[#B4B4BE]">
                      <div className="flex items-center gap-2">
                        <span className="text-[#E06C47] font-medium">Sandbox Bridge</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {viewingMode === 'here' ? 'HERE Mode' : 'THERE Mode'}
                        </span>
                      </div>
                      {(scans.length > 0 || watchlist.length > 0) && (
                        <span className="font-mono-handle text-[11px] text-[#D4D4D8]">
                          {scans.length} scan{scans.length === 1 ? '' : 's'} · {watchlist.length} watched
                        </span>
                      )}
                    </div>
                    <h2 className="font-jakarta font-bold text-xl text-white">
                      Controlled Companion Lab Handoff
                    </h2>
                    <p className="text-sm text-[#D4D4D8] leading-relaxed">
                      Need adversarial contract diagnostics, 3-Step protocol scoring, or public audit records? Transition intentionally into the Companion Lab.
                    </p>
                  </div>

                  {latestScan && (
                    <button
                      type="button"
                      onClick={() =>
                        requestLabTransition({
                          title: `Resume "${latestScan.input}" in Companion Lab`,
                          description:
                            'Re-open your latest saved token scan inside the Companion Lab 3D scanner workspace.',
                          labTab: 'lab',
                          scanInput: latestScan.input,
                        })
                      }
                      className="w-full min-h-[44px] rounded-xl bg-[#0B0B0E] border border-white/15 hover:border-[#E62B2B]/65 px-3.5 py-2.5 flex items-center justify-between gap-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E62B2B]"
                    >
                      <div className="min-w-0">
                        <div className="text-[11px] font-mono-handle text-[#B4B4BE]">
                          Latest Lab Scan · {latestScan.verdict === 'SAFE_LOOKING' ? 'SAFE-LOOKING' : latestScan.verdict}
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
                      onClick={() =>
                        requestLabTransition({
                          title: '5-Stage 3D Token Diagnostic Lab',
                          description:
                            'Run live on-chain token authority, LP ratio, and concentration checks inside the Companion Lab 3D scanner.',
                          labTab: 'lab',
                          scanInput: latestScan?.input || 'BONK',
                        })
                      }
                      className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#191920] border border-[#E62B2B]/55 hover:bg-[#E62B2B] text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E62B2B]"
                    >
                      <FlaskConical className="w-4 h-4 shrink-0" />
                      <span>Launch 3D Scanner in Lab</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => switchEnvironment('landing')}
                      className="min-h-[44px] px-4 rounded-xl bg-white/5 border border-white/15 hover:border-white/40 text-white text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E06C47]"
                    >
                      <span>Crossover</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </section>

            {/* Primary Platform Modules Strip */}
            <section aria-labelledby="avp-modules-heading" className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 id="avp-modules-heading" className="font-jakarta font-bold text-lg text-white">
                  Core AVP100x Workspace Modules
                </h2>
                <span className="text-xs text-[#B4B4BE] font-mono-handle">
                  Session Preserved Across Transitions
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                <button
                  type="button"
                  onClick={() => setAvpSection('workflows')}
                  className="text-left rounded-2xl bg-[#111115] border border-white/10 hover:border-[#E06C47]/60 p-6 space-y-3 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E06C47]"
                >
                  <BookMarked className="w-5 h-5 text-[#E06C47]" />
                  <h3 className="font-jakarta font-bold text-lg text-white">
                    01. Production Workflows
                  </h3>
                  <p className="text-sm text-[#B4B4BE] leading-relaxed">
                    Reusable agent blueprints ready to load into Prompt Studio or verify directly in Lab.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setAvpSection('prompt-studio')}
                  className="text-left rounded-2xl bg-[#111115] border border-white/10 hover:border-[#E06C47]/60 p-6 space-y-3 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E06C47]"
                >
                  <Terminal className="w-5 h-5 text-[#E06C47]" />
                  <h3 className="font-jakarta font-bold text-lg text-white">
                    02. Live Prompt Studio
                  </h3>
                  <p className="text-sm text-[#B4B4BE] leading-relaxed">
                    Draft, run, and refine multi-step system instructions via server-side Gemini inference.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setAvpSection('agent-setup')}
                  className="text-left rounded-2xl bg-[#111115] border border-white/10 hover:border-[#E06C47]/60 p-6 space-y-3 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E06C47]"
                >
                  <Wand2 className="w-5 h-5 text-[#E06C47]" />
                  <h3 className="font-jakarta font-bold text-lg text-white">
                    03. Agent Configurator
                  </h3>
                  <p className="text-sm text-[#B4B4BE] leading-relaxed">
                    Three-step workspace spec generator producing structured CLAUDE.md deployment rules.
                  </p>
                </button>
              </div>
            </section>
          </div>
        )}

        {/* WORKFLOWS SECTION */}
        {avpSection === 'workflows' && (
          <section className="space-y-6">
            <div className="space-y-1.5">
              <h1 className="font-jakarta font-bold text-2xl sm:text-3xl text-white">
                Production Agent Workflows
              </h1>
              <p className="text-sm sm:text-base text-[#B4B4BE]">
                Load any workflow directly into Prompt Studio or launch its sandbox check inside Companion Lab.
              </p>
            </div>

            <div className="space-y-4">
              {WORKFLOW_TEMPLATES.map((wf) => (
                <div
                  key={wf.id}
                  className="rounded-2xl bg-[#111115] border border-white/10 p-6 space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-1">
                      <div className="text-xs text-[#E06C47] font-mono-handle">
                        {wf.category}
                      </div>
                      <h2 className="font-jakarta font-bold text-xl text-white">{wf.title}</h2>
                      <p className="text-sm text-[#D4D4D8]">{wf.summary}</p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => handleCopy(wf.id, wf.prompt)}
                        className="min-h-[42px] px-4 rounded-full border border-white/15 hover:border-white/40 text-xs font-medium text-white inline-flex items-center gap-1.5"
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
                          setAvpSection('prompt-studio');
                        }}
                        className="min-h-[42px] px-4 rounded-full bg-[#E06C47] hover:bg-[#ea7d5a] text-[#09090B] text-xs font-bold inline-flex items-center gap-1.5"
                      >
                        <span>Load in Studio</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          requestLabTransition({
                            title: `Verify ${wf.sandboxScanExample} in Companion Lab`,
                            description: `Initiate controlled transition into Companion Lab to test live diagnostics for ${wf.sandboxScanExample}.`,
                            labTab: 'lab',
                            scanInput: wf.sandboxScanExample,
                          })
                        }
                        className="min-h-[42px] px-4 rounded-full bg-[#191920] border border-[#E62B2B]/55 hover:bg-[#E62B2B] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <FlaskConical className="w-3.5 h-3.5" />
                        <span>Test in Lab</span>
                      </button>
                    </div>
                  </div>

                  <pre className="text-xs font-mono-handle text-[#D4D4D8] bg-[#070709] border border-white/10 rounded-xl p-4 overflow-x-auto whitespace-pre-wrap">
                    {wf.prompt}
                  </pre>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* PROMPT STUDIO SECTION */}
        {avpSection === 'prompt-studio' && (
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <form
              onSubmit={handleRunStudio}
              className="lg:col-span-8 rounded-2xl bg-[#111115] border border-white/10 p-6 space-y-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="font-jakarta font-bold text-2xl text-white">Prompt Studio</h1>
                  <p className="text-sm text-[#B4B4BE] mt-0.5">
                    Draft stays saved in your session if you inspect Companion Lab and return.
                  </p>
                </div>

                <label className="flex items-center gap-2 text-xs text-[#D4D4D8]">
                  <span className="font-mono-handle">Model</span>
                  <select
                    value={model}
                    onChange={(e) =>
                      setModel(e.target.value as 'gemini-4-hydrogen' | 'gemini-3.1-flash-lite')
                    }
                    className="min-h-[40px] rounded-lg bg-[#070709] border border-white/15 px-3 text-xs text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E06C47]"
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
                className="w-full rounded-xl bg-[#070709] border border-white/15 p-4 text-sm text-white placeholder:text-[#71717A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E06C47]"
                placeholder="Write a structured prompt or workflow test..."
              />

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-2">
                  {WORKFLOW_TEMPLATES.map((wf) => (
                    <button
                      key={wf.id}
                      type="button"
                      onClick={() => setPromptDraft(wf.prompt)}
                      className="min-h-[40px] px-3 rounded-lg bg-white/5 border border-white/10 hover:border-[#E06C47]/60 text-xs text-[#D4D4D8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E06C47]"
                    >
                      {wf.category}
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={!promptDraft.trim()}
                    onClick={() => setPresetSaveOpen((prev) => !prev)}
                    className="min-h-[40px] px-3 rounded-lg border border-[#E06C47]/50 hover:bg-[#E06C47]/15 disabled:opacity-40 text-xs font-medium text-[#F5B099] inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E06C47]"
                  >
                    <BookmarkPlus className="w-3.5 h-3.5" />
                    <span>Save as Preset</span>
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={studioLoading || !promptDraft.trim()}
                  className="min-h-[44px] px-6 rounded-full bg-[#E06C47] hover:bg-[#ea7d5a] disabled:opacity-50 text-[#09090B] font-jakarta font-bold text-sm inline-flex items-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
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
                      className="sm:col-span-2 min-h-[40px] rounded-lg bg-[#111115] border border-white/15 px-3 text-sm text-white placeholder:text-[#71717A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E06C47]"
                    />
                    <input
                      type="text"
                      value={presetCategory}
                      onChange={(e) => setPresetCategory(e.target.value)}
                      placeholder="Category"
                      aria-label="Preset category"
                      className="min-h-[40px] rounded-lg bg-[#111115] border border-white/15 px-3 text-sm text-white placeholder:text-[#71717A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E06C47]"
                    />
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setPresetSaveOpen(false)}
                      className="min-h-[40px] px-3.5 rounded-lg border border-white/15 text-xs text-[#D4D4D8] hover:text-white"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleSavePreset()}
                      className="min-h-[40px] px-4 rounded-lg bg-[#E06C47] hover:bg-[#ea7d5a] text-[#09090B] text-xs font-bold"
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
                  <div className="flex items-center justify-between">
                    <span className="font-mono-handle text-xs text-[#E06C47]">Response</span>
                    <button
                      type="button"
                      onClick={() => handleCopy('studio-out', studioOutput)}
                      className="min-h-[40px] px-3 rounded-full border border-white/15 text-xs text-white inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E06C47]"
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
                  <div className="text-sm text-[#E4E4E7] whitespace-pre-wrap leading-relaxed">
                    {studioOutput}
                  </div>
                </div>
              )}
            </form>

            {/* Right Sidebar: Presets & Run History + Controlled Sandbox Handoff */}
            <aside className="lg:col-span-4 space-y-5">
              {/* Saved Presets & Execution History Panel */}
              <div className="rounded-2xl bg-[#111115] border border-white/10 p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div role="tablist" aria-label="Prompt Studio library" className="inline-flex rounded-lg bg-[#070709] p-0.5 border border-white/10">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={studioSideTab === 'presets'}
                      onClick={() => setStudioSideTab('presets')}
                      className={`min-h-[36px] px-3 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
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
                      className={`min-h-[36px] px-3 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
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
                      className="min-h-[36px] px-2 text-xs text-[#B4B4BE] hover:text-[#F5B099]"
                    >
                      Clear
                    </button>
                  )}
                </div>

                {studioSideTab === 'presets' ? (
                  promptPresets.length === 0 ? (
                    <p className="text-xs text-[#B4B4BE] leading-relaxed py-2">
                      No saved presets yet. Click <span className="text-white">Save as Preset</span> to keep reusable prompts {cloudSynced ? 'synced across devices' : 'in this browser'}.
                    </p>
                  ) : (
                    <ul className="space-y-2 max-h-[280px] overflow-y-auto pr-1">
                      {promptPresets.map((preset) => (
                        <li
                          key={preset.id}
                          className="rounded-xl bg-[#070709] border border-white/10 hover:border-[#E06C47]/50 p-3 flex items-start justify-between gap-2 transition-colors"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setPromptDraft(preset.prompt);
                              setModel(preset.model);
                              setPresetNotice(`Loaded preset "${preset.title}".`);
                              window.setTimeout(() => setPresetNotice(null), 2000);
                            }}
                            className="min-w-0 flex-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E06C47] rounded"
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
                            className="min-h-[36px] min-w-[36px] rounded-lg border border-white/10 hover:border-[#E06C47]/60 flex items-center justify-center text-[#B4B4BE] hover:text-[#F5B099] shrink-0"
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
                        className="rounded-xl bg-[#070709] border border-white/10 hover:border-[#E06C47]/50 p-3 flex items-start justify-between gap-2 transition-colors"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setPromptDraft(item.prompt);
                            setStudioOutput(item.response);
                            setModel(item.model);
                          }}
                          className="min-w-0 flex-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E06C47] rounded"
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
                          className="min-h-[36px] min-w-[36px] rounded-lg border border-white/10 hover:border-[#E06C47]/60 flex items-center justify-center text-[#B4B4BE] hover:text-[#F5B099] shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Controlled Sandbox Handoff */}
              <div className="rounded-2xl bg-[#111115] border border-white/10 p-6 space-y-4">
                <div className="flex items-center gap-2 text-xs font-mono-handle text-[#FF554A] uppercase tracking-wider">
                  <FlaskConical className="w-4 h-4" />
                  <span>Sandbox Handoff</span>
                </div>
                <h2 className="font-jakarta font-bold text-lg text-white">
                  Need live on-chain verification?
                </h2>
                <p className="text-sm text-[#B4B4BE] leading-relaxed">
                  Transition to the Companion Lab to run real token authority, LP ratio, and holder telemetry checks without overwriting your prompt draft.
                </p>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-[#D4D4D8]">
                    Token Ticker, Handle, or Contract
                  </span>
                  <input
                    type="text"
                    value={sandboxTokenInput}
                    onChange={(e) => setSandboxTokenInput(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl bg-[#070709] border border-white/15 px-3 text-sm text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E62B2B]"
                    placeholder="BONK or Solana mint address"
                  />
                </label>

                <button
                  type="button"
                  onClick={() =>
                    requestLabTransition({
                      title: `Screen "${sandboxTokenInput || 'BONK'}" in Companion Lab`,
                      description:
                        'AVP will initiate a controlled transition to /lab and pre-load your input inside the 5-stage 3D diagnostic scanner.',
                      labTab: 'lab',
                      scanInput: sandboxTokenInput.trim() || 'BONK',
                    })
                  }
                  className="w-full min-h-[44px] px-4 rounded-full bg-[#191920] border border-[#E62B2B]/70 hover:bg-[#E62B2B] text-white font-jakarta font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E62B2B]"
                >
                  <span>Open in Lab Sandbox</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </aside>
          </section>
        )}

        {/* AGENT SETUP WIZARD SECTION */}
        {avpSection === 'agent-setup' && (
          <section className="max-w-3xl space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="font-jakarta font-bold text-2xl sm:text-3xl text-white">
                  Agent Workspace Setup
                </h1>
                <p className="text-sm text-[#B4B4BE] mt-1">
                  Configure dual-environment rules and export a ready CLAUDE.md specification.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {([1, 2, 3] as const).map((step) => (
                  <button
                    key={step}
                    type="button"
                    onClick={() => setWizardStep(step)}
                    aria-label={`Wizard step ${step}`}
                    className={`min-h-[38px] px-3.5 rounded-full text-xs font-mono-handle font-bold transition-colors ${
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
              <div className="rounded-2xl bg-[#111115] border border-white/10 p-6 space-y-5">
                <label className="block space-y-2">
                  <span className="text-sm font-medium text-white">Workspace Title</span>
                  <input
                    type="text"
                    value={workspaceName}
                    onChange={(e) => setWorkspaceName(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl bg-[#070709] border border-white/15 px-3.5 text-sm text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E06C47]"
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
              <div className="rounded-2xl bg-[#111115] border border-white/10 p-6 space-y-4">
                <label className="min-h-[44px] flex items-center gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={strictRules}
                    onChange={(e) => setStrictRules(e.target.checked)}
                    className="w-4 h-4 accent-[#E06C47]"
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
                    className="w-4 h-4 accent-[#E06C47]"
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
              <div className="rounded-2xl bg-[#111115] border border-white/10 p-6 space-y-4">
                <pre className="text-xs font-mono-handle text-[#E4E4E7] bg-[#070709] border border-white/10 rounded-xl p-4 overflow-x-auto whitespace-pre-wrap">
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

        {/* RELEASES SECTION */}
        {avpSection === 'releases' && (
          <section className="max-w-3xl space-y-5">
            <div>
              <h1 className="font-jakarta font-bold text-2xl sm:text-3xl text-white">
                Platform Releases
              </h1>
              <p className="text-sm text-[#B4B4BE] mt-1">
                AVP100x primary environment and Companion Lab architecture milestones.
              </p>
            </div>
            <div className="space-y-3">
              {RELEASE_LOG.map((entry) => (
                <div
                  key={entry.title}
                  className="rounded-2xl bg-[#111115] border border-white/10 p-5 space-y-1.5"
                >
                  <div className="flex items-center gap-2 text-xs font-mono-handle text-[#E06C47]">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{entry.tag}</span>
                  </div>
                  <h2 className="font-jakarta font-bold text-lg text-white">{entry.title}</h2>
                  <p className="text-sm text-[#D4D4D8] leading-relaxed">{entry.summary}</p>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>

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
                <span>Leaving Primary Environment</span>
              </div>
              <button
                type="button"
                onClick={() => setPendingHandoff(null)}
                aria-label="Cancel transition"
                className="min-h-[36px] min-w-[36px] rounded-full border border-white/15 flex items-center justify-center text-[#B4B4BE] hover:text-white"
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

            <div className="rounded-xl bg-[#070709] border border-white/10 p-3 text-xs text-[#B4B4BE] space-y-1">
              <div>
                Destination: <strong className="text-white">/lab</strong> (Experimental Sandbox)
              </div>
              <div>
                Session Mode:{' '}
                <strong className="text-white">
                  {viewingMode === 'here' ? 'HERE (Unified Shell)' : 'THERE (Separate Route)'}
                </strong>
              </div>
            </div>

            <label className="min-h-[40px] flex items-center gap-2.5 text-xs text-[#D4D4D8] cursor-pointer">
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
                className="min-h-[42px] px-4 rounded-full border border-white/15 text-xs font-medium text-[#D4D4D8] hover:text-white"
              >
                Stay in AVP
              </button>
              <button
                type="button"
                onClick={confirmLabTransition}
                className="min-h-[42px] px-5 rounded-full bg-[#E62B2B] hover:bg-[#ff3b3b] text-white font-heading font-bold text-xs sm:text-sm inline-flex items-center gap-2"
              >
                <FlaskConical className="w-4 h-4" />
                <span>Enter Lab Sandbox</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
