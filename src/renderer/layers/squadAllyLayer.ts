import type { World } from '../../core/World';
import { ILSA_SHIELD_PULSE, SQUAD_ALLY_MAP, SQUAD_ALLY_WOUND_RULES } from '../../data/squadAllies';
import { ELEMENTAL_LIGHT_HEX, FIGURE_HEX, getPalette, HEAL_HEX } from '../../data/visualPalette';
import type { SquadAllyEntity, SquadAllyRunState, SquadAllyWound, SquadSatchelCharge } from '../../systems/squadAllyTypes';
import { FOOT_RATIO } from '../atlas/compactActor';
import { drawFigure, figureTopPx } from '../atlas/figureBodies';
import { drawAnchoredShadow } from '../depth/depth25DMetrics';
import { personLook } from '../figures/allyFigures';
import { ALLY_FIGURES } from '../figures/allyRoster';
import { walkPose, type PoseState } from '../figures/figurePose';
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

/** The fall both of them already have, held where the knees are on the floor. No picture of its own. */
const KNEEL: PoseState = { pose: 'fall', clock: 0.4 };
const HIT_SEC = 0.16;
/** From this aguante down it walks bent: the only warning before it falls. */
const HURT_AGUANTE = 2;

/** What the wound makes of anybody of ours, or null when it leaves them as they were. */
export function resolveWoundPose(wound: SquadAllyWound): PoseState | null {
  if (wound.state === 'wounded') return KNEEL;
  const sinceHit = SQUAD_ALLY_WOUND_RULES.hitInvulnSec - wound.invulnTimer;
  return wound.invulnTimer > 0 && sinceHit < HIT_SEC ? { pose: 'hit', clock: sinceHit / HIT_SEC } : null;
}

/** Pose of an ally, read from its own timers. */
function resolveAllyPose(ally: SquadAllyEntity, wound: SquadAllyWound, charges: readonly SquadSatchelCharge[], clock: number): PoseState {
  const hurt = resolveWoundPose(wound);
  if (hurt) return hurt;
  if (ally.id === 'ilsa' && ally.shieldPulseTimer > 0) {
    return { pose: 'charge', clock: 1 - Math.min(1, ally.shieldPulseTimer / ILSA_SHIELD_PULSE.durationSec) };
  }
  if (ally.id === 'teo') {
    const thrown = charges.reduce((min, c) => Math.min(min, c.fuseTotal - c.fuseRemaining), Number.POSITIVE_INFINITY);
    if (thrown < THROW_SEC) return { pose: 'charge', clock: thrown / THROW_SEC };
    if (thrown < THROW_SEC * 1.8) return { pose: 'strike', clock: 0 };
  }
  return allyWalkPose(ally, wound, clock);
}

export const allyWalkPose = (body: { readonly vx: number; readonly vy: number }, wound: SquadAllyWound, clock: number): PoseState =>
  ({ pose: walkPose(Math.hypot(body.vx, body.vy) > 14, wound.aguante <= HURT_AGUANTE), clock });

const COVER_RING_PX = 24;

/** Thin ring around whoever is on the floor: it closes while somebody covers. */
function drawCoverRing(ctx: CanvasRenderingContext2D, progress: number, trackColor: string): void {
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = trackColor;
  ctx.globalAlpha = 0.34;
  ctx.beginPath();
  ctx.arc(0, 0, COVER_RING_PX, 0, Math.PI * 2);
  ctx.stroke();
  if (progress > 0) {
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = HEAL_HEX;
    ctx.globalAlpha = 0.95;
    ctx.beginPath();
    ctx.arc(0, 0, COVER_RING_PX, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

/** Two turns of cloth on the arm, over the finished body: the figure and its bakes know nothing about it. */
function drawBandage(ctx: CanvasRenderingContext2D, topPx: number, footPx: number, facing: number, kneeling: boolean): void {
  const side = Math.cos(facing) < 0 ? -1 : 1;
  const height = topPx + footPx;
  ctx.save();
  ctx.translate(-side * height * 0.2, footPx - height * (kneeling ? 0.4 : 0.58));
  ctx.rotate(side * 0.3);
  ctx.lineWidth = 1;
  ctx.strokeStyle = INK;
  ctx.fillStyle = FIGURE_HEX.bandage;
  for (const y of [-2.6, 0.4]) {
    ctx.beginPath();
    ctx.rect(-3.6, y, 7.2, 2.6);
    ctx.fill();
    ctx.stroke();
  }
  ctx.fillStyle = FIGURE_HEX.bloodOld;
  ctx.fillRect(-1, -1, 2.2, 1.8);
  ctx.restore();
}

/** What is over the finished body: the bandage of the last time and the ring of whoever covers it now. */
export function drawAllyWound(ctx: CanvasRenderingContext2D, wound: SquadAllyWound, topPx: number, radius: number, facing: number, trackColor: string): void {
  const kneeling = wound.state === 'wounded';
  if (wound.bandaged) drawBandage(ctx, topPx, radius * FOOT_RATIO, facing, kneeling);
  if (kneeling) drawCoverRing(ctx, Math.min(1, wound.coverProgress / SQUAD_ALLY_WOUND_RULES.coverSec), trackColor);
}

/** Ground shadow and the ring that says whose side they are on. */
export function drawAllyGround(ctx: CanvasRenderingContext2D, radius: number, color: string): void {
  drawAnchoredShadow(ctx, 0, radius * 0.92, radius * 1.35, radius * 0.5, 0, 0.74);
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.78;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, radius * 0.9, radius * 1.62, radius * 0.62, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

/** Small name over the head (`ILSA`, `TEO`, `REYES`). */
export function drawAllyCallsign(ctx: CanvasRenderingContext2D, callsign: string, topPx: number, color: string): void {
  ctx.textAlign = 'center';
  ctx.font = '700 9.5px "JetBrains Mono", ui-monospace, monospace';
  ctx.lineWidth = 3.4;
  ctx.strokeStyle = INK;
  ctx.strokeText(callsign, 0, -topPx - 7);
  ctx.fillStyle = color;
  ctx.fillText(callsign, 0, -topPx - 7);
}

/** The throw is drawn over the first moments of the flight. */
const THROW_SEC = 0.16;

/** Draws the active squad ally with its ring, ability and call sign. `pose` forces one, for the debug lineup. */
export function drawSquadAlly(
  ctx: CanvasRenderingContext2D,
  world: World,
  squadState: SquadAllyRunState,
  alpha: number,
  pulseClock: number,
  pose?: PoseState,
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
  const figure = ALLY_FIGURES[ally.id];
  const { wound } = squadState;
  const state = pose ?? resolveAllyPose(ally, wound, squadState.pendingCharges, pulseClock);

  ctx.save();
  ctx.translate(ax, ay);

  drawAllyGround(ctx, ally.radius, rimColor);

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

  drawFigure(ctx, {
    figure,
    look: personLook(ally.id, false),
    lookKey: '',
    actor: ally,
    state,
    facing: ally.facing,
    radius: ally.radius,
    x: ax,
    y: ay,
    scaleX: 1,
    scaleY: 1,
    flash: state.pose === 'hit' && state.clock < 0.5 ? 1 : 0,
  });
  const topPx = figureTopPx(figure, ally.radius);
  drawAllyWound(ctx, wound, topPx, ally.radius, ally.facing, palette.ui);

  drawAllyCallsign(ctx, def.callsign, topPx, rimColor);
  ctx.restore();
}
