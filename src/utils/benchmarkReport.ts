import type {
  BenchmarkCase,
  BenchmarkMetricsSnapshot,
  BenchmarkRun,
} from '../types/screening';
import { formatVerdictLabel } from './labScanner';
import { RULES_VERSION } from '../lib/rules';

export function exportBenchmarkMarkdownReport(params: {
  cases: BenchmarkCase[];
  metrics: BenchmarkMetricsSnapshot;
  casesHash: string;
  activeRun?: BenchmarkRun | null;
}): string {
  const { cases, metrics, casesHash, activeRun } = params;

  const falsePositives = cases.filter(
    (c) => c.expectedLabel === 'LEGIT' && c.lastResult?.verdict === 'TOXIC',
  );
  const falseNegatives = cases.filter(
    (c) => c.expectedLabel === 'RUG' && c.lastResult?.verdict === 'SAFE_LOOKING',
  );
  const abstained = cases.filter((c) => c.lastResult?.verdict === 'UNVERIFIED');

  const lines: string[] = [
    '# Toxicology Archive — Benchmark Report',
    '',
    `- Exported: ${new Date().toISOString()}`,
    `- Rules Version: v${activeRun?.rulesVersion || RULES_VERSION}`,
    `- Cases SHA-256: \`${activeRun?.casesHash || casesHash}\``,
    `- Total Cases: ${metrics.totalCases} (${metrics.evaluatedCount} scored, ${metrics.abstainedCount} abstained)`,
    '',
    '## Detection Metrics',
    '',
    '| Metric | Value | Detail |',
    '| --- | --- | --- |',
    `| Accuracy | ${metrics.accuracy !== null ? `${metrics.accuracy}%` : 'N/A'} | (TP + TN) / (TP + TN + FP + FN) |`,
    `| RUG Precision | ${metrics.precision !== null ? `${metrics.precision}%` : 'N/A'} | ${metrics.tp} TP / ${metrics.tp + metrics.fp} flagged |`,
    `| RUG Recall | ${metrics.recall !== null ? `${metrics.recall}%` : 'N/A'} | ${metrics.tp} TP / ${metrics.tp + metrics.fn} RUGs |`,
    `| False-Positive Rate | ${metrics.fpr !== null ? `${metrics.fpr}%` : 'N/A'} | ${metrics.fp} LEGIT flagged TOXIC |`,
    `| False-Negative Rate (Misses) | ${metrics.fnr !== null ? `${metrics.fnr}%` : 'N/A'} | ${metrics.fn} RUG marked SAFE-LOOKING |`,
    `| Abstained | ${metrics.abstainedCount} | UNABLE TO VERIFY (excluded from accuracy) |`,
    '',
    '## Confusion Matrix',
    '',
    '| Actual \\ Predicted | TOXIC | SAFE-LOOKING | Abstained |',
    '| --- | --- | --- | --- |',
    `| Expected RUG | ${metrics.tp} (TP) | ${metrics.fn} (FN) | ${metrics.rugAbstained} |`,
    `| Expected LEGIT | ${metrics.fp} (FP) | ${metrics.tn} (TN) | ${metrics.legitAbstained} |`,
    '',
    `## False Positives (${falsePositives.length} LEGIT flagged TOXIC)`,
    '',
  ];

  if (falsePositives.length === 0) {
    lines.push('None observed.');
  } else {
    for (const c of falsePositives) {
      const stagesSummary = (c.lastResult?.stages || [])
        .filter((s) => s.status === 'fail' || s.status === 'warn')
        .map((s) => `${s.name}: ${s.status.toUpperCase()} (${s.evidence})`)
        .join('; ');
      lines.push(
        `- **${c.label}** (\`${c.contractOrHandle}\`) — Score ${c.lastResult?.score ?? 'N/A'}/100 · Rules v${c.lastResult?.rulesVersion || RULES_VERSION}${stagesSummary ? ` · Triggers: ${stagesSummary}` : ''}`,
      );
    }
  }

  lines.push('');
  lines.push(`## False Negatives / Misses (${falseNegatives.length} RUG marked SAFE-LOOKING)`);
  lines.push('');

  if (falseNegatives.length === 0) {
    lines.push('None observed.');
  } else {
    for (const c of falseNegatives) {
      const stagesSummary = (c.lastResult?.stages || [])
        .map((s) => `${s.name}: ${s.status.toUpperCase()} (${s.evidence})`)
        .join('; ');
      lines.push(
        `- **${c.label}** (\`${c.contractOrHandle}\`) — Score ${c.lastResult?.score ?? 'N/A'}/100 · Rules v${c.lastResult?.rulesVersion || RULES_VERSION}${stagesSummary ? ` · Stages: ${stagesSummary}` : ''}`,
      );
    }
  }

  if (abstained.length > 0) {
    lines.push('');
    lines.push(`## Abstained Cases (${abstained.length} UNABLE TO VERIFY)`);
    lines.push('');
    for (const c of abstained) {
      lines.push(
        `- **${c.label}** (\`${c.contractOrHandle}\`, expected ${c.expectedLabel}) — ${formatVerdictLabel('UNVERIFIED')}`,
      );
    }
  }

  lines.push('');
  lines.push('> Research tool, not financial advice. Scans cannot guarantee a token is safe.');
  return lines.join('\n');
}
