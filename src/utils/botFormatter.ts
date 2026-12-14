import type { ScanResult, StageStatus } from '../types/screening';
import { formatVerdictLabel } from './labScanner';

function stageMarker(status: StageStatus): string {
  switch (status) {
    case 'pass':
      return '[PASS]';
    case 'warn':
      return '[WARN]';
    case 'fail':
      return '[FAIL]';
    case 'unknown':
    default:
      return '[????]';
  }
}

export function formatReply(
  scanResult: ScanResult,
  platform: 'x' | 'telegram',
  baseUrl = 'https://toxicology.archive',
): string {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const deepLink = `${cleanBase}/?scan=${encodeURIComponent(scanResult.id)}&input=${encodeURIComponent(scanResult.input)}`;
  const verdict = formatVerdictLabel(scanResult.verdict);
  const scorePart = scanResult.score !== null ? `${scanResult.score}/100` : 'N/A';

  if (platform === 'x') {
    const shortInput =
      scanResult.input.length > 20
        ? `${scanResult.input.slice(0, 8)}...${scanResult.input.slice(-6)}`
        : scanResult.input;

    const topIssue =
      scanResult.stages.find((s) => s.status === 'fail') ||
      scanResult.stages.find((s) => s.status === 'warn') ||
      scanResult.stages[0];

    const header = `${shortInput} (${scanResult.chain.toUpperCase()}): ${verdict} [${scorePart}]`;
    const footer = `\nNot financial advice.\n${deepLink}`;
    const maxEvidenceLen = Math.max(0, 280 - header.length - footer.length - 3);
    const rawEvidence = topIssue ? `${topIssue.name}: ${topIssue.evidence}` : '';
    const trimmedEvidence =
      maxEvidenceLen > 12 && rawEvidence
        ? `\n${
            rawEvidence.length > maxEvidenceLen
              ? `${rawEvidence.slice(0, maxEvidenceLen - 1)}…`
              : rawEvidence
          }`
        : '';

    const full = `${header}${trimmedEvidence}${footer}`;
    return full.length <= 280 ? full : full.slice(0, 280);
  }

  // Telegram Markdown reply with stage-by-stage lines
  const lines: string[] = [
    `*Toxicology Lab — ${scanResult.input}* (\`${scanResult.chain}\`)`,
    `*Verdict:* \`${verdict}\` | *Score:* \`${scorePart}\` | *Rules:* \`v${scanResult.rulesVersion || '1.2.0'}\``,
    '',
    '*5-Stage Breakdown:*',
    ...scanResult.stages.map(
      (st) => `${stageMarker(st.status)} *${st.name}* — ${st.evidence}`,
    ),
    '',
    `Scanned: \`${scanResult.scannedAt}\``,
    `[Open Interactive Report](${deepLink})`,
    '_Research tool, not financial advice. Scans cannot guarantee a token is safe._',
  ];

  return lines.join('\n');
}
