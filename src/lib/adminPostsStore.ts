import type {
  AdminDailyPost,
  AdminDailyPostBundle,
  AdminPostProfile,
  AdminPostVoice,
} from '../types/adminPosts';

const STORAGE_KEY = 'toxicology_admin_daily_x_posts_v1';

export const DEFAULT_VOICES: AdminPostVoice[] = [
  'Clinical Investigator',
  'Sharp Builder',
  'Signal Brief',
];

export function getTodayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function normalizeHandles(text: string): string {
  return text
    .replace(/@ToxicologyLab/gi, '@toxicologyavp')
    .replace(/@avp100x/g, '@Avp100x');
}

export function getProfileHandle(profile: AdminPostProfile): '@toxicologyavp' | '@Avp100x' {
  return profile === 'avp' ? '@Avp100x' : '@toxicologyavp';
}

export function buildDefaultBundle(
  date: string,
  profile: AdminPostProfile,
  voice: AdminPostVoice = 'Clinical Investigator',
): AdminDailyPostBundle {
  const handle = getProfileHandle(profile);

  const posts: AdminDailyPost[] =
    profile === 'toxicology'
      ? [
          {
            id: `${date}-tox-0`,
            slotIndex: 0,
            slotTime: '09:00 UTC',
            focusTopic: 'Contract Forensics',
            copy: `Paste before you trust (${date}). Before touching any Solana launch, verify 3 hard rails:\n1) Mint authority revoked\n2) Freeze authority null\n3) LP lock verified on-chain\n\nUnverified = Could Not Check. Never guess.\n\n@toxicologyavp`,
            cardHeadline: 'Mint + Freeze Authority Check First',
            cardMetricLabel: 'FORENSIC RULE',
            cardMetricValue: '3 CHECKS',
            cardTakeaway: 'Missing authority proofs stay marked Could Not Check.',
            posted: false,
            postedAt: null,
          },
          {
            id: `${date}-tox-1`,
            slotIndex: 1,
            slotTime: '14:30 UTC',
            focusTopic: 'Toxic Supply & Bundling',
            copy: `High 24h volume with thin pool liquidity hides exit traps fast. Inspect Top-10 holder share and linked Bubblemaps clusters before reading any chart hype.\n\nReal telemetry over marketing narratives.\n\n@toxicologyavp`,
            cardHeadline: 'Spot Bundled Supply Before Exit Liquidity',
            cardMetricLabel: 'CLUSTER GATE',
            cardMetricValue: 'TOP 10 %',
            cardTakeaway: 'Pair DexScreener depth with cluster & RugCheck telemetry.',
            posted: false,
            postedAt: null,
          },
          {
            id: `${date}-tox-2`,
            slotIndex: 2,
            slotTime: '20:00 UTC',
            focusTopic: 'Could Not Check Discipline',
            copy: `Most scanners guess when an RPC times out. @toxicologyavp marks missing Bubblemaps, holder counts, or social proofs as "Could Not Check".\n\nAbstention beats false confidence every single cycle.`,
            cardHeadline: 'Abstention Beats False Confidence',
            cardMetricLabel: 'HONEST POLICY',
            cardMetricValue: 'UNVERIFIED',
            cardTakeaway: 'Zero fabricated scores when upstream APIs abstain.',
            posted: false,
            postedAt: null,
          },
        ]
      : [
          {
            id: `${date}-avp-0`,
            slotIndex: 0,
            slotTime: '09:00 UTC',
            focusTopic: 'AI Agents & Evidence',
            copy: `Rule #1 for Web3 AI agents (${date}): never let an LLM invent contract safety scores.\n\nRun deterministic RugCheck + GoPlus checks first, then feed measured facts to the narrative engine.\n\n@Avp100x`,
            cardHeadline: 'Deterministic Checks Before AI Synthesis',
            cardMetricLabel: 'AGENT GUARDRAIL',
            cardMetricValue: 'FACTS FIRST',
            cardTakeaway: 'LLMs summarize verified telemetry — they never invent verdicts.',
            posted: false,
            postedAt: null,
          },
          {
            id: `${date}-avp-1`,
            slotIndex: 1,
            slotTime: '14:30 UTC',
            focusTopic: 'Builder Tooling & Guardrails',
            copy: `Shipping an AI copilot without API key boundaries and rate-limited server proxies breaks in production on day one.\n\nKeep secrets in process.env, validate every input, and expose honest degraded states.\n\n@Avp100x`,
            cardHeadline: 'Production Builder Spec Discipline',
            cardMetricLabel: 'ARCHITECTURE',
            cardMetricValue: 'PROXY SAFE',
            cardTakeaway: 'Server-side AI routes + circuit breakers prevent cascade failures.',
            posted: false,
            postedAt: null,
          },
          {
            id: `${date}-avp-2`,
            slotIndex: 2,
            slotTime: '20:00 UTC',
            focusTopic: 'Could Not Check Workflow',
            copy: `When an AI agent hits missing on-chain telemetry, hallucinating a green check kills user trust.\n\nPair @Avp100x builder workflows with explicit "Could Not Check" states across every pipeline.\n\nBuild for truth, not demos.`,
            cardHeadline: 'Design AI Workflows To Abstain Cleanly',
            cardMetricLabel: 'SIGNAL QUALITY',
            cardMetricValue: 'ZERO SLOP',
            cardTakeaway: 'Explicit telemetry gaps outperform generic filler output.',
            posted: false,
            postedAt: null,
          },
        ];

  return {
    key: `${date}:${profile}`,
    date,
    profile,
    handle,
    voice,
    posts,
    updatedAt: new Date().toISOString(),
    source: 'template',
  };
}

function readAllStored(): Record<string, AdminDailyPostBundle> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, AdminDailyPostBundle>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function loadAdminPostBundle(
  date: string,
  profile: AdminPostProfile,
): AdminDailyPostBundle {
  const key = `${date}:${profile}`;
  const stored = readAllStored();
  const hit = stored[key];
  if (hit && Array.isArray(hit.posts) && hit.posts.length === 3) {
    return {
      ...hit,
      handle: getProfileHandle(profile),
      posts: hit.posts.map((p) => ({
        ...p,
        copy: normalizeHandles(p.copy),
        cardTakeaway: normalizeHandles(p.cardTakeaway),
      })),
    };
  }
  return buildDefaultBundle(date, profile);
}

export function saveAdminPostBundle(bundle: AdminDailyPostBundle): void {
  if (typeof window === 'undefined') return;
  try {
    const all = readAllStored();
    all[bundle.key] = {
      ...bundle,
      handle: getProfileHandle(bundle.profile),
      posts: bundle.posts.map((p) => ({
        ...p,
        copy: normalizeHandles(p.copy),
      })),
      updatedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  } catch {
    // Ignore storage quota errors
  }
}
