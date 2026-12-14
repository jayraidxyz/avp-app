import rawSnapshot from '../data/published-record.json';
import type {
  PublishedHistoryItem,
  PublishedRecordSnapshot,
  TrackRecordEntry,
} from '../types/screening';
import { RULES_VERSION } from './rules';
import { GENESIS_HASH, signTrackRecordChain } from './chain';

export function getPublishedSnapshot(): PublishedRecordSnapshot {
  const s = rawSnapshot as Partial<PublishedRecordSnapshot> | null;
  return {
    version: typeof s?.version === 'number' ? s.version : 1,
    generatedAt: typeof s?.generatedAt === 'string' ? s.generatedAt : null,
    rulesVersion: typeof s?.rulesVersion === 'string' ? s.rulesVersion : RULES_VERSION,
    chainHeadHash:
      typeof s?.chainHeadHash === 'string' && s.chainHeadHash.length === 64
        ? s.chainHeadHash
        : GENESIS_HASH,
    entries: Array.isArray(s?.entries) ? (s.entries as TrackRecordEntry[]) : [],
    history: Array.isArray(s?.history) ? (s.history as PublishedHistoryItem[]) : [],
  };
}

export interface UnpublishedDiffSummary {
  newScansCount: number;
  updatedOutcomesCount: number;
  totalPendingChanges: number;
}

export function computeUnpublishedDiff(
  localEntries: TrackRecordEntry[],
  snapshot: PublishedRecordSnapshot,
): UnpublishedDiffSummary {
  const pubMap = new Map<string, TrackRecordEntry>();
  for (const e of snapshot.entries) {
    pubMap.set(e.scanId, e);
  }

  let newScansCount = 0;
  let updatedOutcomesCount = 0;

  for (const local of localEntries) {
    const pub = pubMap.get(local.scanId);
    if (!pub) {
      newScansCount++;
      continue;
    }
    const localRevs = local.outcomeHistory?.length ?? 0;
    const pubRevs = pub.outcomeHistory?.length ?? 0;
    if (
      localRevs > pubRevs ||
      local.outcomeLater !== pub.outcomeLater ||
      local.outcomeUpdatedAt !== pub.outcomeUpdatedAt
    ) {
      updatedOutcomesCount++;
    }
  }

  return {
    newScansCount,
    updatedOutcomesCount,
    totalPendingChanges: newScansCount + updatedOutcomesCount,
  };
}

export async function buildPublishedRecordExport(
  localEntries: TrackRecordEntry[],
): Promise<PublishedRecordSnapshot> {
  const signed = await signTrackRecordChain(localEntries);
  const history: PublishedHistoryItem[] = [];

  for (const entry of [...signed.entries].reverse()) {
    for (const rev of entry.outcomeHistory || []) {
      history.push({
        scanId: entry.scanId,
        input: entry.input,
        revisionId: rev.id,
        outcome: rev.outcome,
        notes: rev.notes,
        updatedAt: rev.updatedAt,
        prevHash: rev.prevHash,
        hash: rev.hash,
      });
    }
  }

  return {
    version: 1,
    generatedAt: new Date().toISOString(),
    rulesVersion: RULES_VERSION,
    chainHeadHash: signed.headHash,
    entries: signed.entries,
    history,
  };
}
