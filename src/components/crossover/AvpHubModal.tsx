import React, { useEffect, useState } from 'react';
import {
  BookMarked,
  Check,
  Copy,
  Download,
  Loader2,
  Send,
  Sparkles,
  Terminal,
  Wand2,
  X,
} from 'lucide-react';
import type { AvpHubTab } from '../../types';

export type AvpModalView = AvpHubTab | 'wizard';

interface AvpHubModalProps {
  open: boolean;
  activeView: AvpModalView;
  onChangeView: (view: AvpModalView) => void;
  onClose: () => void;
}

const PLAYBOOKS = [
  {
    id: 'token-triage',
    title: '01 · Pre-Trade Solana Triage Hook',
    tag: 'SAFETY',
    summary: 'Three-step verification template checking mint authority, LP lock depth, and top-10 concentration.',
    prompt: `Act as a disciplined Web3 risk analyst. Given a token mint address, evaluate:
1. Authority state (mint & freeze revoked or active)
2. Liquidity pool depth vs 24h volume ratio
3. Top-10 holder concentration & deployer flow
Output PASS, WARN, or FAIL per check with cited source only. Never fabricate numbers.`,
  },
  {
    id: 'claude-researcher',
    title: '02 · Autonomous Research Brief Agent',
    tag: 'WORKFLOW',
    summary: 'Turns raw whitepapers and governance proposals into an Incentives / Load / Usage memo.',
    prompt: `Summarize this protocol in three sections without hype:
- Incentives: Who earns emissions, lock durations, and unlock cliffs.
- Load: Peak throughput limits, oracle dependencies, and failure modes.
- Real Usage: Verified organic fees vs incentive-subsidized TVL.
Keep every bullet concise and evidence-backed.`,
  },
  {
    id: 'diff-auditor',
    title: '03 · Contract Diff & Upgrade Checker',
    tag: 'CODE',
    summary: 'Focused review checklist for proxy upgrades, admin timelocks, and fee-switch changes.',
    prompt: `Inspect the provided program diff or ABI changes. Flag only:
- Newly introduced privileged roles or owner-only setters
- Changes to fee routing, pause flags, or mint caps
- Missing timelock or multisig guards
Rank findings CRITICAL, MEDIUM, or INFO.`,
  },
];

const WHATS_NEW_ITEMS = [
  {
    date: 'RELEASE 2.4',
    title: 'Crossover Dual-Identity Stage',
    detail:
      'Combined Toxicology Archive (#E62B2B) and Avp100x.ai (#E06C47) on a shared spring-physics stage without blending typography or visual systems.',
  },
  {
    date: 'RELEASE 2.3',
    title: 'Three.js Shockwave & Crossfade',
    detail:
      'Added GPU-aware WebGL particle sphere with red icosahedron and orange torus-knot crossfade plus reduced-motion speed scaling.',
  },
  {
    date: 'RELEASE 2.2',
    title: 'Server-Proxied Prompt Lab',
    detail:
      'Wired direct Prompt Lab runs through /api/gemini/chat using server-side GEMINI_API_KEY configuration and explicit error fallback.',
  },
];

export const AvpHubModal: React.FC<AvpHubModalProps> = ({
  open,
  activeView,
  onChangeView,
  onClose,
}) => {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Prompt Lab state
  const [promptInput, setPromptInput] = useState(
    'Draft a concise 3-step Claude agent prompt to verify Solana LP lock depth before entering a pool.',
  );
  const [promptModel, setPromptModel] = useState<'gemini-4-hydrogen' | 'gemini-3.1-flash-lite'>(
    'gemini-4-hydrogen',
  );
  const [promptOutput, setPromptOutput] = useState<string>('');
  const [promptError, setPromptError] = useState<string | null>(null);
  const [promptLoading, setPromptLoading] = useState(false);

  // Wizard state ("Set up my AI")
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3>(1);
  const [projectName, setProjectName] = useState('Toxicology Research Desk');
  const [stackTarget, setStackTarget] = useState<'Next.js + TypeScript' | 'Vite + React' | 'Solana Anchor + TS'>('Vite + React');
  const [strictEvidence, setStrictEvidence] = useState(true);
  const [includeSolanaGuard, setIncludeSolanaGuard] = useState(true);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Clipboard blocked in sandboxed iframe
    }
  };

  const handleRunPrompt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!promptInput.trim() || promptLoading) return;
    setPromptLoading(true);
    setPromptError(null);
    try {
      const res = await fetch('/api/gemini/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: promptModel,
          systemInstruction:
            'You are Avp100x.ai Prompt Lab — calm, concise, and practical. Deliver clear copy-ready agent instructions without fluff.',
          messages: [{ role: 'user', text: promptInput.trim() }],
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPromptError(data?.error || 'Unable to run prompt right now.');
      } else {
        setPromptOutput(data?.text || '');
      }
    } catch {
      setPromptError('Network error while contacting /api/gemini/chat.');
    } finally {
      setPromptLoading(false);
    }
  };

  const generatedClaudeMd = `# CLAUDE.md — ${projectName || 'Agent Workspace'}
# Stack: ${stackTarget}

## Core Operating Principles
- Stay concise, deterministic, and evidence-first.
${strictEvidence ? '- Never invent on-chain numbers, TX hashes, or audit status; mark missing inputs UNABLE TO VERIFY.\n' : ''}${includeSolanaGuard ? '- Enforce SPL authority checks (mint/freeze), LP ratio sanity, and top-10 concentration limits.\n' : ''}- Keep environment secrets exclusively on the server (process.env.GEMINI_API_KEY).

## Verification Gate
1. Run \`npx tsc --noEmit\`
2. Run \`npm run build\`
3. Confirm mobile layout integrity at 375px viewport width
`;

  const handleDownloadClaudeMd = () => {
    const blob = new Blob([generatedClaudeMd], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'CLAUDE.md';
    a.click();
    URL.revokeObjectURL(url);
  };

  const NAV_PILLS: { id: AvpModalView; label: string; Icon: React.FC<{ className?: string }> }[] = [
    { id: 'playbooks', label: 'Playbooks', Icon: BookMarked },
    { id: 'prompt-lab', label: 'Prompt Lab', Icon: Terminal },
    { id: 'wizard', label: 'Set up my AI', Icon: Wand2 },
    { id: 'whats-new', label: "What's New", Icon: Sparkles },
  ];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="avp-hub-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-t-[28px] sm:rounded-[28px] bg-[#0A0A0B] border border-[#E06C47]/40 shadow-[0_0_60px_rgba(224,108,71,0.18)] p-5 sm:p-7 space-y-5 text-white"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
          <div className="space-y-1">
            <p className="font-mono-handle text-xs uppercase tracking-[0.2em] text-[#E06C47]">
              Claude Agent Hub
            </p>
            <h2 id="avp-hub-title" className="font-jakarta font-bold text-2xl text-white">
              Avp100x<span className="text-[#E06C47]">.ai</span>
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Avp100x workspace"
            className="min-h-[44px] min-w-[44px] rounded-full bg-white/5 border border-white/15 text-[#B3B3B3] hover:text-white hover:border-[#E06C47]/60 flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E06C47]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Sub-navigation */}
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Avp100x tools">
          {NAV_PILLS.map(({ id, label, Icon }) => {
            const selected = activeView === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => onChangeView(id)}
                className={`min-h-[44px] px-4 rounded-full text-sm font-medium inline-flex items-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E06C47] ${
                  selected
                    ? 'bg-[#E06C47] text-[#0A0A0B] font-semibold'
                    : 'bg-white/5 border border-white/15 text-[#D4D4D8] hover:text-white hover:border-[#E06C47]/50'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {/* Playbooks View */}
        {activeView === 'playbooks' && (
          <div className="space-y-3">
            <p className="text-sm text-[#A1A1AA]">
              Battle-tested Claude agent instructions built for evidence-first research and rapid security triage.
            </p>
            <div className="space-y-3">
              {PLAYBOOKS.map((item) => (
                <div
                  key={item.id}
                  className="rounded-2xl bg-white/[0.03] border border-white/10 p-4 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono-handle text-xs px-2.5 py-0.5 rounded-full bg-[#E06C47]/15 text-[#E06C47] border border-[#E06C47]/30">
                        {item.tag}
                      </span>
                      <h3 className="font-jakarta font-semibold text-base text-white">
                        {item.title}
                      </h3>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleCopy(item.id, item.prompt)}
                      className="min-h-[44px] px-3.5 rounded-full bg-white/5 border border-white/15 hover:border-[#E06C47] text-xs font-medium text-white inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E06C47]"
                    >
                      {copiedId === item.id ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#E06C47]" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 text-[#E06C47]" />
                          <span>Copy Prompt</span>
                        </>
                      )}
                    </button>
                  </div>
                  <p className="text-sm text-[#D4D4D8]">{item.summary}</p>
                  <pre className="text-xs font-mono-handle text-[#B4B4BE] bg-black/60 border border-white/10 rounded-xl p-3 overflow-x-auto whitespace-pre-wrap">
                    {item.prompt}
                  </pre>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Prompt Lab View */}
        {activeView === 'prompt-lab' && (
          <form onSubmit={handleRunPrompt} className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-[#A1A1AA]">
                Test agent system prompts live via the server-side Gemini proxy.
              </p>
              <label className="flex items-center gap-2 text-xs text-[#D4D4D8]">
                <span className="font-mono-handle">Model:</span>
                <select
                  value={promptModel}
                  onChange={(e) =>
                    setPromptModel(e.target.value as 'gemini-4-hydrogen' | 'gemini-3.1-flash-lite')
                  }
                  className="min-h-[44px] rounded-xl bg-black/60 border border-white/15 px-3 text-xs text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E06C47]"
                >
                  <option value="gemini-4-hydrogen">gemini-4-hydrogen</option>
                  <option value="gemini-3.1-flash-lite">gemini-3.1-flash-lite</option>
                </select>
              </label>
            </div>

            <textarea
              value={promptInput}
              onChange={(e) => setPromptInput(e.target.value)}
              rows={4}
              aria-label="Prompt instruction input"
              className="w-full rounded-2xl bg-black/60 border border-white/15 p-3.5 text-sm text-white placeholder:text-[#71717A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E06C47]"
              placeholder="Write or paste an agent instruction..."
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                {PLAYBOOKS.map((pb) => (
                  <button
                    key={pb.id}
                    type="button"
                    onClick={() => setPromptInput(pb.prompt)}
                    className="min-h-[44px] px-3 rounded-full bg-white/5 border border-white/10 hover:border-[#E06C47]/60 text-xs text-[#D4D4D8]"
                  >
                    Load {pb.tag}
                  </button>
                ))}
              </div>

              <button
                type="submit"
                disabled={promptLoading || !promptInput.trim()}
                className="min-h-[44px] px-5 rounded-full bg-[#E06C47] hover:bg-[#eb7f5c] disabled:opacity-50 text-[#0A0A0B] font-semibold text-sm inline-flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                {promptLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Running...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    <span>Run Prompt</span>
                  </>
                )}
              </button>
            </div>

            {promptError && (
              <div
                role="alert"
                className="rounded-xl border border-[#E06C47]/50 bg-[#E06C47]/10 p-3 text-sm text-[#FDB8A1]"
              >
                {promptError}
              </div>
            )}

            {promptOutput && (
              <div className="rounded-2xl bg-black/70 border border-white/15 p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-mono-handle text-xs uppercase tracking-wider text-[#E06C47]">
                    Output
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopy('prompt-output', promptOutput)}
                    className="min-h-[44px] px-3 rounded-full bg-white/5 border border-white/15 text-xs text-white inline-flex items-center gap-1.5"
                  >
                    {copiedId === 'prompt-output' ? (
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
                  {promptOutput}
                </div>
              </div>
            )}
          </form>
        )}

        {/* Set up my AI Wizard View */}
        {activeView === 'wizard' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between text-xs font-mono-handle text-[#A1A1AA]">
              <span>STEP {wizardStep} OF 3 · CLAUDE.MD GENERATOR</span>
              <div className="flex gap-1.5">
                {[1, 2, 3].map((step) => (
                  <button
                    key={step}
                    type="button"
                    onClick={() => setWizardStep(step as 1 | 2 | 3)}
                    aria-label={`Go to wizard step ${step}`}
                    className={`h-2.5 w-8 rounded-full transition-colors ${
                      wizardStep === step ? 'bg-[#E06C47]' : 'bg-white/15'
                    }`}
                  />
                ))}
              </div>
            </div>

            {wizardStep === 1 && (
              <div className="space-y-3 rounded-2xl bg-white/[0.03] border border-white/10 p-4">
                <label className="block space-y-1.5">
                  <span className="text-sm font-medium text-white">Workspace Name</span>
                  <input
                    type="text"
                    value={projectName}
                    onChange={(e) => setProjectName(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl bg-black/60 border border-white/15 px-3.5 text-sm text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E06C47]"
                  />
                </label>

                <div className="space-y-1.5">
                  <span className="text-sm font-medium text-white block">Primary Stack</span>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {(['Vite + React', 'Next.js + TypeScript', 'Solana Anchor + TS'] as const).map(
                      (opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => setStackTarget(opt)}
                          className={`min-h-[44px] px-3 rounded-xl border text-xs font-medium text-left transition-colors ${
                            stackTarget === opt
                              ? 'border-[#E06C47] bg-[#E06C47]/15 text-white'
                              : 'border-white/15 bg-black/50 text-[#D4D4D8]'
                          }`}
                        >
                          {opt}
                        </button>
                      ),
                    )}
                  </div>
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="button"
                    onClick={() => setWizardStep(2)}
                    className="min-h-[44px] px-5 rounded-full bg-[#E06C47] text-[#0A0A0B] font-semibold text-sm"
                  >
                    Next: Guardrails →
                  </button>
                </div>
              </div>
            )}

            {wizardStep === 2 && (
              <div className="space-y-3 rounded-2xl bg-white/[0.03] border border-white/10 p-4">
                <label className="min-h-[44px] flex items-center gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={strictEvidence}
                    onChange={(e) => setStrictEvidence(e.target.checked)}
                    className="w-4 h-4 accent-[#E06C47]"
                  />
                  <span className="text-sm text-[#E4E4E7]">
                    Enforce non-hallucination abstention rule (`UNABLE TO VERIFY`)
                  </span>
                </label>

                <label className="min-h-[44px] flex items-center gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeSolanaGuard}
                    onChange={(e) => setIncludeSolanaGuard(e.target.checked)}
                    className="w-4 h-4 accent-[#E06C47]"
                  />
                  <span className="text-sm text-[#E4E4E7]">
                    Include Solana SPL authority &amp; LP ratio verification checklist
                  </span>
                </label>

                <div className="flex justify-between pt-2">
                  <button
                    type="button"
                    onClick={() => setWizardStep(1)}
                    className="min-h-[44px] px-4 rounded-full border border-white/15 text-sm text-[#D4D4D8]"
                  >
                    ← Back
                  </button>
                  <button
                    type="button"
                    onClick={() => setWizardStep(3)}
                    className="min-h-[44px] px-5 rounded-full bg-[#E06C47] text-[#0A0A0B] font-semibold text-sm"
                  >
                    Generate CLAUDE.md →
                  </button>
                </div>
              </div>
            )}

            {wizardStep === 3 && (
              <div className="space-y-3">
                <pre className="text-xs font-mono-handle text-[#E4E4E7] bg-black/70 border border-white/15 rounded-2xl p-4 overflow-x-auto whitespace-pre-wrap">
                  {generatedClaudeMd}
                </pre>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setWizardStep(2)}
                    className="min-h-[44px] px-4 rounded-full border border-white/15 text-sm text-[#D4D4D8]"
                  >
                    ← Edit Options
                  </button>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopy('claude-md', generatedClaudeMd)}
                      className="min-h-[44px] px-4 rounded-full bg-white/5 border border-white/15 text-sm text-white inline-flex items-center gap-2"
                    >
                      {copiedId === 'claude-md' ? (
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
                      onClick={handleDownloadClaudeMd}
                      className="min-h-[44px] px-5 rounded-full bg-[#E06C47] text-[#0A0A0B] font-semibold text-sm inline-flex items-center gap-2"
                    >
                      <Download className="w-4 h-4" />
                      <span>Download CLAUDE.md</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* What's New View */}
        {activeView === 'whats-new' && (
          <div className="space-y-3">
            {WHATS_NEW_ITEMS.map((entry) => (
              <div
                key={entry.title}
                className="rounded-2xl bg-white/[0.03] border border-white/10 p-4 space-y-1.5"
              >
                <span className="font-mono-handle text-xs text-[#E06C47]">{entry.date}</span>
                <h3 className="font-jakarta font-semibold text-base text-white">{entry.title}</h3>
                <p className="text-sm text-[#D4D4D8] leading-relaxed">{entry.detail}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
