import type { World } from '../../core/World';
import { ILSA_SHIELD_PULSE, SQUAD_ALLY_MAP } from '../../data/squadAllies';
import { ELEMENTAL_LIGHT_HEX, getPalette } from '../../data/visualPalette';
import type { SquadAllyEntity, SquadAllyRunState, SquadSatchelCharge } from '../../systems/squadAllySystem';
import { drawFigure, figureTopPx } from '../atlas/figureBodies';
import { drawAnchoredShadow } from '../depth/depth25DMetrics';
import { personLook } from '../figures/allyFigures';
import { ALLY_FIGURES } from '../figures/allyRoster';
import type { PoseState } from '../figures/figurePose';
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

/** Pose of a living ally, read from its own timers. Nothing in the simulation can hit it, so far. */
function resolveAllyPose(ally: SquadAllyEntity, charges: readonly SquadSatchelCharge[], clock: number): PoseState {
  if (ally.id === 'ilsa' && ally.shieldPulseTimer > 0) {
    return { pose: 'charge', clock: 1 - Math.min(1, ally.shieldPulseTimer / ILSA_SHIELD_PULSE.durationSec) };
  }
  if (ally.id === 'teo') {
    const thrown = charges.reduce((min, c) => Math.min(min, c.fuseTotal - c.fuseRemaining), Number.POSITIVE_INFINITY);
    if (thrown < THROW_SEC) return { pose: 'charge', clock: thrown / THROW_SEC };
    if (thrown < THROW_SEC * 1.8) return { pose: 'strike', clock: 0 };
  }
  return { pose: Math.hypot(ally.vx, ally.vy) > 14 ? 'move' : 'idle', clock };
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

  ctx.save();
  ctx.translate(ax, ay);

  // Ground shadow + unmistakable allied rim halo ring
  drawAnchoredShadow(ctx, 0, ally.radius * 0.92, ally.radius * 1.35, ally.radius * 0.5, 0, 0.74);
  ctx.strokeStyle = rimColor;
  ctx.globalAlpha = 0.78;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, ally.radius * 0.9, ally.radius * 1.62, ally.radius * 0.62, 0, 0, Math.PI * 2);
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

  drawFigure(ctx, {
    figure,
    look: personLook(ally.id, false),
    lookKey: '',
    actor: ally,
    state: pose ?? resolveAllyPose(ally, squadState.pendingCharges, pulseClock),
    facing: ally.facing,
    radius: ally.radius,
    x: ax,
    y: ay,
    scaleX: 1,
    scaleY: 1,
    flash: pose?.pose === 'hit' && pose.clock < 0.5 ? 1 : 0,
  });

  // Crisp small callsign tag (`ILSA` / `TEO`)
  ctx.textAlign = 'center';
  ctx.font = '700 9.5px "JetBrains Mono", ui-monospace, monospace';
  ctx.lineWidth = 3.4;
  ctx.strokeStyle = INK;
  ctx.strokeText(def.callsign, 0, -figureTopPx(figure, ally.radius) - 7);
  ctx.fillStyle = rimColor;
  ctx.fillText(def.callsign, 0, -figureTopPx(figure, ally.radius) - 7);

  ctx.restore();
}
