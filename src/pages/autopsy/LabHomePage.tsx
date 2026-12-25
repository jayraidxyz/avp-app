import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, ArrowUpRight, Briefcase, Clock, Search } from 'lucide-react';
import type { AutopsyReport } from '../../types/autopsy';
import { fetchLatestReportsMerged } from '../../lib/autopsyStore';
import {
  AutopsyInputForm,
  CopyAddressButton,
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
    fetchLatestReportsMerged(3)
      .then((items) => {
        if (active) setReports(items.slice(0, 3));
      })
      .finally(() => {
        if (active) setLoadingReports(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const latestReport = reports[0] ?? null;

  return (
    <div className="mx-auto max-w-3xl space-y-10 sm:space-y-12">
      {/* 1. Headline, 2. Search box & Investigate button, 3. Try an example */}
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="pt-2 sm:pt-8"
      >
        <h1 className="font-heading text-3xl font-bold tracking-tight text-white sm:text-5xl">
          Paste it before you trust it.
        </h1>

        <div className="mt-6">
          <AutopsyInputForm
            onRunStarted={onRunStarted}
            onCoinSearch={(q) => onNavigate(`/coins?q=${encodeURIComponent(q)}`)}
            inputId="hero-autopsy-input"
          />
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          {latestReport ? (
            <button
              type="button"
              onClick={() => onNavigate(`/report/${latestReport.id}`)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#27272E] bg-[#0E0E11] px-4 text-sm font-medium text-zinc-200 transition-colors hover:border-zinc-500 hover:text-white"
            >
              <span>Try an example</span>
              <span className="font-mono text-xs text-zinc-400">
                {latestReport.subjectSymbol}
              </span>
              <ArrowRight className="h-3.5 w-3.5 text-zinc-400" aria-hidden="true" />
            </button>
          ) : (
            <span className="text-xs text-zinc-500">
              {loadingReports
                ? 'Loading latest example…'
                : 'No published reports yet — paste a mint address above to create the first.'}
            </span>
          )}
        </div>
      </motion.section>

      {/* 4. Three latest reports, then "View all" */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-3 border-b border-[#1E1E24] pb-3">
          <h2 className="font-heading text-lg font-bold text-white sm:text-xl">Latest reports</h2>
          <button
            type="button"
            onClick={() => onNavigate('/archive')}
            className="inline-flex min-h-[44px] items-center gap-1 rounded-md px-2 text-sm font-medium text-[#FF7A7A] hover:text-white"
          >
            <span>View all</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        {loadingReports ? (
          <div className="space-y-3">
            {[0, 1, 2].map((idx) => (
              <div
                key={idx}
                className="h-28 animate-pulse rounded-xl border border-[#1E1E24] bg-[#0D0D10]"
              />
            ))}
          </div>
        ) : reports.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#2A2A33] bg-[#0B0B0E] px-6 py-10 text-center">
            <Search className="h-5 w-5 text-zinc-500" aria-hidden="true" />
            <p className="mt-2 font-heading text-base font-semibold text-zinc-200">
              No reports published yet
            </p>
            <p className="mt-1 max-w-sm text-sm text-zinc-400">
              Paste a Solana mint address above to run your first check.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {reports.map((report) => (
              <div
                key={report.id}
                role="button"
                tabIndex={0}
                onClick={() => onNavigate(`/report/${report.id}`)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onNavigate(`/report/${report.id}`);
                  }
                }}
                className="group cursor-pointer rounded-xl border border-[#22222A] bg-[#0D0D10] p-4 transition-colors hover:border-zinc-500 sm:p-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <RiskBadge level={report.riskLevel} />
                    <h3 className="mt-2 truncate font-heading text-base font-bold text-white">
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
                <p className="mt-1.5 line-clamp-2 text-sm text-zinc-400">{report.headline}</p>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <CopyAddressButton value={report.normalizedTarget} />
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] text-zinc-500">
                    <Clock className="h-3 w-3" aria-hidden="true" />
                    {new Date(report.createdAt).toLocaleDateString()}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 5. One card linking to Workspace */}
      <section>
        <button
          type="button"
          onClick={() => onNavigate('/avp100x')}
          className="group flex w-full items-center justify-between gap-4 rounded-xl border border-[#E06C47]/40 bg-[#120E0C] p-5 text-left transition-colors hover:border-[#E06C47]"
        >
          <div className="min-w-0">
            <span className="inline-flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#F5A88C]">
              <Briefcase className="h-3.5 w-3.5 text-[#E06C47]" aria-hidden="true" />
              Workspace
            </span>
            <h2 className="mt-1.5 font-heading text-lg font-bold text-white">
              Workflows, Prompt Studio &amp; Agent Setup
            </h2>
            <p className="mt-1 text-sm text-zinc-400">
              Open Avp100x tools for repeatable prompts and research checklists.
            </p>
          </div>
          <ArrowRight
            className="h-5 w-5 shrink-0 text-[#E06C47] transition-transform group-hover:translate-x-1"
            aria-hidden="true"
          />
        </button>
      </section>
    </div>
  );
};
