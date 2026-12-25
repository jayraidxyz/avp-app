import type { AdminDailyPost, AdminPostProfile } from '../types/adminPosts';

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length === maxLines - 1) {
        // Fill remaining words into last line with ellipsis if needed
        const rest = [current, ...words.slice(i + 1)].join(' ');
        let trimmed = rest;
        while (trimmed.length > 3 && ctx.measureText(`${trimmed}...`).width > maxWidth) {
          trimmed = trimmed.slice(0, -1).trimEnd();
        }
        lines.push(trimmed === rest ? rest : `${trimmed}...`);
        return lines;
      }
    }
  }
  lines.push(current);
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

export async function renderDailyPostPng(
  post: AdminDailyPost,
  profile: AdminPostProfile,
  date: string,
): Promise<string> {
  if (typeof document === 'undefined') return '';
  const width = 1200;
  const height = 675;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const isAvp = profile === 'avp';
  const accent = isAvp ? '#F97316' : '#E10000';
  const accentSoft = isAvp ? 'rgba(249, 115, 22, 0.16)' : 'rgba(225, 0, 0, 0.18)';
  const accentBorder = isAvp ? 'rgba(249, 115, 22, 0.55)' : 'rgba(225, 0, 0, 0.6)';
  const handle = isAvp ? '@Avp100x' : '@toxicologyavp';
  const brandTitle = isAvp ? 'AVP100X LAB' : 'TOXICOLOGY ARCHIVE';

  // Background Obsidian Gradient
  const bgGrad = ctx.createLinearGradient(0, 0, width, height);
  bgGrad.addColorStop(0, '#050507');
  bgGrad.addColorStop(0.55, '#090D16');
  bgGrad.addColorStop(1, '#050507');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Subtle architectural grid
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= width; x += 60) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let y = 0; y <= height; y += 60) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  // Soft radial glow top-left
  const glow = ctx.createRadialGradient(180, 120, 20, 180, 120, 520);
  glow.addColorStop(0, accentSoft);
  glow.addColorStop(1, 'rgba(5, 5, 7, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  // Outer card frame
  drawRoundedRect(ctx, 36, 36, width - 72, height - 72, 28);
  ctx.fillStyle = 'rgba(13, 13, 18, 0.9)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Top accent bar inside frame
  ctx.fillStyle = accent;
  drawRoundedRect(ctx, 72, 68, 120, 6, 3);
  ctx.fill();

  // Top header row: Brand + Handle + Date/Slot
  ctx.font = '700 20px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillStyle = accent;
  ctx.fillText(`${brandTitle} · ${handle}`, 72, 114);

  const metaRight = `${date} · ${post.slotTime}`;
  ctx.font = '600 18px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillStyle = '#A1A1AA';
  const metaWidth = ctx.measureText(metaRight).width;
  ctx.fillText(metaRight, width - 72 - metaWidth, 114);

  // Focus topic pill
  const focusLabel = post.focusTopic.toUpperCase();
  ctx.font = '700 17px "JetBrains Mono", ui-monospace, monospace';
  const pillTextWidth = ctx.measureText(focusLabel).width;
  drawRoundedRect(ctx, 72, 142, pillTextWidth + 34, 38, 19);
  ctx.fillStyle = accentSoft;
  ctx.fill();
  ctx.strokeStyle = accentBorder;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(focusLabel, 89, 167);

  // Main Headline (Left Column)
  ctx.font = '800 50px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#FFFFFF';
  const headlineLines = wrapTextLines(ctx, post.cardHeadline, 690, 3);
  let yCursor = 250;
  for (const line of headlineLines) {
    ctx.fillText(line, 72, yCursor);
    yCursor += 62;
  }

  // Metric Callout Box (Right Column)
  const metricBoxX = 805;
  const metricBoxY = 200;
  const metricBoxW = 323;
  const metricBoxH = 220;
  drawRoundedRect(ctx, metricBoxX, metricBoxY, metricBoxW, metricBoxH, 22);
  ctx.fillStyle = '#070709';
  ctx.fill();
  ctx.strokeStyle = accentBorder;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.font = '700 17px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillStyle = accent;
  ctx.fillText(post.cardMetricLabel.slice(0, 22), metricBoxX + 28, metricBoxY + 52);

  ctx.font = '800 44px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#FFFFFF';
  const valLines = wrapTextLines(ctx, post.cardMetricValue, metricBoxW - 56, 2);
  let valY = metricBoxY + 120;
  for (const vLine of valLines) {
    ctx.fillText(vLine, metricBoxX + 28, valY);
    valY += 50;
  }

  // Takeaway bar near bottom
  drawRoundedRect(ctx, 72, 466, width - 144, 96, 18);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.font = '500 23px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#E4E4E7';
  const takeawayLines = wrapTextLines(ctx, post.cardTakeaway, width - 196, 2);
  let tY = 508;
  for (const tLine of takeawayLines) {
    ctx.fillText(tLine, 98, tY);
    tY += 32;
  }

  // Footer
  ctx.font = '600 17px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillStyle = '#A1A1AA';
  ctx.fillText('CROSSOVER · EVIDENCE BEFORE TRUST · HONEST "COULD NOT CHECK" POLICY', 72, 608);

  ctx.fillStyle = accent;
  const tagRight = handle;
  const tagW = ctx.measureText(tagRight).width;
  ctx.fillText(tagRight, width - 72 - tagW, 608);

  return canvas.toDataURL('image/png');
}

export function downloadPngDataUrl(dataUrl: string, filename: string): void {
  if (!dataUrl || typeof document === 'undefined') return;
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}
