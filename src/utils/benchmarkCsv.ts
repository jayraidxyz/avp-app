import type { BenchmarkCase } from '../types/screening';
import { formatVerdictLabel } from './labScanner';

function parseCsvRow(line: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

export function parseBenchmarkCsv(csvText: string): {
  cases: BenchmarkCase[];
  skipped: number;
} {
  const lines = csvText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    return { cases: [], skipped: 0 };
  }

  let startIndex = 0;
  let colMap = { label: 0, contractOrHandle: 1, expectedLabel: 2, notes: 3 };

  const firstRow = parseCsvRow(lines[0]).map((c) => c.toLowerCase());
  const hasHeader =
    firstRow.includes('label') ||
    firstRow.includes('contract') ||
    firstRow.includes('contractorhandle') ||
    firstRow.includes('expectedlabel') ||
    firstRow.includes('expected');

  if (hasHeader) {
    startIndex = 1;
    const idxLabel = firstRow.findIndex((c) => c === 'label' || c === 'name' || c === 'token');
    const idxContract = firstRow.findIndex(
      (c) =>
        c === 'contractorhandle' ||
        c === 'contract' ||
        c === 'address' ||
        c === 'handle' ||
        c === 'input',
    );
    const idxExpected = firstRow.findIndex(
      (c) => c === 'expectedlabel' || c === 'expected' || c === 'truth' || c === 'class',
    );
    const idxNotes = firstRow.findIndex((c) => c === 'notes' || c === 'note');
    colMap = {
      label: idxLabel >= 0 ? idxLabel : 0,
      contractOrHandle: idxContract >= 0 ? idxContract : 1,
      expectedLabel: idxExpected >= 0 ? idxExpected : 2,
      notes: idxNotes >= 0 ? idxNotes : 3,
    };
  }

  const cases: BenchmarkCase[] = [];
  let skipped = 0;

  for (let i = startIndex; i < lines.length; i++) {
    const row = parseCsvRow(lines[i]);
    const label = (row[colMap.label] || '').trim();
    const contractOrHandle = (row[colMap.contractOrHandle] || '').trim();
    const rawExpected = (row[colMap.expectedLabel] || '').trim().toUpperCase();
    const notes = (row[colMap.notes] || '').trim();

    if (
      !label ||
      !contractOrHandle ||
      (rawExpected !== 'RUG' && rawExpected !== 'LEGIT')
    ) {
      skipped++;
      continue;
    }

    cases.push({
      id: `bench_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`,
      label: label.slice(0, 80),
      contractOrHandle: contractOrHandle.slice(0, 200),
      expectedLabel: rawExpected,
      notes: notes.slice(0, 400),
    });
  }

  return { cases, skipped };
}

function escapeCsvCell(val: string): string {
  if (/[",\n\r]/.test(val)) {
    return `"${val.replace(/"/g, '""')}"`;
  }
  return val;
}

export function exportBenchmarkCsv(cases: BenchmarkCase[]): string {
  const header = [
    'label',
    'contractOrHandle',
    'expectedLabel',
    'notes',
    'lastVerdict',
    'score',
    'rulesVersion',
    'correct',
    'scannedAt',
  ].join(',');

  const rows = cases.map((c) => {
    const verdict = c.lastResult ? formatVerdictLabel(c.lastResult.verdict) : '';
    const score =
      c.lastResult && c.lastResult.score !== null ? String(c.lastResult.score) : '';
    const rulesVersion = c.lastResult?.rulesVersion || '';
    const correct =
      c.lastResult?.verdict === 'UNVERIFIED'
        ? 'abstained'
        : c.correct === true
          ? 'true'
          : c.correct === false
            ? 'false'
            : '';
    const scannedAt = c.lastResult?.scannedAt || '';
    return [
      c.label,
      c.contractOrHandle,
      c.expectedLabel,
      c.notes,
      verdict,
      score,
      rulesVersion,
      correct,
      scannedAt,
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  return [header, ...rows].join('\n');
}
