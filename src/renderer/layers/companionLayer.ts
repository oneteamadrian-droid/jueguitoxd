/**
 * Nadir, Anhel and Goran Leal on the floor, the line of a shot already given, and what the lantern lets you read on the
 * bodies. `GpuPen` runs the same calls: keep to fills, strokes, gradients and text.
 */
import type { Vec2 } from '../../core/types';
import type { World } from '../../core/World';
import { ANHEL_RULES, COMPANIONS, type CompanionId } from '../../data/companions';
import { RAIN_RULES } from '../../data/corrosiveRain';
import { CORPSE_RULES } from '../../data/levantados';
import { ACT1_LAMP_AMBER_HEX, ACT1_LAMP_HOT_HEX, ELEMENTAL_LIGHT_HEX, getPalette, MUZZLE_WARM_WHITE_HEX, SALINAR_HEX } from '../../data/visualPalette';
import { anhelNameOf, getCompanion } from '../../systems/companions';
import type { CompanionEntity } from '../../systems/companionTypes';
import { isRainyRoom } from '../../systems/corrosiveRain';
import { getLine } from '../../systems/lineSoldierTypes';
import { figureTopPx } from '../atlas/figureBodies';
import { drawNadirFigure, NADIR_FIGURE } from '../figures/act2CastBodies';
import { ANHEL_FIGURE, drawAnhelFigure } from '../figures/act3CastBodies';
import { drawGoranLealFigure, GORAN_LEAL_FIGURE } from '../figures/act4CastBodies';
import { TOWER_FLOOR_PX, towerLean } from '../figures/props/lineProps';
import { inkText, lerp } from './drawUtils';
import { allyWalkPose, drawAllyCallsign, drawAllyGround, drawAllyWound, resolveWoundPose } from './squadAllyLayer';
import { drawShotLine } from './truceLayer';

const RIM_HEX: Readonly<Record<CompanionId, string>> = { nadir: ELEMENTAL_LIGHT_HEX.frost, anhel: ACT1_LAMP_AMBER_HEX, goran_leal: SALINAR_HEX.filter };

/** Where the filter reaches, in short strokes: under the rain it is the one circle worth knowing. */
function drawFilterReach(ctx: CanvasRenderingContext2D, clock: number): void {
  const strokes = 20;
  ctx.globalAlpha = 0.4 + Math.sin(clock * 2.1) * 0.06;
  ctx.strokeStyle = SALINAR_HEX.filter;
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i < strokes; i++) {
    const a = (i / strokes) * Math.PI * 2;
    ctx.moveTo(Math.cos(a) * RAIN_RULES.filterRadiusPx, Math.sin(a) * RAIN_RULES.filterRadiusPx);
    ctx.arc(0, 0, RAIN_RULES.filterRadiusPx, a, a + 0.16);
  }
  ctx.stroke();
  ctx.globalAlpha = 1;
}

/** From the floor to where she stands: on top of the tower, which may be leaning. */
function liftOf(world: World, c: CompanionEntity): Vec2 {
  if (!c.up) return { x: 0, y: 0 };
  const lean = towerLean(getLine(world)?.props.find((p) => p.kind === 'tower')?.amount ?? 0);
  return { x: Math.sin(lean) * TOWER_FLOOR_PX, y: -Math.cos(lean) * TOWER_FLOOR_PX };
}

export function drawCompanion(ctx: CanvasRenderingContext2D, world: World, c: CompanionEntity, alpha: number, clock: number): void {
  const x = lerp(c.prevX, c.x, alpha);
  const y = lerp(c.prevY, c.y, alpha);
  const rim = RIM_HEX[c.id];
  const { pose, clock: poseClock } = resolveWoundPose(c.wound) ?? (c.tracer ? { pose: 'strike' as const, clock: 0 } : allyWalkPose(c, c.wound, clock));
  ctx.save();
  const lift = liftOf(world, c);
  ctx.translate(x + lift.x, y + lift.y);
  if (c.id === 'goran_leal' && isRainyRoom(world)) drawFilterReach(ctx, clock);
  drawAllyGround(ctx, c.radius, rim);
  const opts = { pose, facing: c.facing };
  let figure: Parameters<typeof figureTopPx>[0];
  if (c.id === 'nadir') {
    figure = NADIR_FIGURE;
    drawNadirFigure(ctx, 0, 0, poseClock, { ...opts, braced: c.post !== null, rangefinderUp: false });
  } else if (c.id === 'anhel') {
    figure = ANHEL_FIGURE;
    drawAnhelFigure(ctx, 0, 0, poseClock, { ...opts, lanternLit: c.lit });
  } else {
    figure = GORAN_LEAL_FIGURE;
    drawGoranLealFigure(ctx, 0, 0, poseClock, opts);
  }
  const topPx = figureTopPx(figure, c.radius);
  drawAllyWound(ctx, c.wound, topPx, c.radius, c.facing, getPalette(world.room.biomeId).ui);
  drawAllyCallsign(ctx, COMPANIONS[c.id].callsign, topPx, rim);
  ctx.restore();
  if (c.tracer) drawShotLine(ctx, { x: x + lift.x, y: y + lift.y }, { x: c.tracer.toX, y: c.tracer.toY }, MUZZLE_WARM_WHITE_HEX);
}

/** Bodies that beat near a lit lantern: how long they have left, seen from afar, and whose they were for who has learnt to ask. */
export function drawLanternReading(ctx: CanvasRenderingContext2D, world: World): void {
  const bodies = world.runtime.risingCorpses;
  const anhel = bodies.length > 0 ? getCompanion(world, 'anhel') : null;
  if (!anhel?.lit) return;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = 'bold 12px monospace';
  for (const b of bodies) {
    if (Math.hypot(b.x - anhel.x, b.y - anhel.y) > ANHEL_RULES.beatReachPx) continue;
    const left = 1 - Math.min(1, b.elapsed / CORPSE_RULES.riseSec);
    const reach = b.radius + 12;
    ctx.lineWidth = 1.2;
    ctx.globalAlpha = 0.35;
    ctx.strokeStyle = ACT1_LAMP_AMBER_HEX;
    ctx.beginPath();
    ctx.arc(b.x, b.y, reach, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 2.6;
    ctx.globalAlpha = 0.95;
    ctx.strokeStyle = left < 0.3 ? ELEMENTAL_LIGHT_HEX.void : ACT1_LAMP_HOT_HEX;
    ctx.beginPath();
    ctx.arc(b.x, b.y, reach, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * left);
    ctx.stroke();
    if (!anhel.names || b.risenAs) continue;
    ctx.fillStyle = ACT1_LAMP_HOT_HEX;
    inkText(ctx, anhelNameOf(world.seed, b.id), b.x, b.y - reach - 8);
  }
  ctx.restore();
}
