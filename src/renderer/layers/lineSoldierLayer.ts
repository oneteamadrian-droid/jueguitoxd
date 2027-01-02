/**
 * The line on the floor (`systems/lineSoldiers.ts`): each soldier with its weapon, its wound and, if you know them, its
 * name; who they carry, the mouth of the furnace, your place in the queue and the roof that fell. `GpuPen` runs the same
 * calls: keep to fills, strokes, gradients and text.
 */
import type { Vec2 } from '../../core/types';
import type { World } from '../../core/World';
import { TOWER_BREAK } from '../../data/breakingPoints';
import { LINE_KIND_MAP, type LineKind, type LineSide } from '../../data/lineSoldiers';
import { ACT1_LAMP_AMBER_HEX, ACT1_LAMP_HOT_HEX, BRUN_ROLE_HEX, ELEMENTAL_LIGHT_HEX, FIGURE_HEX, getPalette, MUZZLE_WARM_WHITE_HEX, PROP_GLOW_HEX } from '../../data/visualPalette';
import { getReduceMotionPreference } from '../../systems/atmosphereAndCamera';
import { getLine, type LineProp, type LineSoldier } from '../../systems/lineSoldierTypes';
import { drawFigure, figureTopPx, type Figure } from '../atlas/figureBodies';
import { computeActorFootY, drawAnchoredShadow, SORT_SUBLAYER, type YSortableItem } from '../depth/depth25DMetrics';
import { personLook } from '../figures/allyFigures';
import { ALLY_FIGURES } from '../figures/allyRoster';
import { BRUN } from '../figures/brunFigure';
import type { PoseState } from '../figures/figurePose';
import { getHubResidentFigure } from '../figures/hubResidents';
import { LINE_FIGURES, type LineUniform } from '../figures/lineFigures';
import { MAREA_ACOMPASADOR, MAREA_MUDO, MAREA_ORILLERO, mareaLookKey, type MareaSoldierLook } from '../figures/mareaSoldiers';
import { FIRE_MOUTH } from '../figures/props/descentProps';
import { COUNTING_BOX, LEFT_LANTERN, LITTER_BED, ROOF_SLAB, TOWER_RUIN, towerLean, WATCH_TOWER, type SlabLook } from '../figures/props/lineProps';
import { getBodySprite, stampSprite } from '../figures/remainsArt';
import { YHARA_FIGURE } from '../figures/yharaFigure';
import { lerp } from './drawUtils';
import type { PooledDynamicLightBuffer } from './lightingLayer';
import { drawRegionProp } from './regionPropDraw';
import { isSeenOnStage } from './stageLayer';
import { allyWalkPose, drawAllyCallsign, drawAllyGround, drawAllyWound, resolveWoundPose } from './squadAllyLayer';
import { drawShotLine } from './truceLayer';
import type { WritePooledLightFn } from './worldRegionLayer';

const SIDE_HEX: Readonly<Record<LineSide, string>> = { marea: FIGURE_HEX.sahriCord, pacto: BRUN_ROLE_HEX, vigilia: FIGURE_HEX.sahriFreckle };
/** The cord of the Tide is too dark to be read as a name. */
const NAME_HEX: Readonly<Record<LineSide, string>> = { ...SIDE_HEX, marea: ELEMENTAL_LIGHT_HEX.frost };

interface Drawn { readonly figure: Figure<never>; readonly look: unknown; readonly key: string }
const drawn = <K>(figure: Figure<K>, look: K, key: string): Drawn => ({ figure: figure as Figure<never>, look, key });
const marea = (figure: Figure<MareaSoldierLook>, rank: MareaSoldierLook['rank']): Drawn => drawn(figure, { rank }, mareaLookKey({ rank }));
const line = (uniform: LineUniform): Drawn => drawn(LINE_FIGURES[uniform], { uniform }, '');

const DRAWN: Readonly<Record<LineKind, (s: LineSoldier) => Drawn>> = {
  orillero: () => marea(MAREA_ORILLERO, 'orillero'),
  acompasador: () => marea(MAREA_ACOMPASADOR, 'acompasador'),
  mudo: () => marea(MAREA_MUDO, 'mudo'),
  ithe: () => marea(MAREA_ORILLERO, 'orillero'),
  pacto: () => line('pacto'),
  nueve: () => line('nueve'),
  vigilia: () => line('vigilia'),
  veyra: () => line('veyra'),
  kael: () => drawn(getHubResidentFigure('npc_kael'), { variant: 1 }, 'v1'),
  yhara: (s) => drawn(YHARA_FIGURE, { kneeling: s.gesture === 'work', armed: s.armed }, `${s.gesture === 'work' ? 'kneeling' : 'standing'}-${s.armed ? 'armed' : 'slung'}`),
  ilsa: () => drawn(ALLY_FIGURES.ilsa, personLook('ilsa', false), ''),
  teo: () => drawn(ALLY_FIGURES.teo, personLook('teo', false), ''),
  brun: () => drawn(BRUN, { home: true }, 'home'),
};

/** Leaning over what is on the floor is the crouch everybody already has, held. */
const WORK: PoseState = { pose: 'kneel', clock: 0.5 };

function poseOf(s: LineSoldier, clock: number): PoseState {
  const hurt = resolveWoundPose(s.wound);
  if (hurt) return hurt;
  if (s.tracer) return { pose: 'strike', clock: 0 };
  const walking = allyWalkPose(s, s.wound, clock);
  if (walking.pose !== 'idle') return walking;
  return s.gesture === 'work' && s.kind !== 'yhara' ? WORK : walking;
}

export function drawLineSoldier(ctx: CanvasRenderingContext2D, world: World, s: LineSoldier, alpha: number, clock: number): void {
  const x = lerp(s.prevX, s.x, alpha);
  const y = lerp(s.prevY, s.y, alpha);
  const { figure, look, key } = DRAWN[s.kind](s);
  const state = poseOf(s, LINE_KIND_MAP[s.kind].isDead ? 0 : clock + s.radius);
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = s.fade;
  // Only whoever fights beside you wears the ring of your side.
  if (s.fights) drawAllyGround(ctx, s.radius, SIDE_HEX[LINE_KIND_MAP[s.kind].side]);
  else drawAnchoredShadow(ctx, 0, s.radius * 0.92, s.radius * 1.35, s.radius * 0.5, 0, 0.74 * s.fade);
  ctx.globalAlpha = s.fade;
  drawFigure(ctx, {
    figure, look: look as never, lookKey: key, actor: s, state, facing: s.facing, radius: s.radius, x, y, scaleX: 1, scaleY: 1,
    flash: state.pose === 'hit' && state.clock < 0.5 ? 1 : 0, bare: !s.armed || s.gesture === 'work',
  });
  const topPx = figureTopPx(figure, s.radius);
  if (s.fights) drawAllyWound(ctx, s.wound, topPx, s.radius, s.facing, getPalette(world.room.biomeId).ui);
  const { callsign } = LINE_KIND_MAP[s.kind];
  if (callsign) drawAllyCallsign(ctx, callsign, topPx, NAME_HEX[LINE_KIND_MAP[s.kind].side]);
  ctx.restore();
  if (s.tracer) drawShotLine(ctx, { x, y }, { x: s.tracer.toX, y: s.tracer.toY }, MUZZLE_WARM_WHITE_HEX);
}

// ---------------------------------------------------------------- what is on the floor

/** Your place in the queue: where to stand, and how long it takes. */
function drawPlace(ctx: CanvasRenderingContext2D, p: LineProp): void {
  ctx.save();
  ctx.translate(p.x, p.y + 12);
  ctx.scale(1, 0.5);
  ctx.lineWidth = 2;
  ctx.strokeStyle = ACT1_LAMP_AMBER_HEX;
  ctx.globalAlpha = 0.45;
  ctx.beginPath();
  ctx.arc(0, 0, 30, 0, Math.PI * 2);
  ctx.stroke();
  if (p.amount > 0) {
    ctx.globalAlpha = 0.95;
    ctx.lineWidth = 4;
    ctx.strokeStyle = ACT1_LAMP_HOT_HEX;
    ctx.beginPath();
    ctx.arc(0, 0, 30, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p.amount);
    ctx.stroke();
  }
  ctx.restore();
}

/** Something is about to come down here: the circle every blow from above has. */
function drawCrack(ctx: CanvasRenderingContext2D, world: World, p: Vec2, clock: number, reachPx = 58): void {
  const { danger } = getPalette(world.room.biomeId);
  ctx.save();
  ctx.translate(p.x, p.y + 8);
  ctx.scale(1, 0.62);
  ctx.globalAlpha = 0.2;
  ctx.fillStyle = FIGURE_HEX.ink;
  ctx.beginPath();
  ctx.arc(0, 0, reachPx, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 0.6 + 0.3 * Math.sin(clock * 18);
  ctx.strokeStyle = danger;
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.restore();
}

/** Whole, leaning over the leg it has lost, or on the floor. */
function drawTower(ctx: CanvasRenderingContext2D, p: LineProp): void {
  if (p.amount >= 1) {
    drawRegionProp(ctx, TOWER_RUIN, null, '', p.x, p.y + 10);
    return;
  }
  ctx.save();
  ctx.translate(p.x, p.y + 10);
  ctx.rotate(towerLean(p.amount));
  drawRegionProp(ctx, WATCH_TOWER, null, '', 0, 0);
  ctx.restore();
}

function drawBody(ctx: CanvasRenderingContext2D, p: LineProp): void {
  drawRegionProp(ctx, LITTER_BED, null, '', p.x, p.y + 9);
  const sprite = getBodySprite(p.cloth === 'pact' ? 'pact' : 'sahri', 'clean');
  if (!sprite) return;
  ctx.save();
  ctx.translate(p.x, p.y - 1);
  ctx.scale(0.92, 0.72);
  stampSprite(ctx, sprite);
  // A strap round the chest and another round the legs: whoever carried it did not want it to fall.
  ctx.globalAlpha = 0.85;
  ctx.strokeStyle = FIGURE_HEX.leather;
  ctx.lineWidth = 2.4;
  for (const x of [-12, 9]) {
    ctx.beginPath();
    ctx.moveTo(x, -11);
    ctx.lineTo(x + 1.5, 11);
    ctx.stroke();
  }
  ctx.restore();
}

export function appendLineYSortItems(queue: YSortableItem[], world: World, alpha: number, clock: number): void {
  const here = getLine(world);
  if (!here) return;
  here.props.forEach((p, i) => {
    const push = (footY: number, subLayer: YSortableItem['subLayer'], draw: (ctx: CanvasRenderingContext2D) => void): void => void queue.push({ footY, subLayer, stableId: 7100 + i, draw });
    if (p.kind === 'fire_mouth') push(p.y, SORT_SUBLAYER.prop, (ctx) => drawRegionProp(ctx, FIRE_MOUTH, null, '', p.x, p.y, getReduceMotionPreference() ? 0 : clock));
    else if (p.kind === 'place') push(-980, SORT_SUBLAYER.rubble, (ctx) => drawPlace(ctx, p));
    else if (p.kind === 'body') push(p.y + 6, SORT_SUBLAYER.rubble, (ctx) => drawBody(ctx, p));
    else if (p.kind === 'tower') {
      push(p.y + 12, SORT_SUBLAYER.prop, (ctx) => drawTower(ctx, p));
      if (p.amount > 0 && p.amount < 1) push(-980, SORT_SUBLAYER.rubble, (ctx) => drawCrack(ctx, world, p, clock * (0.4 + p.amount), TOWER_BREAK.fallPx));
    } else if (p.kind === 'lantern') push(p.y + 2, SORT_SUBLAYER.prop, (ctx) => drawRegionProp(ctx, LEFT_LANTERN, null, '', p.x, p.y + 4));
    else if (p.kind === 'crate') push(p.y + 2, SORT_SUBLAYER.prop, (ctx) => drawRegionProp(ctx, COUNTING_BOX, null, '', p.x, p.y + 16));
    else if (p.amount < 0) push(-980, SORT_SUBLAYER.rubble, (ctx) => drawCrack(ctx, world, p, clock));
    else {
      const up = Math.min(4, Math.floor(p.amount * 4.01)) as SlabLook['up'];
      // Over the legs of whoever is under it, and behind their chest.
      push(p.y + 22, SORT_SUBLAYER.prop, (ctx) => drawRegionProp(ctx, ROOF_SLAB, { up }, `${up}`, p.x, p.y + 24));
    }
  });
  here.soldiers.forEach((s, i) => {
    if (isSeenOnStage(world, s.kind)) return;
    queue.push({
      footY: computeActorFootY(lerp(s.prevY, s.y, alpha), s.radius), subLayer: SORT_SUBLAYER.actor, stableId: 7130 + i,
      draw: (ctx) => drawLineSoldier(ctx, world, s, alpha, clock),
    });
  });
}

/** The fire of the queue is the only warm light of the entrance. */
export function injectLineLights(world: World, clock: number, pool: PooledDynamicLightBuffer, writeLight: WritePooledLightFn): void {
  const mouth = getLine(world)?.props.find((p) => p.kind === 'fire_mouth');
  if (!mouth) return;
  const waver = getReduceMotionPreference() ? 1 : 1 + Math.sin(clock * 5.3) * 0.02 + Math.sin(clock * 2.1) * 0.02;
  writeLight(pool, mouth.x, mouth.y + 34, 460 * waver, PROP_GLOW_HEX.flame, 0.34, 60, 'brazier');
}

