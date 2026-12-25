import express, { Router } from 'express';
import type { AutopsyReport } from '../../src/types/autopsy';
import { IpRateLimiter } from '../rateLimit';
import { verifyAdminRequest } from './adminAuth';
import { detectAutopsyInput } from './inputDetect';
import {
  appendRevision,
  completeRun,
  createRun,
  failRun,
  generateReportId,
  getCachedReportForTarget,
  getReportById,
  getRun,
  listReports,
  REPORT_CACHE_TTL_MS,
  saveReport,
  subscribeRun,
  updateRunStage,
} from './reportStore';
import { runTokenHunter } from './tokenHunter';
import { runTokenSkeptic } from './tokenSkeptic';
import { runTokenVerdict } from './verdictGemini';
import { createXPostRouter } from './xPostRoutes';
import { createCoinRouter } from './coinRoutes';

const runRateLimiter = new IpRateLimiter({
  name: 'Avp100x Lab Investigation',
  windowMs: 10 * 60_000,
  maxRequests: 25,
});

const correctionRateLimiter = new IpRateLimiter({
  name: 'Avp100x Lab Corrections',
  windowMs: 10 * 60_000,
  maxRequests: 15,
});

function escapeXml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildSocialPreviewSvg(report: AutopsyReport): string {
  const isToken = report.lane === 'token';
  const laneAccent = isToken ? '#E62B2B' : '#E06C47';
  const laneLabel = isToken ? 'TOXICOLOGY · SOLANA TOKEN AUTOPSY' : 'AGENT LAB · GITHUB REPO AUTOPSY';
  const riskColor =
    report.riskLevel === 'High'
      ? '#FF4D4D'
      : report.riskLevel === 'Elevated'
        ? '#F59E0B'
        : report.riskLevel === 'Incomplete'
          ? '#A1A1AA'
          : '#34D399';
  const highCount = report.findings.filter((f) => f.severity === 'high').length;
  const elevCount = report.findings.filter((f) => f.severity === 'elevated').length;
  const unknownCount = report.unknown.length;
  const dateLabel = new Date(report.createdAt).toISOString().slice(0, 16).replace('T', ' ') + ' UTC';

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="#060607" />
  <rect x="0" y="0" width="1200" height="8" fill="${laneAccent}" />
  <rect x="52" y="52" width="1096" height="526" rx="20" fill="#0E0E11" stroke="#242429" stroke-width="2" />
  <text x="96" y="122" fill="${laneAccent}" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="20" font-weight="700" letter-spacing="2">${escapeXml(laneLabel)}</text>
  <text x="96" y="198" fill="#FFFFFF" font-family="system-ui, -apple-system, sans-serif" font-size="56" font-weight="800">${escapeXml(report.subjectName.slice(0, 28))}</text>
  <text x="96" y="246" fill="#A1A1AA" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="24">${escapeXml(report.subjectSymbol)} · ${escapeXml(report.normalizedTarget.slice(0, 44))}</text>
  <rect x="96" y="294" width="380" height="72" rx="12" fill="#16161B" stroke="${riskColor}" stroke-width="2" />
  <text x="122" y="339" fill="${riskColor}" font-family="system-ui, -apple-system, sans-serif" font-size="30" font-weight="700">Risk: ${escapeXml(report.riskLevel)}</text>
  <text x="96" y="426" fill="#E4E4E7" font-family="system-ui, -apple-system, sans-serif" font-size="25">${escapeXml(report.headline.slice(0, 68))}</text>
  <text x="96" y="492" fill="#D4D4D8" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="20">High flags: ${highCount}   ·   Elevated: ${elevCount}   ·   Unknown: ${unknownCount}</text>
  <text x="96" y="544" fill="#71717A" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="18">Avp100x Lab · ${escapeXml(dateLabel)} · Research, not financial advice.</text>
</svg>`;
}

async function executeTokenPipeline(
  runId: string,
  mint: string,
  originalInput: string,
  parentReportId: string | null,
): Promise<void> {
  try {
    // Stage 1: Hunter (parallel Solana RPC + DexScreener v1)
    const hunterStartedMs = Date.now();
    updateRunStage(runId, 'hunter', {
      status: 'running',
      startedAt: new Date().toISOString(),
      detail: 'Querying Solana RPC and DexScreener v1 in parallel…',
    });

    const hunter = await runTokenHunter(mint);
    const hunterFinishedMs = Date.now();
    const okCount = hunter.sources.filter((s) => s.ok).length;
    const totalCount = hunter.sources.length;
    const hunterStatus =
      okCount === 0 ? 'failed' : okCount < totalCount ? 'partial' : 'complete';

    updateRunStage(runId, 'hunter', {
      status: hunterStatus,
      finishedAt: new Date().toISOString(),
      durationMs: hunterFinishedMs - hunterStartedMs,
      detail:
        okCount === 0
          ? 'Could not check Solana RPC or DexScreener v1.'
          : okCount < totalCount
            ? `Collected ${okCount}/${totalCount} source calls (${totalCount - okCount} marked Could not check).`
            : `Collected all ${totalCount} on-chain and market source calls.`,
    });

    // Stage 2: Skeptic (100% deterministic code checks)
    const skepticStartedMs = Date.now();
    updateRunStage(runId, 'skeptic', {
      status: 'running',
      startedAt: new Date().toISOString(),
      detail: 'Running deterministic authority, Token-2022, holder, and liquidity checks…',
    });

    const skeptic = runTokenSkeptic(hunter);
    const skepticFinishedMs = Date.now();
    updateRunStage(runId, 'skeptic', {
      status: skeptic.riskLevel === 'Incomplete' ? 'partial' : 'complete',
      finishedAt: new Date().toISOString(),
      durationMs: skepticFinishedMs - skepticStartedMs,
      detail: `Computed risk level "${skeptic.riskLevel}" with ${skeptic.findings.length} finding(s) (${skeptic.verified.length} verified, ${skeptic.claimed.length} claimed, ${skeptic.unknown.length} unknown).`,
    });

    // Stage 3: Verdict (Gemini explains deterministic findings only)
    const verdictStartedMs = Date.now();
    updateRunStage(runId, 'verdict', {
      status: 'running',
      startedAt: new Date().toISOString(),
      detail: 'Assembling plain-English verdict explanation from deterministic findings…',
    });

    const verdict = await runTokenVerdict(hunter.snapshot, skeptic);
    const verdictFinishedMs = Date.now();
    updateRunStage(runId, 'verdict', {
      status: 'complete',
      finishedAt: new Date().toISOString(),
      durationMs: verdictFinishedMs - verdictStartedMs,
      detail:
        verdict.provider === 'gemini'
          ? 'Report assembled with Gemini plain-English explanation.'
          : 'Report assembled with deterministic summary (AI explanation unavailable).',
    });

    const createdAt = new Date().toISOString();
    const report: AutopsyReport = {
      id: generateReportId(),
      lane: 'token',
      targetInput: originalInput,
      normalizedTarget: mint,
      subjectName: hunter.snapshot.name,
      subjectSymbol: hunter.snapshot.symbol,
      riskLevel: skeptic.riskLevel,
      riskReason: skeptic.riskReason,
      headline: verdict.headline,
      plainSummary: verdict.plainSummary,
      verdictProvider: verdict.provider,
      findings: skeptic.findings,
      verified: skeptic.verified,
      claimed: skeptic.claimed,
      unknown: skeptic.unknown,
      sources: hunter.sources,
      tokenSnapshot: hunter.snapshot,
      parentReportId,
      createdAt,
      cacheExpiresAt: new Date(Date.now() + REPORT_CACHE_TTL_MS).toISOString(),
      disclaimer: 'Research, not financial advice.',
      revisions: [],
    };

    saveReport(report);

    // Link dated re-scan revision on the parent report (never editing parent body)
    if (parentReportId) {
      appendRevision(parentReportId, {
        type: 'rescan',
        note: `Re-scan completed: Risk level "${report.riskLevel}" (${report.findings.filter((f) => f.severity === 'high').length} high, ${report.findings.filter((f) => f.severity === 'elevated').length} elevated flags).`,
        authorLabel: 'Avp100x Lab Pipeline',
        rescanReportId: report.id,
      });
    }

    completeRun(runId, report);
  } catch (err) {
    const msg = err instanceof Error ? err.message.slice(0, 220) : 'Unexpected pipeline error';
    updateRunStage(runId, 'verdict', {
      status: 'failed',
      finishedAt: new Date().toISOString(),
      detail: msg,
    });
    failRun(runId, msg);
  }
}

export function createAutopsyRouter(): Router {
  const router = express.Router();

  // Admin-verified Daily X Post Studio generator
  router.use('/x-posts', createXPostRouter());

  // Coin trading search & narrative intel
  router.use('/coins', createCoinRouter());

  // Start a new investigation run (or return cached report within 10-minute window)
  router.post('/runs', runRateLimiter.middleware(), (req, res) => {
    const rawInput = String(req.body?.input || '').trim();
    const forceRescan = Boolean(req.body?.forceRescan);
    const parentReportId =
      typeof req.body?.parentReportId === 'string' && /^rpt_[a-f0-9]{12}$/.test(req.body.parentReportId)
        ? req.body.parentReportId
        : null;

    const detected = detectAutopsyInput(rawInput);
    if (!detected.valid || !detected.lane || !detected.normalizedTarget) {
      return res.status(400).json({
        error: detected.error || 'Paste a valid Solana mint address or public GitHub URL.',
      });
    }

    // Repo lane is explicitly scheduled for Phase 2 after token lane verification
    if (detected.lane === 'repo') {
      return res.status(501).json({
        code: 'LANE_PHASE_2',
        lane: 'repo',
        normalizedTarget: detected.normalizedTarget,
        error:
          'Agent Lab (public GitHub repo autopsy) is scheduled for Phase 2 right after the Solana token lane is verified. Paste a Solana token mint address to run Toxicology now.',
      });
    }

    // Serve 10-minute cached report unless explicit re-scan was requested
    if (!forceRescan) {
      const cached = getCachedReportForTarget(detected.lane, detected.normalizedTarget);
      if (cached) {
        const cachedRun = createRun(detected.lane, rawInput, detected.normalizedTarget, true);
        const now = new Date().toISOString();
        updateRunStage(cachedRun.id, 'hunter', {
          status: 'complete',
          startedAt: now,
          finishedAt: now,
          durationMs: 0,
          detail: 'Served from 10-minute report cache.',
        });
        updateRunStage(cachedRun.id, 'skeptic', {
          status: 'complete',
          startedAt: now,
          finishedAt: now,
          durationMs: 0,
          detail: `Cached deterministic risk level: "${cached.riskLevel}".`,
        });
        updateRunStage(cachedRun.id, 'verdict', {
          status: 'complete',
          startedAt: now,
          finishedAt: now,
          durationMs: 0,
          detail: 'Served immutable report snapshot. Click Re-scan for fresh upstream checks.',
        });
        completeRun(cachedRun.id, cached);
        return res.status(200).json({
          runId: cachedRun.id,
          lane: detected.lane,
          cached: true,
          reportId: cached.id,
        });
      }
    }

    const run = createRun(detected.lane, rawInput, detected.normalizedTarget, false);

    // Kick off pipeline asynchronously so client immediately navigates to /run/:id
    void executeTokenPipeline(run.id, detected.normalizedTarget, rawInput, parentReportId);

    return res.status(202).json({
      runId: run.id,
      lane: detected.lane,
      cached: false,
      reportId: null,
    });
  });

  // Polling endpoint for live investigation state
  router.get('/runs/:id', (req, res) => {
    const run = getRun(String(req.params.id || ''));
    if (!run) {
      return res.status(404).json({ error: 'Investigation run not found or expired.' });
    }
    return res.json(run);
  });

  // Live SSE stream for real stage status updates (no fake progress bars)
  router.get('/runs/:id/stream', (req, res) => {
    const runId = String(req.params.id || '');
    const initial = getRun(runId);
    if (!initial) {
      return res.status(404).json({ error: 'Investigation run not found or expired.' });
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    if (typeof res.flushHeaders === 'function') {
      res.flushHeaders();
    }

    const sendEvent = (state: unknown) => {
      res.write(`data: ${JSON.stringify(state)}\n\n`);
    };

    sendEvent(initial);

    if (initial.status === 'complete' || initial.status === 'failed') {
      res.end();
      return;
    }

    const heartbeat = setInterval(() => {
      res.write(': keepalive\n\n');
    }, 15_000);

    const unsubscribe = subscribeRun(runId, (updated) => {
      sendEvent(updated);
      if (updated.status === 'complete' || updated.status === 'failed') {
        clearInterval(heartbeat);
        unsubscribe();
        res.end();
      }
    });

    req.on('close', () => {
      clearInterval(heartbeat);
      unsubscribe();
    });
  });

  // List published reports (real reports only; zero mock data)
  router.get('/reports', (req, res) => {
    const reports = listReports({
      lane: typeof req.query.lane === 'string' ? req.query.lane : undefined,
      risk: typeof req.query.risk === 'string' ? req.query.risk : undefined,
      q: typeof req.query.q === 'string' ? req.query.q : undefined,
      limit: req.query.limit ? Number(req.query.limit) : 20,
    });
    return res.json({ reports });
  });

  // Single immutable report with dated revisions
  router.get('/reports/:id', (req, res) => {
    const report = getReportById(String(req.params.id || ''));
    if (!report) {
      return res.status(404).json({ error: 'Report not found.' });
    }
    return res.json({ report });
  });

  // Append a dated correction (admin-only on server; never silently edits the original report)
  router.post('/reports/:id/corrections', correctionRateLimiter.middleware(), async (req, res) => {
    const authCheck = await verifyAdminRequest(req);
    if (!authCheck.ok) {
      return res.status(authCheck.status).json({ error: authCheck.error });
    }

    const reportId = String(req.params.id || '');
    const note = String(req.body?.note || '').trim();
    const authorLabel = String(req.body?.authorLabel || authCheck.email || 'Admin Note')
      .trim()
      .slice(0, 60);

    if (note.length < 5 || note.length > 600) {
      return res.status(400).json({ error: 'Correction note must be between 5 and 600 characters.' });
    }

    const revision = appendRevision(reportId, {
      type: 'correction',
      note,
      authorLabel: authorLabel || 'Admin Note',
    });
    if (!revision) {
      return res.status(404).json({ error: 'Report not found.' });
    }
    return res.status(201).json({ revision });
  });

  // Dynamic social preview image (SVG)
  router.get('/reports/:id/og.svg', (req, res) => {
    const report = getReportById(String(req.params.id || ''));
    if (!report) {
      return res.status(404).send('Report not found');
    }
    res.setHeader('Content-Type', 'image/svg+xml');
    res.setHeader('Cache-Control', 'public, max-age=600');
    return res.send(buildSocialPreviewSvg(report));
  });

  return router;
}
