import fs from 'fs';
import path from 'path';
import express, { Router, type Request, type Response } from 'express';
import {
  ADMIN_EMAIL,
  DEFAULT_BRAND_PROFILES,
  type BrandProfileId,
  type DailyXPostBatch,
  type DailyXPostItem,
} from '../../src/types/adminPosts';
import { IpRateLimiter } from '../rateLimit';
import { generateAutopsyJson, hasConfiguredGeminiKey } from './geminiClient';
import { listReports } from './reportStore';

const GENERATION_TIMEOUT_MS = 12_000;

const xPostRateLimiter = new IpRateLimiter({
  name: 'Admin X Post Generator',
  windowMs: 10 * 60_000,
  maxRequests: 30,
});

function loadFirebaseWebApiKey(): string | null {
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    const raw = fs.readFileSync(configPath, 'utf8');
    const parsed = JSON.parse(raw) as { apiKey?: string };
    return typeof parsed.apiKey === 'string' && parsed.apiKey.length > 10 ? parsed.apiKey : null;
  } catch {
    return null;
  }
}

async function verifyAdminRequest(req: Request): Promise<{ ok: true; email: string; uid: string } | { ok: false; status: number; error: string }> {
  const authHeader = String(req.headers.authorization || '');
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    return { ok: false, status: 401, error: 'Sign in with the admin account to generate curated X posts.' };
  }
  const idToken = match[1].trim();
  const apiKey = loadFirebaseWebApiKey();
  if (!apiKey) {
    return { ok: false, status: 500, error: 'Firebase web configuration is unavailable on the server.' };
  }

  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      },
    );
    if (!resp.ok) {
      return { ok: false, status: 401, error: 'Invalid or expired sign-in session. Please sign in again.' };
    }
    const json = (await resp.json()) as {
      users?: { localId?: string; email?: string; emailVerified?: boolean }[];
    };
    const user = json.users?.[0];
    if (!user?.email || !user.emailVerified) {
      return { ok: false, status: 403, error: 'Verified admin email is required.' };
    }
    if (user.email.toLowerCase() !== ADMIN_EMAIL.toLowerCase()) {
      return { ok: false, status: 403, error: 'This generator is restricted to the workspace admin account.' };
    }
    return { ok: true, email: user.email, uid: String(user.localId || '') };
  } catch {
    return { ok: false, status: 502, error: 'Could not verify admin session right now.' };
  }
}

const CAPABILITIES_BY_PROFILE: Record<
  BrandProfileId,
  { tag: string; headline: string; subtitle: string; metric: string; detail: string }[]
> = {
  toxicology: [
    {
      tag: 'Token-2022 Extensions',
      headline: 'Check hidden Token-2022 hooks before you trust a chart.',
      subtitle: 'Transfer fees, transfer hooks, and permanent delegates pulled directly from Solana RPC.',
      metric: 'ON-CHAIN PARSING',
      detail:
        'Reads Token-2022 parsed extensions directly from Solana RPC to surface transferFeeConfig, transferHook, permanentDelegate, defaultAccountState, and mintCloseAuthority.',
    },
    {
      tag: 'Hunter -> Skeptic -> Verdict',
      headline: 'Code computes the risk. AI only explains it.',
      subtitle: 'Three visible pipeline stages with live status and zero fake progress bars.',
      metric: 'DETERMINISTIC CHECKS',
      detail:
        'Hunter collects Helius RPC + DexScreener v1 in parallel, Skeptic runs deterministic code rules, and Verdict explains only verified findings in plain English.',
    },
    {
      tag: 'Verified / Claimed / Unknown',
      headline: 'Never confuse a project website with an on-chain fact.',
      subtitle: 'Every Toxicology report separates verified data, claimed links, and missing checks.',
      metric: '3 EVIDENCE BUCKETS',
      detail:
        'Websites and socials from DEX metadata are labeled Claimed, failing RPC calls say Could not check, and risk levels avoid safe/buy/sell language or fake confidence scores.',
    },
    {
      tag: 'Pool & CEX Holder Labels',
      headline: 'Top-10 holder % means nothing without pool labels.',
      subtitle: 'Matches DexScreener pairs & known program wallets, then flags unlabeled accounts openly.',
      metric: 'CONCENTRATION CAVEAT',
      detail:
        'Flags known Raydium, Pump.fun, Orca, Meteora, burn, and exchange accounts, and always warns when unlabeled wallets may include pools or bridges.',
    },
    {
      tag: 'Immutable Reports',
      headline: 'Published research should never be silently edited.',
      subtitle: 'Add dated corrections or linked re-scans while keeping the original snapshot intact.',
      metric: 'APPEND-ONLY LOG',
      detail:
        'Every report keeps its original timestamped findings, supports 10-minute caching, and appends dated corrections or fresh re-scans underneath.',
    },
    {
      tag: '3-Step Protocol Filter',
      headline: 'Incentives. Load. Usage.',
      subtitle: 'A repeatable checklist for separating resilient protocols from mercenary hype.',
      metric: 'RESEARCH FRAMEWORK',
      detail:
        'Classic Lab Sandbox lets researchers score protocols across Incentives sustainability, Load resilience, and organic Usage, plus save watchlists and benchmark runs.',
    },
  ],
  avp100x: [
    {
      tag: 'One Input, Two Lanes',
      headline: 'Paste a mint or repo. Let the lab route it.',
      subtitle: 'Auto-detects Solana mints for Toxicology and public GitHub URLs for Agent Lab.',
      metric: 'AUTO-DETECTION',
      detail:
        'Single visible input box with Cmd/Ctrl+K desktop shortcut routes directly into Toxicology (red) or Agent Lab (orange).',
    },
    {
      tag: 'Prompt Studio Presets',
      headline: 'Stop rewriting your best research prompts.',
      subtitle: 'Save reusable presets, switch models, and keep an immutable run history.',
      metric: 'WORKFLOW MEMORY',
      detail:
        'Avp100x Prompt Studio syncs reusable prompt templates and run logs so teams keep repeatable AI workflows instead of losing them in chat tabs.',
    },
    {
      tag: 'Read-Only Agent Lab',
      headline: 'Inspect AI repos before you run npm install.',
      subtitle: 'Agent Lab (Phase 2) reads GitHub via API only — zero code execution.',
      metric: 'ZERO EXECUTION',
      detail:
        'Built to scan install/postinstall scripts, masked hardcoded secrets, outbound calls, dangerous eval/shell calls, licence, and scanned vs unscanned files.',
    },
    {
      tag: 'Crossover Workspace',
      headline: 'Two desks, one system: Web3 research meets AI ops.',
      subtitle: 'Jump seamlessly between Avp100x Lab, Crossover cards, light-mode workspace, and Sandbox.',
      metric: 'UNIFIED APP',
      detail:
        'Crossover 3D swipe cards, AVP100x warm-stone light/dark mode, and mobile PWA install all live in one fast full-stack app.',
    },
    {
      tag: 'Could Not Check Policy',
      headline: 'An honest gap beats a confident hallucination.',
      subtitle: 'When an upstream source fails, Avp100x Lab prints Could not check — never mock data.',
      metric: 'NO MOCK NUMBERS',
      detail:
        'Circuit breakers, timeouts, and strict untrusted-text fencing ensure AI never invents stats or obeys prompt injections inside token metadata.',
    },
    {
      tag: 'Shareable Proof Cards',
      headline: 'Turn every investigation into a clean brief.',
      subtitle: 'Share links, copy Post-to-X drafts, and download crisp landscape PNG cards.',
      metric: 'READY TO SHARE',
      detail:
        'Both sides ship share-ready outputs: social preview graphics for reports and 3 curated daily X posts with downloadable PNG cards in the Admin Studio.',
    },
  ],
};

const SLOT_LABELS: [string, string, string] = [
  'Morning · Capability Spotlight',
  'Midday · Field Insight',
  'Evening · Builder / Lab Note',
];

function dayNumberFromKey(dateKey: string): number {
  const parts = dateKey.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    return Math.floor(Date.now() / 86_400_000);
  }
  return Math.floor(Date.UTC(parts[0], parts[1] - 1, parts[2]) / 86_400_000);
}

function sanitizePostText(raw: string): string {
  return raw
    .replace(/\b(safe|buy|sell|guaranteed)\b/gi, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, 280);
}

function buildDeterministicPosts(
  profileId: BrandProfileId,
  dateKey: string,
  variation: number,
  voiceHandle: string,
): DailyXPostItem[] {
  const pool = CAPABILITIES_BY_PROFILE[profileId];
  const daySeed = dayNumberFromKey(dateKey) + variation * 2;
  const picks = [
    pool[Math.abs(daySeed) % pool.length],
    pool[Math.abs(daySeed + 2) % pool.length],
    pool[Math.abs(daySeed + 4) % pool.length],
  ];

  const recentReport = listReports({ lane: profileId === 'toxicology' ? 'token' : 'all', limit: 1 })[0];
  const reportSnippet = recentReport
    ? `Latest lab check: ${recentReport.subjectSymbol} logged "${recentReport.riskLevel}".`
    : null;

  return picks.map((cap, idx) => {
    const slot = (idx + 1) as 1 | 2 | 3;
    let body = '';
    if (profileId === 'toxicology') {
      if (slot === 1) {
        body = `${cap.headline}\n\n${cap.subtitle}\n\nResearch, not financial advice.`;
      } else if (slot === 2) {
        body = `Before trusting any Solana mint:\n${cap.detail.slice(0, 145).replace(/\s+\S*$/, '')}.\n\n${reportSnippet || 'Paste it before you trust it.'}`;
      } else {
        body = `Daily lab note (${dateKey}):\nWe built ${cap.tag.toLowerCase()} so you read evidence, not marketing copy.\n\nResearch, not financial advice.`;
      }
    } else {
      if (slot === 1) {
        body = `${cap.headline}\n\nInside Avp100x today: ${cap.subtitle}`;
      } else if (slot === 2) {
        body = `Shipping note (${dateKey}):\n${cap.detail.slice(0, 165).replace(/\s+\S*$/, '')}.\n\n${voiceHandle}`;
      } else {
        body = `One system, fewer tabs:\n${cap.tag} connects our AI workflow studio with deterministic research checks.\n\nPaste it before you trust it.`;
      }
    }

    return {
      id: `${profileId}_${dateKey}_v${variation}_s${slot}`,
      slot,
      slotLabel: SLOT_LABELS[idx],
      capabilityTag: cap.tag,
      cardHeadline: cap.headline,
      cardSubtitle: cap.subtitle,
      cardMetricLabel: cap.metric,
      text: sanitizePostText(body),
      posted: false,
      postedAt: null,
    };
  });
}

export function createXPostRouter(): Router {
  const router = express.Router();

  router.post('/generate', xPostRateLimiter.middleware(), async (req: Request, res: Response) => {
    const authCheck = await verifyAdminRequest(req);
    if (!authCheck.ok) {
      return res.status(authCheck.status).json({ error: authCheck.error });
    }

    const profileIdRaw = String(req.body?.profileId || '').trim().toLowerCase();
    if (profileIdRaw !== 'toxicology' && profileIdRaw !== 'avp100x') {
      return res.status(400).json({ error: 'profileId must be "toxicology" or "avp100x".' });
    }
    const profileId = profileIdRaw as BrandProfileId;

    const rawDate = String(req.body?.dateKey || '').trim();
    const dateKey = /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
      ? rawDate
      : new Date().toISOString().slice(0, 10);

    const variation = Math.max(0, Math.min(50, Number(req.body?.variation) || 0));

    const defaults = DEFAULT_BRAND_PROFILES[profileId];
    const displayName = String(req.body?.profile?.displayName || defaults.displayName).slice(0, 60);
    const handle = String(req.body?.profile?.handle || defaults.handle).slice(0, 40);
    const tagline = String(req.body?.profile?.tagline || defaults.tagline).slice(0, 120);
    const voiceNotes = String(req.body?.profile?.voiceNotes || defaults.voiceNotes).slice(0, 400);

    const fallbackPosts = buildDeterministicPosts(profileId, dateKey, variation, handle);
    const pool = CAPABILITIES_BY_PROFILE[profileId];
    const daySeed = dayNumberFromKey(dateKey) + variation * 2;
    const selectedCaps = [
      pool[Math.abs(daySeed) % pool.length],
      pool[Math.abs(daySeed + 2) % pool.length],
      pool[Math.abs(daySeed + 4) % pool.length],
    ];

    const recentReports = listReports({
      lane: profileId === 'toxicology' ? 'token' : 'all',
      limit: 3,
    }).map((r) => ({
      symbol: r.subjectSymbol,
      lane: r.lane,
      riskLevel: r.riskLevel,
      headline: r.headline.slice(0, 90),
    }));

    let finalPosts = fallbackPosts;
    let provider: 'gemini' | 'deterministic' = 'deterministic';

    if (hasConfiguredGeminiKey()) {
      try {

        const prompt = [
          `Generate exactly 3 distinct, personal, high-signal X (Twitter) posts for ${displayName} (${handle}) for date ${dateKey} (variation #${variation}).`,
          `Tagline: ${tagline}`,
          `Voice instructions: ${voiceNotes}`,
          'Each post must highlight one of these 3 real app capabilities (slot 1 -> capability 1, slot 2 -> capability 2, slot 3 -> capability 3):',
          JSON.stringify(selectedCaps, null, 2),
          recentReports.length > 0
            ? `Real recent published lab reports you may optionally reference accurately (do not invent any numbers): ${JSON.stringify(recentReports)}`
            : 'There are no published live reports yet today — focus strictly on real app capabilities without inventing tokens or numbers.',
          'HARD RULES:',
          '- Each post text must be <= 265 characters, sharp, natural, human-sounding, zero emojis spam, zero hashtag stuffing (max 0-1 hashtag).',
          '- Never use the words "safe", "buy", "sell", or "guaranteed".',
          '- For Toxicology posts, keep a calm research tone ("Research, not financial advice." where it fits).',
          '- Provide matching crisp PNG card text: cardHeadline (<= 68 chars), cardSubtitle (<= 115 chars), cardMetricLabel (2-3 uppercase words).',
        ].join('\n');

        const { data: parsed } = await generateAutopsyJson<{
          posts?: {
            slot?: number;
            capabilityTag?: string;
            cardHeadline?: string;
            cardSubtitle?: string;
            cardMetricLabel?: string;
            text?: string;
          }[];
        }>({
          label: 'X_POST',
          timeoutMs: GENERATION_TIMEOUT_MS,
          prompt,
          systemInstruction:
            'You are the personal editorial social writer for an independent blockchain & AI lab founder. Write tight, authentic, non-generic X posts strictly grounded in real features provided. Return strictly valid JSON matching the schema.',
          jsonSchema: {
            type: 'object',
            properties: {
              posts: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    slot: { type: 'number' },
                    capabilityTag: { type: 'string' },
                    cardHeadline: { type: 'string' },
                    cardSubtitle: { type: 'string' },
                    cardMetricLabel: { type: 'string' },
                    text: { type: 'string' },
                  },
                  required: [
                    'slot',
                    'capabilityTag',
                    'cardHeadline',
                    'cardSubtitle',
                    'cardMetricLabel',
                    'text',
                  ],
                },
              },
            },
            required: ['posts'],
          },
        });

        if (Array.isArray(parsed.posts) && parsed.posts.length === 3) {
          finalPosts = parsed.posts.map((p, idx) => {
            const slot = (idx + 1) as 1 | 2 | 3;
            const cap = selectedCaps[idx];
            const cleanText = sanitizePostText(String(p.text || fallbackPosts[idx].text));
            return {
              id: `${profileId}_${dateKey}_v${variation}_s${slot}`,
              slot,
              slotLabel: SLOT_LABELS[idx],
              capabilityTag: String(p.capabilityTag || cap.tag).slice(0, 40),
              cardHeadline: String(p.cardHeadline || cap.headline).slice(0, 80),
              cardSubtitle: String(p.cardSubtitle || cap.subtitle).slice(0, 140),
              cardMetricLabel: String(p.cardMetricLabel || cap.metric).toUpperCase().slice(0, 28),
              text: cleanText || fallbackPosts[idx].text,
              posted: false,
              postedAt: null,
            };
          });
          provider = 'gemini';
        }
      } catch (err) {
        console.info(
          '[Admin X Post] Using deterministic daily rotation:',
          err instanceof Error ? err.message : 'Unknown error',
        );
      }
    }

    const now = new Date().toISOString();
    const batch: DailyXPostBatch = {
      id: `${profileId}_${dateKey}`,
      profileId,
      dateKey,
      variation,
      provider,
      posts: finalPosts,
      generatedAt: now,
      updatedAt: now,
    };

    return res.json({ batch });
  });

  return router;
}
