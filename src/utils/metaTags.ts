import type { ScanResult } from '../types/screening';
import { formatVerdictLabel } from './labScanner';

const DEFAULT_TITLE = 'Toxicology Archive — Web3 Research & 3-Step Research Vault';
const DEFAULT_DESCRIPTION =
  'Clean Web3 checklists, archived breakdowns, 3-Step protocol filter, and Diagnostic Lab live 3D token screening.';

function setMetaTag(attr: 'name' | 'property', key: string, content: string): void {
  if (typeof document === 'undefined') return;
  let el = document.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

/**
 * Updates document.title and client-side meta tags for the active scan route.
 * NOTE: Client-side meta tag updates only affect browser tabs and JS-capable previews.
 * True per-scan OpenGraph / Twitter card images (og:image) require server-side rendering (SSR)
 * or a dedicated backend route (e.g., GET /api/og?scan=...) so social crawlers receive static HTML tags.
 */
export function updateScanMetaTags(
  scan: ScanResult | null,
  tokenDisplay?: string,
): void {
  if (typeof document === 'undefined') return;

  if (!scan) {
    document.title = DEFAULT_TITLE;
    setMetaTag('name', 'description', DEFAULT_DESCRIPTION);
    setMetaTag('property', 'og:title', DEFAULT_TITLE);
    setMetaTag('property', 'og:description', DEFAULT_DESCRIPTION);
    return;
  }

  const label = tokenDisplay?.trim() || scan.input;
  const verdict = formatVerdictLabel(scan.verdict);
  const scorePart = scan.score !== null ? ` (${scan.score}/100)` : '';
  const title = `${label} · ${verdict}${scorePart} — Toxicology Archive Lab`;
  const description = `5-stage screening for ${label} on ${scan.chain}: ${verdict}${scorePart}. Scanned ${new Date(
    scan.scannedAt,
  ).toUTCString()}. Research tool, not financial advice.`;

  document.title = title;
  setMetaTag('name', 'description', description);
  setMetaTag('property', 'og:title', title);
  setMetaTag('property', 'og:description', description);
}
