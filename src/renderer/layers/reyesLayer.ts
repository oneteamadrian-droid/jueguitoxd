/**
 * Sergeant Reyes (`systems/reyesSystem.ts`): walking with you, on the floor, and the thin line of the shots she gives
 * and takes. Once she is up she is an enemy and `enemyBodies.ts` paints her. Plain primitives and the figure kit, the
 * same in the three renderers. No bar, marker nor text beyond her call sign.
 */
import type { World } from '../../core/World';
import { CORPSE_RULES } from '../../data/levantados';
import { RADIO_SPEAKERS } from '../../data/radioCommsCatalog';
import { REYES_DRAW as DRAW, REYES_TEXTS } from '../../data/reyes';
import { getPalette } from '../../data/visualPalette';
import { evaluateRiftDoubleBeat } from '../../systems/activeReload';
import { findReyesBody, isReyesOnFloor, type ReyesRunState, type ReyesTracer } from '../../systems/reyesState';
import { FOOT_RATIO } from '../atlas/compactActor';
import { LEVANTADO_LOOK } from '../atlas/enemyBodies';
import { drawFigure, figureTopPx } from '../atlas/figureBodies';
import { walkPose, type PoseState } from '../figures/figurePose';
import { REYES_FIGURE } from '../figures/reyesFigure';
import { lerp } from './drawUtils';
import { drawAllyCallsign, drawAllyGround } from './squadAllyLayer';

const COLOR = RADIO_SPEAKERS.reyes.accentColor;
/** Last frame of the fall: the body already down. */
const FALLEN: PoseState = { pose: 'fall', clock: 0.999 };

/** Alive, with the same ring and call sign as Ilsa and Teo. `pose` forces one, for the debug lineup. */
export function drawStandingReyes(ctx: CanvasRenderingContext2D, r: ReyesRunState, alpha: number, clock: number, pose?: PoseState): void {
  const x = lerp(r.prevX, r.x, alpha);
  const y = lerp(r.prevY, r.y, alpha);
  const state = pose ?? (r.tracer ? { pose: 'strike', clock: 0 } : { pose: walkPose(Math.hypot(r.vx, r.vy) > 14, false), clock });
  ctx.save();
  ctx.translate(x, y);
  drawAllyGround(ctx, r.radius, COLOR);
  drawFigure(ctx, {
    figure: REYES_FIGURE, look: null, lookKey: '', actor: r, state, facing: r.facing, radius: r.radius,
    x, y, scaleX: 1, scaleY: 1, flash: state.pose === 'hit' && state.clock < 0.5 ? 1 : 0,
  });
  drawAllyCallsign(ctx, REYES_TEXTS.callsign, figureTopPx(REYES_FIGURE, r.radius), COLOR);
  ctx.restore();
}

/** Her body. While it beats, the chest swells from the floor up; after the second fall it keeps the grey. */
function drawFallenReyes(ctx: CanvasRenderingContext2D, world: World, r: ReyesRunState): void {
  const body = r.phase === 'beating' ? findReyesBody(world.runtime.risingCorpses) : undefined;
  const beat = body ? evaluateRiftDoubleBeat(body.elapsed / CORPSE_RULES.beatSec) : 0;
  const scaleX = 1 + beat * DRAW.chestSwellX;
  const scaleY = 1 + beat * DRAW.chestSwellY;
  const lift = r.radius * FOOT_RATIO * (1 - scaleY);
  ctx.save();
  ctx.translate(r.x, r.y + lift);
  ctx.scale(scaleX, scaleY);
  drawFigure(ctx, {
    figure: REYES_FIGURE, look: null, lookKey: '', actor: r, state: FALLEN, facing: r.facing, radius: r.radius,
    x: r.x, y: r.y + lift, scaleX, scaleY, flash: 0, ...(r.phase === 'cut' ? LEVANTADO_LOOK : {}),
  });
  ctx.restore();
}

function drawTracer(ctx: CanvasRenderingContext2D, world: World, t: ReyesTracer): void {
  const dist = Math.hypot(t.toX - t.fromX, t.toY - t.fromY) || 1;
  const muzzle = Math.min(1, DRAW.muzzlePx / dist);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineWidth = DRAW.tracerPx;
  ctx.globalAlpha = 0.85;
  ctx.strokeStyle = t.hostile ? getPalette(world.room.biomeId).danger : COLOR;
  ctx.beginPath();
  ctx.moveTo(lerp(t.fromX, t.toX, muzzle), lerp(t.fromY, t.toY, muzzle) - DRAW.chestY);
  ctx.lineTo(t.toX, t.toY - DRAW.chestY);
  ctx.stroke();
  ctx.restore();
}

/** Somebody or something of hers is in this room for this layer to paint. */
export function isReyesDrawn(world: World): boolean {
  return world.runtime.reyes?.phase === 'with_you' || isReyesOnFloor(world);
}

export function drawReyes(ctx: CanvasRenderingContext2D, world: World, alpha: number, clock: number): void {
  const r = world.runtime.reyes;
  if (!r || !isReyesDrawn(world)) return;
  if (r.phase === 'with_you') drawStandingReyes(ctx, r, alpha, clock);
  else drawFallenReyes(ctx, world, r);
  if (r.tracer) drawTracer(ctx, world, r.tracer);
}
