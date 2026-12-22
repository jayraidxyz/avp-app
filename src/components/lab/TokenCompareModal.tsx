import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, FileJson, X } from 'lucide-react';
import type { ScanResult, StageStatus } from '../../types/screening';
import { VerdictBadge } from '../ui/VerdictBadge';
import { AUDIT_EXPORT_DISCLAIMER } from '../../utils/auditExport';

interface TokenCompareModalProps {
  open: boolean;
  scans: ScanResult[];
  initialLeftId?: string | null;
  initialRightId?: string | null;
  onClose: () => void;
}

const STATUS_STYLES: Record<StageStatus, string> = {
  pass: 'bg-emerald-500/15 border-emerald-400/50 text-emerald-300',
  warn: 'bg-amber-500/15 border-amber-400/50 text-amber-300',
  fail: 'bg-[#E10000]/15 border-[#E10000]/70 text-[#FF554A]',
  unknown: 'bg-[#161616] border-[#2A2A2A] text-[#B3B3B3]',
};

function shortLabel(scan: ScanResult): string {
  const input = scan.input.length > 26 ? `${scan.input.slice(0, 23)}...` : scan.input;
  const date = new Date(scan.scannedAt).toLocaleDateString();
  return `${input} · ${scan.chain.toUpperCase()} (${date})`;
}

export const TokenCompareModal: React.FC<TokenCompareModalProps> = ({
  open,
  scans,
  initialLeftId,
  initialRightId,
  onClose,
}) => {
  const [leftId, setLeftId] = useState<string>(initialLeftId || scans[0]?.id || '');
  const [rightId, setRightId] = useState<string>(initialRightId || scans[1]?.id || scans[0]?.id || '');
  const [exportMsg, setExportMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setLeftId(initialLeftId || scans[0]?.id || '');
    setRightId(initialRightId || scans[1]?.id || scans[0]?.id || '');
    setExportMsg(null);
  }, [open, initialLeftId, initialRightId, scans]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const leftScan = useMemo(() => scans.find((s) => s.id === leftId) || scans[0] || null, [scans, leftId]);
  const rightScan = useMemo(
    () => scans.find((s) => s.id === rightId) || scans[1] || scans[0] || null,
    [scans, rightId],
  );

  const stageRows = useMemo(() => {
    if (!leftScan || !rightScan) return [];
    const names = Array.from(
      new Set([
        ...leftScan.stages.map((s) => s.name),
        ...rightScan.stages.map((s) => s.name),
      ]),
    );
    return names.map((name) => {
      const a = leftScan.stages.find((s) => s.name === name) || null;
      const b = rightScan.stages.find((s) => s.name === name) || null;
      const changed = (a?.status || 'unknown') !== (b?.status || 'unknown');
      return { name, a, b, changed };
    });
  }, [leftScan, rightScan]);

  if (!open || !leftScan || !rightScan) return null;

  const scoreDelta =
    leftScan.score !== null && rightScan.score !== null
      ? rightScan.score - leftScan.score
      : null;
  const verdictChanged = leftScan.verdict !== rightScan.verdict;
  const changedStagesCount = stageRows.filter((r) => r.changed).length;

  const handleSwap = () => {
    setLeftId(rightScan.id);
    setRightId(leftScan.id);
  };

  const handleExportComparison = () => {
    const payload = {
      schemaVersion: '1.0.0',
      reportType: 'token-scan-comparison',
      exportedAt: new Date().toISOString(),
      disclaimer: AUDIT_EXPORT_DISCLAIMER,
      summary: {
        verdictChanged,
        scoreDeltaFromAToB: scoreDelta,
        changedStagesCount,
      },
      scanA: leftScan,
      scanB: rightScan,
      stageComparison: stageRows,
    };
    const blob = new Blob([`${JSON.stringify(payload, null, 2)}\n`], {
      type: 'application/json;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `toxicology-compare-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setExportMsg('Exported comparison JSON.');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="token-compare-title"
      className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm p-3 sm:p-6 flex items-center justify-center overflow-y-auto"
    >
      <div className="clay-card w-full max-w-5xl p-4 sm:p-6 space-y-5 my-auto border-[#2A2A2A] max-h-[92vh] overflow-y-auto">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="token-compare-title" className="font-heading font-bold text-xl text-white">
              Side-by-Side Token Comparison
            </h2>
            <p className="text-xs text-[#B3B3B3] mt-0.5">
              Compare verdict, score delta, and stage-level evidence across any two saved scans.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportComparison}
              className="min-h-[44px] px-3.5 rounded-full bg-[#161616] border border-[#2A2A2A] hover:border-white text-xs font-heading font-bold text-white inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A]"
            >
              <FileJson className="w-3.5 h-3.5 text-[#FF554A]" />
              <span>Export JSON</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close comparison view"
              className="min-h-[44px] min-w-[44px] rounded-full bg-[#161616] border border-[#2A2A2A] hover:border-white text-white flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Selectors */}
        <div className="grid grid-cols-1 md:grid-cols-11 gap-3 items-end">
          <label className="md:col-span-5 block space-y-1">
            <span className="text-xs font-mono-handle text-[#B3B3B3] uppercase">Scan A (Baseline)</span>
            <select
              value={leftScan.id}
              onChange={(e) => setLeftId(e.target.value)}
              className="w-full min-h-[44px] rounded-xl bg-[#050505] border border-[#2A2A2A] px-3 text-xs text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A]"
            >
              {scans.map((s) => (
                <option key={s.id} value={s.id}>
                  {shortLabel(s)}
                </option>
              ))}
            </select>
          </label>

          <div className="md:col-span-1 flex justify-center">
            <button
              type="button"
              onClick={handleSwap}
              aria-label="Swap Scan A and Scan B"
              className="min-h-[44px] min-w-[44px] rounded-full bg-[#161616] border border-[#2A2A2A] hover:border-[#E10000] text-white flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A]"
            >
              <ArrowLeftRight className="w-4 h-4 text-[#FF554A]" />
            </button>
          </div>

          <label className="md:col-span-5 block space-y-1">
            <span className="text-xs font-mono-handle text-[#B3B3B3] uppercase">Scan B (Compare)</span>
            <select
              value={rightScan.id}
              onChange={(e) => setRightId(e.target.value)}
              className="w-full min-h-[44px] rounded-xl bg-[#050505] border border-[#2A2A2A] px-3 text-xs text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A]"
            >
              {scans.map((s) => (
                <option key={s.id} value={s.id}>
                  {shortLabel(s)}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Delta Summary Strip */}
        <div className="rounded-2xl bg-[#050505] border border-[#2A2A2A] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs font-mono-handle">
          <div className="flex flex-wrap items-center gap-3">
            <span className={verdictChanged ? 'text-[#FF554A] font-bold' : 'text-[#D4D4D4]'}>
              Verdict: {verdictChanged ? `${leftScan.verdict} → ${rightScan.verdict}` : 'Unchanged'}
            </span>
            <span aria-hidden="true" className="text-[#52525B]">·</span>
            <span
              className={
                scoreDelta === null || scoreDelta === 0
                  ? 'text-[#D4D4D4]'
                  : scoreDelta > 0
                    ? 'text-emerald-300 font-bold'
                    : 'text-[#FF554A] font-bold'
              }
            >
              Score Delta (A→B):{' '}
              {scoreDelta === null
                ? 'N/A'
                : scoreDelta > 0
                  ? `+${scoreDelta} pts`
                  : `${scoreDelta} pts`}
            </span>
            <span aria-hidden="true" className="text-[#52525B]">·</span>
            <span className="text-[#D4D4D4]">
              Stage Differences: {changedStagesCount}/{stageRows.length}
            </span>
          </div>
          {exportMsg && <span className="text-emerald-300">{exportMsg}</span>}
        </div>

        {/* Side-by-Side Header Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {[
            { tag: 'SCAN A', scan: leftScan },
            { tag: 'SCAN B', scan: rightScan },
          ].map(({ tag, scan }) => (
            <div
              key={tag}
              className="rounded-2xl bg-[#101013] border border-[#2A2A2A] p-4 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2 text-xs font-mono-handle text-[#B3B3B3]">
                <span className="font-bold text-[#FF554A]">{tag}</span>
                <span>{scan.chain.toUpperCase()} · v{scan.rulesVersion}</span>
              </div>
              <p className="font-mono-handle text-sm text-white font-semibold break-all">
                {scan.input}
              </p>
              <VerdictBadge
                verdict={scan.verdict}
                score={scan.score}
                rulesVersion={scan.rulesVersion}
                compact
              />
              <p className="text-xs font-mono-handle text-[#B3B3B3]">
                Scanned {new Date(scan.scannedAt).toLocaleString()}
              </p>
            </div>
          ))}
        </div>

        {/* Stage-by-Stage Matrix */}
        <div className="space-y-2.5">
          {stageRows.map(({ name, a, b, changed }) => (
            <div
              key={name}
              className={`rounded-2xl border p-3.5 space-y-2.5 ${
                changed
                  ? 'bg-[#170A0B] border-[#E10000]/60'
                  : 'bg-[#09090B] border-[#2A2A2A]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-heading font-bold text-sm text-white">{name}</span>
                {changed && (
                  <span className="px-2 py-0.5 rounded-full bg-[#E10000]/20 border border-[#E10000]/70 text-xs font-mono-handle font-bold text-[#FF554A]">
                    STATUS DIFF
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                {[
                  { label: 'A', data: a },
                  { label: 'B', data: b },
                ].map(({ label, data }) => (
                  <div
                    key={label}
                    className="rounded-xl bg-[#050505] border border-[#2A2A2A] p-3 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-handle text-[#B3B3B3]">Scan {label}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full border font-mono-handle uppercase text-xs ${
                          STATUS_STYLES[data?.status || 'unknown']
                        }`}
                      >
                        {data?.status || 'unknown'}
                      </span>
                    </div>
                    <p className="text-sm text-[#E4E4E7] leading-snug">
                      {data?.evidence || 'No telemetry recorded for this stage.'}
                    </p>
                    <p className="font-mono-handle text-xs text-[#A3A3A3] truncate">
                      Source: {data?.source || 'Unavailable'}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        <p className="text-xs text-[#A3A3A3] text-center border-t border-[#2A2A2A] pt-3">
          {AUDIT_EXPORT_DISCLAIMER}
        </p>
      </div>
    </div>
  );
};
