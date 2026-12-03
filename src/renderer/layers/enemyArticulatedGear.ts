import type { EnemyEntity } from '../../core/types';
import { INK } from './drawUtils';

const shadeCache = new Map<string, string>();

/** Deterministic multi-plane color shading (cached per key, zero regex allocations). */
export function shadeHex(hex: string, delta: number): string {
  const key = `${hex}:${delta}`;
  const cached = shadeCache.get(key);
  if (cached) return cached;
  if (!hex.startsWith('#') || hex.length !== 7) return hex;
  const num = parseInt(hex.slice(1), 16);
  if (Number.isNaN(num)) return hex;
  const r = Math.max(0, Math.min(255, ((num >> 16) & 255) + delta));
  const g = Math.max(0, Math.min(255, ((num >> 8) & 255) + delta));
  const b = Math.max(0, Math.min(255, (num & 255) + delta));
  const out = `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
  shadeCache.set(key, out);
  return out;
}

/**
 * Physical Elite ornamentation & body-integrated affix modules (never cheap floating text alone):
 * - Ornate bronze/crimson crown + broad riveted pauldrons
 * - Voltaic: twin copper induction coils with crackling arc filament
 * - Berserker: crimson furnace vents & dorsal fury spikes
 * - Splitter: unstable pulsing lime bio-core with containment ribs
 * - Bastion: twin hexagonal flanking shield emitters
 */
export function drawElitePhysicalGear(
  ctx: CanvasRenderingContext2D,
  e: EnemyEntity,
  r: number,
  clock: number,
  isHitFlash: boolean,
): void {
  if (!e.isElite && !e.eliteAffix) return;
  const affix = e.eliteAffix;
  const bronze = isHitFlash ? '#ffffff' : '#c9973e';
  const bronzeDark = isHitFlash ? '#ffffff' : '#7c531b';
  const crimson = isHitFlash ? '#ffffff' : '#d92638';

  ctx.save();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.2;

  // Broad ornate Elite pauldrons bolted onto shoulders
  if (e.isElite) {
    for (const side of [-1, 1]) {
      ctx.fillStyle = bronzeDark;
      ctx.beginPath();
      ctx.moveTo(side * (r * 0.56), -r * 0.42);
      ctx.lineTo(side * (r * 1.16), -r * 0.2);
      ctx.lineTo(side * (r * 1.06), r * 0.24);
      ctx.lineTo(side * (r * 0.62), r * 0.14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Lit bevel trim on pauldron upper ridge
      if (!isHitFlash) {
        ctx.fillStyle = bronze;
        ctx.beginPath();
        ctx.moveTo(side * (r * 0.6), -r * 0.36);
        ctx.lineTo(side * (r * 1.08), -r * 0.18);
        ctx.lineTo(side * (r * 0.96), -r * 0.04);
        ctx.lineTo(side * (r * 0.62), -r * 0.14);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Gothic bronze/crimson crown above head
    const cy = -r * 1.02;
    ctx.fillStyle = bronze;
    ctx.beginPath();
    ctx.moveTo(-9, cy + 2);
    ctx.lineTo(-10, cy - 8);
    ctx.lineTo(-4.5, cy - 3);
    ctx.lineTo(0, cy - 11);
    ctx.lineTo(4.5, cy - 3);
    ctx.lineTo(10, cy - 8);
    ctx.lineTo(9, cy + 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (!isHitFlash) {
      ctx.fillStyle = crimson;
      ctx.fillRect(-2, cy - 5, 4, 4);
    }
  }

  // Affix-specific physical body attachments
  if (affix === 'voltaic') {
    const spark = Math.sin(clock * 28 + e.id);
    for (const side of [-1, 1]) {
      const cx = side * (r * 0.78);
      const cy = -r * 0.76;
      ctx.fillStyle = isHitFlash ? '#ffffff' : '#b45309';
      ctx.fillRect(cx - 3, cy - 8, 6, 10);
      ctx.strokeRect(cx - 3, cy - 8, 6, 10);
      if (!isHitFlash) {
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(cx - 2, cy - 10, 4, 3);
      }
    }
    if (!isHitFlash) {
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-r * 0.78, -r * 0.76 - 8);
      ctx.lineTo(-r * 0.25, -r * 0.95 + spark * 3);
      ctx.lineTo(r * 0.25, -r * 0.85 - spark * 3);
      ctx.lineTo(r * 0.78, -r * 0.76 - 8);
      ctx.stroke();
    }
  } else if (affix === 'berserker') {
    const rage = e.eliteTriggered ? 1.35 : 1;
    const pulse = 0.7 + 0.3 * Math.sin(clock * (e.eliteTriggered ? 20 : 8));
    for (const side of [-1, 1]) {
      ctx.fillStyle = isHitFlash ? '#ffffff' : '#7f1d1d';
      ctx.beginPath();
      ctx.moveTo(side * (r * 0.52), -r * 0.55);
      ctx.lineTo(side * (r * 1.15 * rage), -r * 0.92 * rage);
      ctx.lineTo(side * (r * 0.85), -r * 0.28);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    if (!isHitFlash) {
      ctx.globalAlpha = 0.65 * pulse;
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = e.eliteTriggered ? 2.6 : 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.18, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (affix === 'splitter') {
    const throb = 1 + Math.sin(clock * 11 + e.id) * 0.16;
    ctx.fillStyle = isHitFlash ? '#ffffff' : '#84cc16';
    ctx.beginPath();
    ctx.arc(0, r * 0.12, Math.max(4.5, r * 0.28) * throb, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    if (!isHitFlash) {
      ctx.fillStyle = '#ecfccb';
      ctx.fillRect(-2, r * 0.12 - 2, 4, 4);
    }
  } else if (affix === 'bastion') {
    for (const side of [-1, 1]) {
      ctx.fillStyle = isHitFlash ? '#ffffff' : '#1e3a5f';
      ctx.beginPath();
      ctx.moveTo(side * (r * 0.96), -r * 0.45);
      ctx.lineTo(side * (r * 1.24), -r * 0.18);
      ctx.lineTo(side * (r * 1.24), r * 0.36);
      ctx.lineTo(side * (r * 0.96), r * 0.56);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      if (!isHitFlash) {
        ctx.fillStyle = '#60a5fa';
        ctx.fillRect(side * (r * 1.07) - 1.2, -r * 0.18, 2.4, r * 0.42);
      }
    }
  }
  ctx.restore();
}
