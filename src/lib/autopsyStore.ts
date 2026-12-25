import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import type { AutopsyReport, AutopsyRevision } from '../types/autopsy';

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
}

/**
 * Persist an immutable Avp100x Lab report snapshot to Firestore when a verified user is signed in.
 * Published documents are append-only (rules forbid update and delete).
 */
export async function publishReportToFirestore(report: AutopsyReport): Promise<boolean> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return false;

  const reportId = sanitizeId(report.id);
  const path = `labReports/${reportId}`;
  try {
    const ref = doc(db, 'labReports', reportId);
    const existing = await getDoc(ref);
    if (existing.exists()) {
      return true;
    }

    const compactPayload = JSON.stringify({
      tokenSnapshot: report.tokenSnapshot,
      cacheExpiresAt: report.cacheExpiresAt,
    }).slice(0, 118_000);

    await setDoc(ref, {
      reportId,
      authorId: user.uid,
      lane: report.lane,
      targetInput: report.targetInput.slice(0, 300),
      normalizedTarget: report.normalizedTarget.slice(0, 300),
      subjectName: report.subjectName.slice(0, 120),
      subjectSymbol: report.subjectSymbol.slice(0, 32),
      riskLevel: report.riskLevel,
      riskReason: report.riskReason.slice(0, 600),
      headline: report.headline.slice(0, 160),
      plainSummary: report.plainSummary.slice(0, 1200),
      verdictProvider: report.verdictProvider,
      findings: report.findings.slice(0, 40),
      verified: report.verified.slice(0, 40),
      claimed: report.claimed.slice(0, 40),
      unknown: report.unknown.slice(0, 40),
      sources: report.sources.slice(0, 20),
      parentReportId: report.parentReportId ? sanitizeId(report.parentReportId) : null,
      reportCreatedAt: report.createdAt.slice(0, 64),
      disclaimer: report.disclaimer.slice(0, 80),
      payloadJson: compactPayload,
      createdAt: serverTimestamp(),
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function appendRevisionToFirestore(
  reportId: string,
  revision: AutopsyRevision,
): Promise<boolean> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return false;

  const cleanReportId = sanitizeId(reportId);
  const cleanRevId = sanitizeId(revision.id);
  const path = `labReports/${cleanReportId}/revisions/${cleanRevId}`;
  try {
    const ref = doc(db, 'labReports', cleanReportId, 'revisions', cleanRevId);
    await setDoc(ref, {
      revisionId: cleanRevId,
      reportId: cleanReportId,
      authorId: user.uid,
      type: revision.type,
      note: revision.note.slice(0, 600),
      authorLabel: revision.authorLabel.slice(0, 60),
      rescanReportId: revision.rescanReportId ? sanitizeId(revision.rescanReportId) : null,
      revisionCreatedAt: revision.createdAt.slice(0, 64),
      createdAt: serverTimestamp(),
    });
    return true;
  } catch (err) {
    console.warn('[autopsyStore] Could not append revision to Firestore:', err);
    return false;
  }
}

function hydrateReportDoc(data: Record<string, unknown>, revisions: AutopsyRevision[]): AutopsyReport {
  let tokenSnapshot = null;
  let cacheExpiresAt = String(data.reportCreatedAt || new Date().toISOString());
  if (typeof data.payloadJson === 'string' && data.payloadJson.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(data.payloadJson) as {
        tokenSnapshot?: AutopsyReport['tokenSnapshot'];
        cacheExpiresAt?: string;
      };
      tokenSnapshot = parsed.tokenSnapshot ?? null;
      if (parsed.cacheExpiresAt) cacheExpiresAt = parsed.cacheExpiresAt;
    } catch {
      // Ignore malformed optional payloadJson
    }
  }

  return {
    id: String(data.reportId || ''),
    lane: data.lane === 'repo' ? 'repo' : 'token',
    targetInput: String(data.targetInput || ''),
    normalizedTarget: String(data.normalizedTarget || ''),
    subjectName: String(data.subjectName || 'Unknown'),
    subjectSymbol: String(data.subjectSymbol || '—'),
    riskLevel: (data.riskLevel as AutopsyReport['riskLevel']) || 'Incomplete',
    riskReason: String(data.riskReason || ''),
    headline: String(data.headline || ''),
    plainSummary: String(data.plainSummary || ''),
    verdictProvider: data.verdictProvider === 'gemini' ? 'gemini' : 'deterministic',
    findings: Array.isArray(data.findings) ? (data.findings as AutopsyReport['findings']) : [],
    verified: Array.isArray(data.verified) ? (data.verified as AutopsyReport['verified']) : [],
    claimed: Array.isArray(data.claimed) ? (data.claimed as AutopsyReport['claimed']) : [],
    unknown: Array.isArray(data.unknown) ? (data.unknown as AutopsyReport['unknown']) : [],
    sources: Array.isArray(data.sources) ? (data.sources as AutopsyReport['sources']) : [],
    tokenSnapshot,
    parentReportId: typeof data.parentReportId === 'string' ? data.parentReportId : null,
    createdAt: String(data.reportCreatedAt || new Date().toISOString()),
    cacheExpiresAt,
    disclaimer: 'Research, not financial advice.',
    persistedInFirestore: true,
    revisions,
  };
}

export async function fetchReportWithFallback(reportId: string): Promise<AutopsyReport | null> {
  // Prefer live server report (instant for fresh reports & includes cache/revisions)
  try {
    const resp = await fetch(`/api/autopsy/reports/${encodeURIComponent(reportId)}`);
    if (resp.ok) {
      const json = (await resp.json()) as { report?: AutopsyReport };
      if (json.report) {
        // Also merge any Firestore revisions if available
        try {
          const revSnap = await getDocs(
            query(
              collection(db, 'labReports', sanitizeId(reportId), 'revisions'),
              orderBy('createdAt', 'desc'),
              limit(30),
            ),
          );
          if (!revSnap.empty) {
            const seen = new Set((json.report.revisions || []).map((r) => r.id));
            const merged = [...(json.report.revisions || [])];
            revSnap.forEach((docSnap) => {
              const d = docSnap.data();
              const revId = String(d.revisionId || docSnap.id);
              if (!seen.has(revId)) {
                merged.push({
                  id: revId,
                  reportId: String(d.reportId || reportId),
                  type: d.type === 'rescan' ? 'rescan' : 'correction',
                  note: String(d.note || ''),
                  authorLabel: String(d.authorLabel || 'Researcher'),
                  rescanReportId: typeof d.rescanReportId === 'string' ? d.rescanReportId : null,
                  createdAt: String(d.revisionCreatedAt || ''),
                });
              }
            });
            json.report.revisions = merged.sort(
              (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
            );
          }
        } catch {
          // Ignore revision read issues if report isn't persisted in Firestore yet
        }
        return json.report;
      }
    }
  } catch {
    // Fall through to Firestore
  }

  // Fallback to Firestore for shared reports after server restart / cache expiry
  try {
    const cleanId = sanitizeId(reportId);
    const snap = await getDoc(doc(db, 'labReports', cleanId));
    if (!snap.exists()) return null;

    const revisions: AutopsyRevision[] = [];
    try {
      const revSnap = await getDocs(
        query(
          collection(db, 'labReports', cleanId, 'revisions'),
          orderBy('createdAt', 'desc'),
          limit(30),
        ),
      );
      revSnap.forEach((docSnap) => {
        const d = docSnap.data();
        revisions.push({
          id: String(d.revisionId || docSnap.id),
          reportId: String(d.reportId || cleanId),
          type: d.type === 'rescan' ? 'rescan' : 'correction',
          note: String(d.note || ''),
          authorLabel: String(d.authorLabel || 'Researcher'),
          rescanReportId: typeof d.rescanReportId === 'string' ? d.rescanReportId : null,
          createdAt: String(d.revisionCreatedAt || ''),
        });
      });
    } catch {
      // Ignore if revisions empty/unreadable
    }

    return hydrateReportDoc(snap.data() as Record<string, unknown>, revisions);
  } catch {
    return null;
  }
}

export async function fetchLatestReportsMerged(maxCount = 12): Promise<AutopsyReport[]> {
  const byId = new Map<string, AutopsyReport>();

  try {
    const resp = await fetch(`/api/autopsy/reports?limit=${maxCount}`);
    if (resp.ok) {
      const json = (await resp.json()) as { reports?: AutopsyReport[] };
      for (const r of json.reports || []) {
        byId.set(r.id, r);
      }
    }
  } catch {
    // Continue to Firestore
  }

  try {
    const snap = await getDocs(
      query(collection(db, 'labReports'), orderBy('createdAt', 'desc'), limit(maxCount)),
    );
    snap.forEach((docSnap) => {
      const data = docSnap.data() as Record<string, unknown>;
      const id = String(data.reportId || docSnap.id);
      if (!byId.has(id)) {
        byId.set(id, hydrateReportDoc(data, []));
      } else {
        const existing = byId.get(id)!;
        existing.persistedInFirestore = true;
      }
    });
  } catch {
    // Keep server list if Firestore list isn't populated or offline
  }

  return Array.from(byId.values())
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .slice(0, maxCount);
}
