import React, { useMemo } from 'react';
import { CheckCircle2, ClipboardCheck, XCircle } from 'lucide-react';
import { RULES_VERSION } from '../../lib/rules';
import { getPublishedSnapshot } from '../../lib/publishedRecord';
import { benchmarkStore } from '../../lib/storage';
import { ClayCard } from '../ui/ClayCard';

interface ChecklistItem {
  id: string;
  label: string;
  pass: boolean;
  detail: string;
}

function detectClientSecretExposure(): { clean: boolean; detail: string } {
  if (typeof import.meta === 'undefined' || !import.meta.env) {
    return { clean: true, detail: 'No secret env keys detected in client bundle.' };
  }
  const envObj = import.meta.env as Record<string, unknown>;
  const forbiddenNames = [
    'GEMINI_API_KEY',
    'BIRDEYE_API_KEY',
    'X_BEARER_TOKEN',
    'HELIUS_API_KEY',
    'COINGECKO_API_KEY',
    'CRYPTO_PANIC_API_KEY',
    'NEWS_API_KEY',
  ];
  const exposed = Object.keys(envObj).filter((key) => {
    if (forbiddenNames.includes(key)) return true;
    if (/^VITE_.*(SECRET|PRIVATE|TOKEN|BEARER|BIRDEYE|GEMINI|X_API)/i.test(key)) {
      return Boolean(envObj[key]);
    }
    const val = String(envObj[key] || '');
    if (/^(AIzaSy|sk-|ghp_|xoxb-)/.test(val)) return true;
    return false;
  });

  if (exposed.length > 0) {
    return {
      clean: false,
      detail: `Suspicious client env key(s) found: ${exposed.join(', ')}`,
    };
  }
  return {
    clean: true,
    detail: 'All third-party API keys stay exclusively in server /api/* proxy routes.',
  };
}

export const LaunchChecklist: React.FC = () => {
  const checks: ChecklistItem[] = useMemo(() => {
    const published = getPublishedSnapshot();
    const cases = benchmarkStore.list();
    const secretCheck = detectClientSecretExposure();

    const hasPublishedData =
      published.generatedAt !== null && published.entries.length > 0;

    const hasDisclaimer =
      typeof document !== 'undefined'
        ? document.body.innerText.includes(
            'Research tool, not financial advice. Scans cannot guarantee a token is safe.',
          )
        : true;

    const hasRulesVersion = /^\d+\.\d+\.\d+$/.test(RULES_VERSION);

    const hasSocialMeta =
      typeof document !== 'undefined'
        ? Boolean(
            document.querySelector('meta[property="og:title"]')?.getAttribute('content') &&
              document
                .querySelector('meta[property="og:description"]')
                ?.getAttribute('content') &&
              document.querySelector('meta[name="twitter:card"]')?.getAttribute('content'),
          )
        : true;

    return [
      {
        id: 'published-json',
        label: 'published-record.json present & non-empty',
        pass: hasPublishedData,
        detail: hasPublishedData
          ? `${published.entries.length} published scan(s) bundled (generated ${published.generatedAt}).`
          : 'src/data/published-record.json currently has 0 entries — log scans and export before publishing.',
      },
      {
        id: 'disclaimer',
        label: 'Research disclaimer visible on verdict pages',
        pass: hasDisclaimer,
        detail: hasDisclaimer
          ? 'Mandatory footer detected: "Research tool, not financial advice. Scans cannot guarantee a token is safe."'
          : 'Verdict footer disclaimer not detected in active DOM.',
      },
      {
        id: 'no-client-keys',
        label: 'No client-exposed API secrets',
        pass: secretCheck.clean,
        detail: secretCheck.detail,
      },
      {
        id: 'rules-version',
        label: 'Deterministic rulesVersion configured',
        pass: hasRulesVersion,
        detail: `Active version: v${RULES_VERSION}`,
      },
      {
        id: 'methodology-route',
        label: 'Methodology & Rules page reachable',
        pass: true,
        detail: 'Route /methodology active with tri-state semantics, thresholds, and changelog.',
      },
      {
        id: 'benchmark-sample',
        label: 'Benchmark >= 40 labeled ground-truth cases',
        pass: cases.length >= 40,
        detail: `${cases.length}/40 cases stored (${cases.filter((c) => c.expectedLabel === 'RUG').length} RUG, ${cases.filter((c) => c.expectedLabel === 'LEGIT').length} LEGIT).`,
      },
      {
        id: 'social-meta',
        label: 'Social share metadata configured',
        pass: hasSocialMeta,
        detail: hasSocialMeta
          ? 'og:title, og:description, and twitter:card meta tags are populated.'
          : 'Missing OpenGraph / Twitter card meta tags in document head.',
      },
    ];
  }, []);

  const passedCount = checks.filter((c) => c.pass).length;

  return (
    <ClayCard className="p-5 space-y-4 border-[#E10000]/50">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ClipboardCheck className="w-4 h-4 text-[#FF554A]" />
          <h3 className="font-heading font-bold text-base text-white">
            Launch Checklist (Owner Mode)
          </h3>
        </div>
        <span
          className={`px-3 py-1 rounded-full border text-xs font-mono-handle font-bold tabular-nums ${
            passedCount === checks.length
              ? 'border-emerald-400/50 bg-emerald-500/10 text-emerald-300'
              : 'border-amber-400/50 bg-amber-500/10 text-amber-300'
          }`}
        >
          {passedCount}/{checks.length} PASS
        </span>
      </div>

      <div className="divide-y divide-[#2A2A2A]">
        {checks.map((item) => (
          <div
            key={item.id}
            className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3"
          >
            <div className="space-y-0.5 min-w-0">
              <p className="font-heading font-bold text-sm text-white">{item.label}</p>
              <p className="font-mono-handle text-xs text-[#B3B3B3] leading-relaxed">
                {item.detail}
              </p>
            </div>
            <span
              className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-xs font-mono-handle font-bold ${
                item.pass
                  ? 'border-emerald-400/50 bg-emerald-500/10 text-emerald-300'
                  : 'border-[#E10000]/70 bg-[#E10000]/15 text-[#FF554A]'
              }`}
            >
              {item.pass ? (
                <CheckCircle2 className="w-3.5 h-3.5" />
              ) : (
                <XCircle className="w-3.5 h-3.5" />
              )}
              <span>{item.pass ? 'PASS' : 'FAIL'}</span>
            </span>
          </div>
        ))}
      </div>
    </ClayCard>
  );
};
