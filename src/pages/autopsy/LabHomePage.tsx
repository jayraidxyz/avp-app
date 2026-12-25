import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowUpRight, Clock, FlaskConical, GitBranch, Search } from 'lucide-react';
import type { AutopsyReport } from '../../types/autopsy';
import { fetchLatestReportsMerged } from '../../lib/autopsyStore';
import {
  AutopsyInputForm,
  LaneBadge,
  RiskBadge,
} from '../../components/autopsy/AutopsyChrome';

interface LabHomePageProps {
  onRunStarted: (runId: string, cached: boolean, reportId: string | null) => void;
  onNavigate: (path: string) => void;
}

export const LabHomePage: React.FC<LabHomePageProps> = ({ onRunStarted, onNavigate }) => {
  const [reports, setReports] = useState<AutopsyReport[]>([]);
  const [loadingReports, setLoadingReports] = useState(true);

  useEffect(() => {
    let active = true;
    fetchLatestReportsMerged(8)
      .then((items) => {
        if (active) setReports(items);
      })
      .finally(() => {
        if (active) setLoadingReports(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="space-y-14">
      {/* Editorial Hero + Visible Input */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="mx-auto max-w-3xl pt-4 text-center sm:pt-10"
      >
        <p className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-[#FF554A]">
          Avp100x Lab
        </p>
        <h1 className="mt-3 font-heading text-4xl font-bold tracking-tight text-white sm:text-6xl">
          Paste it before you trust it.
        </h1>
        <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-zinc-400 sm:text-lg">
          One input, two evidence lanes. Code calculates every flag and risk level; Gemini only
          explains what was actually observed.
        </p>

        <div className="mt-8 text-left">
          <AutopsyInputForm
            onRunStarted={onRunStarted}
            onCoinSearch={(q) => onNavigate(`/coins?q=${encodeURIComponent(q)}`)}
            inputId="hero-autopsy-input"
          />
          <div className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-zinc-400">
            <span>Looking to research a coin?</span>
            <button
              type="button"
              onClick={() => onNavigate('/coins')}
              className="font-mono font-semibold text-emerald-400 hover:text-emerald-300"
            >
              Search coins, trade flow & narrative →
            </button>
          </div>
        </div>
      </motion.section>

      {/* Two Auto-Detected Lanes */}
      <section className="grid gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-[#E62B2B]/30 bg-[#0D0D10] p-6">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 font-heading text-lg font-bold text-white">
              <FlaskConical className="h-5 w-5 text-[#E62B2B]" aria-hidden="true" />
              Toxicology
            </span>
            <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
              Live
            </span>
          </div>
          <p className="mt-2.5 text-sm leading-relaxed text-zinc-400">
            Solana token autopsy via Helius RPC and DexScreener v1. Inspects mint and freeze
            authorities, supply, Token-2022 extensions, largest accounts, and DEX liquidity.
          </p>
          <div className="mt-4 flex flex-wrap gap-2 font-mono text-[11px] text-zinc-300">
            <span className="rounded border border-[#24242B] bg-[#141418] px-2 py-1">
              Hunter: RPC + Dex
            </span>
            <span className="rounded border border-[#24242B] bg-[#141418] px-2 py-1">
              Skeptic: Code rules
            </span>
            <span className="rounded border border-[#24242B] bg-[#141418] px-2 py-1">
              Verdict: Plain English
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-[#E06C47]/30 bg-[#0D0D10] p-6">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 font-heading text-lg font-bold text-white">
              <GitBranch className="h-5 w-5 text-[#E06C47]" aria-hidden="true" />
              Agent Lab
            </span>
            <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#F5A88C]">
              Phase 2 next
            </span>
          </div>
          <p className="mt-2.5 text-sm leading-relaxed text-zinc-400">
            Read-only GitHub repository autopsy for AI tools and agents. Scans install scripts,
            masked hardcoded secrets, outbound calls, dangerous calls, and licence without
            executing code.
          </p>
          <div className="mt-4 flex flex-wrap gap-2 font-mono text-[11px] text-zinc-400">
            <span className="rounded border border-[#24242B] bg-[#141418] px-2 py-1">
              Read-only GitHub API
            </span>
            <span className="rounded border border-[#24242B] bg-[#141418] px-2 py-1">
              No code execution
            </span>
          </div>
        </div>
      </section>

      {/* Latest Published Reports */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-3 border-b border-[#1E1E24] pb-3">
          <div>
            <h2 className="font-heading text-xl font-bold text-white">Latest reports</h2>
            <p className="text-xs text-zinc-400">
              Immutable snapshots cached for 10 minutes. Zero mock reports.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/method')}
            className="text-xs font-medium text-zinc-300 hover:text-white"
          >
            How checks work →
          </button>
        </div>

        {loadingReports ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {[0, 1].map((idx) => (
              <div
                key={idx}
                className="h-28 animate-pulse rounded-xl border border-[#1E1E24] bg-[#0D0D10]"
              />
            ))}
          </div>
        ) : reports.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#2A2A33] bg-[#0B0B0E] px-6 py-12 text-center">
            <Search className="h-6 w-6 text-zinc-500" aria-hidden="true" />
            <p className="mt-3 font-heading text-base font-semibold text-zinc-200">
              No investigations published yet
            </p>
            <p className="mt-1 max-w-md text-sm text-zinc-400">
              Paste a Solana token mint address above to run Hunter → Skeptic → Verdict and
              publish your first immutable report.
            </p>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {reports.map((report) => (
              <button
                key={report.id}
                type="button"
                onClick={() => onNavigate(`/report/${report.id}`)}
                className="group flex flex-col justify-between rounded-xl border border-[#22222A] bg-[#0D0D10] p-5 text-left transition-colors hover:border-zinc-500"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <LaneBadge lane={report.lane} />
                      <RiskBadge level={report.riskLevel} />
                    </div>
                    <h3 className="mt-2.5 truncate font-heading text-base font-bold text-white group-hover:text-zinc-100">
                      {report.subjectName}{' '}
                      <span className="font-mono text-xs font-normal text-zinc-400">
                        {report.subjectSymbol}
                      </span>
                    </h3>
                  </div>
                  <ArrowUpRight
                    className="h-4 w-4 shrink-0 text-zinc-500 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-white"
                    aria-hidden="true"
                  />
                </div>
                <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-zinc-400">
                  {report.headline}
                </p>
                <div className="mt-3 flex items-center justify-between gap-2 font-mono text-[11px] text-zinc-500">
                  <span className="truncate">{report.normalizedTarget}</span>
                  <span className="inline-flex shrink-0 items-center gap-1">
                    <Clock className="h-3 w-3" aria-hidden="true" />
                    {new Date(report.createdAt).toLocaleDateString()}
                  </span>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
