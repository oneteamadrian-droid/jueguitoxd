/**
 * El Relevo. Seven lamps call, one colony at a time, and somebody has to answer them all. Whoever answers is the one
 * who stays; the other one gets the morning.
 */
import type { Vec2 } from '../../core/types';
import type { World } from '../../core/World';
import { COLONY_LAMPS, ENDING_SPOTS, RELIEF_ENDING, type EndingLine } from '../../data/endings';
import { SeededRng } from '../../engine/SeededRng';
import { isStoryTalking, queueStoryLines } from '../story/storyLinePlayer';
import type { EndingMemory } from './endingRules';
import { makeActor, nextStep, walkActor, type EndingState } from './endingState';

export const RELIEF_STEP = { calls: 0, seat: 1, leave: 2 } as const;
export const RELIEF_WAKES = 0;
export const RELIEF_STAYS = 1;
const ANSWER_SEC = 0.75;
const DIM_SEC = 0.45;
export const RELIEF_REACH_PX = 84;
const ECHO_SPEED = 205;

const named = (lines: readonly EndingLine[], name: string): EndingLine[] => lines.map((l) => ({ ...l, text: l.text.replace('{name}', name) }));

/** The nearest lamp is never the next one, and it is always the same order for the same game. */
function callOrder(world: World): number[] {
  const rng = new SeededRng(`${world.seed}:relevo`);
  const left = COLONY_LAMPS.map((_, i) => i);
  const out = [0];
  left.splice(0, 1);
  while (left.length > 0) out.push(left.splice(Math.min(left.length - 1, Math.floor(rng.next() * Math.min(3, left.length))), 1)[0]);
  return out;
}

const orders = new WeakMap<EndingState, number[]>();
const orderOf = (world: World, st: EndingState): number[] => {
  let o = orders.get(st);
  if (!o) orders.set(st, (o = callOrder(world)));
  return o;
};

/** Bit i of `count`: that lamp has been answered. Bit i + 7: it has been turned down. */
export const isLampAnswered = (st: EndingState, i: number): boolean => (Math.round(st.count) & (1 << i)) !== 0;
export const isLampDimmed = (st: EndingState, i: number): boolean => (Math.round(st.count) & (1 << (i + 7))) !== 0;
export const answeredLamps = (st: EndingState): number => COLONY_LAMPS.filter((_, i) => isLampAnswered(st, i)).length;

/** In front of the lamp, on the side of the room. */
export const lampSide = (i: number): Vec2 => {
  const l = COLONY_LAMPS[i];
  const d = Math.hypot(960 - l.x, 640 - l.y) || 1;
  return { x: l.x + ((960 - l.x) / d) * 46, y: l.y + ((640 - l.y) / d) * 40 };
};

export function startRelief(world: World, st: EndingState, memory: EndingMemory, soldierName: string): void {
  st.cast = [makeActor('echo', ENDING_SPOTS.echo, { seated: st.variant === RELIEF_WAKES, facing: Math.PI })];
  const texts = st.variant === RELIEF_WAKES ? RELIEF_ENDING.wakes : RELIEF_ENDING.stays;
  queueStoryLines(world, [
    ...(memory.activeRouteId === 'la_linea' ? texts.kael : []), ...(memory.activeRouteId === 'el_umbral' ? named(texts.knows, soldierName) : []), ...texts.start,
  ]);
  st.target = orderOf(world, st)[0];
}

function callNext(world: World, st: EndingState): void {
  const next = orderOf(world, st).find((i) => !isLampAnswered(st, i));
  st.target = next ?? -1;
  if (answeredLamps(st) === 4) queueStoryLines(world, [st.variant === RELIEF_WAKES ? RELIEF_ENDING.wakes.half : RELIEF_ENDING.stays.half]);
}

/** Lamp that somebody of the squad can work now, or -1. */
export function lampInReach(world: World, st: EndingState): number {
  if (st.id !== 'relief' || st.step !== RELIEF_STEP.calls) return -1;
  const near = (i: number): boolean => {
    const at = lampSide(i);
    return world.playersInCircle(at.x, at.y, RELIEF_REACH_PX).length > 0;
  };
  if (st.variant === RELIEF_WAKES) return st.target >= 0 && near(st.target) ? st.target : -1;
  return COLONY_LAMPS.findIndex((_, i) => isLampAnswered(st, i) && !isLampDimmed(st, i) && near(i));
}

/** Of the ones he has already answered, the nearest that still has light. */
export function nearestLampToDim(st: EndingState, from: Vec2): Vec2 | null {
  const far = (p: Vec2): number => Math.hypot(p.x - from.x, p.y - from.y);
  return COLONY_LAMPS.flatMap((_, i) => (isLampAnswered(st, i) && !isLampDimmed(st, i) ? [lampSide(i)] : [])).sort((a, b) => far(a) - far(b))[0] ?? null;
}

function tickCalls(world: World, st: EndingState, held: boolean, dt: number): void {
  const [echo] = st.cast;
  const at = lampInReach(world, st);
  st.hold = held && at >= 0 ? st.hold + dt / (st.variant === RELIEF_WAKES ? ANSWER_SEC : DIM_SEC) : 0;
  if (st.variant === RELIEF_WAKES) {
    if (st.hold < 1) return;
    st.hold = 0;
    st.count = Math.round(st.count) | (1 << at);
    callNext(world, st);
    if (st.target < 0) nextStep(st);
    return;
  }
  if (st.hold >= 1) {
    st.hold = 0;
    st.count = Math.round(st.count) | (1 << (at + 7));
  }
  if (st.target >= 0) {
    if (walkActor(echo, lampSide(st.target), ECHO_SPEED, dt)) {
      st.mem.answering = (st.mem.answering ?? 0) + dt;
      echo.facing = Math.atan2(COLONY_LAMPS[st.target].y - echo.y, COLONY_LAMPS[st.target].x - echo.x);
      if (st.mem.answering > 1.1) {
        st.mem.answering = 0;
        st.count = Math.round(st.count) | (1 << st.target);
        callNext(world, st);
      }
    }
    return;
  }
  // He goes back to the floor and waits for you to finish with the lights.
  if (walkActor(echo, ENDING_SPOTS.echo, ECHO_SPEED, dt)) {
    echo.seated = true;
    echo.facing = Math.PI;
    if (COLONY_LAMPS.every((_, i) => isLampDimmed(st, i))) {
      nextStep(st);
      queueStoryLines(world, [RELIEF_ENDING.stays.last]);
    }
  }
}

export function tickRelief(world: World, st: EndingState, held: boolean, dt: number): boolean {
  const [echo] = st.cast;
  if (st.step !== RELIEF_STEP.calls && st.dark < 0.55) st.dark = Math.min(0.55, st.dark + dt * 0.12);
  if (st.step === RELIEF_STEP.calls) {
    tickCalls(world, st, held, dt);
    return false;
  }
  if (st.step === RELIEF_STEP.seat) {
    // Somebody sits down for good, or walks out.
    const to = st.variant === RELIEF_WAKES ? ENDING_SPOTS.echo : ENDING_SPOTS.door;
    if (st.variant === RELIEF_WAKES && echo.seated) {
      echo.seated = false;
      st.mem.asideX = 1;
    }
    if (st.mem.asideX) walkActor(echo, { x: ENDING_SPOTS.echo.x - 90, y: ENDING_SPOTS.echo.y - 30 }, 90, dt);
    const near = world.playersInCircle(to.x, to.y, RELIEF_REACH_PX).length > 0;
    st.target = 0;
    st.hold = held && near ? st.hold + dt / 1.2 : 0;
    if (st.hold < 1) return false;
    nextStep(st);
    st.target = -1;
    if (st.variant === RELIEF_WAKES) queueStoryLines(world, RELIEF_ENDING.wakes.leave);
    return false;
  }
  if (st.variant === RELIEF_STAYS) {
    st.dark = Math.min(1, st.dark + dt * 0.5);
    return st.clock > 2;
  }
  if (isStoryTalking(world) && st.clock < 7) {
    echo.moving = false;
    return false;
  }
  const out = walkActor(echo, ENDING_SPOTS.door, 170, dt);
  if (out) echo.shown = Math.max(0, echo.shown - dt * 1.5);
  if (out) st.dark = Math.min(1, st.dark + dt * 0.6);
  return out && echo.shown <= 0 && st.dark >= 1;
}

/** You are the one on the floor now. */
export const isPlayerListening = (st: EndingState): boolean => st.id === 'relief' && st.variant === RELIEF_WAKES && st.step === RELIEF_STEP.leave;
