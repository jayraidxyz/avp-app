export type BrandProfileId = 'toxicology' | 'avp100x';

export interface BrandVoiceProfile {
  id: BrandProfileId;
  displayName: string;
  handle: string;
  tagline: string;
  voiceNotes: string;
  signatureTopics: string[];
  accentHex: string;
  ctaUrlHint: string;
  updatedAt: string;
}

export interface DailyXPostItem {
  id: string;
  slot: 1 | 2 | 3;
  slotLabel: string;
  capabilityTag: string;
  cardHeadline: string;
  cardSubtitle: string;
  cardMetricLabel: string;
  text: string;
  posted: boolean;
  postedAt: string | null;
}

export interface DailyXPostBatch {
  id: string;
  profileId: BrandProfileId;
  dateKey: string; // YYYY-MM-DD UTC
  variation: number;
  provider: 'gemini' | 'deterministic';
  posts: DailyXPostItem[];
  generatedAt: string;
  updatedAt: string;
}

export const ADMIN_EMAIL = 'sulaimanabduljalal@gmail.com';

export function normalizeBrandHandle(profileId: BrandProfileId, raw?: string | null): string {
  const trimmed = String(raw || '').trim();
  if (profileId === 'toxicology') {
    if (!trimmed || /^@?toxicologylab$/i.test(trimmed)) return '@toxicologyavp';
    return trimmed.slice(0, 40);
  }
  if (!trimmed || /^@?avp100x$/i.test(trimmed)) return '@Avp100x';
  return trimmed.slice(0, 40);
}

export const DEFAULT_BRAND_PROFILES: Record<BrandProfileId, BrandVoiceProfile> = {
  toxicology: {
    id: 'toxicology',
    displayName: 'Toxicology Archive',
    handle: '@toxicologyavp',
    tagline: 'Paste it before you trust it.',
    voiceNotes:
      'Sharp, calm, evidence-first researcher voice. Zero hype, zero financial advice, short punchy lines. Point directly to what code and on-chain checks actually verify versus what is only claimed.',
    signatureTopics: [
      'Mint & freeze authority checks',
      'Token-2022 transfer hooks & permanent delegates',
      'Verified vs Claimed vs Unknown reports',
      'Pool & exchange holder caveats',
      '3-Step Filter (Incentives / Load / Usage)',
    ],
    accentHex: '#E62B2B',
    ctaUrlHint: 'avp100x-lab',
    updatedAt: new Date(0).toISOString(),
  },
  avp100x: {
    id: 'avp100x',
    displayName: 'Avp100x',
    handle: '@Avp100x',
    tagline: 'Practical AI workflows & transparent research tools.',
    voiceNotes:
      'Direct builder-researcher voice. Speaks like a founder sharing one concrete workflow or tool detail shipped inside Avp100x today. Crisp, grounded, zero buzzword fluff.',
    signatureTopics: [
      'Prompt Studio presets & history',
      'Hunter -> Skeptic -> Verdict pipeline',
      'Agent setup workflows & playbooks',
      'Read-only repo inspection roadmap',
      'Cmd/Ctrl+K quick investigation flow',
    ],
    accentHex: '#E06C47',
    ctaUrlHint: 'avp100x.ai',
    updatedAt: new Date(0).toISOString(),
  },
};
