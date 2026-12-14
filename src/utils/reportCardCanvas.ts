import { ASSETS } from '../tokens';
import type { ScanResult, ScanVerdict, StageStatus } from '../types/screening';
import { formatVerdictLabel } from './labScanner';

export type ReportCardVariant = '1200x630' | '1080x1080';

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawCrownVector(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color = '#E10000',
): void {
  ctx.save();
  ctx.translate(x, y);
  const scale = size / 24;
  ctx.scale(scale, scale);
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(3, 18);
  ctx.lineTo(5, 8);
  ctx.lineTo(10, 13);
  ctx.lineTo(12, 5);
  ctx.lineTo(14, 13);
  ctx.lineTo(19, 8);
  ctx.lineTo(21, 18);
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
}

function drawStageIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  status: StageStatus,
): void {
  const palette: Record<StageStatus, { stroke: string; fill: string }> = {
    pass: { stroke: '#34D399', fill: 'rgba(16, 185, 129, 0.14)' },
    warn: { stroke: '#FBBF24', fill: 'rgba(245, 158, 11, 0.14)' },
    fail: { stroke: '#FF554A', fill: 'rgba(225, 0, 0, 0.18)' },
    unknown: { stroke: '#A3A3A3', fill: 'rgba(163, 163, 163, 0.12)' },
  };
  const colors = palette[status];

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fillStyle = colors.fill;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = colors.stroke;
  ctx.stroke();

  ctx.strokeStyle = colors.stroke;
  ctx.fillStyle = colors.stroke;
  ctx.lineWidth = 2.5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (status === 'pass') {
    ctx.beginPath();
    ctx.moveTo(cx - radius * 0.42, cy + radius * 0.02);
    ctx.lineTo(cx - radius * 0.1, cy + radius * 0.34);
    ctx.lineTo(cx + radius * 0.44, cy - radius * 0.32);
    ctx.stroke();
  } else if (status === 'fail') {
    const d = radius * 0.34;
    ctx.beginPath();
    ctx.moveTo(cx - d, cy - d);
    ctx.lineTo(cx + d, cy + d);
    ctx.moveTo(cx + d, cy - d);
    ctx.lineTo(cx - d, cy + d);
    ctx.stroke();
  } else if (status === 'warn') {
    ctx.beginPath();
    ctx.moveTo(cx, cy - radius * 0.42);
    ctx.lineTo(cx, cy + radius * 0.1);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy + radius * 0.36, 1.8, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.font = `700 ${Math.round(radius * 1.05)}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('?', cx, cy + 1);
  }
  ctx.restore();
}

function loadImageSafe(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function verdictPalette(verdict: ScanVerdict): {
  stroke: string;
  bg: string;
  text: string;
} {
  switch (verdict) {
    case 'SAFE_LOOKING':
      return {
        stroke: '#34D399',
        bg: 'rgba(16, 185, 129, 0.14)',
        text: '#6EE7B7',
      };
    case 'TOXIC':
      return {
        stroke: '#E10000',
        bg: 'rgba(225, 0, 0, 0.18)',
        text: '#FF554A',
      };
    case 'UNVERIFIED':
    default:
      return {
        stroke: '#FBBF24',
        bg: 'rgba(245, 158, 11, 0.14)',
        text: '#FCD34D',
      };
  }
}

export async function renderReportCardToDataUrl(params: {
  scan: ScanResult;
  tokenName: string;
  tokenSymbol: string;
  variant: ReportCardVariant;
}): Promise<{ dataUrl: string; blob: Blob | null }> {
  const { scan, tokenName, tokenSymbol, variant } = params;
  const width = variant === '1200x630' ? 1200 : 1080;
  const height = variant === '1200x630' ? 630 : 1080;
  const isSquare = variant === '1080x1080';

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { dataUrl: '', blob: null };
  }

  // Background obsidian + subtle crimson radial glow & grid
  ctx.fillStyle = '#050505';
  ctx.fillRect(0, 0, width, height);

  const glow = ctx.createRadialGradient(
    width * 0.85,
    height * 0.15,
    20,
    width * 0.85,
    height * 0.15,
    width * 0.55,
  );
  glow.addColorStop(0, 'rgba(225, 0, 0, 0.18)');
  glow.addColorStop(1, 'rgba(225, 0, 0, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  // Faint crimson architectural grid
  ctx.strokeStyle = 'rgba(225, 0, 0, 0.08)';
  ctx.lineWidth = 1;
  for (let x = 0; x < width; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let y = 0; y < height; y += 48) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  // Outer crimson-bordered card frame
  const pad = isSquare ? 48 : 36;
  drawRoundedRect(ctx, pad, pad, width - pad * 2, height - pad * 2, 28);
  ctx.fillStyle = 'rgba(14, 14, 14, 0.92)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#2A2A2A';
  ctx.stroke();

  // Top Header: Crown + Brand + Chain chip
  const innerX = pad + 40;
  const innerRight = width - pad - 40;
  const topY = pad + 38;

  drawCrownVector(ctx, innerX, topY, 32, '#E10000');
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 22px "Space Grotesk", sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('TOXICOLOGY ARCHIVE · DIAGNOSTIC LAB', innerX + 44, topY + 17);

  // Chain badge top right
  const chainLabel = scan.chain.toUpperCase();
  ctx.font = '600 16px "JetBrains Mono", monospace';
  const chainWidth = ctx.measureText(chainLabel).width + 32;
  drawRoundedRect(ctx, innerRight - chainWidth, topY, chainWidth, 34, 17);
  ctx.fillStyle = '#161616';
  ctx.fill();
  ctx.strokeStyle = '#E10000';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#FF554A';
  ctx.textAlign = 'center';
  ctx.fillText(chainLabel, innerRight - chainWidth / 2, topY + 18);
  ctx.textAlign = 'left';

  // Mascot Avatar Badge
  const mascotImg = await loadImageSafe(ASSETS.mascotAvatar);
  const avatarSize = isSquare ? 140 : 116;
  const avatarX = innerRight - avatarSize;
  const avatarY = topY + (isSquare ? 72 : 58);

  ctx.save();
  ctx.beginPath();
  ctx.arc(avatarX + avatarSize / 2, avatarY + avatarSize / 2, avatarSize / 2 + 4, 0, Math.PI * 2);
  ctx.fillStyle = '#050505';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#E10000';
  ctx.stroke();

  if (mascotImg) {
    ctx.beginPath();
    ctx.arc(avatarX + avatarSize / 2, avatarY + avatarSize / 2, avatarSize / 2, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(mascotImg, avatarX, avatarY, avatarSize, avatarSize);
  } else {
    drawCrownVector(ctx, avatarX + avatarSize * 0.25, avatarY + avatarSize * 0.25, avatarSize * 0.5, '#E10000');
  }
  ctx.restore();

  // Token Name & Ticker
  const titleY = topY + (isSquare ? 102 : 84);
  const displayName = tokenName || tokenSymbol || scan.input;
  const truncatedName =
    displayName.length > 22 ? `${displayName.slice(0, 21)}…` : displayName;
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 ${isSquare ? 52 : 46}px "Space Grotesk", sans-serif`;
  ctx.fillText(truncatedName, innerX, titleY);

  ctx.fillStyle = '#A3A3A3';
  ctx.font = '500 20px "JetBrains Mono", monospace';
  const subLine =
    tokenSymbol && tokenSymbol !== displayName
      ? `$${tokenSymbol} · ${scan.input.slice(0, 42)}`
      : scan.input.slice(0, 46);
  ctx.fillText(subLine, innerX, titleY + (isSquare ? 52 : 44));

  // Verdict Badge + Score Panel
  const verdictY = titleY + (isSquare ? 105 : 88);
  const vPal = verdictPalette(scan.verdict);
  const verdictText = formatVerdictLabel(scan.verdict);
  const scoreText = scan.score !== null ? `SCORE ${scan.score}/100` : 'SCORE N/A';

  ctx.font = '700 24px "Space Grotesk", sans-serif';
  const vWidth = ctx.measureText(verdictText).width + 52;
  drawRoundedRect(ctx, innerX, verdictY, vWidth, 54, 27);
  ctx.fillStyle = vPal.bg;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = vPal.stroke;
  ctx.stroke();
  ctx.fillStyle = vPal.text;
  ctx.fillText(verdictText, innerX + 26, verdictY + 28);

  // Score pill beside Verdict
  ctx.font = '600 20px "JetBrains Mono", monospace';
  const sWidth = ctx.measureText(scoreText).width + 44;
  drawRoundedRect(ctx, innerX + vWidth + 16, verdictY, sWidth, 54, 27);
  ctx.fillStyle = '#161616';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#2A2A2A';
  ctx.stroke();
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(scoreText, innerX + vWidth + 38, verdictY + 28);

  // Rules version pill beside Score
  const rulesText = `RULES v${scan.rulesVersion || '1.2.0'}`;
  ctx.font = '600 16px "JetBrains Mono", monospace';
  const rWidth = ctx.measureText(rulesText).width + 32;
  drawRoundedRect(ctx, innerX + vWidth + 16 + sWidth + 14, verdictY + 7, rWidth, 40, 20);
  ctx.fillStyle = '#0E0E0E';
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = '#333333';
  ctx.stroke();
  ctx.fillStyle = '#D4D4D4';
  ctx.fillText(rulesText, innerX + vWidth + 16 + sWidth + 30, verdictY + 28);

  // 5 Stage Statuses Grid/Row with Status Icons
  const stages = scan.stages.slice(0, 5);
  const stagesTop = verdictY + (isSquare ? 96 : 80);

  if (isSquare) {
    const rowH = 92;
    const cardW = innerRight - innerX;
    stages.forEach((st, idx) => {
      const ry = stagesTop + idx * (rowH + 14);
      drawRoundedRect(ctx, innerX, ry, cardW, rowH, 16);
      ctx.fillStyle = '#161616';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#2A2A2A';
      ctx.stroke();

      drawStageIcon(ctx, innerX + 38, ry + rowH / 2, 20, st.status);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 21px "Space Grotesk", sans-serif';
      ctx.fillText(st.name, innerX + 76, ry + 32);

      ctx.fillStyle = '#B3B3B3';
      ctx.font = '400 16px "JetBrains Mono", monospace';
      const ev = st.evidence.length > 68 ? `${st.evidence.slice(0, 67)}…` : st.evidence;
      ctx.fillText(ev, innerX + 76, ry + 62);
    });
  } else {
    const gap = 14;
    const totalW = innerRight - innerX;
    const cardW = (totalW - gap * 4) / 5;
    const cardH = 162;

    stages.forEach((st, idx) => {
      const cx = innerX + idx * (cardW + gap);
      drawRoundedRect(ctx, cx, stagesTop, cardW, cardH, 16);
      ctx.fillStyle = '#161616';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#2A2A2A';
      ctx.stroke();

      drawStageIcon(ctx, cx + 32, stagesTop + 34, 18, st.status);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 16px "Space Grotesk", sans-serif';
      const shortName = st.name.replace(/^\d+\s+/, '');
      ctx.fillText(shortName.slice(0, 16), cx + 16, stagesTop + 78);

      ctx.fillStyle = '#B3B3B3';
      ctx.font = '500 13px "JetBrains Mono", monospace';
      ctx.fillText(st.status.toUpperCase(), cx + 16, stagesTop + 104);

      const snippet =
        st.evidence.length > 22 ? `${st.evidence.slice(0, 21)}…` : st.evidence;
      ctx.fillStyle = '#A3A3A3';
      ctx.font = '400 12px "JetBrains Mono", monospace';
      ctx.fillText(snippet, cx + 16, stagesTop + 134);
    });
  }

  // Bottom Footer: Timestamp + "Not financial advice"
  const footerY = height - pad - 34;
  ctx.strokeStyle = '#2A2A2A';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(innerX, footerY - 26);
  ctx.lineTo(innerRight, footerY - 26);
  ctx.stroke();

  ctx.fillStyle = '#B3B3B3';
  ctx.font = '500 15px "JetBrains Mono", monospace';
  ctx.fillText(
    `Scanned: ${new Date(scan.scannedAt).toUTCString()} · Rules v${scan.rulesVersion || '1.2.0'}`,
    innerX,
    footerY,
  );

  ctx.fillStyle = '#FF554A';
  ctx.textAlign = 'right';
  ctx.font = '700 15px "JetBrains Mono", monospace';
  ctx.fillText('Not financial advice · Verify independently', innerRight, footerY);
  ctx.textAlign = 'left';

  const dataUrl = canvas.toDataURL('image/png');
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/png'),
  );

  return { dataUrl, blob };
}
