import type {
  BenchmarkCase,
  TrackRecordEntry,
  TrackRecordOutcomeRevision,
} from '../types/screening';

export const GENESIS_HASH =
  '0000000000000000000000000000000000000000000000000000000000000000';

/**
 * Deterministic JSON stringify with lexicographically sorted object keys so SHA-256
 * hashes are invariant across serialization/export boundaries.
 */
export function canonicalStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalStringify(item)).join(',')}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return `{${keys
    .map((k) => `${JSON.stringify(k)}:${canonicalStringify(obj[k])}`)
    .join(',')}}`;
}

export async function sha256Hex(message: string): Promise<string> {
  const subtle =
    typeof globalThis !== 'undefined' && globalThis.crypto?.subtle
      ? globalThis.crypto.subtle
      : null;

  if (!subtle) {
    throw new Error('Web Crypto SHA-256 (crypto.subtle) is unavailable in this environment.');
  }

  const bytes = new TextEncoder().encode(message);
  const digest = await subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function buildEntryHashPayload(
  entry: TrackRecordEntry,
  prevHash: string,
): Record<string, unknown> {
  return {
    type: 'scan',
    scanId: entry.scanId,
    input: entry.input,
    verdictAtScan: entry.verdictAtScan,
    scannedAt: entry.scannedAt,
    chain: entry.chain || 'unknown',
    scoreAtScan: entry.scoreAtScan ?? null,
    rulesVersion: entry.rulesVersion || '1.0.0',
    prevHash,
  };
}

function buildRevisionHashPayload(
  scanId: string,
  rev: TrackRecordOutcomeRevision,
  prevHash: string,
): Record<string, unknown> {
  return {
    type: 'outcome_revision',
    id: rev.id,
    scanId,
    outcome: rev.outcome,
    notes: rev.notes,
    updatedAt: rev.updatedAt,
    prevHash,
  };
}

/**
 * Normalizes and signs an ordered hash chain across TrackRecordEntry rows and their
 * append-only outcome revisions. Ordered oldest -> newest by scannedAt so adding new
 * scans at the end preserves earlier link hashes.
 */
export async function signTrackRecordChain(entries: TrackRecordEntry[]): Promise<{
  entries: TrackRecordEntry[];
  headHash: string;
  totalLinks: number;
}> {
  const chronological = [...entries].sort((a, b) => {
    const dt = Date.parse(a.scannedAt) - Date.parse(b.scannedAt);
    return Number.isFinite(dt) && dt !== 0 ? dt : a.scanId.localeCompare(b.scanId);
  });

  let prevHash = GENESIS_HASH;
  let totalLinks = 0;

  const signedChronological: TrackRecordEntry[] = [];

  for (const entry of chronological) {
    const entryPrev = prevHash;
    const entryHash = await sha256Hex(
      canonicalStringify(buildEntryHashPayload(entry, entryPrev)),
    );
    prevHash = entryHash;
    totalLinks++;

    const rawRevisions = Array.isArray(entry.outcomeHistory)
      ? [...entry.outcomeHistory].sort((a, b) => {
          const dt = Date.parse(a.updatedAt) - Date.parse(b.updatedAt);
          return Number.isFinite(dt) && dt !== 0 ? dt : a.id.localeCompare(b.id);
        })
      : [];

    const signedRevisions: TrackRecordOutcomeRevision[] = [];
    for (const rev of rawRevisions) {
      const revPrev = prevHash;
      const revHash = await sha256Hex(
        canonicalStringify(buildRevisionHashPayload(entry.scanId, rev, revPrev)),
      );
      prevHash = revHash;
      totalLinks++;
      signedRevisions.push({
        ...rev,
        prevHash: revPrev,
        hash: revHash,
      });
    }

    signedChronological.push({
      ...entry,
      prevHash: entryPrev,
      hash: entryHash,
      chainIndex: totalLinks - signedRevisions.length - 1,
      outcomeHistory: signedRevisions,
    });
  }

  // Return newest first to match UI display order while storing exact prevHash/hash links
  const newestFirst = [...signedChronological].reverse();
  return {
    entries: newestFirst,
    headHash: prevHash,
    totalLinks,
  };
}

export interface ChainVerificationResult {
  pass: boolean;
  totalLinks: number;
  verifiedLinks: number;
  firstBrokenIndex: number | null;
  brokenReason: string | null;
  headHash: string;
  missingHashes: boolean;
}

/**
 * Recomputes the full SHA-256 hash chain from GENESIS_HASH and checks every entry
 * and outcome revision hash & prevHash link.
 */
export async function verifyTrackRecordChain(
  entries: TrackRecordEntry[],
): Promise<ChainVerificationResult> {
  if (entries.length === 0) {
    return {
      pass: true,
      totalLinks: 0,
      verifiedLinks: 0,
      firstBrokenIndex: null,
      brokenReason: null,
      headHash: GENESIS_HASH,
      missingHashes: false,
    };
  }

  const chronological = [...entries].sort((a, b) => {
    const dt = Date.parse(a.scannedAt) - Date.parse(b.scannedAt);
    return Number.isFinite(dt) && dt !== 0 ? dt : a.scanId.localeCompare(b.scanId);
  });

  let expectedPrev = GENESIS_HASH;
  let linkIndex = 0;

  for (const entry of chronological) {
    if (!entry.hash || !entry.prevHash) {
      return {
        pass: false,
        totalLinks: chronological.length,
        verifiedLinks: linkIndex,
        firstBrokenIndex: linkIndex,
        brokenReason: `Entry "${entry.input}" (${entry.scanId}) is missing SHA-256 chain hashes.`,
        headHash: expectedPrev,
        missingHashes: true,
      };
    }

    if (entry.prevHash !== expectedPrev) {
      return {
        pass: false,
        totalLinks: chronological.length,
        verifiedLinks: linkIndex,
        firstBrokenIndex: linkIndex,
        brokenReason: `prevHash mismatch at entry #${linkIndex} (${entry.input}).`,
        headHash: expectedPrev,
        missingHashes: false,
      };
    }

    const computedEntryHash = await sha256Hex(
      canonicalStringify(buildEntryHashPayload(entry, expectedPrev)),
    );
    if (computedEntryHash !== entry.hash) {
      return {
        pass: false,
        totalLinks: chronological.length,
        verifiedLinks: linkIndex,
        firstBrokenIndex: linkIndex,
        brokenReason: `Entry hash mismatch at link #${linkIndex} (${entry.input}) — scan record was modified.`,
        headHash: expectedPrev,
        missingHashes: false,
      };
    }

    expectedPrev = computedEntryHash;
    linkIndex++;

    const revs = Array.isArray(entry.outcomeHistory)
      ? [...entry.outcomeHistory].sort((a, b) => {
          const dt = Date.parse(a.updatedAt) - Date.parse(b.updatedAt);
          return Number.isFinite(dt) && dt !== 0 ? dt : a.id.localeCompare(b.id);
        })
      : [];

    for (const rev of revs) {
      if (!rev.hash || !rev.prevHash) {
        return {
          pass: false,
          totalLinks: linkIndex + 1,
          verifiedLinks: linkIndex,
          firstBrokenIndex: linkIndex,
          brokenReason: `Outcome revision (${rev.id}) for "${entry.input}" is missing SHA-256 hashes.`,
          headHash: expectedPrev,
          missingHashes: true,
        };
      }
      if (rev.prevHash !== expectedPrev) {
        return {
          pass: false,
          totalLinks: linkIndex + 1,
          verifiedLinks: linkIndex,
          firstBrokenIndex: linkIndex,
          brokenReason: `Outcome revision prevHash mismatch at link #${linkIndex} (${entry.input}).`,
          headHash: expectedPrev,
          missingHashes: false,
        };
      }
      const computedRevHash = await sha256Hex(
        canonicalStringify(buildRevisionHashPayload(entry.scanId, rev, expectedPrev)),
      );
      if (computedRevHash !== rev.hash) {
        return {
          pass: false,
          totalLinks: linkIndex + 1,
          verifiedLinks: linkIndex,
          firstBrokenIndex: linkIndex,
          brokenReason: `Outcome revision hash mismatch at link #${linkIndex} (${entry.input}) — notes or outcome altered.`,
          headHash: expectedPrev,
          missingHashes: false,
        };
      }
      expectedPrev = computedRevHash;
      linkIndex++;
    }
  }

  return {
    pass: true,
    totalLinks: linkIndex,
    verifiedLinks: linkIndex,
    firstBrokenIndex: null,
    brokenReason: null,
    headHash: expectedPrev,
    missingHashes: false,
  };
}

/**
 * Computes a deterministic SHA-256 digest of the ground-truth benchmark dataset definition
 * (ignoring volatile lastResult fields) so edited datasets flag stale frozen runs.
 */
export async function hashBenchmarkCases(cases: BenchmarkCase[]): Promise<string> {
  const normalized = [...cases]
    .map((c) => ({
      label: c.label.trim(),
      contractOrHandle: c.contractOrHandle.trim(),
      expectedLabel: c.expectedLabel,
      notes: c.notes.trim(),
    }))
    .sort((a, b) =>
      `${a.contractOrHandle}:${a.label}`.localeCompare(`${b.contractOrHandle}:${b.label}`),
    );
  return sha256Hex(canonicalStringify(normalized));
}
