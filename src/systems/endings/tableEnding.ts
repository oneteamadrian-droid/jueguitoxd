/**
 * La Mesa. The same dinner three times: the first you pass the salt, the second you already know when, the third your
 * hand goes on its own. You can stand up and leave; the door gives to the table.
 */
import type { PlayerEntity, Vec2 } from '../../core/types';
import type { World } from '../../core/World';
import { findSafeArenaPosition } from '../../core/world/worldGeometry';
import { ENDING_SPOTS, TABLE_ENDING } from '../../data/endings';
import { isStoryTalking, queueStoryLines } from '../story/storyLinePlayer';
import { listDiners, tableSeat, type EndingMemory } from './endingRules';
import { makeActor, nextStep, type EndingState } from './endingState';

export const TABLE_STEP = { dinner: 0, last: 1 } as const;
const LAPS = 3;
/** Past this the room folds: you walk in from the other side. */
const FOLD_PX = 470;
const STAND_UP_SEC = 0.35;
/** The lamps blink when the evening starts again. */
const BLINK_SEC = 0.7;

export const SEAT: Vec2 = { x: ENDING_SPOTS.chair.x, y: ENDING_SPOTS.chair.y - 14 };
/** Whoever leads has the chair that was pulled out, and the others sit beside it. The same on every machine. */
export const seatOf = (slot: number): Vec2 => ({ x: SEAT.x + [0, -68, 68, -136][slot % 4], y: SEAT.y });

export function startTable(world: World, st: EndingState, memory: EndingMemory): void {
  const seats = Array.from({ length: 18 }, (_, i) => tableSeat(i)).filter((s) => world.players.every((p) => Math.hypot(s.x - seatOf(p.slot).x, s.y - SEAT.y) > 40));
  st.cast = [
    makeActor('voss', ENDING_SPOTS.voss, { facing: Math.PI, seated: true }),
    ...listDiners(memory).map((id, i) => makeActor(id, seats[i], { facing: seats[i].facing, seated: true })),
  ];
  world.livingPlayers().forEach((p) => sit(st, p));
  startLap(world, st);
}

function sit(st: EndingState, p: PlayerEntity): void {
  Object.assign(p, seatOf(p.slot));
  p.prevX = p.x;
  p.prevY = p.y;
  p.vx = p.vy = 0;
  st.mem[`up${p.slot}`] = 0;
  st.variant &= ~(1 << p.slot);
}

function startLap(world: World, st: EndingState): void {
  Object.assign(st, { clock: 0, target: -1, hold: 0 });
  st.mem.passed = 0;
  st.mem.told = 0;
  queueStoryLines(world, [TABLE_ENDING.salt]);
}

/** Seated until they push back the chair, which takes a moment. */
export function isSeatedAt(st: EndingState, slot: number): boolean {
  return st.id === 'table' && (st.step === TABLE_STEP.last || (st.variant & (1 << slot)) === 0);
}

function tickWalkers(world: World, st: EndingState, dt: number): void {
  for (const p of world.livingPlayers()) {
    const key = `up${p.slot}`;
    if (isSeatedAt(st, p.slot)) {
      // The salt first: nobody leaves with somebody waiting for it.
      const wants = Math.hypot(p.vx, p.vy) > 40 && st.mem.passed === 1 && st.step === TABLE_STEP.dinner;
      st.mem[key] = wants ? (st.mem[key] ?? 0) + dt : 0;
      if (st.mem[key] > STAND_UP_SEC) st.variant |= 1 << p.slot;
      Object.assign(p, seatOf(p.slot));
      continue;
    }
    const dx = p.x - 960;
    const dy = p.y - 640;
    if (Math.abs(dx) < FOLD_PX + 150 && Math.abs(dy) < FOLD_PX) continue;
    const to = findSafeArenaPosition(
      world.room, 960 + (Math.abs(dx) >= FOLD_PX + 150 ? -Math.sign(dx) * (FOLD_PX + 110) : dx),
      640 + (Math.abs(dy) >= FOLD_PX ? -Math.sign(dy) * (FOLD_PX - 40) : dy), 20, { x: 960, y: 840 },
    );
    p.x = p.prevX = to.x;
    p.y = p.prevY = to.y;
    if (st.mem.folded) continue;
    st.mem.folded = 1;
    queueStoryLines(world, [TABLE_ENDING.back]);
  }
}

/** `held` is somebody at the table keeping [E] down. Returns true when it is over. */
export function tickTable(world: World, st: EndingState, held: boolean, dt: number): boolean {
  tickWalkers(world, st, dt);
  if (st.step === TABLE_STEP.last) return st.clock > 9;
  const lap = Math.round(st.count);
  // Lights up again at the start of each evening.
  st.dark = lap > 0 ? Math.max(0, 1 - st.clock / BLINK_SEC) : 0;
  if (st.mem.passed === 0) {
    st.target = 0;
    // The last time it does not wait for you.
    const alone = lap === LAPS - 1;
    st.hold = held || alone ? Math.min(1, st.hold + dt / (alone ? 1.1 : 0.5)) : 0;
    if (st.hold < 1 || st.clock < 1.2) return false;
    st.mem.passed = 1;
    st.target = -1;
    st.hold = 0;
    return false;
  }
  if (st.mem.told === 0) {
    st.mem.told = 1;
    queueStoryLines(world, TABLE_ENDING.joke[lap]);
    st.mem.laugh = 0;
    return false;
  }
  if (isStoryTalking(world)) return false;
  st.mem.laugh += dt;
  // `target` 1: everybody laughs, and nobody is heard.
  st.target = 1;
  if (st.mem.laugh < 2.2) return false;
  st.count += 1;
  if (st.count < LAPS) {
    world.livingPlayers().forEach((p) => sit(st, p));
    startLap(world, st);
    return false;
  }
  nextStep(st);
  st.target = -1;
  st.dark = 0;
  world.livingPlayers().forEach((p) => sit(st, p));
  queueStoryLines(world, [TABLE_ENDING.last]);
  return false;
}
