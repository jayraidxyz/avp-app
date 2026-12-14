import type { TrackRecordEntry } from '../types/screening';
import { formatVerdictLabel } from './labScanner';
import { RULES_VERSION } from '../lib/rules';

function escapeCsvCell(val: string): string {
  if (/[",\n\r]/.test(val)) {
    return `"${val.replace(/"/g, '""')}"`;
  }
  return val;
}

export function exportTrackRecordCsv(entries: TrackRecordEntry[]): string {
  const header = [
    'scanId',
    'input',
    'chain',
    'verdictAtScan',
    'scoreAtScan',
    'rulesVersion',
    'scannedAt',
    'outcomeLater',
    'outcomeNotes',
    'outcomeUpdatedAt',
    'revisionCount',
    'entryHash',
    'prevHash',
    'appendOnlyHistory',
  ].join(',');

  const rows = entries.map((e) => {
    const historyStr = (e.outcomeHistory || [])
      .map((r) => `[${r.updatedAt}] ${r.outcome}: ${r.notes} (hash:${r.hash || 'unsigned'})`)
      .join(' | ');
    return [
      e.scanId,
      e.input,
      e.chain || '',
      formatVerdictLabel(e.verdictAtScan),
      e.scoreAtScan !== null && e.scoreAtScan !== undefined ? String(e.scoreAtScan) : '',
      e.rulesVersion || RULES_VERSION,
      e.scannedAt,
      e.outcomeLater,
      e.outcomeNotes,
      e.outcomeUpdatedAt,
      String(e.outcomeHistory?.length ?? 0),
      e.hash || '',
      e.prevHash || '',
      historyStr,
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  return [header, ...rows].join('\n');
}

export function exportTrackRecordMarkdown(
  entries: TrackRecordEntry[],
  meta?: { sourceLabel?: string; chainHeadHash?: string; rulesVersion?: string },
): string {
  const lines: string[] = [
    '# Toxicology Archive — Public Track Record',
    '',
    `Exported: ${new Date().toISOString()}`,
    `Source Layer: ${meta?.sourceLabel || 'Track Record'}`,
    `Rules Version: v${meta?.rulesVersion || RULES_VERSION}`,
    ...(meta?.chainHeadHash ? [`Chain Head Hash (SHA-256): \`${meta.chainHeadHash}\``] : []),
    `Total Calls: ${entries.length}`,
    '',
    '| Scanned At | Input | Chain | Verdict at Scan | Score | Rules | Latest Outcome | Outcome Updated | Notes |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- |',
  ];

  for (const e of entries) {
    const safeInput = e.input.replace(/\|/g, '\\|');
    const safeNotes = (e.outcomeNotes || '—').replace(/\|/g, '\\|').replace(/\n+/g, ' ');
    const score =
      e.scoreAtScan !== null && e.scoreAtScan !== undefined ? `${e.scoreAtScan}/100` : 'N/A';
    const rv = e.rulesVersion || RULES_VERSION;
    lines.push(
      `| ${e.scannedAt} | \`${safeInput}\` | ${e.chain || 'unknown'} | ${formatVerdictLabel(
        e.verdictAtScan,
      )} | ${score} | v${rv} | ${e.outcomeLater} | ${e.outcomeUpdatedAt} | ${safeNotes} |`,
    );
  }

  lines.push('');
  lines.push('## Append-Only Outcome Revisions');
  lines.push('');

  const withHistory = entries.filter((e) => (e.outcomeHistory?.length ?? 0) > 0);
  if (withHistory.length === 0) {
    lines.push('No outcome revisions logged yet.');
  } else {
    for (const e of withHistory) {
      lines.push(`### \`${e.input}\` (${e.scanId})`);
      for (const rev of e.outcomeHistory || []) {
        lines.push(
          `- **${rev.updatedAt}** — \`${rev.outcome}\`${rev.notes ? `: ${rev.notes}` : ''}${rev.hash ? ` (\`${rev.hash.slice(0, 12)}…\`)` : ''}`,
        );
      }
      lines.push('');
    }
  }

  lines.push('');
  lines.push('> Research tool, not financial advice. Scans cannot guarantee a token is safe.');
  return lines.join('\n');
}
