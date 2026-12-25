import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Cloud,
  Copy,
  Download,
  Eye,
  FileDown,
  FileJson,
  FileText,
  History,
  KeyRound,
  Lock,
  RefreshCw,
  Search,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Unlock,
} from 'lucide-react';
import { useCloudVault } from '../context/CloudVaultContext';
import type {
  ScanVerdict,
  TrackOutcome,
  TrackRecordEntry,
} from '../types/screening';
import { scanResultStore, trackRecordStore } from '../lib/storage';
import {
  buildPublishedRecordExport,
  computeUnpublishedDiff,
  getPublishedSnapshot,
} from '../lib/publishedRecord';
import {
  hasOwnerPasscode,
  isOwnerModeUnlocked,
  lockOwnerMode,
  resetOwnerPasscode,
  setupOwnerPasscode,
  verifyOwnerPasscode,
} from '../lib/ownerAuth';
import {
  GENESIS_HASH,
  type ChainVerificationResult,
  verifyTrackRecordChain,
} from '../lib/chain';
import { RULES_VERSION } from '../lib/rules';
import {
  exportTrackRecordCsv,
  exportTrackRecordMarkdown,
} from '../utils/recordExport';
import {
  exportTrackRecordAsJson,
  exportTrackRecordAsPdf,
} from '../utils/auditExport';
import { ClayCard } from '../components/ui/ClayCard';
import { CrownIcon } from '../components/ui/CrownIcon';
import { VerdictBadge } from '../components/ui/VerdictBadge';
import { VerdictFooter } from '../components/ui/VerdictFooter';
import { MascotMoment } from '../components/ui/MascotMoment';
import { LaunchChecklist } from '../components/record/LaunchChecklist';

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

interface RecordPageProps {
  isPublicView: boolean;
  onSetPublicView: (publicView: boolean) => void;
}

type VerdictFilter = 'ALL' | ScanVerdict;
type OutcomeFilter = 'ALL' | TrackOutcome | 'NEEDS_REVIEW';
type DateRangePreset = 'ALL' | '7D' | '30D' | '90D' | 'CUSTOM';
type LayerMode = 'published' | 'local';

function isPendingOutcome(outcome: TrackOutcome): boolean {
  return outcome === 'none' || outcome === 'unknown';
}

function isNeedsReview(entry: TrackRecordEntry, nowMs: number): boolean {
  if (!isPendingOutcome(entry.outcomeLater)) return false;
  const scannedMs = Date.parse(entry.scannedAt);
  if (!Number.isFinite(scannedMs)) return false;
  return nowMs - scannedMs > THIRTY_DAYS_MS;
}

function classifyOutcomeConfirmation(
  entry: TrackRecordEntry,
): 'confirmed' | 'wrong' | 'pending' | 'unverified' {
  if (entry.verdictAtScan === 'UNVERIFIED') {
    return isPendingOutcome(entry.outcomeLater) ? 'pending' : 'unverified';
  }
  if (isPendingOutcome(entry.outcomeLater)) {
    return 'pending';
  }
  if (entry.verdictAtScan === 'TOXIC') {
    return entry.outcomeLater === 'rugged' || entry.outcomeLater === 'dumped'
      ? 'confirmed'
      : 'wrong';
  }
  return entry.outcomeLater === 'held' ? 'confirmed' : 'wrong';
}

const OUTCOME_BADGE_STYLE: Record<TrackOutcome, string> = {
  none: 'bg-[#161616] border-[#2A2A2A] text-[#A3A3A3]',
  unknown: 'bg-amber-500/10 border-amber-400/50 text-amber-300',
  rugged: 'bg-[#E10000]/15 border-[#E10000]/70 text-[#FF554A]',
  dumped: 'bg-[#E10000]/15 border-[#E10000]/50 text-[#FF554A]',
  held: 'bg-emerald-500/10 border-emerald-400/50 text-emerald-300',
};

export const RecordPage: React.FC<RecordPageProps> = ({
  isPublicView,
  onSetPublicView,
}) => {
  const publishedSnapshot = useMemo(() => getPublishedSnapshot(), []);
  const {
    cloudSynced,
    trackRecord: cloudTrackRecord,
    syncTrackRecordEntry,
    reloadLocalTrackRecord,
    refreshCloudVault,
  } = useCloudVault();
  const initialLocalRead = useMemo(() => trackRecordStore.tryList(), []);

  const [localEntries, setLocalEntries] = useState<TrackRecordEntry[]>(
    initialLocalRead.items,
  );
  const [recordError, setRecordError] = useState<string | null>(
    initialLocalRead.error,
  );

  useEffect(() => {
    setLocalEntries(cloudTrackRecord);
  }, [cloudTrackRecord]);

  const [ownerUnlocked, setOwnerUnlocked] = useState<boolean>(() =>
    !isPublicView && isOwnerModeUnlocked(),
  );
  const [passcodeExists, setPasscodeExists] = useState<boolean>(() =>
    hasOwnerPasscode(),
  );
  const [ownerPanelOpen, setOwnerPanelOpen] = useState<boolean>(false);
  const [passcodeInput, setPasscodeInput] = useState('');
  const [passcodeError, setPasscodeError] = useState<string | null>(null);

  const [layerMode, setLayerMode] = useState<LayerMode>(() =>
    !isPublicView && isOwnerModeUnlocked() ? 'local' : 'published',
  );

  // Force read-only published view whenever ?public=1 is active or Owner mode is locked
  const effectiveLayer: LayerMode =
    isPublicView || !ownerUnlocked ? 'published' : layerMode;

  const activeEntries: TrackRecordEntry[] =
    effectiveLayer === 'published' ? publishedSnapshot.entries : localEntries;

  const isReadOnly = isPublicView || effectiveLayer === 'published';

  const [isRefreshing, setIsRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [verdictFilter, setVerdictFilter] = useState<VerdictFilter>('ALL');
  const [outcomeFilter, setOutcomeFilter] = useState<OutcomeFilter>('ALL');
  const [datePreset, setDatePreset] = useState<DateRangePreset>('ALL');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');

  const [editingScanId, setEditingScanId] = useState<string | null>(null);
  const [draftOutcome, setDraftOutcome] =
    useState<Exclude<TrackOutcome, 'none'>>('held');
  const [draftNotes, setDraftNotes] = useState('');
  const [expandedEvidenceIds, setExpandedEvidenceIds] = useState<Set<string>>(
    new Set(),
  );
  const [shareCopied, setShareCopied] = useState(false);
  const [hashTweetCopied, setHashTweetCopied] = useState(false);
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  // Upgrade B: Integrity verification state
  const [verifyLoading, setVerifyLoading] = useState(false);
  const [verifyResult, setVerifyResult] =
    useState<ChainVerificationResult | null>(null);
  const [computedLocalHeadHash, setComputedLocalHeadHash] = useState<string>(
    GENESIS_HASH,
  );

  useEffect(() => {
    let cancelled = false;
    verifyTrackRecordChain(activeEntries)
      .then((res) => {
        if (!cancelled) {
          setComputedLocalHeadHash(res.headHash);
          setVerifyResult(null);
        }
      })
      .catch(() => {
        if (!cancelled) setComputedLocalHeadHash(GENESIS_HASH);
      });
    return () => {
      cancelled = true;
    };
  }, [activeEntries]);

  const activeChainHeadHash =
    effectiveLayer === 'published'
      ? publishedSnapshot.chainHeadHash
      : computedLocalHeadHash;

  const unpublishedDiff = useMemo(
    () => computeUnpublishedDiff(localEntries, publishedSnapshot),
    [localEntries, publishedSnapshot],
  );

  const handleRefreshRecord = () => {
    setIsRefreshing(true);
    const res = trackRecordStore.tryList();
    setLocalEntries(res.items);
    setRecordError(res.error);
    reloadLocalTrackRecord();
    if (cloudSynced) {
      refreshCloudVault();
    }
    window.setTimeout(() => setIsRefreshing(false), 180);
  };

  const scanLookup = useMemo(() => {
    const map = new Map<string, ReturnType<typeof scanResultStore.list>[number]>();
    for (const s of scanResultStore.list()) {
      map.set(s.id, s);
    }
    return map;
  }, [localEntries]);

  const nowMs = Date.now();

  const sortedEntries = useMemo(
    () =>
      [...activeEntries].sort(
        (a, b) => Date.parse(b.scannedAt) - Date.parse(a.scannedAt),
      ),
    [activeEntries],
  );

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    const fromMs =
      datePreset === '7D'
        ? nowMs - 7 * 24 * 60 * 60 * 1000
        : datePreset === '30D'
          ? nowMs - 30 * 24 * 60 * 60 * 1000
          : datePreset === '90D'
            ? nowMs - 90 * 24 * 60 * 60 * 1000
            : datePreset === 'CUSTOM' && customFrom
              ? Date.parse(`${customFrom}T00:00:00`)
              : null;
    const toMs =
      datePreset === 'CUSTOM' && customTo
        ? Date.parse(`${customTo}T23:59:59.999`)
        : null;

    return sortedEntries.filter((entry) => {
      if (verdictFilter !== 'ALL' && entry.verdictAtScan !== verdictFilter) {
        return false;
      }
      if (outcomeFilter === 'NEEDS_REVIEW') {
        if (!isNeedsReview(entry, nowMs)) return false;
      } else if (
        outcomeFilter !== 'ALL' &&
        entry.outcomeLater !== outcomeFilter
      ) {
        return false;
      }

      const ts = Date.parse(entry.scannedAt);
      if (fromMs !== null && Number.isFinite(fromMs) && ts < fromMs) {
        return false;
      }
      if (toMs !== null && Number.isFinite(toMs) && ts > toMs) {
        return false;
      }

      if (!q) return true;
      return (
        entry.input.toLowerCase().includes(q) ||
        (entry.chain || '').toLowerCase().includes(q) ||
        entry.outcomeNotes.toLowerCase().includes(q) ||
        entry.scanId.toLowerCase().includes(q)
      );
    });
  }, [
    sortedEntries,
    search,
    verdictFilter,
    outcomeFilter,
    datePreset,
    customFrom,
    customTo,
    nowMs,
  ]);

  const stats = useMemo(() => {
    const total = activeEntries.length;
    let confirmed = 0;
    let wrong = 0;
    let pending = 0;
    let needsReview = 0;

    for (const e of activeEntries) {
      const cls = classifyOutcomeConfirmation(e);
      if (cls === 'confirmed') confirmed++;
      else if (cls === 'wrong') wrong++;
      else if (cls === 'pending') pending++;

      if (isNeedsReview(e, nowMs)) needsReview++;
    }

    const resolvedDirectional = confirmed + wrong;
    const confirmedPct =
      resolvedDirectional > 0
        ? ((confirmed / resolvedDirectional) * 100).toFixed(1)
        : null;
    const wrongPct =
      resolvedDirectional > 0
        ? ((wrong / resolvedDirectional) * 100).toFixed(1)
        : null;
    const pendingPct =
      total > 0 ? ((pending / total) * 100).toFixed(1) : null;

    return {
      total,
      confirmed,
      wrong,
      pending,
      needsReview,
      resolvedDirectional,
      confirmedPct,
      wrongPct,
      pendingPct,
    };
  }, [activeEntries, nowMs]);

  const openUpdateForm = (entry: TrackRecordEntry) => {
    if (isReadOnly) return;
    setEditingScanId(entry.scanId);
    setDraftOutcome(entry.outcomeLater === 'none' ? 'held' : entry.outcomeLater);
    setDraftNotes('');
  };

  const handleSaveOutcome = async (e: React.FormEvent, scanId: string) => {
    e.preventDefault();
    if (isReadOnly) return;
    const res = await trackRecordStore.tryAppendOutcome(
      scanId,
      draftOutcome,
      draftNotes,
    );
    if (res.error) {
      setRecordError(res.error);
      return;
    }
    setRecordError(null);
    setLocalEntries(res.entries);
    setEditingScanId(null);
    setDraftNotes('');
    const updatedEntry = res.entries.find((item) => item.scanId === scanId);
    if (updatedEntry) {
      void syncTrackRecordEntry(updatedEntry, true);
    }
  };

  const handleSignLocalChain = async () => {
    const signed = await trackRecordStore.signAllLocal();
    setLocalEntries(signed.entries);
    setComputedLocalHeadHash(signed.headHash);
    setVerifyResult(null);
    reloadLocalTrackRecord();
    if (cloudSynced) {
      await Promise.allSettled(
        signed.entries.slice(0, 25).map((entry) => syncTrackRecordEntry(entry, true)),
      );
    }
    setExportNotice(
      cloudSynced
        ? 'Local chain SHA-256 links updated and synced to cloud vault.'
        : 'Local chain SHA-256 links updated.',
    );
  };

  const handleVerifyIntegrity = async () => {
    setVerifyLoading(true);
    try {
      const result = await verifyTrackRecordChain(activeEntries);
      setVerifyResult(result);
    } finally {
      setVerifyLoading(false);
    }
  };

  const handleCopyHashTweet = async () => {
    const tweetText = [
      `Toxicology Archive Track Record Snapshot (Rules v${
        effectiveLayer === 'published' ? publishedSnapshot.rulesVersion : RULES_VERSION
      })`,
      `Entries: ${activeEntries.length}`,
      `SHA-256 Head: ${activeChainHeadHash}`,
      `${window.location.origin}/record?public=1`,
    ].join('\n');

    try {
      await navigator.clipboard.writeText(tweetText);
      setHashTweetCopied(true);
      setTimeout(() => setHashTweetCopied(false), 2500);
    } catch {
      // Clipboard blocked in strict iframe
    }
  };

  const handleOwnerPasscodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasscodeError(null);
    try {
      if (!passcodeExists) {
        await setupOwnerPasscode(passcodeInput);
        setPasscodeExists(true);
        setOwnerUnlocked(true);
        setLayerMode('local');
        setOwnerPanelOpen(false);
        setPasscodeInput('');
      } else {
        const ok = await verifyOwnerPasscode(passcodeInput);
        if (!ok) {
          setPasscodeError('Passcode did not match the stored local hash.');
          return;
        }
        setOwnerUnlocked(true);
        setLayerMode('local');
        setOwnerPanelOpen(false);
        setPasscodeInput('');
      }
    } catch (err) {
      setPasscodeError(err instanceof Error ? err.message : 'Passcode setup failed.');
    }
  };

  const handleLockOwner = () => {
    lockOwnerMode();
    setOwnerUnlocked(false);
    setLayerMode('published');
    setEditingScanId(null);
  };

  const handleResetPasscode = () => {
    resetOwnerPasscode();
    setPasscodeExists(false);
    setOwnerUnlocked(false);
    setLayerMode('published');
    setPasscodeInput('');
    setPasscodeError(null);
  };

  const handleExportPublishedSnapshot = async () => {
    const snapshot = await buildPublishedRecordExport(localEntries);
    triggerDownload(
      `${JSON.stringify(snapshot, null, 2)}\n`,
      'published-record.json',
      'application/json;charset=utf-8;',
    );
    setExportNotice(
      'Exported published-record.json. Replace src/data/published-record.json with this file and republish.',
    );
  };

  const toggleEvidence = (scanId: string) => {
    setExpandedEvidenceIds((prev) => {
      const next = new Set(prev);
      if (next.has(scanId)) next.delete(scanId);
      else next.add(scanId);
      return next;
    });
  };

  const handleShareRecord = async () => {
    const shareUrl = `${window.location.origin}/record?public=1`;
    onSetPublicView(true);
    try {
      await navigator.clipboard.writeText(shareUrl);
      setShareCopied(true);
      setTimeout(() => setShareCopied(false), 2500);
    } catch {
      // Clipboard unavailable in iframe; URL still switched to /record?public=1
    }
  };

  const triggerDownload = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const dateTag = new Date().toISOString().slice(0, 10);

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
      className="space-y-6"
    >
      {/* Header + Public / Owner / Export Controls */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-heading font-bold uppercase tracking-wider text-[#FF554A]">
            <CrownIcon className="w-4 h-4" glow />
            <span>Two-Layer Tamper-Evident Accountability Log</span>
          </div>
          <h1 className="font-heading font-bold text-[28px] sm:text-[34px] text-white leading-tight">
            Public Track Record
          </h1>
          <p className="text-sm sm:text-base text-[#B3B3B3] max-w-3xl">
            Visitors read the bundled <code className="font-mono-handle text-white">published-record.json</code> snapshot. In Owner mode you can work on your local browser log, verify the SHA-256 hash chain, and export a signed snapshot to republish.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!isPublicView && (
            ownerUnlocked ? (
              <button
                type="button"
                onClick={handleLockOwner}
                className="min-h-[44px] px-3.5 rounded-full bg-[#E10000]/15 border border-[#E10000] text-xs font-heading font-bold text-white inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A]"
              >
                <Unlock className="w-3.5 h-3.5 text-[#FF554A]" />
                <span>Owner Mode (Lock)</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setOwnerPanelOpen((prev) => !prev)}
                aria-expanded={ownerPanelOpen}
                className="min-h-[44px] px-3.5 rounded-full bg-[#161616] border border-[#2A2A2A] hover:border-[#E10000] text-xs font-heading font-bold text-white inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A]"
              >
                <KeyRound className="w-3.5 h-3.5 text-[#FF554A]" />
                <span>Owner Mode</span>
              </button>
            )
          )}

          <button
            type="button"
            onClick={handleRefreshRecord}
            aria-label="Refresh local track record entries"
            className="min-h-[44px] px-3.5 rounded-full bg-[#161616] border border-[#2A2A2A] hover:border-white text-xs font-heading font-bold text-white inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A]"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#FF554A] ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>{isRefreshing ? 'Reloading...' : 'Refresh'}</span>
          </button>

          {!isPublicView ? (
            <button
              type="button"
              onClick={handleShareRecord}
              className="min-h-[44px] px-4 rounded-full bg-[#E10000] hover:bg-[#FF2A1F] text-xs font-heading font-bold text-white inline-flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A]"
            >
              {shareCopied ? (
                <Check className="w-3.5 h-3.5" />
              ) : (
                <Share2 className="w-3.5 h-3.5" />
              )}
              <span>{shareCopied ? 'Link Copied' : 'Share record'}</span>
            </button>
          ) : (
            <span className="min-h-[44px] px-3.5 rounded-full bg-[#161616] border border-[#E10000]/60 text-xs font-mono-handle text-[#FF554A] inline-flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5" />
              <span>Read-only public view</span>
            </span>
          )}

          <button
            type="button"
            disabled={filteredEntries.length === 0}
            onClick={() =>
              triggerDownload(
                exportTrackRecordMarkdown(filteredEntries, {
                  sourceLabel:
                    effectiveLayer === 'published'
                      ? 'Published Snapshot (published-record.json)'
                      : 'Local Working Log (localStorage)',
                  chainHeadHash: activeChainHeadHash,
                  rulesVersion:
                    effectiveLayer === 'published'
                      ? publishedSnapshot.rulesVersion
                      : RULES_VERSION,
                }),
                `toxicology-track-record-${effectiveLayer}-${dateTag}.md`,
                'text/markdown;charset=utf-8;',
              )
            }
            className="min-h-[44px] px-3.5 rounded-full bg-[#161616] border border-[#2A2A2A] hover:border-white text-xs font-heading font-bold text-white inline-flex items-center gap-1.5 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A]"
          >
            <FileText className="w-3.5 h-3.5 text-[#FF554A]" />
            <span>Markdown</span>
          </button>

          <button
            type="button"
            disabled={filteredEntries.length === 0}
            onClick={() =>
              triggerDownload(
                exportTrackRecordCsv(filteredEntries),
                `toxicology-track-record-${effectiveLayer}-${dateTag}.csv`,
                'text/csv;charset=utf-8;',
              )
            }
            className="min-h-[44px] px-3.5 rounded-full bg-[#161616] border border-[#2A2A2A] hover:border-white text-xs font-heading font-bold text-white inline-flex items-center gap-1.5 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A]"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>

          <button
            type="button"
            disabled={filteredEntries.length === 0}
            onClick={() => {
              const res = exportTrackRecordAsJson(filteredEntries, {
                sourceLabel:
                  effectiveLayer === 'published'
                    ? 'Published Snapshot (published-record.json)'
                    : 'Local Working Log (localStorage)',
                chainHeadHash: activeChainHeadHash,
                rulesVersion:
                  effectiveLayer === 'published'
                    ? publishedSnapshot.rulesVersion
                    : RULES_VERSION,
              });
              setExportNotice(
                res.ok
                  ? `Exported ${res.filename}`
                  : res.error || 'JSON export failed.',
              );
            }}
            className="min-h-[44px] px-3.5 rounded-full bg-[#161616] border border-[#2A2A2A] hover:border-white text-xs font-heading font-bold text-white inline-flex items-center gap-1.5 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A]"
          >
            <FileJson className="w-3.5 h-3.5 text-[#FF554A]" />
            <span>JSON</span>
          </button>

          <button
            type="button"
            disabled={filteredEntries.length === 0}
            onClick={() => {
              const res = exportTrackRecordAsPdf(filteredEntries, {
                sourceLabel:
                  effectiveLayer === 'published'
                    ? 'Published Snapshot (published-record.json)'
                    : 'Local Working Log (localStorage)',
                chainHeadHash: activeChainHeadHash,
                rulesVersion:
                  effectiveLayer === 'published'
                    ? publishedSnapshot.rulesVersion
                    : RULES_VERSION,
              });
              setExportNotice(
                res.ok
                  ? `Exported ${res.filename}`
                  : res.error || 'PDF export failed.',
              );
            }}
            className="min-h-[44px] px-3.5 rounded-full bg-[#161616] border border-[#2A2A2A] hover:border-[#E10000] text-xs font-heading font-bold text-white inline-flex items-center gap-1.5 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A]"
          >
            <FileDown className="w-3.5 h-3.5 text-[#FF554A]" />
            <span>PDF</span>
          </button>
        </div>
      </div>

      {/* Owner Passcode Gate Form (UI convenience only — not server security) */}
      {!isPublicView && !ownerUnlocked && ownerPanelOpen && (
        <ClayCard className="p-4 sm:p-5 border-[#E10000]/60 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-[#FF554A]" />
              <h2 className="font-heading font-bold text-sm text-white">
                {passcodeExists ? 'Unlock Owner Mode' : 'Set Local Owner Passcode'}
              </h2>
            </div>
            <span className="font-mono-handle text-xs text-[#B3B3B3]">
              UI convenience only (salted SHA-256 hash in localStorage) — not server security
            </span>
          </div>

          <form onSubmit={handleOwnerPasscodeSubmit} className="flex flex-wrap items-center gap-2.5">
            <input
              type="password"
              value={passcodeInput}
              onChange={(e) => setPasscodeInput(e.target.value)}
              placeholder={
                passcodeExists
                  ? 'Enter local owner passcode...'
                  : 'Create passcode (min 4 chars)...'
              }
              aria-label="Owner mode passcode"
              className="w-full sm:flex-1 sm:min-w-[220px] min-w-0 min-h-[44px] rounded-full bg-[#050505] border border-[#2A2A2A] px-4 text-base sm:text-sm text-white placeholder:text-[#B3B3B3] focus:outline-none focus:ring-2 focus:ring-[#FF554A]"
            />
            <button
              type="submit"
              className="min-h-[44px] px-4 rounded-full bg-[#E10000] hover:bg-[#FF2A1F] text-xs font-heading font-bold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A]"
            >
              {passcodeExists ? 'Unlock' : 'Save & Unlock'}
            </button>
            {passcodeExists && (
              <button
                type="button"
                onClick={handleResetPasscode}
                className="min-h-[44px] px-3.5 rounded-full bg-[#161616] border border-[#2A2A2A] hover:border-white text-xs font-heading font-bold text-[#D4D4D4]"
              >
                Reset Passcode
              </button>
            )}
          </form>

          {passcodeError && (
            <p role="alert" className="text-xs text-[#FF554A] font-mono-handle">
              {passcodeError}
            </p>
          )}
        </ClayCard>
      )}

      {/* Owner Tools + Two-Layer Switcher (visible only when Owner Mode is unlocked & not ?public=1) */}
      {!isPublicView && ownerUnlocked && (
        <div className="space-y-4">
          <ClayCard className="p-4 sm:p-5 border-[#E10000]/60 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Unlock className="w-4 h-4 text-[#FF554A]" />
                  <h2 className="font-heading font-bold text-base text-white">
                    Owner Tools
                  </h2>
                  <span className="px-2.5 py-0.5 rounded-full border border-[#2A2A2A] bg-[#050505] text-xs font-mono-handle text-[#D4D4D4]">
                    {unpublishedDiff.totalPendingChanges > 0
                      ? `${unpublishedDiff.newScansCount} new scan(s), ${unpublishedDiff.updatedOutcomesCount} outcome edit(s) not yet published`
                      : 'Local log matches published snapshot'}
                  </span>
                </div>
                <p className="text-xs font-mono-handle text-[#D4D4D4]">
                  Replace <code className="text-white">src/data/published-record.json</code> with this file and republish.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <div
                  role="tablist"
                  aria-label="Track record storage layer"
                  className="inline-flex items-center p-1 rounded-full bg-[#050505] border border-[#2A2A2A]"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={effectiveLayer === 'local'}
                    onClick={() => setLayerMode('local')}
                    className={`min-h-[44px] px-3.5 rounded-full text-xs font-heading font-bold transition-colors ${
                      effectiveLayer === 'local'
                        ? 'bg-[#E10000] text-white'
                        : 'text-[#B3B3B3] hover:text-white'
                    }`}
                  >
                    Local Working Log ({localEntries.length})
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={effectiveLayer === 'published'}
                    onClick={() => setLayerMode('published')}
                    className={`min-h-[44px] px-3.5 rounded-full text-xs font-heading font-bold transition-colors ${
                      effectiveLayer === 'published'
                        ? 'bg-white text-[#050505]'
                        : 'text-[#B3B3B3] hover:text-white'
                    }`}
                  >
                    Published Snapshot ({publishedSnapshot.entries.length})
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleExportPublishedSnapshot}
                  className="min-h-[44px] px-4 rounded-full bg-[#E10000] hover:bg-[#FF2A1F] text-xs font-heading font-bold text-white inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A]"
                >
                  <FileJson className="w-3.5 h-3.5" />
                  <span>Export published-record.json</span>
                </button>

                {localEntries.some((e) => !e.hash) && (
                  <button
                    type="button"
                    onClick={handleSignLocalChain}
                    className="min-h-[44px] px-3.5 rounded-full bg-[#161616] border border-[#2A2A2A] hover:border-white text-xs font-heading font-bold text-white inline-flex items-center gap-1.5"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-[#FF554A]" />
                    <span>Sign Legacy Entries</span>
                  </button>
                )}
              </div>
            </div>

            {exportNotice && (
              <p
                role="status"
                className="rounded-xl bg-[#050505] border border-[#2A2A2A] px-3.5 py-2 text-xs font-mono-handle text-emerald-300"
              >
                {exportNotice}
              </p>
            )}
          </ClayCard>

          {/* Upgrade H: Owner-Only Publish Readiness Launch Checklist */}
          <LaunchChecklist />
        </div>
      )}

      {/* Layer Context Banner (always visible so limits are explicit) */}
      {effectiveLayer === 'published' ? (
        <div
          role="status"
          className="rounded-[16px] bg-[#161616] border border-[#2A2A2A] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-sm text-[#D4D4D4]"
        >
          <div className="flex items-center gap-2">
            <Eye className="w-4 h-4 text-[#FF554A] shrink-0" />
            <span>
              {publishedSnapshot.generatedAt
                ? `Published snapshot generated ${new Date(
                    publishedSnapshot.generatedAt,
                  ).toLocaleString()} (Rules v${publishedSnapshot.rulesVersion}). Updated each time the owner republishes.`
                : 'Published snapshot currently has 0 entries. Updated each time the owner exports src/data/published-record.json and republishes.'}
            </span>
          </div>
          {isPublicView && (
            <button
              type="button"
              onClick={() => onSetPublicView(false)}
              className="font-mono-handle text-xs text-[#FF554A] hover:text-white underline underline-offset-2 min-h-[44px] px-3"
            >
              Exit ?public=1 view
            </button>
          )}
        </div>
      ) : (
        <div
          role="status"
          className="rounded-[16px] bg-[#161616] border border-amber-400/50 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-sm text-amber-200"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" />
            <span>
              {cloudSynced
                ? 'Synced working log (account vault + local browser). Public visitors still read published-record.json until you export and republish.'
                : 'Local browser record (private to this browser). Public visitors cannot see these edits until you export '}
              {!cloudSynced && (
                <>
                  <code className="font-mono-handle text-white">published-record.json</code> and republish.
                </>
              )}
            </span>
          </div>
          {cloudSynced && (
            <span className="inline-flex items-center gap-1.5 text-xs font-mono-handle text-emerald-300 shrink-0">
              <Cloud className="w-3.5 h-3.5" />
              <span>Cloud Synced</span>
            </span>
          )}
        </div>
      )}

      {/* Upgrade B: Tamper-Evident SHA-256 Hash Chain Bar */}
      <ClayCard className="p-4 sm:p-5 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#FF554A] shrink-0" />
              <span className="font-heading font-bold text-sm text-white">
                Tamper-Evident Chain Head (SHA-256)
              </span>
              <code className="px-2.5 py-0.5 rounded-full bg-[#050505] border border-[#2A2A2A] font-mono-handle text-xs text-[#D4D4D4] break-all">
                {activeChainHeadHash}
              </code>
            </div>
            <p className="text-xs text-[#B3B3B3]">
              Post this hash on X when you publish so changes can be detected later.{' '}
              <span className="text-[#D4D4D4]">
                Detects edits after the fact. Does not prove entries were not edited before publishing.
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleVerifyIntegrity}
              disabled={verifyLoading}
              className="min-h-[44px] px-4 rounded-full bg-[#161616] border border-[#2A2A2A] hover:border-[#E10000] text-xs font-heading font-bold text-white inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A]"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-[#FF554A]" />
              <span>{verifyLoading ? 'Verifying...' : 'Verify integrity'}</span>
            </button>

            <button
              type="button"
              onClick={handleCopyHashTweet}
              className="min-h-[44px] px-3.5 rounded-full bg-[#161616] border border-[#2A2A2A] hover:border-white text-xs font-heading font-bold text-white inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A]"
            >
              {hashTweetCopied ? (
                <Check className="w-3.5 h-3.5 text-emerald-300" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-[#FF554A]" />
              )}
              <span>{hashTweetCopied ? 'Copied!' : 'Copy hash tweet'}</span>
            </button>
          </div>
        </div>

        {verifyResult && (
          <div
            role="status"
            className={`rounded-[14px] border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-mono-handle ${
              verifyResult.pass
                ? 'bg-emerald-500/10 border-emerald-400/50 text-emerald-300'
                : 'bg-[#E10000]/15 border-[#E10000] text-[#FF554A]'
            }`}
          >
            <div className="flex items-center gap-2">
              {verifyResult.pass ? (
                <ShieldCheck className="w-4 h-4 shrink-0" />
              ) : (
                <ShieldAlert className="w-4 h-4 shrink-0" />
              )}
              <span>
                {verifyResult.pass
                  ? `PASS — ${verifyResult.verifiedLinks}/${verifyResult.totalLinks} hash link(s) verified from genesis.`
                  : `FAIL (Link #${verifyResult.firstBrokenIndex ?? 0}) — ${verifyResult.brokenReason}`}
              </span>
            </div>
            {!verifyResult.pass && verifyResult.missingHashes && effectiveLayer === 'local' && (
              <button
                type="button"
                onClick={handleSignLocalChain}
                className="min-h-[44px] px-3 rounded-full bg-[#050505] border border-[#E10000] text-xs font-heading font-bold text-white"
              >
                Sign Local Entries
              </button>
            )}
          </div>
        )}
      </ClayCard>

      {/* Record Error Banner with Retry */}
      {recordError && (
        <div
          role="alert"
          className="rounded-[16px] bg-[#161616] border-[1.5px] border-[#E10000] px-4 py-3 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5 text-sm text-[#FF554A]">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{recordError}</span>
          </div>
          <button
            type="button"
            onClick={handleRefreshRecord}
            className="min-h-[44px] px-4 rounded-full bg-[#0E0E0E] border border-[#E10000] hover:bg-[#E10000] text-xs font-heading font-bold text-white inline-flex items-center gap-1.5 transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Top Stats */}
      <section aria-labelledby="record-stats-heading" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <h2 id="record-stats-heading" className="sr-only">
          Track Record Summary Stats
        </h2>

        <ClayCard className="p-4 space-y-1">
          <span className="text-xs font-heading font-bold uppercase tracking-wider text-[#B3B3B3]">
            Total Calls
          </span>
          <p className="font-heading font-bold text-2xl text-white tabular-nums">
            {stats.total}
          </p>
          <p className="font-mono-handle text-xs text-[#B3B3B3]">
            {effectiveLayer === 'published' ? 'Published snapshot' : 'Local working log'}
          </p>
        </ClayCard>

        <ClayCard className="p-4 space-y-1">
          <span className="text-xs font-heading font-bold uppercase tracking-wider text-[#B3B3B3]">
            Confirmed Later
          </span>
          <p className="font-heading font-bold text-2xl text-emerald-300 tabular-nums">
            {stats.confirmedPct !== null ? `${stats.confirmedPct}%` : '—'}
          </p>
          <p className="font-mono-handle text-xs text-[#B3B3B3]">
            {stats.confirmed}/{stats.resolvedDirectional} resolved calls
          </p>
        </ClayCard>

        <ClayCard className="p-4 space-y-1">
          <span className="text-xs font-heading font-bold uppercase tracking-wider text-[#B3B3B3]">
            Wrong Calls
          </span>
          <p className="font-heading font-bold text-2xl text-[#FF554A] tabular-nums">
            {stats.wrongPct !== null ? `${stats.wrongPct}%` : '—'}
          </p>
          <p className="font-mono-handle text-xs text-[#B3B3B3]">
            {stats.wrong}/{stats.resolvedDirectional} resolved calls
          </p>
        </ClayCard>

        <ClayCard className="p-4 space-y-1">
          <span className="text-xs font-heading font-bold uppercase tracking-wider text-[#B3B3B3]">
            Pending Outcomes
          </span>
          <p className="font-heading font-bold text-2xl text-white tabular-nums">
            {stats.pendingPct !== null ? `${stats.pendingPct}%` : '—'}
          </p>
          <p className="font-mono-handle text-xs text-[#B3B3B3]">
            {stats.pending} pending
            {stats.needsReview > 0 ? ` · ${stats.needsReview} need review (>30d)` : ''}
          </p>
        </ClayCard>
      </section>

      {/* Search & Filters */}
      <ClayCard className="p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="relative md:col-span-5">
            <Search
              className="w-4 h-4 text-[#A3A3A3] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search input, contract, chain, or notes..."
              aria-label="Search track record entries"
              className="w-full min-h-[44px] rounded-full bg-[#050505] border border-[#2A2A2A] pl-10 pr-4 text-base sm:text-sm text-white placeholder:text-[#B3B3B3] focus:outline-none focus:ring-2 focus:ring-[#FF554A]"
            />
          </div>

          <div className="md:col-span-2">
            <select
              aria-label="Filter by verdict"
              value={verdictFilter}
              onChange={(e) => setVerdictFilter(e.target.value as VerdictFilter)}
              className="w-full min-h-[44px] rounded-full bg-[#050505] border border-[#2A2A2A] px-3.5 text-base sm:text-xs font-heading font-bold text-white focus:outline-none focus:ring-2 focus:ring-[#FF554A]"
            >
              <option value="ALL">All Verdicts</option>
              <option value="TOXIC">TOXIC</option>
              <option value="SAFE_LOOKING">SAFE-LOOKING</option>
              <option value="UNVERIFIED">UNABLE TO VERIFY</option>
            </select>
          </div>

          <div className="md:col-span-3">
            <select
              aria-label="Filter by outcome"
              value={outcomeFilter}
              onChange={(e) => setOutcomeFilter(e.target.value as OutcomeFilter)}
              className="w-full min-h-[44px] rounded-full bg-[#050505] border border-[#2A2A2A] px-3.5 text-base sm:text-xs font-heading font-bold text-white focus:outline-none focus:ring-2 focus:ring-[#FF554A]"
            >
              <option value="ALL">All Outcomes</option>
              <option value="none">Pending (none)</option>
              <option value="NEEDS_REVIEW">Needs review (&gt;30d)</option>
              <option value="rugged">Rugged</option>
              <option value="dumped">Dumped</option>
              <option value="held">Held</option>
              <option value="unknown">Unknown</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              aria-label="Filter by date range"
              value={datePreset}
              onChange={(e) => setDatePreset(e.target.value as DateRangePreset)}
              className="w-full min-h-[44px] rounded-full bg-[#050505] border border-[#2A2A2A] px-3.5 text-base sm:text-xs font-heading font-bold text-white focus:outline-none focus:ring-2 focus:ring-[#FF554A]"
            >
              <option value="ALL">All Dates</option>
              <option value="7D">Last 7 days</option>
              <option value="30D">Last 30 days</option>
              <option value="90D">Last 90 days</option>
              <option value="CUSTOM">Custom range</option>
            </select>
          </div>
        </div>

        {datePreset === 'CUSTOM' && (
          <div className="flex flex-wrap items-center gap-3 pt-1 text-xs">
            <label className="flex items-center gap-2 text-[#B3B3B3]">
              <span>From:</span>
              <input
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="min-h-[44px] rounded-full bg-[#050505] border border-[#2A2A2A] px-3 text-white font-mono-handle"
              />
            </label>
            <label className="flex items-center gap-2 text-[#B3B3B3]">
              <span>To:</span>
              <input
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                className="min-h-[44px] rounded-full bg-[#050505] border border-[#2A2A2A] px-3 text-white font-mono-handle"
              />
            </label>
          </div>
        )}
      </ClayCard>

      {/* Entries List (newest first) */}
      {isRefreshing ? (
        <div className="space-y-3" aria-label="Loading track record entries">
          <div className="clay-card p-5 h-28 animate-pulse" />
          <div className="clay-card p-5 h-28 animate-pulse" />
        </div>
      ) : recordError && effectiveLayer === 'local' && activeEntries.length === 0 ? (
        <MascotMoment
          mode="error"
          title="TRACK RECORD LOAD ERROR"
          subtitle={recordError}
          actionLabel="Retry"
          onAction={handleRefreshRecord}
        />
      ) : activeEntries.length === 0 ? (
        <MascotMoment
          mode="empty"
          title={
            effectiveLayer === 'published'
              ? 'PUBLISHED SNAPSHOT EMPTY'
              : 'NO LOCAL CALLS LOGGED YET'
          }
          subtitle={
            effectiveLayer === 'published'
              ? 'No published track record snapshot has been bundled yet. Unlock Owner mode after running Lab scans to export published-record.json and republish.'
              : 'Run any contract or ticker through the Diagnostic Lab. Each completed scan is automatically signed into your local hash chain here.'
          }
        />
      ) : filteredEntries.length === 0 ? (
        <MascotMoment
          mode="empty"
          title="NO MATCHING ENTRIES"
          subtitle="No track record entries matched your active filters."
          actionLabel="Reset Filters"
          onAction={() => {
            setSearch('');
            setVerdictFilter('ALL');
            setOutcomeFilter('ALL');
            setDatePreset('ALL');
          }}
        />
      ) : (
        <div className="space-y-3">
          {filteredEntries.map((entry) => {
            const needsReview = isNeedsReview(entry, nowMs);
            const isEditing = !isReadOnly && editingScanId === entry.scanId;
            const evidenceStages =
              entry.stagesSummary || scanLookup.get(entry.scanId)?.stages || [];
            const expandedEvidence = expandedEvidenceIds.has(entry.scanId);
            const history = entry.outcomeHistory || [];

            return (
              <ClayCard key={entry.scanId} className="p-4 sm:p-5 space-y-3">
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <VerdictBadge
                        verdict={entry.verdictAtScan}
                        score={entry.scoreAtScan}
                        rulesVersion={entry.rulesVersion}
                        compact
                      />

                      <span
                        className={`px-2.5 py-0.5 rounded-full border text-xs font-mono-handle uppercase ${
                          OUTCOME_BADGE_STYLE[entry.outcomeLater]
                        }`}
                      >
                        Outcome: {entry.outcomeLater === 'none' ? 'pending' : entry.outcomeLater}
                      </span>

                      {needsReview && (
                        <span className="px-2.5 py-0.5 rounded-full border border-amber-400/60 bg-amber-500/15 text-amber-300 text-xs font-mono-handle font-bold inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          <span>needs review</span>
                        </span>
                      )}

                      {entry.chain && (
                        <span className="font-mono-handle text-xs text-[#B3B3B3] uppercase">
                          {entry.chain}
                        </span>
                      )}

                      {entry.hash && (
                        <span
                          title={`Entry SHA-256: ${entry.hash}`}
                          className="font-mono-handle text-xs text-[#B3B3B3]"
                        >
                          #{entry.chainIndex ?? 0} · {entry.hash.slice(0, 10)}…
                        </span>
                      )}
                    </div>

                    <p className="font-mono-handle text-sm text-white break-all">
                      {entry.input}
                    </p>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono-handle text-[#B3B3B3]">
                      <span>Scanned: {new Date(entry.scannedAt).toLocaleString()}</span>
                      {entry.outcomeLater !== 'none' && (
                        <span>
                          Outcome updated: {new Date(entry.outcomeUpdatedAt).toLocaleString()}
                        </span>
                      )}
                    </div>

                    {entry.outcomeNotes && (
                      <p className="text-sm text-[#D4D4D4] leading-relaxed pt-0.5">
                        {entry.outcomeNotes}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {evidenceStages.length > 0 && (
                      <button
                        type="button"
                        onClick={() => toggleEvidence(entry.scanId)}
                        aria-expanded={expandedEvidence}
                        className="min-h-[44px] px-3 rounded-full bg-[#161616] border border-[#2A2A2A] hover:border-white text-xs font-heading font-bold text-white inline-flex items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A]"
                      >
                        <span>Evidence</span>
                        {expandedEvidence ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </button>
                    )}

                    {!isReadOnly && (
                      <button
                        type="button"
                        onClick={() =>
                          isEditing ? setEditingScanId(null) : openUpdateForm(entry)
                        }
                        className="min-h-[44px] px-3.5 rounded-full bg-[#161616] border border-[#2A2A2A] hover:border-[#E10000] text-xs font-heading font-bold text-white inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A]"
                      >
                        <History className="w-3.5 h-3.5 text-[#FF554A]" />
                        <span>{isEditing ? 'Cancel' : 'Update outcome'}</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Append-Only Outcome Form (only in unlocked Owner Local Working Log) */}
                {isEditing && !isReadOnly && (
                  <form
                    onSubmit={(e) => handleSaveOutcome(e, entry.scanId)}
                    className="rounded-[14px] bg-[#050505] border border-[#E10000]/50 p-3.5 space-y-3"
                  >
                    <p className="text-xs font-mono-handle text-[#B3B3B3]">
                      Appends a new SHA-256 linked revision. Prior outcome entries remain permanently visible in history.
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label
                          htmlFor={`outcome-sel-${entry.scanId}`}
                          className="block text-xs text-[#B3B3B3] mb-1"
                        >
                          Observed Outcome
                        </label>
                        <select
                          id={`outcome-sel-${entry.scanId}`}
                          value={draftOutcome}
                          onChange={(e) =>
                            setDraftOutcome(
                              e.target.value as Exclude<TrackOutcome, 'none'>,
                            )
                          }
                          className="w-full min-h-[44px] rounded-full bg-[#0E0E0E] border border-[#2A2A2A] px-3.5 text-base sm:text-xs font-heading font-bold text-white focus:outline-none focus:ring-2 focus:ring-[#FF554A]"
                        >
                          <option value="rugged">rugged</option>
                          <option value="dumped">dumped</option>
                          <option value="held">held</option>
                          <option value="unknown">unknown</option>
                        </select>
                      </div>
                      <div className="sm:col-span-2">
                        <label
                          htmlFor={`outcome-notes-${entry.scanId}`}
                          className="block text-xs text-[#B3B3B3] mb-1"
                        >
                          Outcome Notes (evidence / tx link / liquidity delta)
                        </label>
                        <input
                          id={`outcome-notes-${entry.scanId}`}
                          type="text"
                          maxLength={500}
                          value={draftNotes}
                          onChange={(e) => setDraftNotes(e.target.value)}
                          placeholder="What happened after the scan?"
                          className="w-full min-h-[44px] rounded-full bg-[#0E0E0E] border border-[#2A2A2A] px-3.5 text-base sm:text-sm text-white placeholder:text-[#B3B3B3] focus:outline-none focus:ring-2 focus:ring-[#FF554A]"
                        />
                      </div>
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="submit"
                        className="min-h-[44px] px-4 rounded-full bg-[#E10000] hover:bg-[#FF2A1F] text-xs font-heading font-bold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF554A]"
                      >
                        Append Revision
                      </button>
                    </div>
                  </form>
                )}

                {/* Append-Only Outcome Revision History */}
                {history.length > 0 && (
                  <div className="rounded-[12px] bg-[#050505] border border-[#2A2A2A] p-3 space-y-1.5">
                    <span className="block font-heading font-bold text-xs uppercase tracking-wider text-[#B3B3B3]">
                      Outcome History ({history.length} append-only revision{history.length === 1 ? '' : 's'})
                    </span>
                    <ul className="space-y-1.5">
                      {history.map((rev, idx) => (
                        <li
                          key={rev.id}
                          className="text-xs font-mono-handle text-[#D4D4D4] flex flex-wrap items-baseline gap-x-2 gap-y-0.5"
                        >
                          <span className="text-[#B3B3B3]">#{idx + 1}</span>
                          <span className="text-[#B3B3B3]">
                            {new Date(rev.updatedAt).toLocaleString()}
                          </span>
                          <span className="px-2 py-0.5 rounded-full border border-[#2A2A2A] bg-[#0E0E0E] text-white uppercase">
                            {rev.outcome}
                          </span>
                          {rev.hash && (
                            <span className="text-[#B3B3B3]">{rev.hash.slice(0, 8)}…</span>
                          )}
                          {rev.notes && <span className="text-[#D4D4D4]">— {rev.notes}</span>}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Scan Evidence Drawer */}
                {expandedEvidence && evidenceStages.length > 0 && (
                  <div className="rounded-[14px] bg-[#050505] border border-[#2A2A2A] p-3 grid grid-cols-1 md:grid-cols-2 gap-2">
                    {evidenceStages.map((st) => (
                      <div
                        key={st.name}
                        className="p-2.5 rounded-xl bg-[#0E0E0E] border border-[#2A2A2A] space-y-1 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-heading font-bold text-white">{st.name}</span>
                          <span className="font-mono-handle text-xs uppercase text-[#B3B3B3]">
                            {st.status}
                          </span>
                        </div>
                        <p className="font-mono-handle text-sm text-[#D4D4D4] leading-snug">
                          {st.evidence}
                        </p>
                        <p className="font-mono-handle text-xs text-[#B3B3B3] truncate">
                          Source: {st.source}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </ClayCard>
            );
          })}
        </div>
      )}

      <VerdictFooter />
    </motion.div>
  );
};
