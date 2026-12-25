import type { BrandVoiceProfile, DailyXPostItem } from '../types/adminPosts';

const CARD_W = 1200;
const CARD_H = 675;

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      if (lines.length === maxLines - 1) {
        let last = word;
        while (ctx.measureText(`${last}…`).width > maxWidth && last.length > 1) {
          last = last.slice(0, -1);
        }
        lines.push(`${last}${last !== word ? '…' : ''}`);
        return lines;
      }
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, maxLines);
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/**
 * Render a crisp 1200x675 landscape X post PNG card for either Toxicology or Avp100x.
 */
export function renderPostCardCanvas(
  profile: BrandVoiceProfile,
  post: DailyXPostItem,
  dateKey: string,
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = CARD_W;
  canvas.height = CARD_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const isTox = profile.id === 'toxicology';
  const accent = isTox ? '#E62B2B' : '#E06C47';
  const accentSoft = isTox ? 'rgba(230, 43, 43, 0.14)' : 'rgba(224, 108, 71, 0.16)';
  const accentBorder = isTox ? 'rgba(230, 43, 43, 0.55)' : 'rgba(224, 108, 71, 0.55)';

  // Base obsidian canvas
  ctx.fillStyle = '#060607';
  ctx.fillRect(0, 0, CARD_W, CARD_H);

  // Subtle ambient glow
  const glow = ctx.createRadialGradient(
    isTox ? 160 : 1040,
    90,
    20,
    isTox ? 160 : 1040,
    90,
    560,
  );
  glow.addColorStop(0, isTox ? 'rgba(230, 43, 43, 0.22)' : 'rgba(224, 108, 71, 0.22)');
  glow.addColorStop(1, 'rgba(6, 6, 7, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, CARD_W, CARD_H);

  // Subtle architectural grid
  ctx.strokeStyle = isTox ? 'rgba(230, 43, 43, 0.055)' : 'rgba(224, 108, 71, 0.055)';
  ctx.lineWidth = 1;
  for (let gx = 0; gx < CARD_W; gx += 48) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, CARD_H);
    ctx.stroke();
  }
  for (let gy = 0; gy < CARD_H; gy += 48) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(CARD_W, gy);
    ctx.stroke();
  }

  // Outer editorial frame
  drawRoundedRect(ctx, 44, 44, CARD_W - 88, CARD_H - 88, 24);
  ctx.fillStyle = 'rgba(13, 13, 17, 0.92)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#25252E';
  ctx.stroke();

  // Top accent bar inside frame
  ctx.save();
  drawRoundedRect(ctx, 44, 44, CARD_W - 88, CARD_H - 88, 24);
  ctx.clip();
  ctx.fillStyle = accent;
  ctx.fillRect(44, 44, CARD_W - 88, 8);
  ctx.restore();

  // Brand label (top left)
  ctx.font = '700 20px "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillStyle = accent;
  ctx.fillText(profile.displayName.toUpperCase(), 92, 114);

  // Slot & date label (top right)
  const rightMeta = `POST 0${post.slot} · ${dateKey}`;
  ctx.font = '600 18px "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillStyle = '#A1A1AA';
  const rightW = ctx.measureText(rightMeta).width;
  ctx.fillText(rightMeta, CARD_W - 92 - rightW, 114);

  // Capability badge
  const badgeText = `${post.cardMetricLabel || post.capabilityTag}`.toUpperCase();
  ctx.font = '700 16px "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';
  const badgePadX = 16;
  const badgeW = Math.min(480, ctx.measureText(badgeText).width + badgePadX * 2);
  drawRoundedRect(ctx, 92, 148, badgeW, 38, 8);
  ctx.fillStyle = accentSoft;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = accentBorder;
  ctx.stroke();
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(badgeText, 92 + badgePadX, 173);

  // Main Headline
  ctx.font = '800 54px "Space Grotesk", "Inter", system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#FFFFFF';
  const headLines = wrapLines(ctx, post.cardHeadline, CARD_W - 184, 3);
  let y = 262;
  for (const line of headLines) {
    ctx.fillText(line, 92, y);
    y += 64;
  }

  // Subtitle / supporting evidence line
  y += 14;
  ctx.font = '400 26px "Inter", system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#C4C4CC';
  const subLines = wrapLines(ctx, post.cardSubtitle, CARD_W - 184, 3);
  for (const line of subLines) {
    ctx.fillText(line, 92, y);
    y += 38;
  }

  // Bottom divider line
  ctx.strokeStyle = '#23232C';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(92, CARD_H - 122);
  ctx.lineTo(CARD_W - 92, CARD_H - 122);
  ctx.stroke();

  // Bottom left: Handle + capability tag
  ctx.font = '700 22px "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(profile.handle, 92, CARD_H - 80);
  const handleW = ctx.measureText(profile.handle).width;

  ctx.font = '500 18px "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillStyle = '#71717A';
  ctx.fillText(`  ·  ${post.capabilityTag}`, 92 + handleW, CARD_H - 80);

  // Bottom right: Footer note
  const footerNote = isTox ? 'Research, not financial advice.' : 'Paste it before you trust it.';
  ctx.font = '600 18px "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillStyle = '#A1A1AA';
  const footerW = ctx.measureText(footerNote).width;
  ctx.fillText(footerNote, CARD_W - 92 - footerW, CARD_H - 80);

  return canvas;
}

export function renderPostCardDataUrl(
  profile: BrandVoiceProfile,
  post: DailyXPostItem,
  dateKey: string,
): string {
  const canvas = renderPostCardCanvas(profile, post, dateKey);
  return canvas.toDataURL('image/png');
}

export function downloadPostCardPng(
  profile: BrandVoiceProfile,
  post: DailyXPostItem,
  dateKey: string,
): void {
  const canvas = renderPostCardCanvas(profile, post, dateKey);
  const dataUrl = canvas.toDataURL('image/png');
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = `${profile.id}-${dateKey}-post-${post.slot}.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}
