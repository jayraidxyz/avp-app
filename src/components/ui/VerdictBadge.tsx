import React from 'react';
import { AlertTriangle, CheckCircle2, HelpCircle } from 'lucide-react';
import type { ScanVerdict } from '../../types/screening';
import { formatVerdictLabel } from '../../utils/labScanner';

interface VerdictBadgeProps {
  verdict: ScanVerdict;
  score?: number | null;
  rulesVersion?: string;
  evidenceSummary?: string;
  compact?: boolean;
}

export const VerdictBadge: React.FC<VerdictBadgeProps> = ({
  verdict,
  score,
  rulesVersion,
  evidenceSummary,
  compact = false,
}) => {
  const label = formatVerdictLabel(verdict);

  const styleMap: Record<
    ScanVerdict,
    { border: string; bg: string; text: string; Icon: React.FC<{ className?: string }> }
  > = {
    SAFE_LOOKING: {
      border: 'border-emerald-400/50',
      bg: 'bg-emerald-500/10',
      text: 'text-emerald-300',
      Icon: CheckCircle2,
    },
    TOXIC: {
      border: 'border-[#E10000]/70',
      bg: 'bg-[#E10000]/15',
      text: 'text-[#FF554A]',
      Icon: AlertTriangle,
    },
    UNVERIFIED: {
      border: 'border-amber-400/50',
      bg: 'bg-amber-500/10',
      text: 'text-amber-300',
      Icon: HelpCircle,
    },
  };

  const cfg = styleMap[verdict];
  const Icon = cfg.Icon;

  if (compact) {
    return (
      <span
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-mono-handle font-bold whitespace-nowrap ${cfg.border} ${cfg.bg} ${cfg.text}`}
      >
        <Icon className="w-3.5 h-3.5 shrink-0" />
        <span>{label}</span>
        {score !== null && score !== undefined && (
          <span className="opacity-90 tabular-nums">· {score}/100</span>
        )}
        {rulesVersion && (
          <span className="opacity-80 tabular-nums">· v{rulesVersion}</span>
        )}
      </span>
    );
  }

  return (
    <div
      className={`rounded-[16px] border px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${cfg.border} ${cfg.bg}`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <Icon className={`w-4 h-4 shrink-0 ${cfg.text}`} />
        <span className={`font-heading font-bold text-sm tracking-tight ${cfg.text}`}>
          {label}
        </span>
        {score !== null && score !== undefined && (
          <span className="font-mono-handle text-xs text-white/95 tabular-nums">
            · Score {score}/100
          </span>
        )}
        {rulesVersion && (
          <span className="font-mono-handle text-xs text-[#D4D4D4] px-2 py-0.5 rounded-full bg-[#050505]/70 border border-[#2A2A2A]">
            Rules v{rulesVersion}
          </span>
        )}
      </div>
      {evidenceSummary && (
        <p className="text-sm font-mono-handle text-[#D4D4D4] leading-snug">
          {evidenceSummary}
        </p>
      )}
    </div>
  );
};
