/**
 * The people and the things of the staged scenes, before, during and after. They are sorted with everybody else, so the
 * hero walks in front of them and behind.
 */
import { getStageFrame, placeFrame, type StagePlaceNow } from '../../core/narrative/stagedScenes';
import { stageFrameAt, type StageSpotNow } from '../../core/narrative/stageFrame';
import { getStageNow } from '../../core/narrative/sceneDirector';
import type { World } from '../../core/World';
import { STAGES } from '../../data/stages';
import { isStageThing as isThing, type StagePersonId, type StageThingId } from '../../data/stages/stageTypes';
import { getStoryPlaces } from '../../systems/story/storyBeatDriver';
import { getCompanions } from '../../systems/companions';
import { drawFigure, type Figure } from '../atlas/figureBodies';
import { drawAnchoredShadow, SORT_SUBLAYER, type YSortableItem } from '../depth/depth25DMetrics';
import { drawNadirFigure } from '../figures/act2CastBodies';
import { drawAnhelFigure } from '../figures/act3CastBodies';
import { drawGoranLealFigure } from '../figures/act4CastBodies';
import { bossLookKey, type BossLook } from '../figures/bosses/bossRig';
import { BOSS_FIGURES } from '../figures/bosses/bossRoster';
import type { PoseState } from '../figures/figurePose';
import { drawHubResidentFigure } from '../figures/hubResidents';
import { LINE_FIGURES, type LineUniform } from '../figures/lineFigures';
import { MINER_FIGURE } from '../figures/minerFigure';
import { HAT_FIGURE, NERA_FIGURE, STAGE_THINGS } from '../figures/stageFigures';
import { drawDouble } from './followerLayer';
import { drawRegionProp } from './regionPropDraw';

const ID_BASE = 79600;
/** From the feet to the middle of the body. */
const BODY_PX = 13;
/** World px of one step cycle, and its seconds: the feet hold the floor at any speed. */
const STEP_PX = 74;
const STEP_SEC = 0.5;
/** On her back, in two rows of five. */
const ADA_LAMPS = 10;

const THINGS = STAGE_THINGS as Readonly<Record<string, Figure<unknown>>>;
/** They lie on the floor, or come out of it: whoever walks there is over them. */
const FLAT: ReadonlySet<string> = new Set<StageThingId>(['paper', 'tape', 'rifle', 'hatch']);

const actors = new Map<string, object>();
function actorOf(name: string): object {
  let a = actors.get(name);
  if (!a) actors.set(name, (a = { name }));
  return a;
}

const poseOf = (c: StageSpotNow, clock: number): PoseState => (c.pose === 'move' ? { pose: 'move', clock: (c.walked / STEP_PX) * STEP_SEC } : { pose: c.pose, clock: c.pose === 'rest' ? c.act * 0.99 : clock });

function drawBody<K>(ctx: CanvasRenderingContext2D, figure: Figure<K>, look: K, lookKey: string, name: string, c: StageSpotNow, state: PoseState, shadow = 15): void {
  drawAnchoredShadow(ctx, 0, BODY_PX - 0.4, shadow, shadow * 0.37, 0, 0.72);
  drawFigure(ctx, { figure, look, lookKey, actor: actorOf(name), state, facing: c.face, radius: figure.radius, x: c.x, y: c.y, scaleX: 1, scaleY: 1, flash: 0 });
}

/** With `act`, the rifle looks at the ground. */
function drawLine(ctx: CanvasRenderingContext2D, uniform: LineUniform, name: string, c: StageSpotNow, state: PoseState): void {
  const lowered = c.act > 0.5;
  drawBody(ctx, LINE_FIGURES[uniform], { uniform, lowered }, `${uniform}${lowered ? ':down' : ''}`, name, c, state);
}

const RESIDENTS: Partial<Record<StagePersonId, string>> = { mara: 'mara', kael: 'npc_kael', korvus: 'npc_korvus', ilsa: 'ilsa', teo: 'teo' };

/** At the origin of `ctx`, which is the middle of the body. */
function drawPerson(ctx: CanvasRenderingContext2D, world: World, as: StagePersonId, variant: number, name: string, c: StageSpotNow, clock: number): void {
  const state = poseOf(c, clock);
  const opts = { pose: state.pose, facing: c.face };
  const resident = RESIDENTS[as];
  if (resident) drawHubResidentFigure(ctx, resident, 0, 0, state.clock, opts);
  else if (as === 'nadir') drawNadirFigure(ctx, 0, 0, state.clock, { ...opts, braced: c.act > 0.5, rangefinderUp: c.act > 0.5 });
  else if (as === 'anhel') drawAnhelFigure(ctx, 0, 0, state.clock, { ...opts, seated: c.pose === 'rest', lanternLit: c.act > 0.5, ...(c.pose === 'rest' ? { pose: 'idle' as const } : {}) });
  else if (as === 'goran_leal') drawGoranLealFigure(ctx, 0, 0, state.clock, { ...opts, collarUp: true, unarmed: c.act > 0.5 });
  else if (as === 'veyra') drawLine(ctx, 'veyra', name, c, state);
  else if (as === 'watch') drawLine(ctx, 'nueve', name, c, state);
  else if (as === 'sapper') drawBody(ctx, MINER_FIGURE, { variant }, `v${variant}`, name, c, state);
  else if (as === 'nera') drawBody(ctx, NERA_FIGURE, { step: 0, variant, used: false }, 'nera', name, c, state);
  else if (as === 'hat_echo') drawBody(ctx, HAT_FIGURE, { step: 0, variant, used: false }, 'hat', name, c, state);
  else if (as === 'tres_echo') drawDouble(ctx, world, { x: 0, y: 0, facing: c.face, shown: 1, walkDistance: 0, moving: false, striking: false, weapon: world.player.activeWeapon, actor: actorOf(name) });
  else {
    const id = as === 'ada' ? 'cinder_seraph' : 'sigil_oracle';
    const look: BossLook = { phase: 3, broken: variant, dark: as === 'ada' ? Math.round(c.act * ADA_LAMPS) : 0 };
    drawBody(ctx, BOSS_FIGURES[id], look, bossLookKey(id, look), name, c, state, 24);
  }
}

function push(queue: YSortableItem[], world: World, key: string, c: StageSpotNow, index: number, clock: number): void {
  const role = STAGES[key].roles[c.id];
  if (c.seen <= 0.02) return;
  const { as, variant = 0 } = role;
  queue.push({
    footY: c.y, subLayer: FLAT.has(as) ? SORT_SUBLAYER.rubble : isThing(as) ? SORT_SUBLAYER.prop : SORT_SUBLAYER.actor, stableId: ID_BASE + index,
    draw: (ctx) => {
      ctx.save();
      ctx.globalAlpha *= Math.min(1, c.seen);
      if (isThing(as)) {
        const step = Math.round(c.act * 4);
        drawRegionProp(ctx, THINGS[as], { step, variant, used: c.act < 0.5 }, `a${step}v${variant}`, c.x, c.y, clock, 0, Math.cos(c.face) > 0);
      } else {
        ctx.translate(c.x, c.y - BODY_PX);
        drawPerson(ctx, world, as, variant, `${STAGES[key].place}:${c.id}`, c, clock);
      }
      ctx.restore();
    },
  });
}

/** While somebody has a part, they are not also walking with you. */
export function isPlayingPart(world: World, who: string): boolean {
  const now = getStageNow(world);
  return Boolean(now && now.leaving === null && Object.values(STAGES[now.key].roles).some((r) => r.as === who));
}

/** Playing a part, or left where a scene left them: nobody is in two places. */
export const isSeenOnStage = (world: World, who: string): boolean =>
  isPlayingPart(world, who) || getStoryPlaces(world).some((p) => Object.values(STAGES[p.key].roles).some((r) => r.as === who));

const waiting = new WeakMap<StagePlaceNow, readonly StageSpotNow[]>();
function castOf(world: World, p: StagePlaceNow): readonly StageSpotNow[] {
  let cast = waiting.get(p);
  if (!cast) waiting.set(p, (cast = placeFrame(world, stageFrameAt(STAGES[p.key], { from: null, to: p.shot, sec: 0, leaving: null }, p.flip), p).cast));
  return cast;
}

export function appendStageYSortItems(queue: YSortableItem[], world: World, clock: number): void {
  let index = 0;
  const now = getStageNow(world);
  for (const p of getStoryPlaces(world)) {
    if (now && STAGES[p.key].place === STAGES[now.key].place) continue;
    for (const c of castOf(world, p)) push(queue, world, p.key, c, index++, clock);
  }
  const frame = now && getStageFrame(world);
  if (!now || !frame) return;
  const beside = now.leaving === null ? [] : getCompanions(world).map((c) => c.id as string);
  for (const c of frame.cast) if (!beside.includes(STAGES[now.key].roles[c.id].as)) push(queue, world, now.key, c, index++, clock);
}
