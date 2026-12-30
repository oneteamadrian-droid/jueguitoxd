/**
 * The people standing against the walls of the ossuary. They are part of the room: nothing hurts them and they hurt
 * nobody. Each one turns to you only while you are not looking at it. Host/solo; guests see them facing the wall.
 */
import type { Vec2 } from '../core/types';
import type { World } from '../core/World';
import { hasRegionMark } from '../core/worldRegion/interludeRegions';
import type { WorldSectorIR } from '../core/worldRegion/worldRegionTypes';
import { SeededRng } from '../engine/SeededRng';
import { WALKABLE } from './regionPaths';
import { getActiveWorldRegion } from './worldRegionRuntime';
import { normalizeAngleDiff } from './weapons/weaponBallistics';

export const POZO_WITNESS_ROOM = 'pozo_l2_osario';
const WANTED = 12;
const APART_PX = 125;
const NEAR_PX = 420;
const CONE_RAD = 0.55;
const TURN_RAD_PER_SEC = 1.5;

export interface PozoWitness extends Vec2 {
  /** Where it looks when nobody is there. */
  readonly home: number;
  facing: number;
  readonly variant: number;
}

let planned: { readonly key: string; readonly places: readonly Omit<PozoWitness, 'facing'>[] } | null = null;

/** Feet against a wall to the north, out of the way of doors and of whatever can be used. */
export function planPozoWitnesses(sector: WorldSectorIR): readonly Omit<PozoWitness, 'facing'>[] {
  const key = `${sector.id}:${sector.layoutKey ?? ''}`;
  if (planned?.key === key) return planned.places;
  const { cols, rows, tileSize: ts, collisionGrid: grid } = sector;
  const rng = new SeededRng(`${key}:testigos`);
  const clear = (x: number, y: number): boolean =>
    sector.gates.every((g) => Math.hypot(g.x + g.width / 2 - x, g.y + g.height / 2 - y) > ts * 2.6) && sector.spawns.every((s) => Math.hypot(s.x - x, s.y - y) > ts * 1.6);
  const spots: Omit<PozoWitness, 'facing'>[] = [];
  for (let row = 1; row < rows - 1; row++) {
    for (let col = 1; col < cols - 1; col++) {
      if (!WALKABLE.has(grid[row * cols + col]) || WALKABLE.has(grid[(row - 1) * cols + col])) continue;
      const x = (col + 0.5) * ts;
      const y = row * ts + 24;
      if (clear(x, y)) spots.push({ x, y, home: -Math.PI / 2, variant: rng.int(0, 3) });
    }
  }
  const places: Omit<PozoWitness, 'facing'>[] = [];
  for (const s of rng.shuffle(spots)) {
    if (places.length >= WANTED) break;
    if (places.every((p) => Math.hypot(p.x - s.x, p.y - s.y) >= APART_PX)) places.push(s);
  }
  planned = { key, places };
  return places;
}

const states = new WeakMap<World, { readonly key: string; readonly people: PozoWitness[] }>();

export function getPozoWitnesses(world: World): readonly PozoWitness[] {
  const sector = getActiveWorldRegion(world)?.sector;
  if (sector?.id !== POZO_WITNESS_ROOM) return [];
  const key = `${sector.id}:${sector.layoutKey ?? ''}`;
  let st = states.get(world);
  if (st?.key !== key) states.set(world, (st = { key, people: planPozoWitnesses(sector).map((p) => ({ ...p, facing: p.home })) }));
  return st.people;
}

export const resetPozoWitnesses = (world: World): void => void states.delete(world);

export function tickPozoWitnesses(world: World, dt: number): void {
  const state = world.runtime.worldRegion;
  const everybody = hasRegionMark(state, 'pozo:disparo');
  for (const w of getPozoWitnesses(world)) {
    let near = null as null | { x: number; y: number };
    let watched = false;
    for (const p of world.livingPlayers()) {
      const d = Math.hypot(p.x - w.x, p.y - w.y);
      if ((everybody || d < NEAR_PX) && (!near || d < Math.hypot(near.x - w.x, near.y - w.y))) near = p;
      watched ||= d < NEAR_PX && Math.abs(normalizeAngleDiff(Math.atan2(w.y - p.y, w.x - p.x), p.aimAngle)) < CONE_RAD;
    }
    if (watched && !everybody) continue;
    const want = near ? Math.atan2(near.y - w.y, near.x - w.x) : w.home;
    const diff = normalizeAngleDiff(want, w.facing);
    const step = TURN_RAD_PER_SEC * (everybody ? 4 : 1) * dt;
    w.facing += Math.max(-step, Math.min(step, diff));
  }
}
