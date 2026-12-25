import React, { useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, BookOpen, ChevronDown, ChevronUp, ClipboardList, Clock, FileText, Search } from 'lucide-react';
import type { ArchiveDoc } from '../../data/toxicologyData';
import type { AutopsyReport, RiskLevel } from '../../types/autopsy';
import { fetchLatestReportsMerged } from '../../lib/autopsyStore';
import { CopyAddressButton, RiskBadge } from '../../components/autopsy/AutopsyChrome';
import { ArchivePage } from '../ArchivePage';
import { RecordPage } from '../RecordPage';

type ArchiveTab = 'reports' | 'research';
type RiskFilter = 'ALL' | RiskLevel;

const RISK_FILTERS: { id: RiskFilter; label: string }[] = [
  { id: 'ALL', label: 'All' },
  { id: 'High', label: 'High' },
  { id: 'Elevated', label: 'Elevated' },
  { id: 'No major flags found', label: 'No major flags' },
  { id: 'Incomplete', label: 'Incomplete' },
];

interface LabArchivePageProps {
  bookmarkedIds: Set<string>;
  syncLoading: boolean;
  syncError?: string | null;
  onRetrySync?: () => void;
  onToggleBookmark: (doc: ArchiveDoc) => void;
  onSelectDoc: (doc: ArchiveDoc) => void;
  isPublicRecordView: boolean;
  onSetPublicView: (publicView: boolean) => void;
  onNavigate: (path: string) => void;
}

export const LabArchivePage: React.FC<LabArchivePageProps> = ({
  bookmarkedIds,
  syncLoading,
  syncError,
  onRetrySync,
  onToggleBookmark,
  onSelectDoc,
  isPublicRecordView,
  onSetPublicView,
  onNavigate,
}) => {
  const [tab, setTab] = useState<ArchiveTab>('reports');
  const [reports, setReports] = useState<AutopsyReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [riskFilter, setRiskFilter] = useState<RiskFilter>('ALL');
  const [recordOpen, setRecordOpen] = useState(false);

  useEffect(() => {
    let active = true;
    fetchLatestReportsMerged(50)
      .then((items) => {
        if (active) setReports(items);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return reports.filter((r) => {
      if (riskFilter !== 'ALL' && r.riskLevel !== riskFilter) return false;
      if (!q) return true;
      return (
        r.subjectName.toLowerCase().includes(q) ||
        r.subjectSymbol.toLowerCase().includes(q) ||
        r.normalizedTarget.toLowerCase().includes(q) ||
        r.headline.toLowerCase().includes(q)
      );
    });
  }, [reports, query, riskFilter]);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="space-y-1">
        <h1 className="font-heading text-2xl font-bold tracking-tight text-white sm:text-3xl">
          Archive
        </h1>
        <p className="text-sm text-zinc-400">Published check reports and research documents.</p>
      </div>

      {/* Two Tabs: Reports | Research */}
      <div
        role="tablist"
        aria-label="Archive sections"
        className="flex items-center gap-2 border-b border-[#1E1E24] pb-3"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'reports'}
          onClick={() => setTab('reports')}
          className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg px-4 text-sm font-semibold transition-colors ${
            tab === 'reports'
              ? 'bg-[#E62B2B] text-white'
              : 'border border-[#27272E] bg-[#0E0E11] text-zinc-300 hover:border-zinc-500 hover:text-white'
          }`}
        >
          <FileText className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Reports</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={tab === 'research'}
          onClick={() => setTab('research')}
          className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg px-4 text-sm font-semibold transition-colors ${
            tab === 'research'
              ? 'bg-[#E62B2B] text-white'
              : 'border border-[#27272E] bg-[#0E0E11] text-zinc-300 hover:border-zinc-500 hover:text-white'
          }`}
        >
          <BookOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Research</span>
        </button>
      </div>

      {tab === 'reports' ? (
        <div className="space-y-6">
          {/* Search + Risk Filter */}
          <div className="space-y-3">
            <div className="relative flex items-center rounded-xl border border-[#27272E] bg-[#0E0E11] px-3 focus-within:border-zinc-400">
              <Search className="h-4 w-4 shrink-0 text-zinc-400" aria-hidden="true" />
              <label htmlFor="archive-search-input" className="sr-only">
                Search published reports
              </label>
              <input
                id="archive-search-input"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search name, ticker, or address"
                className="min-h-[44px] w-full bg-transparent px-2.5 text-base text-white placeholder:text-zinc-500 focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by risk level">
              {RISK_FILTERS.map((f) => {
                const active = riskFilter === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setRiskFilter(f.id)}
                    className={`min-h-[44px] rounded-lg border px-3 text-xs font-medium transition-colors ${
                      active
                        ? 'border-[#E62B2B] bg-[#E62B2B]/15 text-[#FF7A7A]'
                        : 'border-[#27272E] bg-[#0E0E11] text-zinc-300 hover:border-zinc-500 hover:text-white'
                    }`}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>
          </div>

          {loading ? (
            <div className="space-y-3">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="h-24 animate-pulse rounded-xl border border-[#1E1E24] bg-[#0D0D10]"
                />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#2A2A33] bg-[#0B0B0E] px-6 py-10 text-center">
              <p className="font-heading text-base font-semibold text-zinc-200">
                {query.trim() || riskFilter !== 'ALL'
                  ? 'No matching reports'
                  : 'No published reports yet'}
              </p>
              <p className="mt-1 text-sm text-zinc-400">
                {query.trim() || riskFilter !== 'ALL'
                  ? 'Try clearing your search or risk filter.'
                  : 'Run a check from Investigate to publish a report.'}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filtered.map((report) => (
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
                      <h2 className="mt-2 truncate font-heading text-base font-bold text-white">
                        {report.subjectName}{' '}
                        <span className="font-mono text-xs font-normal text-zinc-400">
                          {report.subjectSymbol}
                        </span>
                      </h2>
                    </div>
                    <ArrowUpRight
                      className="h-4 w-4 shrink-0 text-zinc-500 group-hover:text-white"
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

          {/* Secondary collapsible Legacy Track Record (keeps all existing records & exports intact) */}
          <section className="rounded-xl border border-[#22222A] bg-[#0C0C0F]">
            <button
              type="button"
              aria-expanded={recordOpen}
              onClick={() => setRecordOpen((v) => !v)}
              className="flex min-h-[52px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-[#121216]"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <ClipboardList className="h-4 w-4 shrink-0 text-[#E62B2B]" aria-hidden="true" />
                <div className="min-w-0">
                  <span className="block font-heading text-sm font-bold text-white">
                    Legacy Track Record
                  </span>
                  <span className="block text-xs text-zinc-400">
                    Hash-chained history, outcome log, and exports from /record
                  </span>
                </div>
              </div>
              {recordOpen ? (
                <ChevronUp className="h-4 w-4 shrink-0 text-zinc-400" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-4 w-4 shrink-0 text-zinc-400" aria-hidden="true" />
              )}
            </button>

            {recordOpen && (
              <div className="overflow-x-hidden border-t border-[#1E1E24] p-3 sm:p-5">
                <RecordPage
                  isPublicView={isPublicRecordView}
                  onSetPublicView={onSetPublicView}
                />
              </div>
            )}
          </section>
        </div>
      ) : (
        <div className="overflow-x-hidden">
          <ArchivePage
            bookmarkedIds={bookmarkedIds}
            syncLoading={syncLoading}
            syncError={syncError}
            onRetrySync={onRetrySync}
            onToggleBookmark={onToggleBookmark}
            onOpenDoc={onSelectDoc}
            onOpenLab={() => onNavigate('/')}
          />
        </div>
      )}
    </div>
  );
};
