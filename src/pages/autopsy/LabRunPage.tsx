import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Loader2,
  XCircle,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { AutopsyRunState, StageKey, StageState } from '../../types/autopsy';
import { publishReportToFirestore } from '../../lib/autopsyStore';
import { LaneBadge, RiskBadge } from '../../components/autopsy/AutopsyChrome';

interface LabRunPageProps {
  runId: string;
  user: User | null;
  onNavigate: (path: string, replace?: boolean) => void;
}

const STAGE_ORDER: StageKey[] = ['hunter', 'skeptic', 'verdict'];

const STAGE_SUBTITLES: Record<StageKey, string> = {
  hunter: 'Validate input & collect raw data in parallel',
  skeptic: 'Run deterministic code checks & challenge claims',
  verdict: 'Explain deterministic findings in plain English',
};

function StageStatusRow({ stage }: { stage: StageState }) {
  const Icon =
    stage.status === 'complete'
      ? CheckCircle2
      : stage.status === 'partial'
        ? AlertTriangle
        : stage.status === 'failed'
          ? XCircle
          : stage.status === 'running'
            ? Loader2
            : Clock;

  const badgeText =
    stage.status === 'complete'
      ? 'Complete'
      : stage.status === 'partial'
        ? 'Partial'
        : stage.status === 'failed'
          ? 'Failed'
          : stage.status === 'running'
            ? 'Running'
            : 'Pending';

  const colorClass =
    stage.status === 'complete'
      ? 'border-emerald-500/35 bg-emerald-500/5 text-emerald-300'
      : stage.status === 'partial'
        ? 'border-amber-500/40 bg-amber-500/5 text-amber-300'
        : stage.status === 'failed'
          ? 'border-[#E62B2B]/50 bg-[#E62B2B]/10 text-[#FF7A7A]'
          : stage.status === 'running'
            ? 'border-zinc-400/50 bg-[#121216] text-white'
            : 'border-[#202027] bg-[#0B0B0E] text-zinc-500';

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className={`rounded-xl border p-5 ${colorClass}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <Icon
            className={`mt-0.5 h-5 w-5 shrink-0 ${stage.status === 'running' ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          <div>
            <h2 className="font-heading text-base font-bold text-white">{stage.label}</h2>
            <p className="text-xs text-zinc-400">{STAGE_SUBTITLES[stage.key]}</p>
          </div>
        </div>
        <div className="flex items-center gap-2 font-mono text-xs">
          {typeof stage.durationMs === 'number' && (
            <span className="text-zinc-400">{(stage.durationMs / 1000).toFixed(2)}s</span>
          )}
          <span className="rounded border border-current/35 px-2 py-0.5 text-[11px] uppercase tracking-wider">
            {badgeText}
          </span>
        </div>
      </div>
      <p className="mt-3 font-mono text-xs leading-relaxed text-zinc-300">{stage.detail}</p>
    </motion.div>
  );
}

export const LabRunPage: React.FC<LabRunPageProps> = ({ runId, user, onNavigate }) => {
  const [run, setRun] = useState<AutopsyRunState | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [streamMode, setStreamMode] = useState<'sse' | 'polling'>('sse');
  const persistedRef = useRef<string | null>(null);
  const startedAtRef = useRef<number>(Date.now());

  // Real elapsed timer while running (NOT a fake progress bar)
  useEffect(() => {
    if (run?.status === 'complete' || run?.status === 'failed') return;
    const id = window.setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - startedAtRef.current) / 1000));
    }, 500);
    return () => window.clearInterval(id);
  }, [run?.status]);

  // Connect to SSE stream with automatic polling fallback
  useEffect(() => {
    let cancelled = false;
    let pollTimer: number | null = null;
    let source: EventSource | null = null;

    const startPolling = () => {
      if (cancelled) return;
      setStreamMode('polling');
      const poll = async () => {
        if (cancelled) return;
        try {
          const resp = await fetch(`/api/autopsy/runs/${encodeURIComponent(runId)}`);
          if (!resp.ok) {
            if (resp.status === 404) {
              setLoadError('This investigation run was not found or has expired.');
              return;
            }
          } else {
            const state = (await resp.json()) as AutopsyRunState;
            if (!cancelled) setRun(state);
            if (state.status === 'complete' || state.status === 'failed') return;
          }
        } catch {
          // Keep polling on transient hiccup
        }
        pollTimer = window.setTimeout(poll, 1000);
      };
      void poll();
    };

    try {
      source = new EventSource(`/api/autopsy/runs/${encodeURIComponent(runId)}/stream`);
      source.onmessage = (event) => {
        if (cancelled) return;
        try {
          const state = JSON.parse(event.data) as AutopsyRunState;
          setRun(state);
          if (state.status === 'complete' || state.status === 'failed') {
            source?.close();
          }
        } catch {
          // Ignore malformed event chunk
        }
      };
      source.onerror = () => {
        source?.close();
        if (!cancelled) {
          startPolling();
        }
      };
    } catch {
      startPolling();
    }

    return () => {
      cancelled = true;
      source?.close();
      if (pollTimer !== null) window.clearTimeout(pollTimer);
    };
  }, [runId]);

  // Persist immutable report to Firestore when a verified user finishes a run
  useEffect(() => {
    if (
      run?.status === 'complete' &&
      run.report &&
      !run.cached &&
      user?.emailVerified &&
      persistedRef.current !== run.report.id
    ) {
      persistedRef.current = run.report.id;
      void publishReportToFirestore(run.report).catch(() => {
        // Non-blocking: report remains viewable via server cache
      });
    }
  }, [run?.status, run?.report, run?.cached, user?.emailVerified]);

  if (loadError) {
    return (
      <div className="mx-auto max-w-2xl rounded-xl border border-[#E62B2B]/40 bg-[#0D0D10] p-8 text-center">
        <XCircle className="mx-auto h-7 w-7 text-[#FF6B6B]" aria-hidden="true" />
        <h1 className="mt-3 font-heading text-xl font-bold text-white">Run unavailable</h1>
        <p className="mt-2 text-sm text-zinc-400">{loadError}</p>
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="mt-6 rounded-lg bg-[#E62B2B] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#FF3D3D]"
        >
          Back to Avp100x Lab
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="rounded-xl border border-[#24242C] bg-[#0D0D10] p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {run && <LaneBadge lane={run.lane} />}
            {run?.cached && (
              <span className="rounded border border-zinc-600/50 bg-zinc-800 px-2 py-0.5 font-mono text-[11px] text-zinc-200">
                10m cache
              </span>
            )}
          </div>
          <span className="font-mono text-xs text-zinc-400">
            {run?.status === 'complete'
              ? 'Finished'
              : run?.status === 'failed'
                ? 'Stopped'
                : `${elapsedSec}s elapsed · ${streamMode === 'sse' ? 'Live stream' : 'Polling'}`}
          </span>
        </div>

        <h1 className="mt-3 font-heading text-2xl font-bold text-white sm:text-3xl">
          {run?.status === 'complete'
            ? 'Investigation complete'
            : run?.status === 'failed'
              ? 'Investigation failed'
              : 'Running live investigation'}
        </h1>
        <p className="mt-2 break-all font-mono text-xs text-zinc-400">
          {run?.normalizedTarget || runId}
        </p>
      </div>

      {/* Real Stage Status Cards (No fake progress bars) */}
      <div className="space-y-3">
        {run ? (
          STAGE_ORDER.map((key) => <StageStatusRow key={key} stage={run.stages[key]} />)
        ) : (
          <div className="space-y-3">
            {STAGE_ORDER.map((key) => (
              <div
                key={key}
                className="h-24 animate-pulse rounded-xl border border-[#1E1E24] bg-[#0D0D10]"
              />
            ))}
          </div>
        )}
      </div>

      {run?.status === 'complete' && run.report && (
        <div className="flex flex-col gap-4 rounded-xl border border-zinc-600/50 bg-[#101014] p-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1.5">
            <RiskBadge level={run.report.riskLevel} />
            <p className="font-heading text-lg font-bold text-white">{run.report.headline}</p>
            <p className="text-xs text-zinc-400">
              {run.report.findings.length} finding(s) assembled · {run.report.unknown.length}{' '}
              unknown / could not check.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate(`/report/${run.report!.id}`, true)}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-[#E62B2B] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#FF3D3D]"
          >
            <span>Open report</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {run?.status === 'failed' && (
        <div className="rounded-xl border border-[#E62B2B]/50 bg-[#E62B2B]/10 p-5 text-sm text-[#FF9B9B]">
          {run.error || 'The pipeline stopped unexpectedly.'}
        </div>
      )}
    </div>
  );
};
