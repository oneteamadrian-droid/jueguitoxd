import type { World } from '../../core/World';
import { ILSA_SHIELD_PULSE, SQUAD_ALLY_MAP, type SquadAllyId } from '../../data/squadAllies';
import { ELEMENTAL_LIGHT_HEX, getPalette } from '../../data/visualPalette';
import type { SquadAllyRunState, SquadSatchelCharge } from '../../systems/squadAllySystem';
import { drawBakedBody } from '../atlas/actorAtlas';
import { queueLiveActor } from '../atlas/actorFrameQueue';
import { STANDARD_CELL, type BakedBody } from '../atlas/bakedBody';
import { drawAnchoredShadow } from '../depth/depth25DMetrics';
import { INK, lerp } from './drawUtils';

function drawSquadSatchelCharge(
  ctx: CanvasRenderingContext2D,
  charge: SquadSatchelCharge,
  rimColor: string,
  dangerColor: string,
  clock: number,
): void {
  const progress = Math.max(0, Math.min(1, 1 - charge.fuseRemaining / Math.max(0.05, charge.fuseTotal)));
  const flightT = Math.min(1, progress / 0.45);
  const cx = lerp(charge.startX, charge.targetX, flightT);
  const cy = lerp(charge.startY, charge.targetY, flightT);
  const arcZ = Math.sin(flightT * Math.PI) * 26;
  const blink = 0.45 + 0.55 * Math.sin(clock * 26);

  ctx.save();
  ctx.strokeStyle = rimColor;
  ctx.globalAlpha = 0.24 + progress * 0.42;
  ctx.lineWidth = 1.6;
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.arc(charge.targetX, charge.targetY, charge.radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.globalAlpha = 0.55 + blink * 0.35;
  ctx.strokeStyle = dangerColor;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(charge.targetX, charge.targetY, Math.max(6, charge.radius * (1 - progress)), 0, Math.PI * 2);
  ctx.stroke();

  ctx.globalAlpha = 1;
  ctx.translate(cx, cy - arcZ);
  ctx.fillStyle = INK;
  ctx.strokeStyle = rimColor;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.rect(-5, -4, 10, 8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = dangerColor;
  ctx.fillRect(-2, -1.5, 4, 3);
  ctx.restore();
}

interface AllyPicture {
  readonly id: SquadAllyId;
  readonly rimColor: string;
  readonly bodyColor: string;
  readonly uiColor: string;
}

function paintAlly(ctx: CanvasRenderingContext2D, { id, rimColor, bodyColor, uiColor }: AllyPicture, _clock: number, facing: number): void {
  ctx.fillStyle = bodyColor;
  ctx.strokeStyle = rimColor;
  ctx.lineWidth = 2.4;

  if (id === 'ilsa') {
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.lineTo(12, -8);
    ctx.lineTo(13, 8);
    ctx.lineTo(0, 13);
    ctx.lineTo(-13, 8);
    ctx.lineTo(-12, -8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = rimColor;
    ctx.fillRect(-7, -6, 14, 4);
    ctx.save();
    ctx.rotate(facing);
    ctx.fillStyle = bodyColor;
    ctx.strokeStyle = rimColor;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(11, -12);
    ctx.lineTo(18, -8);
    ctx.lineTo(18, 8);
    ctx.lineTo(11, 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = uiColor;
    ctx.fillRect(13, -6, 2.5, 12);
    ctx.restore();
  } else {
    ctx.beginPath();
    ctx.moveTo(-10, -12);
    ctx.lineTo(10, -12);
    ctx.lineTo(11, 10);
    ctx.lineTo(-11, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = rimColor;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(7, -12);
    ctx.lineTo(11, -21);
    ctx.stroke();
    ctx.fillStyle = rimColor;
    ctx.beginPath();
    ctx.arc(-4.5, -4, 3.2, 0, Math.PI * 2);
    ctx.arc(4.5, -4, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = uiColor;
    ctx.fillRect(-7, 3, 14, 3);
  }
}

/** Allies have a single pose; only Ilsa's shield follows where she looks. */
function describeAlly(p: AllyPicture): BakedBody<AllyPicture> {
  return {
    key: `ally|${p.id}|${p.rimColor}|${p.bodyColor}|${p.uiColor}`,
    cell: STANDARD_CELL,
    frames: 1,
    loopSec: 1,
    facings: p.id === 'ilsa' ? 32 : 1,
    glow: [],
    paint: paintAlly,
  };
}

/** Renders the active Act 1 squad ally (Ilsa or Teo) with allied rim tint, ability VFX, and callsign tag. */
export function drawSquadAlly(
  ctx: CanvasRenderingContext2D,
  world: World,
  squadState: SquadAllyRunState,
  alpha: number,
  pulseClock: number,
): void {
  const palette = getPalette(world.room.biomeId);
  const teoRim = palette.pickup;
  for (let i = 0; i < squadState.pendingCharges.length; i++) {
    drawSquadSatchelCharge(ctx, squadState.pendingCharges[i], teoRim, palette.danger, pulseClock);
  }

  const ally = squadState.activeAlly;
  if (!ally) return;
  const def = SQUAD_ALLY_MAP[ally.id];
  const rimColor = def.rimTint === 'cyan' ? ELEMENTAL_LIGHT_HEX.frost : palette.pickup;
  const ax = lerp(ally.prevX, ally.x, alpha);
  const ay = lerp(ally.prevY, ally.y, alpha);
  const bob = Math.abs(Math.sin(ally.bobPhase)) * 2.4;

  ctx.save();
  ctx.translate(ax, ay);

  // Ground shadow + unmistakable allied rim halo ring
  drawAnchoredShadow(ctx, 0, ally.radius * 0.92, ally.radius * 1.15, ally.radius * 0.45, bob, 0.74);
  ctx.strokeStyle = rimColor;
  ctx.globalAlpha = 0.78;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, ally.radius * 0.9, ally.radius * 1.38, ally.radius * 0.56, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Ilsa active directional shield pulse (radius 72)
  if (ally.id === 'ilsa' && ally.shieldPulseTimer > 0) {
    const ratio = Math.min(1, ally.shieldPulseTimer / ILSA_SHIELD_PULSE.durationSec);
    ctx.save();
    ctx.globalAlpha = 0.16 + ratio * 0.16;
    ctx.fillStyle = rimColor;
    ctx.beginPath();
    ctx.arc(0, 0, ILSA_SHIELD_PULSE.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.52 + ratio * 0.4;
    ctx.strokeStyle = rimColor;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, ILSA_SHIELD_PULSE.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 5;
    ctx.strokeStyle = palette.ui;
    ctx.beginPath();
    ctx.arc(0, 0, ILSA_SHIELD_PULSE.radius - 3, ally.shieldPulseAngle - 1.1, ally.shieldPulseAngle + 1.1);
    ctx.stroke();
    ctx.restore();
  }

  // Distinct allied silhouette (never reads as enemy)
  ctx.save();
  ctx.translate(0, -bob);
  const picture: AllyPicture = { id: ally.id, rimColor, bodyColor: palette.world, uiColor: palette.ui };
  const place = { x: ax, y: ay - bob, scaleX: 1, scaleY: 1, clock: 0, facing: ally.facing };
  if (!drawBakedBody(ctx, describeAlly(picture), picture, ally, place)) {
    paintAlly(ctx, picture, 0, ally.facing);
    queueLiveActor(ax, ay - bob, ally.radius * 1.5);
  }
  ctx.restore();

  // Crisp small callsign tag (`ILSA` / `TEO`)
  ctx.textAlign = 'center';
  ctx.font = '700 9.5px "JetBrains Mono", ui-monospace, monospace';
  ctx.lineWidth = 3.4;
  ctx.strokeStyle = INK;
  ctx.strokeText(def.callsign, 0, -ally.radius - 13);
  ctx.fillStyle = rimColor;
  ctx.fillText(def.callsign, 0, -ally.radius - 13);

  ctx.restore();
}
