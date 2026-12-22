import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  FileDown,
  FileJson,
  Image as ImageIcon,
  X,
} from 'lucide-react';
import type { ScanResult } from '../../types/screening';
import {
  exportTokenScansAsJson,
  exportTokenScansAsPdf,
} from '../../utils/auditExport';
import { formatVerdictLabel } from '../../utils/labScanner';
import {
  ReportCardVariant,
  renderReportCardToDataUrl,
} from '../../utils/reportCardCanvas';
import { CrownIcon } from '../ui/CrownIcon';

interface ReportCardModalProps {
  open: boolean;
  scan: ScanResult;
  tokenName: string;
  tokenSymbol: string;
  onClose: () => void;
}

export const ReportCardModal: React.FC<ReportCardModalProps> = ({
  open,
  scan,
  tokenName,
  tokenSymbol,
  onClose,
}) => {
  const [variant, setVariant] = useState<ReportCardVariant>('1200x630');
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [imageBlob, setImageBlob] = useState<Blob | null>(null);
  const [rendering, setRendering] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setRendering(true);
    setStatusMsg(null);

    renderReportCardToDataUrl({
      scan,
      tokenName,
      tokenSymbol,
      variant,
    })
      .then(({ dataUrl, blob }) => {
        if (!active) return;
        setPreviewUrl(dataUrl);
        setImageBlob(blob);
      })
      .finally(() => {
        if (active) setRendering(false);
      });

    return () => {
      active = false;
    };
  }, [open, scan, tokenName, tokenSymbol, variant]);

  if (!open) return null;

  const deepLinkUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/?scan=${encodeURIComponent(
          scan.id,
        )}&input=${encodeURIComponent(scan.input)}`
      : '';

  const verdictLabel = formatVerdictLabel(scan.verdict);
  const displayToken = tokenSymbol ? `$${tokenSymbol}` : tokenName || scan.input;

  const rulesVer = scan.rulesVersion || '1.2.0';
  const summaryText = [
    `Toxicology Lab Scan — ${displayToken} (${scan.chain.toUpperCase()})`,
    `Verdict: ${verdictLabel}${scan.score !== null ? ` · Score: ${scan.score}/100` : ''} · Rules v${rulesVer}`,
    ...scan.stages.map((s) => `- ${s.name}: ${s.status.toUpperCase()} — ${s.evidence}`),
    `Scanned: ${scan.scannedAt}`,
    `Report: ${deepLinkUrl}`,
    `Research tool, not financial advice. Scans cannot guarantee a token is safe.`,
  ].join('\n');

  const tweetText = `${displayToken} (${scan.chain.toUpperCase()}) 5-stage scan (Rules v${rulesVer}):\nVerdict: ${verdictLabel}${
    scan.score !== null ? ` (${scan.score}/100)` : ''
  }\n\nNot financial advice. Inspect evidence:\n${deepLinkUrl}`;
  const xIntentUrl = `https://x.com/intent/tweet?text=${encodeURIComponent(tweetText)}`;

  const handleDownloadPng = () => {
    if (!previewUrl) return;
    const a = document.createElement('a');
    a.href = previewUrl;
    const slug = (tokenSymbol || scan.input).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 24);
    a.download = `toxicology-report-${slug}-${variant}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setStatusMsg(`Downloaded ${variant} PNG.`);
  };

  const handleCopyImage = async () => {
    if (!imageBlob) return;
    try {
      if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) {
        throw new Error('Image clipboard unsupported');
      }
      await navigator.clipboard.write([
        new ClipboardItem({ 'image/png': imageBlob }),
      ]);
      setStatusMsg('PNG image copied to clipboard.');
    } catch {
      setStatusMsg('Browser blocked clipboard image copy — use Download PNG instead.');
    }
  };

  const handleCopySummary = async () => {
    try {
      await navigator.clipboard.writeText(summaryText);
      setStatusMsg('Summary text copied to clipboard.');
    } catch {
      setStatusMsg('Clipboard write unavailable.');
    }
  };

  const handleExportJson = () => {
    const res = exportTokenScansAsJson([scan], {
      [scan.id]: { tokenName, tokenSymbol },
    });
    setStatusMsg(res.ok ? `Exported ${res.filename}` : res.error || 'JSON export failed.');
  };

  const handleExportPdf = () => {
    const res = exportTokenScansAsPdf([scan], {
      [scan.id]: { tokenName, tokenSymbol },
    });
    setStatusMsg(res.ok ? `Exported ${res.filename}` : res.error || 'PDF export failed.');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-card-title"
      className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm p-3 sm:p-6 flex items-center justify-center overflow-y-auto"
    >
      <div className="clay-card w-full max-w-3xl p-5 sm:p-6 space-y-4 my-auto border-[#2A2A2A]">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CrownIcon className="w-5 h-5" glow />
            <h2 id="report-card-title" className="font-heading font-bold text-lg text-white">
              Shareable Report Card
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close report card preview"
            className="min-h-[44px] min-w-[44px] rounded-full bg-[#161616] border border-[#2A2A2A] hover:border-white text-white flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Variant Selector */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {(['1200x630', '1080x1080'] as const).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setVariant(v)}
                className={`min-h-[44px] px-4 rounded-full text-xs font-mono-handle font-bold border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A] ${
                  variant === v
                    ? 'bg-[#E10000] border-[#E10000] text-white'
                    : 'bg-[#161616] border-[#2A2A2A] text-[#A3A3A3] hover:text-white'
                }`}
              >
                {v === '1200x630' ? '1200×630 (X / OG)' : '1080×1080 (Square)'}
              </button>
            ))}
          </div>

          {statusMsg && (
            <span className="text-xs font-mono-handle text-[#FF554A] inline-flex items-center gap-1">
              <Check className="w-3.5 h-3.5" />
              <span>{statusMsg}</span>
            </span>
          )}
        </div>

        {/* Canvas Preview */}
        <div className="rounded-[16px] bg-[#050505] border border-[#2A2A2A] p-3 flex items-center justify-center min-h-[220px]">
          {rendering || !previewUrl ? (
            <span className="text-xs font-mono-handle text-[#A3A3A3]">
              Rendering {variant} PNG canvas...
            </span>
          ) : (
            <img
              src={previewUrl}
              alt={`${displayToken} Diagnostic Lab Report Card (${variant})`}
              className="max-h-[380px] w-auto rounded-lg border border-[#2A2A2A]"
            />
          )}
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={!previewUrl}
            onClick={handleDownloadPng}
            className="min-h-[44px] px-4 rounded-full bg-[#E10000] hover:bg-[#FF2A1F] text-xs font-heading font-bold text-white inline-flex items-center gap-1.5 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A]"
          >
            <Download className="w-4 h-4" />
            <span>Download PNG</span>
          </button>

          <button
            type="button"
            disabled={!imageBlob}
            onClick={handleCopyImage}
            className="min-h-[44px] px-4 rounded-full bg-[#161616] border border-[#2A2A2A] hover:border-white text-xs font-heading font-bold text-white inline-flex items-center gap-1.5 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A]"
          >
            <ImageIcon className="w-4 h-4 text-[#FF554A]" />
            <span>Copy image</span>
          </button>

          <button
            type="button"
            onClick={handleCopySummary}
            className="min-h-[44px] px-4 rounded-full bg-[#161616] border border-[#2A2A2A] hover:border-white text-xs font-heading font-bold text-white inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A]"
          >
            <Copy className="w-4 h-4" />
            <span>Copy summary text</span>
          </button>

          <button
            type="button"
            onClick={handleExportJson}
            className="min-h-[44px] px-4 rounded-full bg-[#161616] border border-[#2A2A2A] hover:border-white text-xs font-heading font-bold text-white inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A]"
          >
            <FileJson className="w-4 h-4 text-[#FF554A]" />
            <span>Export JSON</span>
          </button>

          <button
            type="button"
            onClick={handleExportPdf}
            className="min-h-[44px] px-4 rounded-full bg-[#161616] border border-[#2A2A2A] hover:border-[#E10000] text-xs font-heading font-bold text-white inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A]"
          >
            <FileDown className="w-4 h-4 text-[#FF554A]" />
            <span>Export PDF Summary</span>
          </button>

          <a
            href={xIntentUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[44px] px-4 rounded-full bg-[#161616] border border-[#E10000]/70 hover:border-[#E10000] text-xs font-heading font-bold text-white inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A]"
          >
            <span>Share to X</span>
            <ExternalLink className="w-3.5 h-3.5 text-[#FF554A]" />
          </a>
        </div>
      </div>
    </div>
  );
};
