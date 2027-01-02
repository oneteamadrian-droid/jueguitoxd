/**
 * Fallen Echo visual identity helpers (used by `enemiesLayer.ts` and `ySortedWorldLayer.ts`
 * in both `hybrid` and `canvas` backends). All color roles derive from `visualPalette.ts`.
 */
import type { EnemyEntity } from '../../core/types';
import type { World } from '../../core/World';
import { ANHEL_ECHO } from '../../data/fallenEchoes';
import { FALLEN_ECHO_NAMES, type FallenAllyId } from '../../data/squadAllies';
import { ACT1_LAMP_AMBER_HEX, ELEMENTAL_LIGHT_HEX, FIGURE_HEX, getPalette } from '../../data/visualPalette';
import {
  FALLEN_ECHO_ILSA_PULSE,
  FALLEN_ECHO_TEO_SATCHEL,
  type FallenEchoSatchelCharge,
} from '../../systems/fallenEchoSystem';
import { INK, lerp } from './drawUtils';

/** The colour each of them had. Violet, the one of the Rift, goes with all four. */
const TINT: Readonly<Record<FallenAllyId, string | null>> = { ilsa: ELEMENTAL_LIGHT_HEX.frost, teo: null, nadir: FIGURE_HEX.nameRim, anhel: ACT1_LAMP_AMBER_HEX };

/** Draws a wavering double ring under the feet, in the colour of whoever it is and the violet of the Rift. */
export function drawFallenEchoRimOverlay(
  ctx: CanvasRenderingContext2D,
  world: World,
  e: EnemyEntity,
  effClock: number,
  isHitFlash: boolean,
): void {
  if (!e.fallenEchoAllyId || isHitFlash) return;
  const palette = getPalette(world.room.biomeId);
  const primaryTint = TINT[e.fallenEchoAllyId] ?? palette.pickup;
  const violetTint = ELEMENTAL_LIGHT_HEX.void;
  const glitchPhase = Math.floor(effClock * 16) + e.id * 3;
  const jitterX = Math.sin(glitchPhase * 12.7) * 2.1;
  const jitterY = Math.cos(glitchPhase * 7.3) * 1.1;

  // On the floor: over the body it would cover the face, and the cut in the figure already says what it is.
  const footY = e.radius * 0.9;
  ctx.save();
  ctx.globalAlpha = 0.62;
  ctx.strokeStyle = violetTint;
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 4]);
  ctx.beginPath();
  ctx.ellipse(jitterX, footY + jitterY, e.radius * 1.55, e.radius * 0.62, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 0.78;
  ctx.strokeStyle = primaryTint;
  ctx.beginPath();
  ctx.ellipse(-jitterX * 0.5, footY, e.radius * 1.36, e.radius * 0.52, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

/** Draws Eco de Ilsa's active 1.0s frontal glitch-shield arc (140 degrees, radius 72): the open back is visible. */
export function drawFallenEchoIlsaPulse(
  ctx: CanvasRenderingContext2D,
  world: World,
  e: EnemyEntity,
): void {
  if (e.fallenEchoAllyId !== 'ilsa') return;
  const timer = e.fallenEchoState?.shieldTimer ?? 0;
  if (timer <= 0) return;

  const palette = getPalette(world.room.biomeId);
  const ratio = Math.min(1, timer / FALLEN_ECHO_ILSA_PULSE.durationSec);
  const pulseAngle = e.fallenEchoState?.shieldAngle ?? e.angle;

  const half = (FALLEN_ECHO_ILSA_PULSE.arcDeg * Math.PI) / 360;
  const r = FALLEN_ECHO_ILSA_PULSE.radius;
  ctx.save();
  ctx.globalAlpha = 0.14 + ratio * 0.14;
  ctx.fillStyle = ELEMENTAL_LIGHT_HEX.frost;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, r, pulseAngle - half, pulseAngle + half);
  ctx.closePath();
  ctx.fill();

  ctx.globalAlpha = 0.55 + ratio * 0.35;
  ctx.strokeStyle = ELEMENTAL_LIGHT_HEX.void;
  ctx.lineWidth = 2.4;
  ctx.setLineDash([7, 4]);
  ctx.beginPath();
  ctx.arc(0, 0, r, pulseAngle - half, pulseAngle + half);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.strokeStyle = palette.ui;
  ctx.lineWidth = 4.4;
  ctx.beginPath();
  ctx.arc(0, 0, r - 3, pulseAngle - half * 0.8, pulseAngle + half * 0.8);
  ctx.stroke();
  ctx.restore();
}

/** Draws the crisp glitching nameplate (`ECO DE ILSA`...) above affix badges. */
export function drawFallenEchoNameplate(
  ctx: CanvasRenderingContext2D,
  world: World,
  e: EnemyEntity,
  drawX: number,
  barTopY: number,
  hasAffixBadges: boolean,
  effClock: number,
): void {
  if (!e.fallenEchoAllyId) return;
  const palette = getPalette(world.room.biomeId);
  const primaryTint = TINT[e.fallenEchoAllyId] ?? palette.pickup;
  const violetTint = ELEMENTAL_LIGHT_HEX.void;
  const label = e.bossName ?? FALLEN_ECHO_NAMES[e.fallenEchoAllyId];
  const glitchTick = Math.sin(Math.floor(effClock * 14) * 9.3 + e.id);
  const glitchX = glitchTick > 0.65 ? 1.6 : glitchTick < -0.75 ? -1.4 : 0;

  ctx.save();
  ctx.font = '800 9.5px "JetBrains Mono", ui-monospace, monospace';
  const nw = ctx.measureText(label).width + 12;
  const nh = 14;
  const nx = drawX - nw * 0.5;
  const ny = hasAffixBadges ? barTopY - 32 : barTopY - 17;

  ctx.fillStyle = violetTint;
  ctx.globalAlpha = 0.45;
  ctx.fillRect(nx + glitchX + 1.5, ny + 1.5, nw, nh);
  ctx.globalAlpha = 1;
  ctx.fillStyle = palette.world;
  ctx.fillRect(nx, ny, nw, nh);
  ctx.strokeStyle = primaryTint;
  ctx.lineWidth = 1.4;
  ctx.strokeRect(nx, ny, nw, nh);
  ctx.fillStyle = palette.ui;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, drawX + glitchX * 0.4, ny + nh * 0.5 + 0.5);
  ctx.restore();
}

function drawSatchelCharge(
  ctx: CanvasRenderingContext2D,
  charge: FallenEchoSatchelCharge,
  rimColor: string,
  violetColor: string,
  dangerColor: string,
  clock: number,
): void {
  // The charge flies first; the warning ring only shrinks while the fuse burns on the ground.
  const elapsed = Math.max(0, charge.fuseTotal - charge.fuseRemaining);
  const flightSec = Math.min(FALLEN_ECHO_TEO_SATCHEL.flightSec, charge.fuseTotal);
  const flightT = Math.min(1, elapsed / Math.max(0.05, flightSec));
  const fuseSec = Math.max(0.05, charge.fuseTotal - flightSec);
  const progress = Math.max(0, Math.min(1, (elapsed - flightSec) / fuseSec));
  const cx = lerp(charge.startX, charge.targetX, flightT);
  const cy = lerp(charge.startY, charge.targetY, flightT);
  const arcZ = Math.sin(flightT * Math.PI) * 28;
  const blink = 0.45 + 0.55 * Math.sin(clock * 28);

  ctx.save();
  ctx.strokeStyle = violetColor;
  ctx.globalAlpha = 0.3 + progress * 0.45;
  ctx.lineWidth = 1.8;
  ctx.setLineDash([6, 4]);
  ctx.beginPath();
  ctx.arc(charge.targetX, charge.targetY, charge.radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.globalAlpha = 0.6 + blink * 0.35;
  ctx.strokeStyle = dangerColor;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(charge.targetX, charge.targetY, Math.max(6, charge.radius * (1 - progress)), 0, Math.PI * 2);
  ctx.stroke();

  ctx.globalAlpha = 1;
  ctx.translate(cx, cy - arcZ);
  ctx.fillStyle = INK;
  ctx.strokeStyle = rimColor;
  ctx.lineWidth = 2;
  ctx.fillRect(-5.5, -4, 11, 8);
  ctx.strokeRect(-5.5, -4, 11, 8);
  ctx.fillStyle = violetColor;
  ctx.fillRect(-2, -1.5, 4, 3);
  ctx.restore();
}

/** A name of Anhel's list: a pool of his lantern that closes, with the name inside. When the ring gets to the name, it is said. */
function drawListLight(ctx: CanvasRenderingContext2D, light: FallenEchoSatchelCharge, name: string, dangerColor: string, textColor: string): void {
  const left = Math.max(0, Math.min(1, light.fuseRemaining / Math.max(0.05, light.fuseTotal)));
  const isStill = light.fuseRemaining <= ANHEL_ECHO.yoursLockSec;
  const { targetX: x, targetY: y, radius } = light;
  ctx.save();
  const pool = ctx.createRadialGradient(x, y, 0, x, y, radius);
  pool.addColorStop(0, `${ACT1_LAMP_AMBER_HEX}66`);
  pool.addColorStop(1, `${ACT1_LAMP_AMBER_HEX}10`);
  ctx.globalAlpha = 0.5 + (1 - left) * 0.5;
  ctx.fillStyle = pool;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = isStill ? dangerColor : ELEMENTAL_LIGHT_HEX.void;
  ctx.lineWidth = isStill ? 2.6 : 1.8;
  if (!isStill) ctx.setLineDash([6, 4]);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 0.95;
  ctx.strokeStyle = dangerColor;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(x, y, Math.max(10, radius * left), 0, Math.PI * 2);
  ctx.stroke();
  ctx.font = '800 13px "JetBrains Mono", ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 4;
  ctx.strokeStyle = INK;
  // Under whoever is standing in it, or their own body would hide it.
  ctx.strokeText(name, x, y + 30);
  ctx.fillStyle = textColor;
  ctx.fillText(name, x, y + 30);
  ctx.restore();
}

/** Renders what the echoes leave on the floor, in both `hybrid` and `canvas`. */
export function drawFallenEchoCharges(
  ctx: CanvasRenderingContext2D,
  world: World,
  pulseClock: number,
): void {
  const charges = world.runtime.fallenEcho?.pendingCharges;
  if (!charges || charges.length === 0) return;
  const palette = getPalette(world.room.biomeId);
  for (let i = 0; i < charges.length; i++) {
    const { name } = charges[i];
    if (name !== undefined) {
      drawListLight(ctx, charges[i], name, palette.danger, palette.ui);
      continue;
    }
    drawSatchelCharge(
      ctx,
      charges[i],
      palette.pickup,
      ELEMENTAL_LIGHT_HEX.void,
      palette.danger,
      pulseClock,
    );
  }
}
