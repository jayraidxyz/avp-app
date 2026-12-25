import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookmarkPlus,
  BookMarked,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Download,
  History,
  Layers,
  Loader2,
  Moon,
  Search,
  Send,
  Sparkles,
  Sun,
  Trash2,
} from 'lucide-react';
import { useEnvironment } from '../context/EnvironmentContext';
import { useCloudVault } from '../context/CloudVaultContext';
import type { SavedAudit } from '../hooks/useToxicologyAuth';
import { ThreeStepPage } from '../pages/ThreeStepPage';
import type { AvpSection, PromptModel } from '../types';

export interface ThreeStepFilterProps {
  audits: SavedAudit[];
  isSignedIn: boolean;
  syncLoading?: boolean;
  syncError?: string | null;
  onRetrySync?: () => void;
  onSaveAudit: (audit: Omit<SavedAudit, 'id' | 'userId'>) => Promise<void>;
  onDeleteAudit: (id: string) => Promise<void>;
  onSignIn: () => Promise<void>;
}

interface AvpEnvironmentProps {
  onOpenGuide?: () => void;
  embedded?: boolean;
  initialSection?: AvpSection;
  onNavigate?: (path: string) => void;
  threeStepProps?: ThreeStepFilterProps;
}

const WORKSPACE_TABS: { id: AvpSection; label: string }[] = [
  { id: 'workflows', label: 'Workflows' },
  { id: 'prompt-studio', label: 'Prompt Studio' },
  { id: 'agent-setup', label: 'Agent Setup' },
];

const WORKFLOW_TEMPLATES = [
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
    summary:
      'Pre-ship verification guardrails for TypeScript API routes, secrets, and strict UI states.',
    sandboxScanExample: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',
    prompt: `Inspect the deployment readiness checklist:
- Server secrets stay in process.env only
- Explicit empty, loading, and error states on all routes
- Zero breaking changes to existing navigation routes.`,
  },
];

const RELEASE_LOG = [
  {
    tag: 'UNIFIED SHELL',
    title: 'Single Mobile-First Navigation',
    summary:
      'Consolidated Investigate (/), Archive (/archive), Workspace (/avp100x), and Method (/method) into one shell with a slim mobile header, bottom tab bar, and account menu.',
  },
  {
    tag: 'ARCHIVE & REPORTS',
    title: 'Combined Reports, Research & Corrections',
    summary:
      'Moved research briefs and bookmarks into /archive alongside published reports and kept legacy track records accessible without duplicating routes.',
  },
  {
    tag: 'PROMPT STUDIO',
    title: 'Live Server-Proxied Gemini Workspace',
    summary:
      'Executes production workflow prompts securely through /api/gemini/chat while keeping presets, history, and session drafts synced.',
  },
];

export const AvpEnvironment: React.FC<AvpEnvironmentProps> = ({
  initialSection,
  onNavigate,
  threeStepProps,
}) => {
  const [threeStepOpen, setThreeStepOpen] = useState(false);
  const {
    avpSection,
    setAvpSection,
    promptDraft,
    setPromptDraft,
    wizardStep,
    setWizardStep,
  } = useEnvironment();

  useEffect(() => {
    if (initialSection === 'releases') {
      setAvpSection('releases');
    } else if (initialSection && initialSection !== 'overview') {
      setAvpSection(initialSection);
    } else if (avpSection === 'overview') {
      setAvpSection('workflows');
    }
  }, [initialSection, avpSection, setAvpSection]);

  const activeSection: AvpSection = avpSection === 'overview' ? 'workflows' : avpSection;

  const {
    cloudSynced,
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
  const [targetStack, setTargetStack] = useState<
    'TypeScript + React' | 'Next.js App Router' | 'Solana Web3'
  >('TypeScript + React');
  const [strictRules, setStrictRules] = useState(true);
  const [labVerifyEnabled, setLabVerifyEnabled] = useState(true);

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
- Investigate: /
- Archive: /archive
- Workspace: /avp100x
- Method: /method
${strictRules ? '- Zero invented telemetry or fabricated metrics; label unknown values clearly.\n' : ''}${labVerifyEnabled ? '- Route live on-chain token checks through Investigate (/).\n' : ''}- Keep API keys strictly server-side (process.env.GEMINI_API_KEY).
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

  const goInvestigate = (query?: string) => {
    if (query) {
      onNavigate?.(`/coins?q=${encodeURIComponent(query)}`);
    } else {
      onNavigate?.('/');
    }
  };

  return (
    <div
      className={`rounded-2xl bg-[#0A0A0B] text-white font-dm flex flex-col transition-colors duration-200 ${
        isLight ? 'avp-light' : ''
      }`}
    >
      {/* Workspace Tool Tabs + Theme Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-3 py-3 sm:px-5">
        {activeSection === 'releases' ? (
          <button
            type="button"
            onClick={() => {
              setAvpSection('workflows');
              onNavigate?.('/avp100x');
            }}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-white/15 px-3 text-sm font-medium text-white hover:border-[#E06C47]"
          >
            <ArrowLeft className="h-4 w-4 text-[#E06C47]" aria-hidden="true" />
            <span>Back to Workspace</span>
          </button>
        ) : (
          <div
            role="tablist"
            aria-label="Workspace tools"
            className="flex min-w-0 flex-wrap items-center gap-1.5"
          >
            {WORKSPACE_TABS.map((sec) => {
              const active = activeSection === sec.id;
              return (
                <button
                  key={sec.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setAvpSection(sec.id)}
                  className={`min-h-[44px] whitespace-nowrap rounded-lg px-3.5 text-sm font-medium transition-colors ${
                    active
                      ? 'bg-[#E06C47] text-[#09090B] font-semibold'
                      : 'border border-white/10 bg-[#141418] text-[#D4D4D8] hover:border-[#E06C47]/60 hover:text-white'
                  }`}
                >
                  {sec.label}
                </button>
              );
            })}
          </div>
        )}
        <button
          type="button"
          onClick={toggleAvpTheme}
          aria-label={isLight ? 'Switch Workspace to dark mode' : 'Switch Workspace to light mode'}
          className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg border border-white/15 bg-[#151519] text-[#D4D4D8] transition-colors hover:border-[#E06C47] hover:text-white"
        >
          {isLight ? (
            <Moon className="h-4 w-4 text-[#E06C47]" aria-hidden="true" />
          ) : (
            <Sun className="h-4 w-4 text-[#E06C47]" aria-hidden="true" />
          )}
        </button>
      </div>

      {/* Main Content Viewport */}
      <div className="flex-1 w-full px-3 py-5 sm:px-5 sm:py-7 space-y-8">
        {/* WORKFLOWS SECTION */}
        {activeSection === 'workflows' && (
          <section className="space-y-6">
            <div className="space-y-1.5">
              <h1 className="font-jakarta font-bold text-2xl sm:text-3xl text-white">
                Workflows
              </h1>
              <p className="text-sm sm:text-base text-[#B4B4BE]">
                Load any workflow into Prompt Studio or open Investigate to run a live token check.
              </p>
            </div>

            <div className="space-y-4">
              {WORKFLOW_TEMPLATES.map((wf) => (
                <div
                  key={wf.id}
                  className="rounded-2xl bg-[#111115] border border-white/10 p-4 sm:p-6 space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0 space-y-1">
                      <div className="text-xs text-[#E06C47] font-mono-handle">
                        {wf.category}
                      </div>
                      <h2 className="font-jakarta font-bold text-lg sm:text-xl text-white">
                        {wf.title}
                      </h2>
                      <p className="text-sm text-[#D4D4D8]">{wf.summary}</p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => handleCopy(wf.id, wf.prompt)}
                        className="min-h-[44px] px-4 rounded-lg border border-white/15 hover:border-white/40 text-xs font-medium text-white inline-flex items-center gap-1.5"
                      >
                        {copiedId === wf.id ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-[#E06C47]" aria-hidden="true" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5 text-[#E06C47]" aria-hidden="true" />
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
                        className="min-h-[44px] px-4 rounded-lg bg-[#E06C47] hover:bg-[#ea7d5a] text-[#09090B] text-xs font-bold inline-flex items-center gap-1.5"
                      >
                        <span>Load in Studio</span>
                        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          goInvestigate(
                            wf.sandboxScanExample.length < 20 ? wf.sandboxScanExample : undefined,
                          )
                        }
                        className="min-h-[44px] px-4 rounded-lg bg-[#191920] border border-[#E62B2B]/55 hover:bg-[#E62B2B] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <Search className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Investigate</span>
                      </button>
                    </div>
                  </div>

                  <pre className="text-xs font-mono-handle text-[#D4D4D8] bg-[#070709] border border-white/10 rounded-xl p-4 overflow-x-auto whitespace-pre-wrap break-words">
                    {wf.prompt}
                  </pre>
                </div>
              ))}
            </div>

            {threeStepProps && (
              <div className="rounded-2xl border border-white/10 bg-[#111115]">
                <button
                  type="button"
                  aria-expanded={threeStepOpen}
                  onClick={() => setThreeStepOpen((v) => !v)}
                  className="flex min-h-[52px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-white/5 sm:px-6"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Layers className="h-4 w-4 shrink-0 text-[#E06C47]" aria-hidden="true" />
                    <div className="min-w-0">
                      <span className="block font-jakarta text-sm font-bold text-white">
                        3-Step Protocol Filter
                      </span>
                      <span className="block text-xs text-[#B4B4BE]">
                        Incentives, load, and real usage scorecard with saved audits
                      </span>
                    </div>
                  </div>
                  {threeStepOpen ? (
                    <ChevronUp className="h-4 w-4 shrink-0 text-[#B4B4BE]" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="h-4 w-4 shrink-0 text-[#B4B4BE]" aria-hidden="true" />
                  )}
                </button>
                {threeStepOpen && (
                  <div className="overflow-x-hidden border-t border-white/10 p-3 sm:p-6">
                    <ThreeStepPage {...threeStepProps} />
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {/* PROMPT STUDIO SECTION */}
        {activeSection === 'prompt-studio' && (
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <form
              onSubmit={handleRunStudio}
              className="lg:col-span-8 rounded-2xl bg-[#111115] border border-white/10 p-4 sm:p-6 space-y-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="font-jakarta font-bold text-2xl text-white">Prompt Studio</h1>
                  <p className="text-sm text-[#B4B4BE] mt-0.5">
                    Draft stays saved in your session while you move between tabs.
                  </p>
                </div>

                <label className="flex items-center gap-2 text-xs text-[#D4D4D8]">
                  <span className="font-mono-handle">Model</span>
                  <select
                    value={model}
                    onChange={(e) =>
                      setModel(e.target.value as 'gemini-4-hydrogen' | 'gemini-3.1-flash-lite')
                    }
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
                className="w-full rounded-xl bg-[#070709] border border-white/15 p-4 text-base text-white placeholder:text-[#71717A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E06C47]"
                placeholder="Write a structured prompt or workflow test..."
              />

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-2">
                  {WORKFLOW_TEMPLATES.map((wf) => (
                    <button
                      key={wf.id}
                      type="button"
                      onClick={() => setPromptDraft(wf.prompt)}
                      className="min-h-[44px] px-3 rounded-lg bg-white/5 border border-white/10 hover:border-[#E06C47]/60 text-xs text-[#D4D4D8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E06C47]"
                    >
                      {wf.category}
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={!promptDraft.trim()}
                    onClick={() => setPresetSaveOpen((prev) => !prev)}
                    className="min-h-[44px] px-3 rounded-lg border border-[#E06C47]/50 hover:bg-[#E06C47]/15 disabled:opacity-40 text-xs font-medium text-[#F5B099] inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E06C47]"
                  >
                    <BookmarkPlus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Save as Preset</span>
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={studioLoading || !promptDraft.trim()}
                  className="min-h-[44px] px-6 rounded-lg bg-[#E06C47] hover:bg-[#ea7d5a] disabled:opacity-50 text-[#09090B] font-jakarta font-bold text-sm inline-flex items-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  {studioLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      <span>Executing...</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4" aria-hidden="true" />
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
                      className="sm:col-span-2 min-h-[44px] rounded-lg bg-[#111115] border border-white/15 px-3 text-base text-white placeholder:text-[#71717A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E06C47]"
                    />
                    <input
                      type="text"
                      value={presetCategory}
                      onChange={(e) => setPresetCategory(e.target.value)}
                      placeholder="Category"
                      aria-label="Preset category"
                      className="min-h-[44px] rounded-lg bg-[#111115] border border-white/15 px-3 text-base text-white placeholder:text-[#71717A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E06C47]"
                    />
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setPresetSaveOpen(false)}
                      className="min-h-[44px] px-3.5 rounded-lg border border-white/15 text-xs text-[#D4D4D8] hover:text-white"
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
                  <div className="flex items-center justify-between">
                    <span className="font-mono-handle text-xs text-[#E06C47]">Response</span>
                    <button
                      type="button"
                      onClick={() => handleCopy('studio-out', studioOutput)}
                      className="min-h-[44px] px-3 rounded-lg border border-white/15 text-xs text-white inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E06C47]"
                    >
                      {copiedId === 'studio-out' ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#E06C47]" aria-hidden="true" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 text-[#E06C47]" aria-hidden="true" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                  <div className="text-sm text-[#E4E4E7] whitespace-pre-wrap break-words leading-relaxed">
                    {studioOutput}
                  </div>
                </div>
              )}
            </form>

            {/* Right Sidebar: Presets & Run History */}
            <aside className="lg:col-span-4 space-y-5">
              <div className="rounded-2xl bg-[#111115] border border-white/10 p-4 sm:p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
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
                      <BookMarked className="w-3.5 h-3.5" aria-hidden="true" />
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
                      <History className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>History ({promptHistory.length})</span>
                    </button>
                  </div>

                  {studioSideTab === 'history' && promptHistory.length > 0 && (
                    <button
                      type="button"
                      onClick={() => void clearPromptHistory()}
                      className="min-h-[44px] px-2 text-xs text-[#B4B4BE] hover:text-[#F5B099]"
                    >
                      Clear
                    </button>
                  )}
                </div>

                {studioSideTab === 'presets' ? (
                  promptPresets.length === 0 ? (
                    <p className="text-xs text-[#B4B4BE] leading-relaxed py-2">
                      No saved presets yet. Click <span className="text-white">Save as Preset</span>{' '}
                      to keep reusable prompts{' '}
                      {cloudSynced ? 'synced across devices' : 'in this browser'}.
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
                            className="min-h-[44px] min-w-[44px] rounded-lg border border-white/10 hover:border-[#E06C47]/60 flex items-center justify-center text-[#B4B4BE] hover:text-[#F5B099] shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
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
                            <Clock className="w-3 h-3 text-[#E06C47] shrink-0" aria-hidden="true" />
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
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </aside>
          </section>
        )}

        {/* AGENT SETUP WIZARD SECTION */}
        {activeSection === 'agent-setup' && (
          <section className="max-w-3xl space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="font-jakarta font-bold text-2xl sm:text-3xl text-white">
                  Agent Setup
                </h1>
                <p className="text-sm text-[#B4B4BE] mt-1">
                  Configure workspace rules and export a ready CLAUDE.md specification.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {([1, 2, 3] as const).map((step) => (
                  <button
                    key={step}
                    type="button"
                    onClick={() => setWizardStep(step)}
                    aria-label={`Wizard step ${step}`}
                    className={`min-h-[44px] px-3.5 rounded-lg text-xs font-mono-handle font-bold transition-colors ${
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
              <div className="rounded-2xl bg-[#111115] border border-white/10 p-4 sm:p-6 space-y-5">
                <label className="block space-y-2">
                  <span className="text-sm font-medium text-white">Workspace Title</span>
                  <input
                    type="text"
                    value={workspaceName}
                    onChange={(e) => setWorkspaceName(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl bg-[#070709] border border-white/15 px-3.5 text-base text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E06C47]"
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
                    className="min-h-[44px] px-5 rounded-lg bg-[#E06C47] text-[#09090B] font-jakarta font-bold text-sm"
                  >
                    Next: Guardrails
                  </button>
                </div>
              </div>
            )}

            {wizardStep === 2 && (
              <div className="rounded-2xl bg-[#111115] border border-white/10 p-4 sm:p-6 space-y-4">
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
                    Route live token checks through Investigate (/)
                  </span>
                </label>

                <div className="flex justify-between pt-2">
                  <button
                    type="button"
                    onClick={() => setWizardStep(1)}
                    className="min-h-[44px] px-4 rounded-lg border border-white/15 text-sm text-[#D4D4D8]"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    onClick={() => setWizardStep(3)}
                    className="min-h-[44px] px-5 rounded-lg bg-[#E06C47] text-[#09090B] font-jakarta font-bold text-sm"
                  >
                    Generate Specification
                  </button>
                </div>
              </div>
            )}

            {wizardStep === 3 && (
              <div className="rounded-2xl bg-[#111115] border border-white/10 p-4 sm:p-6 space-y-4">
                <pre className="text-xs font-mono-handle text-[#E4E4E7] bg-[#070709] border border-white/10 rounded-xl p-4 overflow-x-auto whitespace-pre-wrap break-words">
                  {generatedSpec}
                </pre>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setWizardStep(2)}
                    className="min-h-[44px] px-4 rounded-lg border border-white/15 text-sm text-[#D4D4D8]"
                  >
                    Edit Guardrails
                  </button>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopy('wizard-spec', generatedSpec)}
                      className="min-h-[44px] px-4 rounded-lg border border-white/15 text-sm text-white inline-flex items-center gap-1.5"
                    >
                      {copiedId === 'wizard-spec' ? (
                        <>
                          <Check className="w-4 h-4 text-[#E06C47]" aria-hidden="true" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-4 h-4 text-[#E06C47]" aria-hidden="true" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={handleDownloadSpec}
                      className="min-h-[44px] px-5 rounded-lg bg-[#E06C47] text-[#09090B] font-jakarta font-bold text-sm inline-flex items-center gap-2"
                    >
                      <Download className="w-4 h-4" aria-hidden="true" />
                      <span>Download CLAUDE.md</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </section>
        )}

        {/* RELEASES SECTION (accessible via Account menu) */}
        {activeSection === 'releases' && (
          <section className="max-w-3xl space-y-5">
            <div>
              <h1 className="font-jakarta font-bold text-2xl sm:text-3xl text-white">Releases</h1>
              <p className="text-sm text-[#B4B4BE] mt-1">
                Recent Avp100x Lab and Workspace updates.
              </p>
            </div>
            <div className="space-y-3">
              {RELEASE_LOG.map((entry) => (
                <div
                  key={entry.title}
                  className="rounded-2xl bg-[#111115] border border-white/10 p-5 space-y-1.5"
                >
                  <div className="flex items-center gap-2 text-xs font-mono-handle text-[#E06C47]">
                    <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{entry.tag}</span>
                  </div>
                  <h2 className="font-jakarta font-bold text-lg text-white">{entry.title}</h2>
                  <p className="text-sm text-[#D4D4D8] leading-relaxed">{entry.summary}</p>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
