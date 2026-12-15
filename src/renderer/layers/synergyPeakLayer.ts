/**
 * Dedicated Canvas2D audiovisual presentation layer for Tier-6 Run Fantasy Peak Moments.
 * Draws a crisp rotating kinetic sigil ring around any player in Peak Moment state
 * and a brief non-obstructive screen-edge harmonic rim flare on ignition.
 */
import type { World } from '../../core/World';
import { RUN_FANTASY_MAP } from '../../data/runFantasies';

export interface PeakVisualBurstState {
  color: string;
  label: string;
  flashSec: number;
  maxFlashSec: number;
}

/** World-space rotating sacred/Y2K kinetic sigil around players with an active Peak Moment. */
export function drawPeakMomentWorldVfx(
  ctx: CanvasRenderingContext2D,
  world: World,
  alpha: number,
  pulseClock: number,
): void {
  const bySlot = world.runtime.synergyBySlot;
  if (!bySlot) return;

  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    if (p.hp <= 0) continue;
    const peak = bySlot[p.slot]?.activePeak;
    if (!peak || peak.remainingSec <= 0) continue;

    const def = RUN_FANTASY_MAP[peak.fantasyId];
    const px = p.prevX + (p.x - p.prevX) * alpha;
    const py = p.prevY + (p.y - p.prevY) * alpha;
    const progress = Math.max(0, Math.min(1, peak.remainingSec / Math.max(0.1, peak.durationSec)));
    const radius = p.radius + 26 + Math.sin(pulseClock * 9) * 3.5;

    ctx.save();
    ctx.translate(px, py);

    // Subtle glowing ground aura wash (low alpha so enemy bullets remain 100% readable)
    const grad = ctx.createRadialGradient(0, 0, p.radius * 0.4, 0, 0, radius + 14);
    grad.addColorStop(0, `${def.accentColor}26`);
    grad.addColorStop(0.7, `${def.accentColor}12`);
    grad.addColorStop(1, `${def.accentColor}00`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, radius + 14, 0, Math.PI * 2);
    ctx.fill();

    // Outer duration arc ring
    ctx.strokeStyle = def.accentColor;
    ctx.lineWidth = 2.6;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.arc(0, 0, radius, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * progress);
    ctx.stroke();

    // Rotating 6-spoke kinetic reticle ticks
    ctx.rotate(pulseClock * 2.4);
    ctx.lineWidth = 1.8;
    ctx.globalAlpha = 0.72;
    for (let k = 0; k < 6; k++) {
      const a = (k * Math.PI) / 3;
      const r0 = radius - 6;
      const r1 = radius + 6;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
      ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
      ctx.stroke();
    }

    // Counter-rotating inner diamond sigil
    ctx.rotate(-pulseClock * 4.8);
    ctx.globalAlpha = 0.48;
    ctx.lineWidth = 1.4;
    const inner = p.radius + 13;
    ctx.beginPath();
    ctx.moveTo(0, -inner);
    ctx.lineTo(inner, 0);
    ctx.lineTo(0, inner);
    ctx.lineTo(-inner, 0);
    ctx.closePath();
    ctx.stroke();

    ctx.restore();
  }
}

/** Screen-space edge rim flare on Peak Moment ignition & sustained subtle border pulse. */
export function drawPeakMomentEdgeFlare(
  ctx: CanvasRenderingContext2D,
  world: World,
  burst: PeakVisualBurstState | null,
  viewportWidth: number,
  viewportHeight: number,
  pulseClock: number,
): void {
  const localPeak = world.runtime.synergyBySlot?.[world.localSlot]?.activePeak;
  const flashRatio = burst && burst.flashSec > 0 ? burst.flashSec / Math.max(0.05, burst.maxFlashSec) : 0;
  if (!localPeak && flashRatio <= 0) return;

  const color = localPeak ? RUN_FANTASY_MAP[localPeak.fantasyId].accentColor : burst?.color ?? '#fde047';
  const rimAlpha = Math.min(0.42, (localPeak ? 0.14 + Math.sin(pulseClock * 8) * 0.04 : 0) + flashRatio * 0.28);

  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 4 + flashRatio * 8;
  ctx.globalAlpha = rimAlpha;
  ctx.strokeRect(2, 2, Math.max(1, viewportWidth - 4), Math.max(1, viewportHeight - 4));

  // Brief high-contrast corner brackets during ignition flash
  if (flashRatio > 0.05) {
    const len = 36 + flashRatio * 24;
    ctx.lineWidth = 3;
    ctx.globalAlpha = Math.min(0.85, flashRatio * 0.9);
    const corners: ReadonlyArray<[number, number, number, number]> = [
      [14, 14, 1, 1],
      [viewportWidth - 14, 14, -1, 1],
      [14, viewportHeight - 14, 1, -1],
      [viewportWidth - 14, viewportHeight - 14, -1, -1],
    ];
    for (let i = 0; i < corners.length; i++) {
      const [cx, cy, sx, sy] = corners[i];
      ctx.beginPath();
      ctx.moveTo(cx + sx * len, cy);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx, cy + sy * len);
      ctx.stroke();
    }
  }
  ctx.restore();
}
