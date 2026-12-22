import { jsPDF } from 'jspdf';
import type { SavedAudit } from '../hooks/useToxicologyAuth';
import { RULES_VERSION } from '../lib/rules';
import type { ScorecardProvenanceRecord } from '../lib/storage';
import type {
  ScanResult,
  ScanVerdict,
  StageStatus,
  TrackRecordEntry,
} from '../types/screening';
import { formatVerdictLabel } from './labScanner';

export const AUDIT_EXPORT_DISCLAIMER =
  'Research tool, not financial advice. Scans cannot guarantee a token is safe.';

export interface AuditExportResult {
  ok: boolean;
  filename: string;
  error?: string;
}

export interface ScanAuditContext {
  tokenName?: string;
  tokenSymbol?: string;
}

export interface ProtocolAuditExportBundle {
  schemaVersion: '1.0.0';
  reportType: 'protocol-3step-audit';
  exportedAt: string;
  rulesVersion: string;
  disclaimer: string;
  summary: {
    totalReports: number;
    verdictCounts: Record<ScanVerdict, number>;
  };
  reports: Array<{
    id: string;
    protocolName: string;
    triStateVerdict: ScanVerdict;
    triStateLabel: string;
    analystClassification: SavedAudit['verdict'];
    averageScoreOutOf10: number;
    axes: {
      incentives: {
        score: number;
        max: 10;
        source: 'manual' | 'data-suggested';
        provider: string | null;
        measuredLabel: string | null;
      };
      load: {
        score: number;
        max: 10;
        source: 'manual' | 'data-suggested';
        provider: string | null;
        measuredLabel: string | null;
      };
      usage: {
        score: number;
        max: 10;
        source: 'manual' | 'data-suggested';
        provider: string | null;
        measuredLabel: string | null;
      };
    };
    notes: string;
    provenanceUpdatedAt: string | null;
  }>;
}

export interface TokenScanExportBundle {
  schemaVersion: '1.0.0';
  reportType: 'token-scan-audit';
  exportedAt: string;
  rulesVersion: string;
  disclaimer: string;
  summary: {
    totalReports: number;
    verdictCounts: Record<ScanVerdict, number>;
  };
  reports: Array<{
    id: string;
    input: string;
    tokenName: string | null;
    tokenSymbol: string | null;
    chain: string;
    scannedAt: string;
    rulesVersion: string;
    verdict: ScanVerdict;
    verdictLabel: string;
    score: number | null;
    stageCoverage: {
      passed: number;
      warned: number;
      failed: number;
      unknown: number;
      total: number;
    };
    stages: ScanResult['stages'];
  }>;
}

function sanitizeSlug(raw: string, fallback = 'report'): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  return cleaned || fallback;
}

function dateTag(): string {
  return new Date().toISOString().slice(0, 10);
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function mapAnalystAuditToTriState(audit: SavedAudit): ScanVerdict {
  if (!audit.notes || audit.notes.trim().length === 0) {
    return 'UNVERIFIED';
  }
  if (audit.verdict === 'SIGNAL') return 'SAFE_LOOKING';
  if (audit.verdict === 'TOXIC') return 'TOXIC';
  return 'UNVERIFIED';
}

function verdictPdfColors(verdict: ScanVerdict): {
  bg: [number, number, number];
  border: [number, number, number];
  text: [number, number, number];
} {
  if (verdict === 'SAFE_LOOKING') {
    return {
      bg: [236, 253, 245],
      border: [16, 185, 129],
      text: [6, 95, 70],
    };
  }
  if (verdict === 'TOXIC') {
    return {
      bg: [254, 242, 242],
      border: [225, 0, 0],
      text: [153, 27, 27],
    };
  }
  return {
    bg: [255, 251, 235],
    border: [217, 119, 6],
    text: [146, 64, 14],
  };
}

function stageStatusPdfColor(status: StageStatus): [number, number, number] {
  if (status === 'pass') return [6, 95, 70];
  if (status === 'fail') return [185, 28, 28];
  if (status === 'warn') return [180, 83, 9];
  return [82, 82, 91];
}

function addPdfHeader(
  doc: jsPDF,
  title: string,
  subtitle: string,
  metaRight: string,
): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  // Obsidian banner
  doc.setFillColor(11, 11, 13);
  doc.rect(0, 0, pageWidth, 26, 'F');
  // Crimson accent rule
  doc.setFillColor(225, 0, 0);
  doc.rect(0, 26, pageWidth, 1.4, 'F');

  doc.setTextColor(255, 85, 74);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('TOXICOLOGY ARCHIVE  //  AVP100X LAB', 14, 9.5);

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.text(title, 14, 17.5);

  doc.setTextColor(212, 212, 216);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(subtitle, 14, 22.8);

  doc.text(metaRight, pageWidth - 14, 17.5, { align: 'right' });

  return 34;
}

function addAllPageFooters(doc: jsPDF): void {
  const totalPages = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(212, 212, 216);
    doc.setLineWidth(0.3);
    doc.line(14, pageHeight - 13, pageWidth - 14, pageHeight - 13);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(82, 82, 91);
    doc.text(AUDIT_EXPORT_DISCLAIMER, 14, pageHeight - 8);
    doc.text(`Page ${p} of ${totalPages}`, pageWidth - 14, pageHeight - 8, {
      align: 'right',
    });
  }
}

function ensurePageSpace(
  doc: jsPDF,
  currentY: number,
  neededHeight: number,
  headerTitle: string,
  headerSubtitle: string,
  headerRight: string,
): number {
  const pageHeight = doc.internal.pageSize.getHeight();
  if (currentY + neededHeight <= pageHeight - 18) {
    return currentY;
  }
  doc.addPage();
  return addPdfHeader(doc, headerTitle, headerSubtitle, headerRight);
}

// ---------------------------------------------------------------------------
// 1. TOKEN SCAN REPORTS (5-Stage Diagnostic Lab / ScanResult)
// ---------------------------------------------------------------------------

export function buildTokenScanJsonBundle(
  scans: ScanResult[],
  contextByScanId?: Record<string, ScanAuditContext>,
): TokenScanExportBundle {
  const counts: Record<ScanVerdict, number> = {
    SAFE_LOOKING: 0,
    TOXIC: 0,
    UNVERIFIED: 0,
  };
  for (const s of scans) {
    counts[s.verdict] = (counts[s.verdict] || 0) + 1;
  }

  return {
    schemaVersion: '1.0.0',
    reportType: 'token-scan-audit',
    exportedAt: new Date().toISOString(),
    rulesVersion: scans[0]?.rulesVersion || RULES_VERSION,
    disclaimer: AUDIT_EXPORT_DISCLAIMER,
    summary: {
      totalReports: scans.length,
      verdictCounts: counts,
    },
    reports: scans.map((scan) => {
      const ctx = contextByScanId?.[scan.id];
      const passed = scan.stages.filter((st) => st.status === 'pass').length;
      const warned = scan.stages.filter((st) => st.status === 'warn').length;
      const failed = scan.stages.filter((st) => st.status === 'fail').length;
      const unknown = scan.stages.filter((st) => st.status === 'unknown').length;
      return {
        id: scan.id,
        input: scan.input,
        tokenName: ctx?.tokenName ?? null,
        tokenSymbol: ctx?.tokenSymbol ?? null,
        chain: scan.chain,
        scannedAt: scan.scannedAt,
        rulesVersion: scan.rulesVersion || RULES_VERSION,
        verdict: scan.verdict,
        verdictLabel: formatVerdictLabel(scan.verdict),
        score: scan.score,
        stageCoverage: {
          passed,
          warned,
          failed,
          unknown,
          total: scan.stages.length,
        },
        stages: scan.stages,
      };
    }),
  };
}

export function exportTokenScansAsJson(
  scans: ScanResult[],
  contextByScanId?: Record<string, ScanAuditContext>,
): AuditExportResult {
  if (scans.length === 0) {
    return { ok: false, filename: '', error: 'No saved token scan reports to export.' };
  }
  const bundle = buildTokenScanJsonBundle(scans, contextByScanId);
  const slug =
    scans.length === 1
      ? sanitizeSlug(
          contextByScanId?.[scans[0].id]?.tokenSymbol || scans[0].input,
          'token-scan',
        )
      : `all-${scans.length}-scans`;
  const filename = `toxicology-token-audit-${slug}-${dateTag()}.json`;
  const blob = new Blob([`${JSON.stringify(bundle, null, 2)}\n`], {
    type: 'application/json;charset=utf-8;',
  });
  triggerBlobDownload(blob, filename);
  return { ok: true, filename };
}

export function exportTokenScansAsPdf(
  scans: ScanResult[],
  contextByScanId?: Record<string, ScanAuditContext>,
): AuditExportResult {
  if (scans.length === 0) {
    return { ok: false, filename: '', error: 'No saved token scan reports to export.' };
  }

  try {
    const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
    const pageWidth = doc.internal.pageSize.getWidth();
    const contentWidth = pageWidth - 28;
    const exportedLabel = `Exported ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC`;
    const headerTitle =
      scans.length === 1
        ? 'Token Diagnostic Audit Summary'
        : `Saved Token Audit Reports (${scans.length})`;
    const headerSub = `Deterministic 5-Stage Screening · Rules v${
      scans[0]?.rulesVersion || RULES_VERSION
    }`;

    let y = addPdfHeader(doc, headerTitle, headerSub, exportedLabel);

    // Summary Box
    const bundle = buildTokenScanJsonBundle(scans, contextByScanId);
    doc.setFillColor(244, 244, 245);
    doc.setDrawColor(212, 212, 216);
    doc.roundedRect(14, y, contentWidth, 14, 2, 2, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(24, 24, 27);
    doc.text(
      `Total Reports: ${bundle.summary.totalReports}    |    SAFE-LOOKING: ${bundle.summary.verdictCounts.SAFE_LOOKING}    |    TOXIC: ${bundle.summary.verdictCounts.TOXIC}    |    UNABLE TO VERIFY: ${bundle.summary.verdictCounts.UNVERIFIED}`,
      18,
      y + 8.5,
    );
    y += 20;

    for (const report of bundle.reports) {
      y = ensurePageSpace(doc, y, 48, headerTitle, headerSub, exportedLabel);

      const colors = verdictPdfColors(report.verdict);
      const displayTitle = report.tokenSymbol
        ? `${report.tokenName || report.input} ($${report.tokenSymbol})`
        : report.input;

      // Report Section Banner
      doc.setFillColor(250, 250, 250);
      doc.setDrawColor(212, 212, 216);
      doc.roundedRect(14, y, contentWidth, 20, 2, 2, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(17, 17, 19);
      const titleLines = doc.splitTextToSize(displayTitle, contentWidth - 54);
      doc.text(titleLines[0] || report.input, 18, y + 6.5);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(82, 82, 91);
      doc.text(
        `Input: ${report.input.slice(0, 48)}${report.input.length > 48 ? '...' : ''}  ·  Chain: ${report.chain.toUpperCase()}  ·  Scanned: ${new Date(report.scannedAt).toLocaleString()}`,
        18,
        y + 12,
      );
      doc.text(
        `Scan ID: ${report.id}  ·  Rules v${report.rulesVersion}`,
        18,
        y + 16.5,
      );

      // Verdict Pill on right side
      doc.setFillColor(...colors.bg);
      doc.setDrawColor(...colors.border);
      doc.roundedRect(pageWidth - 62, y + 3, 44, 14, 2, 2, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(...colors.text);
      doc.text(report.verdictLabel, pageWidth - 40, y + 8.5, { align: 'center' });
      doc.setFontSize(8.5);
      doc.text(
        report.score !== null ? `Score: ${report.score}/100` : 'Score: N/A',
        pageWidth - 40,
        y + 13.8,
        { align: 'center' },
      );

      y += 24;

      // 5-Stage Evidence Breakdown
      for (const stage of report.stages) {
        const evidenceLines = doc.splitTextToSize(
          stage.evidence || 'No evidence recorded.',
          contentWidth - 36,
        );
        const rowHeight = Math.max(11, 5.5 + evidenceLines.length * 4 + 4);
        y = ensurePageSpace(
          doc,
          y,
          rowHeight + 2,
          headerTitle,
          headerSub,
          exportedLabel,
        );

        doc.setDrawColor(228, 228, 231);
        doc.setFillColor(255, 255, 255);
        doc.rect(14, y, contentWidth, rowHeight, 'FD');

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.5);
        doc.setTextColor(24, 24, 27);
        doc.text(stage.name, 17, y + 5);

        const stColor = stageStatusPdfColor(stage.status);
        doc.setTextColor(...stColor);
        doc.text(stage.status.toUpperCase(), pageWidth - 17, y + 5, {
          align: 'right',
        });

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(63, 63, 70);
        doc.text(evidenceLines, 17, y + 9.2);

        doc.setFontSize(7);
        doc.setTextColor(113, 113, 122);
        doc.text(
          `Source: ${stage.source}`,
          pageWidth - 17,
          y + rowHeight - 2,
          { align: 'right' },
        );

        y += rowHeight;
      }

      y += 7;
    }

    addAllPageFooters(doc);

    const slug =
      scans.length === 1
        ? sanitizeSlug(
            contextByScanId?.[scans[0].id]?.tokenSymbol || scans[0].input,
            'token-scan',
          )
        : `all-${scans.length}-scans`;
    const filename = `toxicology-token-audit-${slug}-${dateTag()}.pdf`;
    const pdfBlob = doc.output('blob');
    triggerBlobDownload(pdfBlob, filename);
    return { ok: true, filename };
  } catch (err) {
    return {
      ok: false,
      filename: '',
      error: err instanceof Error ? err.message : 'PDF generation failed.',
    };
  }
}

// ---------------------------------------------------------------------------
// 2. 3-STEP PROTOCOL AUDITS (SavedAudit + ScorecardProvenanceRecord)
// ---------------------------------------------------------------------------

export function buildProtocolAuditsJsonBundle(
  audits: SavedAudit[],
  provenanceMap: Record<string, ScorecardProvenanceRecord>,
): ProtocolAuditExportBundle {
  const counts: Record<ScanVerdict, number> = {
    SAFE_LOOKING: 0,
    TOXIC: 0,
    UNVERIFIED: 0,
  };

  const reports = audits.map((a) => {
    const tri = mapAnalystAuditToTriState(a);
    counts[tri] = (counts[tri] || 0) + 1;
    const prov = provenanceMap[a.protocolName.trim().toLowerCase()] || null;
    const avg = Number(
      ((a.incentivesScore + a.loadScore + a.usageScore) / 3).toFixed(2),
    );
    return {
      id: a.id,
      protocolName: a.protocolName,
      triStateVerdict: tri,
      triStateLabel: formatVerdictLabel(tri),
      analystClassification: a.verdict,
      averageScoreOutOf10: avg,
      axes: {
        incentives: {
          score: a.incentivesScore,
          max: 10 as const,
          source: prov?.incentives.source || 'manual',
          provider: prov?.incentives.provider || null,
          measuredLabel: prov?.incentives.measuredLabel || null,
        },
        load: {
          score: a.loadScore,
          max: 10 as const,
          source: prov?.load.source || 'manual',
          provider: prov?.load.provider || null,
          measuredLabel: prov?.load.measuredLabel || null,
        },
        usage: {
          score: a.usageScore,
          max: 10 as const,
          source: prov?.usage.source || 'manual',
          provider: prov?.usage.provider || null,
          measuredLabel: prov?.usage.measuredLabel || null,
        },
      },
      notes: a.notes,
      provenanceUpdatedAt: prov?.updatedAt || null,
    };
  });

  return {
    schemaVersion: '1.0.0',
    reportType: 'protocol-3step-audit',
    exportedAt: new Date().toISOString(),
    rulesVersion: RULES_VERSION,
    disclaimer: AUDIT_EXPORT_DISCLAIMER,
    summary: {
      totalReports: audits.length,
      verdictCounts: counts,
    },
    reports,
  };
}

export function exportProtocolAuditsAsJson(
  audits: SavedAudit[],
  provenanceMap: Record<string, ScorecardProvenanceRecord>,
): AuditExportResult {
  if (audits.length === 0) {
    return { ok: false, filename: '', error: 'No saved protocol audits to export.' };
  }
  const bundle = buildProtocolAuditsJsonBundle(audits, provenanceMap);
  const slug =
    audits.length === 1
      ? sanitizeSlug(audits[0].protocolName, 'protocol-audit')
      : `all-${audits.length}-audits`;
  const filename = `toxicology-3step-audit-${slug}-${dateTag()}.json`;
  const blob = new Blob([`${JSON.stringify(bundle, null, 2)}\n`], {
    type: 'application/json;charset=utf-8;',
  });
  triggerBlobDownload(blob, filename);
  return { ok: true, filename };
}

export function exportProtocolAuditsAsPdf(
  audits: SavedAudit[],
  provenanceMap: Record<string, ScorecardProvenanceRecord>,
): AuditExportResult {
  if (audits.length === 0) {
    return { ok: false, filename: '', error: 'No saved protocol audits to export.' };
  }

  try {
    const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
    const pageWidth = doc.internal.pageSize.getWidth();
    const contentWidth = pageWidth - 28;
    const exportedLabel = `Exported ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC`;
    const headerTitle =
      audits.length === 1
        ? `3-Step Protocol Audit — ${audits[0].protocolName}`
        : `Saved 3-Step Protocol Audits (${audits.length})`;
    const headerSub = `Toxicology Protocol Filter · Rules v${RULES_VERSION}`;

    let y = addPdfHeader(doc, headerTitle, headerSub, exportedLabel);
    const bundle = buildProtocolAuditsJsonBundle(audits, provenanceMap);

    // Summary Banner
    doc.setFillColor(244, 244, 245);
    doc.setDrawColor(212, 212, 216);
    doc.roundedRect(14, y, contentWidth, 14, 2, 2, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(24, 24, 27);
    doc.text(
      `Total Audits: ${bundle.summary.totalReports}    |    SAFE-LOOKING: ${bundle.summary.verdictCounts.SAFE_LOOKING}    |    TOXIC: ${bundle.summary.verdictCounts.TOXIC}    |    UNABLE TO VERIFY: ${bundle.summary.verdictCounts.UNVERIFIED}`,
      18,
      y + 8.5,
    );
    y += 20;

    for (const report of bundle.reports) {
      const notesLines = doc.splitTextToSize(
        report.notes.trim() || 'No research notes recorded (verdict downgraded to UNABLE TO VERIFY).',
        contentWidth - 8,
      );
      const cardHeight = 46 + notesLines.length * 4.2;
      y = ensurePageSpace(doc, y, cardHeight + 6, headerTitle, headerSub, exportedLabel);

      const colors = verdictPdfColors(report.triStateVerdict);

      doc.setFillColor(250, 250, 250);
      doc.setDrawColor(212, 212, 216);
      doc.roundedRect(14, y, contentWidth, cardHeight, 2, 2, 'FD');

      // Protocol title + analyst label
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11.5);
      doc.setTextColor(17, 17, 19);
      doc.text(report.protocolName, 18, y + 7);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(82, 82, 91);
      doc.text(
        `Analyst Rubric: ${report.analystClassification}  ·  Average Score: ${report.averageScoreOutOf10.toFixed(1)}/10  ·  Audit ID: ${report.id}`,
        18,
        y + 12,
      );

      // Verdict pill
      doc.setFillColor(...colors.bg);
      doc.setDrawColor(...colors.border);
      doc.roundedRect(pageWidth - 62, y + 3, 44, 12, 2, 2, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(...colors.text);
      doc.text(report.triStateLabel, pageWidth - 40, y + 10.2, {
        align: 'center',
      });

      // 3 Axis Boxes
      const boxY = y + 17;
      const boxW = (contentWidth - 12) / 3;
      const axisItems = [
        { title: '01 Incentives', data: report.axes.incentives },
        { title: '02 Load', data: report.axes.load },
        { title: '03 Real Usage', data: report.axes.usage },
      ];

      axisItems.forEach((ax, idx) => {
        const bx = 18 + idx * (boxW + 2);
        doc.setFillColor(255, 255, 255);
        doc.setDrawColor(228, 228, 231);
        doc.roundedRect(bx, boxY, boxW, 18, 1.5, 1.5, 'FD');

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.5);
        doc.setTextColor(24, 24, 27);
        doc.text(ax.title, bx + 2.5, boxY + 5);

        doc.setTextColor(225, 0, 0);
        doc.text(`${ax.data.score}/10`, bx + boxW - 2.5, boxY + 5, {
          align: 'right',
        });

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.2);
        doc.setTextColor(82, 82, 91);
        doc.text(`Source: ${ax.data.source}`, bx + 2.5, boxY + 10);

        const telemetry = ax.data.measuredLabel
          ? `${ax.data.provider ? `${ax.data.provider}: ` : ''}${ax.data.measuredLabel}`
          : 'Manual analyst input';
        const telLines = doc.splitTextToSize(telemetry, boxW - 5);
        doc.text(telLines.slice(0, 1), bx + 2.5, boxY + 14.5);
      });

      // Notes
      const notesY = boxY + 23;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(63, 63, 70);
      doc.text('Research Notes & Evidence:', 18, notesY);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(24, 24, 27);
      doc.text(notesLines, 18, notesY + 4.5);

      y += cardHeight + 6;
    }

    addAllPageFooters(doc);

    const slug =
      audits.length === 1
        ? sanitizeSlug(audits[0].protocolName, 'protocol-audit')
        : `all-${audits.length}-audits`;
    const filename = `toxicology-3step-audit-${slug}-${dateTag()}.pdf`;
    triggerBlobDownload(doc.output('blob'), filename);
    return { ok: true, filename };
  } catch (err) {
    return {
      ok: false,
      filename: '',
      error: err instanceof Error ? err.message : 'PDF generation failed.',
    };
  }
}

// ---------------------------------------------------------------------------
// 3. TRACK RECORD ENTRIES (JSON + PDF Summary for RecordPage)
// ---------------------------------------------------------------------------

export function exportTrackRecordAsJson(
  entries: TrackRecordEntry[],
  meta?: { sourceLabel?: string; chainHeadHash?: string; rulesVersion?: string },
): AuditExportResult {
  if (entries.length === 0) {
    return { ok: false, filename: '', error: 'No track record entries to export.' };
  }
  const payload = {
    schemaVersion: '1.0.0',
    reportType: 'track-record-audit',
    exportedAt: new Date().toISOString(),
    rulesVersion: meta?.rulesVersion || RULES_VERSION,
    sourceLabel: meta?.sourceLabel || 'Track Record',
    chainHeadHash: meta?.chainHeadHash || null,
    disclaimer: AUDIT_EXPORT_DISCLAIMER,
    totalCalls: entries.length,
    entries,
  };
  const filename = `toxicology-track-record-${dateTag()}.json`;
  const blob = new Blob([`${JSON.stringify(payload, null, 2)}\n`], {
    type: 'application/json;charset=utf-8;',
  });
  triggerBlobDownload(blob, filename);
  return { ok: true, filename };
}

export function exportTrackRecordAsPdf(
  entries: TrackRecordEntry[],
  meta?: { sourceLabel?: string; chainHeadHash?: string; rulesVersion?: string },
): AuditExportResult {
  if (entries.length === 0) {
    return { ok: false, filename: '', error: 'No track record entries to export.' };
  }
  try {
    const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
    const pageWidth = doc.internal.pageSize.getWidth();
    const contentWidth = pageWidth - 28;
    const exportedLabel = `Exported ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC`;
    const headerTitle = `Track Record Audit Summary (${entries.length})`;
    const headerSub = `${meta?.sourceLabel || 'Track Record'} · Rules v${
      meta?.rulesVersion || RULES_VERSION
    }`;

    let y = addPdfHeader(doc, headerTitle, headerSub, exportedLabel);

    if (meta?.chainHeadHash) {
      doc.setFillColor(244, 244, 245);
      doc.setDrawColor(212, 212, 216);
      doc.roundedRect(14, y, contentWidth, 12, 2, 2, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(24, 24, 27);
      doc.text(`SHA-256 Chain Head: ${meta.chainHeadHash}`, 18, y + 7.5);
      y += 17;
    }

    for (const entry of entries) {
      const notesText = entry.outcomeNotes?.trim() || 'No outcome notes recorded.';
      const noteLines = doc.splitTextToSize(notesText, contentWidth - 10);
      const cardH = 26 + noteLines.length * 4;
      y = ensurePageSpace(doc, y, cardH + 4, headerTitle, headerSub, exportedLabel);

      const colors = verdictPdfColors(entry.verdictAtScan);
      doc.setFillColor(250, 250, 250);
      doc.setDrawColor(212, 212, 216);
      doc.roundedRect(14, y, contentWidth, cardH, 2, 2, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(17, 17, 19);
      doc.text(entry.input.slice(0, 44), 18, y + 6.5);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(82, 82, 91);
      doc.text(
        `Scanned: ${new Date(entry.scannedAt).toLocaleString()}  ·  Chain: ${(entry.chain || 'unknown').toUpperCase()}  ·  Outcome: ${entry.outcomeLater === 'none' ? 'pending' : entry.outcomeLater.toUpperCase()}`,
        18,
        y + 12,
      );
      doc.text(
        `Scan ID: ${entry.scanId}${entry.hash ? `  ·  SHA-256: ${entry.hash.slice(0, 14)}...` : ''}`,
        18,
        y + 16.5,
      );

      doc.setFillColor(...colors.bg);
      doc.setDrawColor(...colors.border);
      doc.roundedRect(pageWidth - 60, y + 3, 42, 11, 2, 2, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(...colors.text);
      doc.text(formatVerdictLabel(entry.verdictAtScan), pageWidth - 39, y + 7.5, {
        align: 'center',
      });
      doc.text(
        entry.scoreAtScan !== null && entry.scoreAtScan !== undefined
          ? `Score: ${entry.scoreAtScan}/100`
          : 'Score: N/A',
        pageWidth - 39,
        y + 11.8,
        { align: 'center' },
      );

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.2);
      doc.setTextColor(39, 39, 42);
      doc.text(noteLines, 18, y + 22);

      y += cardH + 4.5;
    }

    addAllPageFooters(doc);
    const filename = `toxicology-track-record-${dateTag()}.pdf`;
    triggerBlobDownload(doc.output('blob'), filename);
    return { ok: true, filename };
  } catch (err) {
    return {
      ok: false,
      filename: '',
      error: err instanceof Error ? err.message : 'PDF generation failed.',
    };
  }
}
