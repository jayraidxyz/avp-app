import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  HelpCircle,
  Image as ImageIcon,
  MessageSquarePlus,
  RefreshCw,
  Share2,
  ShieldAlert,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { AutopsyFinding, AutopsyReport, AutopsyRevision } from '../../types/autopsy';
import {
  appendRevisionToFirestore,
  fetchReportWithFallback,
} from '../../lib/autopsyStore';
import { LaneBadge, RiskBadge } from '../../components/autopsy/AutopsyChrome';

interface LabReportPageProps {
  reportId: string;
  user: User | null;
  onNavigate: (path: string) => void;
  onRunStarted: (runId: string, cached: boolean, reportId: string | null) => void;
}

function formatCompactUsd(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return 'Could not check';
  if (val >= 1_000_000_000) return `$${(val / 1_000_000_000).toFixed(2)}B`;
  if (val >= 1_000_000) return `$${(val / 1_000_000).toFixed(2)}M`;
  if (val >= 1_000) return `$${(val / 1_000).toFixed(1)}K`;
  return `$${Math.round(val).toLocaleString()}`;
}

function buildPostToXText(report: AutopsyReport): string {
  const highCount = report.findings.filter((f) => f.severity === 'high').length;
  const elevCount = report.findings.filter((f) => f.severity === 'elevated').length;
  const unknownCount = report.unknown.length;
  const url = typeof window !== 'undefined' ? `${window.location.origin}/report/${report.id}` : '';
  return [
    `Avp100x Lab · ${report.lane === 'token' ? 'Toxicology' : 'Agent Lab'}`,
    `${report.subjectName} (${report.subjectSymbol}) — Risk: ${report.riskLevel}`,
    `High flags: ${highCount} · Elevated: ${elevCount} · Unknown: ${unknownCount}`,
    report.headline,
    'Research, not financial advice.',
    url,
  ]
    .filter(Boolean)
    .join('\n');
}

function FindingCard({ finding }: { finding: AutopsyFinding }) {
  const sevStyle =
    finding.severity === 'high'
      ? 'border-[#E62B2B]/45 bg-[#E62B2B]/8 text-[#FF7A7A]'
      : finding.severity === 'elevated'
        ? 'border-amber-500/40 bg-amber-500/8 text-amber-300'
        : finding.severity === 'unknown'
          ? 'border-zinc-600/50 bg-zinc-800/35 text-zinc-300'
          : 'border-emerald-500/30 bg-emerald-500/5 text-emerald-300';

  const Icon =
    finding.severity === 'high'
      ? ShieldAlert
      : finding.severity === 'elevated'
        ? AlertTriangle
        : finding.severity === 'unknown'
          ? HelpCircle
          : CheckCircle2;

  return (
    <article className="rounded-xl border border-[#22222A] bg-[#0D0D10] p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-start gap-2.5">
          <span className={`mt-0.5 inline-flex rounded border p-1 ${sevStyle}`}>
            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                {finding.category}
              </span>
              <span
                className={`rounded border px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider ${sevStyle}`}
              >
                {finding.severity}
              </span>
            </div>
            <h3 className="mt-1 font-heading text-base font-bold text-white">{finding.title}</h3>
          </div>
        </div>
        <span className="font-mono text-[11px] text-zinc-500">
          {new Date(finding.timestamp).toLocaleString()}
        </span>
      </div>

      <p className="mt-3 text-sm leading-relaxed text-zinc-300">{finding.meaning}</p>

      <div className="mt-3 overflow-x-auto rounded-lg border border-[#1E1E25] bg-[#070709] p-3">
        <pre className="whitespace-pre-wrap break-all font-mono text-xs text-zinc-300">
          {finding.evidence}
        </pre>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
        <span>Source: {finding.sourceName}</span>
        {finding.sourceUrl && (
          <a
            href={finding.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-mono text-[11px] text-zinc-200 hover:text-white"
          >
            <span>Open source</span>
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </a>
        )}
      </div>
    </article>
  );
}

export const LabReportPage: React.FC<LabReportPageProps> = ({
  reportId,
  user,
  onNavigate,
  onRunStarted,
}) => {
  const [report, setReport] = useState<AutopsyReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedState, setCopiedState] = useState<'link' | 'x' | null>(null);
  const [showXPreview, setShowXPreview] = useState(false);
  const [rescanning, setRescanning] = useState(false);
  const [correctionNote, setCorrectionNote] = useState('');
  const [correctionSubmitting, setCorrectionSubmitting] = useState(false);
  const [correctionMessage, setCorrectionMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    fetchReportWithFallback(reportId)
      .then((found) => {
        if (!active) return;
        if (!found) {
          setError('Report not found. It may have expired from the 10-minute server cache without being saved.');
        } else {
          setReport(found);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reportId]);

  const copyText = async (text: string, type: 'link' | 'x') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedState(type);
      window.setTimeout(() => setCopiedState(null), 2000);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const handleRescan = async () => {
    if (!report) return;
    setRescanning(true);
    try {
      const resp = await fetch('/api/autopsy/runs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          input: report.normalizedTarget,
          forceRescan: true,
          parentReportId: report.id,
        }),
      });
      const json = (await resp.json()) as {
        runId?: string;
        cached?: boolean;
        reportId?: string | null;
      };
      if (resp.ok && json.runId) {
        onRunStarted(json.runId, Boolean(json.cached), json.reportId ?? null);
      }
    } finally {
      setRescanning(false);
    }
  };

  const handleAddCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!report) return;
    const note = correctionNote.trim();
    if (note.length < 5) {
      setCorrectionMessage('Enter at least 5 characters for a dated correction.');
      return;
    }
    setCorrectionSubmitting(true);
    setCorrectionMessage(null);
    try {
      const authorLabel = user?.displayName || 'Researcher Note';
      const resp = await fetch(`/api/autopsy/reports/${encodeURIComponent(report.id)}/corrections`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ note, authorLabel }),
      });
      const json = (await resp.json()) as { revision?: AutopsyRevision; error?: string };
      if (!resp.ok || !json.revision) {
        setCorrectionMessage(json.error || 'Could not append correction.');
        return;
      }
      if (user?.emailVerified) {
        void appendRevisionToFirestore(report.id, json.revision);
      }
      setReport((prev) =>
        prev
          ? {
              ...prev,
              revisions: [json.revision!, ...(prev.revisions || [])],
            }
          : prev,
      );
      setCorrectionNote('');
      setCorrectionMessage('Dated correction appended. The original report was not modified.');
    } catch {
      setCorrectionMessage('Network error appending correction.');
    } finally {
      setCorrectionSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-44 animate-pulse rounded-xl border border-[#1E1E24] bg-[#0D0D10]" />
        <div className="h-56 animate-pulse rounded-xl border border-[#1E1E24] bg-[#0D0D10]" />
      </div>
    );
  }

  if (error || !report) {
    return (
      <div className="mx-auto max-w-2xl rounded-xl border border-[#2A2A32] bg-[#0D0D10] p-8 text-center">
        <HelpCircle className="mx-auto h-7 w-7 text-zinc-400" aria-hidden="true" />
        <h1 className="mt-3 font-heading text-xl font-bold text-white">Report unavailable</h1>
        <p className="mt-2 text-sm text-zinc-400">{error || 'Report could not be loaded.'}</p>
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="mt-6 rounded-lg bg-[#E62B2B] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#FF3D3D]"
        >
          Run a new investigation
        </button>
      </div>
    );
  }

  const shareUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/report/${report.id}` : '';
  const xText = buildPostToXText(report);
  const ogSvgUrl = `/api/autopsy/reports/${encodeURIComponent(report.id)}/og.svg`;
  const snap = report.tokenSnapshot;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to Avp100x Lab
        </button>
        {report.parentReportId && (
          <button
            type="button"
            onClick={() => onNavigate(`/report/${report.parentReportId}`)}
            className="font-mono text-xs text-zinc-400 hover:text-white"
          >
            Re-scan of {report.parentReportId} →
          </button>
        )}
      </div>

      {/* Report Header */}
      <section className="overflow-hidden rounded-2xl border border-[#26262F] bg-[#0D0D10]">
        <div
          className={`h-1.5 w-full ${
            report.lane === 'token' ? 'bg-[#E62B2B]' : 'bg-[#E06C47]'
          }`}
        />
        <div className="p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <LaneBadge lane={report.lane} />
              <RiskBadge level={report.riskLevel} large />
            </div>
            <span className="font-mono text-xs text-zinc-400">
              {new Date(report.createdAt).toLocaleString()}
            </span>
          </div>

          <h1 className="mt-4 font-heading text-3xl font-bold tracking-tight text-white sm:text-4xl">
            {report.subjectName}{' '}
            <span className="font-mono text-lg font-medium text-zinc-400">
              {report.subjectSymbol}
            </span>
          </h1>
          <p className="mt-2 break-all font-mono text-xs text-zinc-400">
            {report.normalizedTarget}
          </p>

          <div className="mt-5 rounded-xl border border-[#202028] bg-[#08080A] p-4 sm:p-5">
            <p className="font-heading text-lg font-bold text-white">{report.headline}</p>
            <p className="mt-2 text-sm leading-relaxed text-zinc-300">{report.plainSummary}</p>
            <p className="mt-3 font-mono text-[11px] text-zinc-500">
              {report.verdictProvider === 'gemini'
                ? 'Explanation generated by Gemini from deterministic code findings only.'
                : 'Deterministic summary generated from code findings (Gemini explanation unavailable).'}
              {' · '}
              Report ID: {report.id}
            </p>
          </div>

          {/* Action Bar */}
          <div className="mt-5 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void copyText(shareUrl, 'link')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#2B2B35] bg-[#141419] px-3.5 py-2 text-xs font-medium text-zinc-100 hover:border-zinc-400"
            >
              {copiedState === 'link' ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
              ) : (
                <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{copiedState === 'link' ? 'Link copied' : 'Share report'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setShowXPreview((v) => !v);
                void copyText(xText, 'x');
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#2B2B35] bg-[#141419] px-3.5 py-2 text-xs font-medium text-zinc-100 hover:border-zinc-400"
            >
              {copiedState === 'x' ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{copiedState === 'x' ? 'X text copied' : 'Post-to-X text'}</span>
            </button>

            <a
              href={ogSvgUrl}
              download={`avp100x-lab-${report.id}.svg`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#2B2B35] bg-[#141419] px-3.5 py-2 text-xs font-medium text-zinc-100 hover:border-zinc-400"
            >
              <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Social preview</span>
            </a>

            <button
              type="button"
              disabled={rescanning}
              onClick={() => void handleRescan()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#E62B2B] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#FF3D3D] disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${rescanning ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{rescanning ? 'Starting re-scan…' : 'Re-scan fresh'}</span>
            </button>
          </div>

          {showXPreview && (
            <div className="mt-4 rounded-lg border border-[#262630] bg-[#070709] p-4">
              <p className="mb-1.5 font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                Post-to-X text (copied)
              </p>
              <pre className="whitespace-pre-wrap font-mono text-xs text-zinc-200">{xText}</pre>
            </div>
          )}
        </div>
      </section>

      {/* Verified / Claimed / Unknown Split */}
      <section className="grid gap-4 lg:grid-cols-3">
        <div className="rounded-xl border border-emerald-500/25 bg-[#0D0D10] p-5">
          <h2 className="flex items-center gap-2 font-heading text-sm font-bold uppercase tracking-wider text-emerald-300">
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            Verified ({report.verified.length})
          </h2>
          {report.verified.length === 0 ? (
            <p className="mt-3 text-xs text-zinc-500">No facts could be verified directly.</p>
          ) : (
            <ul className="mt-3 space-y-3">
              {report.verified.map((item) => (
                <li key={item.id} className="border-t border-[#1D1D24] pt-2.5 text-xs">
                  <span className="block font-semibold text-zinc-100">{item.label}</span>
                  <span className="mt-0.5 block text-zinc-400">{item.detail}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-xl border border-amber-500/25 bg-[#0D0D10] p-5">
          <h2 className="flex items-center gap-2 font-heading text-sm font-bold uppercase tracking-wider text-amber-300">
            <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            Claimed ({report.claimed.length})
          </h2>
          {report.claimed.length === 0 ? (
            <p className="mt-3 text-xs text-zinc-500">No self-reported links or claims listed.</p>
          ) : (
            <ul className="mt-3 space-y-3">
              {report.claimed.map((item) => (
                <li key={item.id} className="border-t border-[#1D1D24] pt-2.5 text-xs">
                  <span className="block font-semibold text-zinc-100">{item.label}</span>
                  <span className="mt-0.5 block break-all text-zinc-400">{item.detail}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-xl border border-zinc-600/40 bg-[#0D0D10] p-5">
          <h2 className="flex items-center gap-2 font-heading text-sm font-bold uppercase tracking-wider text-zinc-300">
            <HelpCircle className="h-4 w-4" aria-hidden="true" />
            Unknown ({report.unknown.length})
          </h2>
          {report.unknown.length === 0 ? (
            <p className="mt-3 text-xs text-zinc-500">All planned checks returned data.</p>
          ) : (
            <ul className="mt-3 space-y-3">
              {report.unknown.map((item) => (
                <li key={item.id} className="border-t border-[#1D1D24] pt-2.5 text-xs">
                  <span className="block font-semibold text-zinc-100">{item.label}</span>
                  <span className="mt-0.5 block text-zinc-400">{item.detail}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {/* Deterministic Findings */}
      <section className="space-y-4">
        <h2 className="font-heading text-xl font-bold text-white">Findings</h2>
        <div className="space-y-3">
          {report.findings.map((finding) => (
            <FindingCard key={finding.id} finding={finding} />
          ))}
        </div>
      </section>

      {/* Token Snapshot & Top Holders */}
      {snap && (
        <section className="space-y-4">
          <h2 className="font-heading text-xl font-bold text-white">On-chain & market snapshot</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                label: 'Mint authority',
                value: (() => {
                  const mintOk = report.sources.some(
                    (s) => s.source.includes('getAccountInfo') && s.ok,
                  );
                  if (!mintOk) return 'Could not check';
                  return snap.mintAuthority ? 'Active' : 'Revoked';
                })(),
              },
              {
                label: 'Freeze authority',
                value: (() => {
                  const mintOk = report.sources.some(
                    (s) => s.source.includes('getAccountInfo') && s.ok,
                  );
                  if (!mintOk) return 'Could not check';
                  return snap.freezeAuthority ? 'Active' : 'Revoked';
                })(),
              },
              {
                label: 'Total liquidity',
                value: formatCompactUsd(snap.totalLiquidityUsd),
              },
              {
                label: '24h volume (primary)',
                value: snap.primaryPair ? formatCompactUsd(snap.primaryPair.volume24hUsd) : 'Could not check',
              },
            ].map((stat) => (
              <div key={stat.label} className="rounded-xl border border-[#22222A] bg-[#0D0D10] p-4">
                <span className="block font-mono text-[11px] uppercase tracking-wider text-zinc-500">
                  {stat.label}
                </span>
                <span className="mt-1 block font-mono text-lg font-semibold text-white">
                  {stat.value}
                </span>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-[#22222A] bg-[#0D0D10] p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-heading text-base font-bold text-white">Largest token accounts</h3>
              <span className="font-mono text-xs text-zinc-400">
                Top 10:{' '}
                {snap.top10ConcentrationPct !== null
                  ? `${snap.top10ConcentrationPct.toFixed(2)}%`
                  : 'Could not check'}
              </span>
            </div>
            <p className="mt-1 text-xs text-amber-300/90">{snap.holderCaveat}</p>

            {snap.topHolders.length > 0 ? (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[480px] text-left font-mono text-xs">
                  <thead>
                    <tr className="border-b border-[#1E1E24] text-zinc-500">
                      <th className="pb-2 font-medium">Account</th>
                      <th className="pb-2 font-medium">Label</th>
                      <th className="pb-2 text-right font-medium">Share</th>
                    </tr>
                  </thead>
                  <tbody>
                    {snap.topHolders.map((h) => (
                      <tr key={h.address} className="border-b border-[#17171C] last:border-0">
                        <td className="py-2 text-zinc-300">{h.address}</td>
                        <td className="py-2 text-zinc-400">
                          {h.knownLabel || 'Unlabeled (may include pool/exchange)'}
                        </td>
                        <td className="py-2 text-right text-white">
                          {h.pctOfSupply !== null ? `${h.pctOfSupply.toFixed(2)}%` : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="mt-3 font-mono text-xs text-zinc-500">
                Could not check largest token accounts ({snap.rpcLabel}).
              </p>
            )}
          </div>
        </section>
      )}

      {/* Sources Checked */}
      <section className="rounded-xl border border-[#22222A] bg-[#0D0D10] p-5">
        <h2 className="font-heading text-base font-bold text-white">Sources checked</h2>
        <div className="mt-3 space-y-2">
          {report.sources.map((src, idx) => (
            <div
              key={`${src.source}-${idx}`}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#1B1B22] bg-[#08080A] px-3.5 py-2.5 font-mono text-xs"
            >
              <div className="min-w-0">
                <span className="text-zinc-200">{src.source}</span>
                {src.error && <span className="ml-2 text-zinc-500">— {src.error}</span>}
              </div>
              <div className="flex items-center gap-3">
                <span className="text-zinc-500">{src.latencyMs}ms</span>
                <span className={src.ok ? 'text-emerald-400' : 'text-zinc-400'}>
                  {src.ok ? 'Checked' : 'Could not check'}
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Immutable Revisions: Dated Corrections & Re-scans */}
      <section className="rounded-xl border border-[#22222A] bg-[#0D0D10] p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-heading text-lg font-bold text-white">
              Dated corrections & re-scans
            </h2>
            <p className="text-xs text-zinc-400">
              Published reports are never silently edited. Updates are appended below with
              timestamps.
            </p>
          </div>
        </div>

        {(report.revisions || []).length > 0 ? (
          <ul className="mt-4 space-y-2.5">
            {(report.revisions || []).map((rev) => (
              <li
                key={rev.id}
                className="rounded-lg border border-[#1E1E26] bg-[#08080A] p-3.5 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
                  <span
                    className={
                      rev.type === 'rescan' ? 'text-emerald-300 uppercase' : 'text-amber-300 uppercase'
                    }
                  >
                    {rev.type === 'rescan' ? 'Re-scan' : 'Correction'} · {rev.authorLabel}
                  </span>
                  <span className="text-zinc-500">{new Date(rev.createdAt).toLocaleString()}</span>
                </div>
                <p className="mt-1.5 text-zinc-200">{rev.note}</p>
                {rev.rescanReportId && (
                  <button
                    type="button"
                    onClick={() => onNavigate(`/report/${rev.rescanReportId}`)}
                    className="mt-2 font-mono text-[11px] text-[#FF6B6B] hover:text-white"
                  >
                    Open re-scan report {rev.rescanReportId} →
                  </button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-4 text-xs text-zinc-500">No corrections or re-scans appended yet.</p>
        )}

        <form onSubmit={handleAddCorrection} className="mt-5 space-y-2 border-t border-[#1E1E24] pt-4">
          <label
            htmlFor="correction-note"
            className="flex items-center gap-1.5 text-xs font-medium text-zinc-300"
          >
            <MessageSquarePlus className="h-3.5 w-3.5" aria-hidden="true" />
            Append a dated correction
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              id="correction-note"
              type="text"
              value={correctionNote}
              onChange={(e) => setCorrectionNote(e.target.value)}
              maxLength={600}
              placeholder="Document a source update, mislabeled pool, or clarification…"
              className="w-full rounded-lg border border-[#272730] bg-[#08080A] px-3 py-2 text-sm text-white placeholder:text-zinc-500 focus:border-zinc-400 focus:outline-none"
            />
            <button
              type="submit"
              disabled={correctionSubmitting}
              className="shrink-0 rounded-lg border border-[#343440] bg-[#16161C] px-4 py-2 text-xs font-semibold text-white hover:border-zinc-400 disabled:opacity-60"
            >
              {correctionSubmitting ? 'Appending…' : 'Add correction'}
            </button>
          </div>
          {correctionMessage && (
            <p className="text-xs text-zinc-400">{correctionMessage}</p>
          )}
        </form>
      </section>
    </div>
  );
};
