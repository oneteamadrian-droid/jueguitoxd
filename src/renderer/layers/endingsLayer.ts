/**
 * Paints the endings of La Mesa over the room as it is: what can be touched when Voss falls, who sits down, the lamps
 * that call and the door that closes. Everything comes from the marks and the state that travels.
 */
import type { World } from '../../core/World';
import type { WorldRegionRuntimeState, WorldSectorIR } from '../../core/worldRegion/worldRegionTypes';
import { getNarrativeMemory } from '../../core/save/worldSaveStore';
import { COLONY_LAMPS, ENDING_ROOM_ID, ENDING_SPOTS } from '../../data/endings';
import { ACT1_LAMP_AMBER_HEX, ACT1_LAMP_HOT_HEX, FIGURE_HEX, MUZZLE_WARM_WHITE_HEX, PROP_GLOW_HEX, PROP_HEX, UI_ROLE_HEX } from '../../data/visualPalette';
import { COUNT_STEP } from '../../systems/endings/countEnding';
import { getEndingPrompt, isEndingOffered, type EndingPrompt } from '../../systems/endings/endingRunner';
import { listDoorGuards } from '../../systems/endings/endingRules';
import { makeActor, type EndingActor, type EndingState } from '../../systems/endings/endingState';
import { WATCH_STEP } from '../../systems/endings/lastWatchEnding';
import { isLampAnswered, isLampDimmed } from '../../systems/endings/reliefEnding';
import { colonyLampsLeft, SILENCE_STEP } from '../../systems/endings/silenceEnding';
import { SEAT, TABLE_STEP } from '../../systems/endings/tableEnding';
import { SORT_SUBLAYER, type YSortableItem } from '../depth/depth25DMetrics';
import {
  BRUN_LIST, COLONY_LAMP, DINING_CHAIR, DOOR_LEAF, DOOR_WHEEL, endingChairKey, PENDULUM_BOB, PENDULUM_FRAME, PLACE_SETTING, WHEEL_STEPS, type ColonyLampState,
} from '../figures/props/endingProps';
import type { DynamicLightCategory } from '../rendererContract';
import type { PooledDynamicLightBuffer } from './dynamicLightPool';
import { inkText } from './drawUtils';
import { drawEndingPerson } from './endingPeople';
import { drawRegionProp } from './regionPropDraw';

const ID = 81000;
const PENDULUM_TOP = 196;
const ROD_PX = 128;

function push(queue: YSortableItem[], footY: number, id: number, draw: YSortableItem['draw'], subLayer: YSortableItem['subLayer'] = SORT_SUBLAYER.prop): void {
  queue.push({ footY, subLayer, stableId: ID + id, draw });
}

// ---------------------------------------------------------------- the pendulum

/** Swings slower with each hand that has been on it. */
function swingOf(st: EndingState | null, clock: number): number {
  if (st?.id !== 'silence') return Math.sin(clock * 1.7);
  if (st.step !== SILENCE_STEP.swing) return 0.12;
  const left = 1 - Math.round(st.count) / 3;
  return Math.sin(clock * (0.7 + left)) * left * (1 - st.hold * 0.85);
}

function drawPendulum(ctx: CanvasRenderingContext2D, st: EndingState | null, clock: number): void {
  const { x, y } = ENDING_SPOTS.pendulum;
  const still = st?.id === 'silence' && (st.step !== SILENCE_STEP.swing || Math.round(st.count) >= 3);
  drawRegionProp(ctx, PENDULUM_FRAME, { still }, still ? '1' : '0', x, y);
  const a = swingOf(st, clock) * 0.24;
  const top = y - PENDULUM_TOP;
  const bx = x + Math.sin(a) * ROD_PX;
  const by = top + Math.cos(a) * ROD_PX;
  ctx.save();
  ctx.strokeStyle = FIGURE_HEX.ink;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(x, top);
  ctx.lineTo(bx, by);
  ctx.stroke();
  ctx.strokeStyle = PROP_HEX.shell;
  ctx.lineWidth = 2.6;
  ctx.stroke();
  ctx.restore();
  drawRegionProp(ctx, PENDULUM_BOB, { still }, still ? '1' : '0', bx, by + 34);
}

// ---------------------------------------------------------------- furniture

function appendChair(queue: YSortableItem[], id: number, x: number, y: number, back: boolean, taken: boolean, shown = 1): void {
  const look = { back, set: taken };
  // From behind, the back of the chair goes over whoever sits.
  push(queue, back ? y + 13 : y + 4, id, (ctx) => {
    ctx.save();
    ctx.globalAlpha *= shown;
    drawRegionProp(ctx, DINING_CHAIR, look, endingChairKey(look), x, y + 13);
    ctx.restore();
  });
}

/** Of the living room: which lamps still have light, by ending. */
function lampState(st: EndingState | null, i: number): ColonyLampState {
  if (!st) return 'lit';
  if (st.id === 'silence') return i < colonyLampsLeft(st) ? 'lit' : 'out';
  if (st.id !== 'relief') return 'lit';
  if (isLampDimmed(st, i)) return 'out';
  if (isLampAnswered(st, i)) return 'answered';
  return st.target === i && st.step === 0 ? 'calling' : 'lit';
}

/** They come from the outside in. */
const SILENCE_ORDER = [4, 2, 5, 1, 6, 3, 0];

function lampsOf(world: World): ColonyLampState[] | null {
  const st = world.runtime.ending;
  if (st ? st.id !== 'silence' && st.id !== 'relief' : !isEndingOffered(world, 'silence')) return null;
  return COLONY_LAMPS.map((_, i) => lampState(st, st?.id === 'silence' ? SILENCE_ORDER.indexOf(i) : i));
}

function appendDoor(queue: YSortableItem[], st: EndingState | null, clock: number): void {
  const { wheel, door } = ENDING_SPOTS;
  const minutes = st ? Math.min(11, st.count) : 0;
  const shut = Boolean(st && st.step >= WATCH_STEP.bolt);
  const turning = st?.target === 1 && st.step === WATCH_STEP.hold;
  const turn = Math.floor(minutes * 3 + (turning ? clock * 7 : 0)) % WHEEL_STEPS;
  push(queue, wheel.y, 2, (ctx) => drawRegionProp(ctx, DOOR_WHEEL, { turn, shut }, `${turn}${shut ? 1 : 0}`, wheel.x, wheel.y));
  if (!st) return;
  // The two leaves meet in the middle of the opening.
  const travel = shut ? 1 : minutes / 11;
  const gap = 64 * (1 - travel);
  push(queue, door.y - gap, 3, (ctx) => drawRegionProp(ctx, DOOR_LEAF, { shut }, shut ? '1' : '0', door.x - 26, door.y - gap));
  push(queue, door.y + gap + 74, 4, (ctx) => drawRegionProp(ctx, DOOR_LEAF, { shut: false }, '0', door.x - 26, door.y + gap + 74));
}

// ---------------------------------------------------------------- people

const isSeatOf = (st: EndingState, a: EndingActor): boolean => a.seated && a.id !== 'echo' && (st.id === 'table' || st.id === 'count');

function appendCast(queue: YSortableItem[], world: World, st: EndingState, clock: number): void {
  const laughing = st.id === 'table' && st.target === 1;
  st.cast.forEach((a, i) => {
    if (a.dead && st.id !== 'lastwatch') return;
    const onChair = isSeatOf(st, a);
    const back = a.facing < 0;
    // An empty chair stays where the name was.
    if (onChair && a.id !== 'voss') appendChair(queue, 40 + i, a.x, a.y, back, a.shown > 0.5);
    if (a.shown <= 0) return;
    push(queue, a.y + 9, 100 + i, (ctx) => {
      if (a.shot > 0) drawTracer(ctx, a);
      ctx.save();
      ctx.globalAlpha *= a.shown;
      const lift = onChair ? (back ? -24 : -5) + (laughing ? Math.abs(Math.sin(clock * 9 + i)) * -2.4 : 0) : 0;
      drawEndingPerson(ctx, world, a, i, a.x, a.y + lift, clock + i * 0.37);
      ctx.restore();
    }, SORT_SUBLAYER.actor);
  });
}

function drawTracer(ctx: CanvasRenderingContext2D, a: EndingActor): void {
  const d = Math.hypot(a.toX - a.x, a.toY - a.y) || 1;
  ctx.save();
  ctx.strokeStyle = MUZZLE_WARM_WHITE_HEX;
  ctx.globalAlpha = 0.8;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(a.x + ((a.toX - a.x) / d) * 26, a.y - 18 + ((a.toY - a.y) / d) * 26);
  ctx.lineTo(a.toX, a.toY - 10);
  ctx.stroke();
  ctx.restore();
}

// ---------------------------------------------------------------- the room

const waiting = new WeakMap<World, EndingActor[]>();
/** The squad at the door, the first echo on the floor: they are there before anything is chosen. */
function peopleWaiting(world: World): EndingActor[] {
  let list = waiting.get(world);
  if (!list) {
    const { wheel, echo } = ENDING_SPOTS;
    list = [makeActor('echo', echo, { seated: true, facing: Math.PI }), makeActor('brun', { x: ENDING_SPOTS.list.x + 74, y: ENDING_SPOTS.list.y + 26 }, { facing: Math.PI })];
    // A guest does not know who is alive in the host's story: the marks only say that there are enough.
    const guards = world.netRole === 'client' ? (['ilsa', 'teo'] as const) : listDoorGuards(getNarrativeMemory()).reverse();
    guards.forEach((id, i) => list!.push(makeActor(id, { x: wheel.x + 110 + (i % 3) * 56, y: wheel.y - 40 + Math.floor(i / 3) * 62 + (i % 2) * 18 }, { facing: i % 2 ? Math.PI : 0 })));
    waiting.set(world, list);
  }
  return list;
}

export function appendEndingYSortItems(queue: YSortableItem[], world: World, sector: WorldSectorIR, _state: WorldRegionRuntimeState, clock: number): void {
  if (sector.id !== ENDING_ROOM_ID) return;
  const st = world.runtime.ending;
  const offered = !st && isEndingOffered(world, 'table');
  if (!st && !offered) {
    waiting.delete(world);
    return;
  }
  const { pendulum, chair, list } = ENDING_SPOTS;
  push(queue, pendulum.y, 1, (ctx) => drawPendulum(ctx, st, clock));
  lampsOf(world)?.forEach((state, i) => {
    const l = COLONY_LAMPS[i];
    push(queue, l.y, 10 + i, (ctx) => drawRegionProp(ctx, COLONY_LAMP, { state }, state, l.x, l.y, state === 'out' ? 0 : clock));
  });

  if (offered || st?.id === 'table') {
    const pulled = offered ? 22 : 0;
    appendChair(queue, 30, chair.x, SEAT.y + pulled, true, true);
    push(queue, 703, 31, (ctx) => drawRegionProp(ctx, PLACE_SETTING, { salt: st?.target !== 0 }, st?.target !== 0 ? '1' : '0', chair.x, 690), SORT_SUBLAYER.solid);
  }
  if (offered ? isEndingOffered(world, 'count') : st?.id === 'count') push(queue, 703.5, 32, (ctx) => drawRegionProp(ctx, BRUN_LIST, null, '', list.x, 684), SORT_SUBLAYER.solid);
  if (offered ? isEndingOffered(world, 'lastwatch') : st?.id === 'lastwatch') appendDoor(queue, st, clock);

  if (st) {
    appendCast(queue, world, st, clock);
    return;
  }
  const people = peopleWaiting(world).filter((a) => isEndingOffered(world, a.id === 'echo' ? 'relief' : a.id === 'brun' ? 'count' : 'lastwatch'));
  people.forEach((a, i) => push(queue, a.y + 9, 100 + i, (ctx) => drawEndingPerson(ctx, world, a, i, a.x, a.y, clock + i), SORT_SUBLAYER.actor));
}

// ---------------------------------------------------------------- light

type WriteLight = (pool: PooledDynamicLightBuffer, x: number, y: number, radius: number, color: string, alpha: number, priority: number, category: DynamicLightCategory) => void;

export function injectEndingLights(world: World, pool: PooledDynamicLightBuffer, clock: number, write: WriteLight): void {
  if (world.runtime.worldRegion?.activeSectorId !== ENDING_ROOM_ID) return;
  lampsOf(world)?.forEach((state, i) => {
    if (state === 'out') return;
    const l = COLONY_LAMPS[i];
    const call = state === 'calling' ? 0.72 + 0.28 * Math.sin(clock * 9) : 1;
    write(pool, l.x + 13, l.y - 58, state === 'calling' ? 250 : 170, state === 'answered' ? ACT1_LAMP_HOT_HEX : PROP_GLOW_HEX.flame, 0.22 * call, 40, 'brazier');
  });
}

// ---------------------------------------------------------------- words

const promptText = (p: EndingPrompt): string => (p.knock ? `[T] · ${p.label}` : p.near ? `[E] mantén · ${p.label}` : p.label);

function drawPrompt(ctx: CanvasRenderingContext2D, p: EndingPrompt): void {
  const y = p.y - (p.knock ? 74 : 62);
  if (p.progress > 0 && !p.knock) {
    ctx.strokeStyle = ACT1_LAMP_HOT_HEX;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 24, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, p.progress));
    ctx.stroke();
  }
  ctx.fillStyle = p.near ? ACT1_LAMP_HOT_HEX : UI_ROLE_HEX;
  ctx.globalAlpha = p.near ? 1 : 0.85;
  inkText(ctx, promptText(p), p.x, y);
  ctx.globalAlpha = 1;
}

/** A name over its chair: the one being read or, in La Mesa, yours. */
function drawWord(ctx: CanvasRenderingContext2D, st: EndingState): void {
  if (!st.word) return;
  if (st.id === 'table') {
    if (st.step !== TABLE_STEP.last) return;
    ctx.globalAlpha = Math.min(1, Math.max(0, (st.clock - 3.6) / 1.4));
    ctx.font = 'bold 17px Georgia, serif';
    ctx.fillStyle = ACT1_LAMP_AMBER_HEX;
    inkText(ctx, st.word, SEAT.x, SEAT.y + 52);
    return;
  }
  const seat = st.id === 'count' && st.step < COUNT_STEP.roll ? st.cast[Math.round(st.count) - 1] : undefined;
  if (!seat) return;
  ctx.globalAlpha = 1;
  ctx.font = 'bold 18px Georgia, serif';
  ctx.fillStyle = UI_ROLE_HEX;
  inkText(ctx, st.word, seat.x, seat.y - 66 - (1 - seat.shown) * 16);
}

export function drawEndingWords(ctx: CanvasRenderingContext2D, world: World): void {
  const st = world.runtime.ending;
  if (!st || st.plate >= 0) return;
  ctx.save();
  ctx.textAlign = 'center';
  drawWord(ctx, st);
  ctx.globalAlpha = 1;
  ctx.font = 'bold 13px monospace';
  const prompt = getEndingPrompt(world);
  if (prompt) drawPrompt(ctx, prompt);
  ctx.restore();
}

