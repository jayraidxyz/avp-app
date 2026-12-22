import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  createCloudPromptHistoryEntry,
  deleteCloudPromptHistoryEntry,
  deleteCloudPromptPreset,
  deleteCloudScan,
  deleteCloudWatchlistItem,
  fetchCloudPromptHistory,
  fetchCloudPromptPresets,
  fetchCloudScans,
  fetchCloudTrackRecord,
  fetchCloudWatchlist,
  upsertCloudPromptPreset,
  upsertCloudScan,
  upsertCloudTrackRecordEntry,
  upsertCloudWatchlistItem,
} from '../lib/cloudVault';
import { STORAGE_KEYS, scanResultStore, storage, trackRecordStore } from '../lib/storage';
import type { PromptHistoryEntry, PromptPreset } from '../types';
import type { WatchlistItem } from '../types/lab';
import type { ScanResult, TrackRecordEntry } from '../types/screening';

interface CloudVaultContextValue {
  cloudSynced: boolean;
  cloudSyncing: boolean;
  cloudError: string | null;
  lastSyncedAt: number | null;
  scans: ScanResult[];
  watchlist: WatchlistItem[];
  trackRecord: TrackRecordEntry[];
  promptPresets: PromptPreset[];
  promptHistory: PromptHistoryEntry[];
  refreshCloudVault: () => void;
  saveScan: (scan: ScanResult) => Promise<void>;
  removeScan: (scanId: string) => Promise<void>;
  saveWatchlistItem: (item: WatchlistItem) => Promise<void>;
  removeWatchlistItem: (key: string) => Promise<void>;
  syncTrackRecordEntry: (entry: TrackRecordEntry, isUpdate?: boolean) => Promise<void>;
  reloadLocalTrackRecord: () => void;
  savePromptPreset: (preset: Omit<PromptPreset, 'id' | 'createdAt' | 'updatedAt'>) => Promise<PromptPreset>;
  removePromptPreset: (id: string) => Promise<void>;
  recordPromptRun: (entry: Omit<PromptHistoryEntry, 'id' | 'createdAt'>) => Promise<PromptHistoryEntry>;
  removePromptRun: (id: string) => Promise<void>;
  clearPromptHistory: () => Promise<void>;
}

const CloudVaultContext = createContext<CloudVaultContextValue | null>(null);

function mergeById<T>(primary: T[], secondary: T[], getId: (item: T) => string, limit = 100): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const item of [...primary, ...secondary]) {
    const id = getId(item);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(item);
    if (out.length >= limit) break;
  }
  return out;
}

interface CloudVaultProviderProps {
  user: User | null;
  profileReady: boolean;
  children: React.ReactNode;
}

export const CloudVaultProvider: React.FC<CloudVaultProviderProps> = ({
  user,
  profileReady,
  children,
}) => {
  const uid = user?.uid ?? null;
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [syncNonce, setSyncNonce] = useState(0);

  const [scans, setScans] = useState<ScanResult[]>(() => scanResultStore.list());
  const [watchlist, setWatchlist] = useState<WatchlistItem[]>(() =>
    storage.list<WatchlistItem>(STORAGE_KEYS.WATCHLIST),
  );
  const [trackRecord, setTrackRecord] = useState<TrackRecordEntry[]>(() =>
    trackRecordStore.list(),
  );
  const [promptPresets, setPromptPresets] = useState<PromptPreset[]>(() =>
    storage.list<PromptPreset>(STORAGE_KEYS.PROMPT_PRESETS),
  );
  const [promptHistory, setPromptHistory] = useState<PromptHistoryEntry[]>(() =>
    storage.list<PromptHistoryEntry>(STORAGE_KEYS.PROMPT_HISTORY),
  );

  const cloudSynced = Boolean(uid && profileReady);

  const refreshCloudVault = useCallback(() => {
    setCloudError(null);
    setSyncNonce((n) => n + 1);
  }, []);

  const reloadLocalTrackRecord = useCallback(() => {
    setTrackRecord(trackRecordStore.list());
  }, []);

  // Bounded one-time fetch + merge when authenticated profile becomes ready
  useEffect(() => {
    if (!uid || !profileReady) {
      setCloudSyncing(false);
      return;
    }

    let cancelled = false;
    setCloudSyncing(true);
    setCloudError(null);

    Promise.all([
      fetchCloudScans(uid),
      fetchCloudWatchlist(uid),
      fetchCloudTrackRecord(uid),
      fetchCloudPromptPresets(uid),
      fetchCloudPromptHistory(uid),
    ])
      .then(([cloudScans, cloudWatchlist, cloudRecord, cloudPresets, cloudHist]) => {
        if (cancelled) return;

        const mergedScans = mergeById(cloudScans, scanResultStore.list(), (s) => s.id, 100);
        setScans(mergedScans);
        storage.set(STORAGE_KEYS.SCAN_RESULTS, mergedScans);

        const mergedWatchlist = mergeById(
          cloudWatchlist,
          storage.list<WatchlistItem>(STORAGE_KEYS.WATCHLIST),
          (w) => w.key,
          30,
        );
        setWatchlist(mergedWatchlist);
        storage.set(STORAGE_KEYS.WATCHLIST, mergedWatchlist);

        const mergedRecord = mergeById(
          cloudRecord,
          trackRecordStore.list(),
          (e) => e.scanId,
          250,
        );
        setTrackRecord(mergedRecord);
        trackRecordStore.saveAll(mergedRecord);

        const mergedPresets = mergeById(
          cloudPresets,
          storage.list<PromptPreset>(STORAGE_KEYS.PROMPT_PRESETS),
          (p) => p.id,
          40,
        );
        setPromptPresets(mergedPresets);
        storage.set(STORAGE_KEYS.PROMPT_PRESETS, mergedPresets);

        const mergedHistory = mergeById(
          cloudHist,
          storage.list<PromptHistoryEntry>(STORAGE_KEYS.PROMPT_HISTORY),
          (h) => h.id,
          30,
        );
        setPromptHistory(mergedHistory);
        storage.set(STORAGE_KEYS.PROMPT_HISTORY, mergedHistory);

        setLastSyncedAt(Date.now());
      })
      .catch(() => {
        if (!cancelled) {
          setCloudError('Cloud sync unavailable — showing local browser vault.');
        }
      })
      .finally(() => {
        if (!cancelled) setCloudSyncing(false);
      });

    return () => {
      cancelled = true;
    };
  }, [uid, profileReady, syncNonce]);

  const saveScan = useCallback(
    async (scan: ScanResult) => {
      const next = scanResultStore.append(scan);
      setScans(next);
      if (uid && profileReady) {
        try {
          await upsertCloudScan(uid, scan);
          setLastSyncedAt(Date.now());
          setCloudError(null);
        } catch {
          setCloudError('Scan saved locally; cloud sync will retry next sign-in.');
        }
      }
    },
    [uid, profileReady],
  );

  const removeScan = useCallback(
    async (scanId: string) => {
      const next = scanResultStore.remove(scanId);
      setScans(next);
      if (uid && profileReady) {
        try {
          await deleteCloudScan(uid, scanId);
        } catch {
          setCloudError('Removed locally; unable to delete cloud copy.');
        }
      }
    },
    [uid, profileReady],
  );

  const saveWatchlistItem = useCallback(
    async (item: WatchlistItem) => {
      const existing = storage.list<WatchlistItem>(STORAGE_KEYS.WATCHLIST);
      const isUpdate = existing.some((w) => w.key === item.key);
      const next = [item, ...existing.filter((w) => w.key !== item.key)].slice(0, 30);
      setWatchlist(next);
      storage.set(STORAGE_KEYS.WATCHLIST, next);
      if (uid && profileReady) {
        try {
          await upsertCloudWatchlistItem(uid, item, isUpdate);
          setLastSyncedAt(Date.now());
          setCloudError(null);
        } catch {
          setCloudError('Watchlist saved locally; cloud sync failed.');
        }
      }
    },
    [uid, profileReady],
  );

  const removeWatchlistItem = useCallback(
    async (key: string) => {
      const next = storage.list<WatchlistItem>(STORAGE_KEYS.WATCHLIST).filter((w) => w.key !== key);
      setWatchlist(next);
      storage.set(STORAGE_KEYS.WATCHLIST, next);
      if (uid && profileReady) {
        try {
          await deleteCloudWatchlistItem(uid, key);
        } catch {
          setCloudError('Removed locally; unable to delete watchlist item in cloud.');
        }
      }
    },
    [uid, profileReady],
  );

  const syncTrackRecordEntry = useCallback(
    async (entry: TrackRecordEntry, isUpdate = false) => {
      setTrackRecord(trackRecordStore.list());
      if (uid && profileReady) {
        try {
          await upsertCloudTrackRecordEntry(uid, entry, isUpdate);
          setLastSyncedAt(Date.now());
          setCloudError(null);
        } catch {
          setCloudError('Track record updated locally; cloud sync failed.');
        }
      }
    },
    [uid, profileReady],
  );

  const savePromptPreset = useCallback(
    async (payload: Omit<PromptPreset, 'id' | 'createdAt' | 'updatedAt'>) => {
      const now = new Date().toISOString();
      const preset: PromptPreset = {
        id: `preset_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title: payload.title.trim().slice(0, 80) || 'Untitled Preset',
        category: payload.category.trim().slice(0, 40) || 'Custom',
        prompt: payload.prompt.trim().slice(0, 4000),
        model: payload.model,
        createdAt: now,
        updatedAt: now,
      };
      const next = [preset, ...storage.list<PromptPreset>(STORAGE_KEYS.PROMPT_PRESETS)].slice(0, 40);
      setPromptPresets(next);
      storage.set(STORAGE_KEYS.PROMPT_PRESETS, next);
      if (uid && profileReady) {
        try {
          await upsertCloudPromptPreset(uid, preset);
          setLastSyncedAt(Date.now());
          setCloudError(null);
        } catch {
          setCloudError('Preset saved locally; cloud sync failed.');
        }
      }
      return preset;
    },
    [uid, profileReady],
  );

  const removePromptPreset = useCallback(
    async (id: string) => {
      const next = storage.list<PromptPreset>(STORAGE_KEYS.PROMPT_PRESETS).filter((p) => p.id !== id);
      setPromptPresets(next);
      storage.set(STORAGE_KEYS.PROMPT_PRESETS, next);
      if (uid && profileReady) {
        try {
          await deleteCloudPromptPreset(uid, id);
        } catch {
          setCloudError('Preset removed locally; unable to delete cloud copy.');
        }
      }
    },
    [uid, profileReady],
  );

  const recordPromptRun = useCallback(
    async (payload: Omit<PromptHistoryEntry, 'id' | 'createdAt'>) => {
      const entry: PromptHistoryEntry = {
        id: `run_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        prompt: payload.prompt.trim().slice(0, 4000),
        response: payload.response.slice(0, 12000),
        model: payload.model,
        createdAt: new Date().toISOString(),
      };
      const next = [
        entry,
        ...storage.list<PromptHistoryEntry>(STORAGE_KEYS.PROMPT_HISTORY),
      ].slice(0, 30);
      setPromptHistory(next);
      storage.set(STORAGE_KEYS.PROMPT_HISTORY, next);
      if (uid && profileReady) {
        try {
          await createCloudPromptHistoryEntry(uid, entry);
          setLastSyncedAt(Date.now());
        } catch {
          setCloudError('History saved locally; cloud sync failed.');
        }
      }
      return entry;
    },
    [uid, profileReady],
  );

  const removePromptRun = useCallback(
    async (id: string) => {
      const next = storage
        .list<PromptHistoryEntry>(STORAGE_KEYS.PROMPT_HISTORY)
        .filter((h) => h.id !== id);
      setPromptHistory(next);
      storage.set(STORAGE_KEYS.PROMPT_HISTORY, next);
      if (uid && profileReady) {
        try {
          await deleteCloudPromptHistoryEntry(uid, id);
        } catch {
          // Non-blocking
        }
      }
    },
    [uid, profileReady],
  );

  const clearPromptHistory = useCallback(async () => {
    const existing = storage.list<PromptHistoryEntry>(STORAGE_KEYS.PROMPT_HISTORY);
    setPromptHistory([]);
    storage.clear(STORAGE_KEYS.PROMPT_HISTORY);
    if (uid && profileReady) {
      await Promise.allSettled(existing.map((h) => deleteCloudPromptHistoryEntry(uid, h.id)));
    }
  }, [uid, profileReady]);

  return (
    <CloudVaultContext.Provider
      value={{
        cloudSynced,
        cloudSyncing,
        cloudError,
        lastSyncedAt,
        scans,
        watchlist,
        trackRecord,
        promptPresets,
        promptHistory,
        refreshCloudVault,
        saveScan,
        removeScan,
        saveWatchlistItem,
        removeWatchlistItem,
        syncTrackRecordEntry,
        reloadLocalTrackRecord,
        savePromptPreset,
        removePromptPreset,
        recordPromptRun,
        removePromptRun,
        clearPromptHistory,
      }}
    >
      {children}
    </CloudVaultContext.Provider>
  );
};

export function useCloudVault(): CloudVaultContextValue {
  const ctx = useContext(CloudVaultContext);
  if (!ctx) {
    throw new Error('useCloudVault must be used within CloudVaultProvider');
  }
  return ctx;
}
