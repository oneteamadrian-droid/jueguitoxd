/**
 * How whoever is on your side walks the floor of the connected maps: straight when they can, round the walls when not,
 * and back beside the squad when they end where nobody can walk. Companions and the soldiers of the line share it.
 * Pure headless TypeScript (no RNG).
 */
import type { Vec2 } from '../core/types';
import type { World } from '../core/World';
import type { WorldRegionRuntimeState, WorldSectorIR } from '../core/worldRegion/worldRegionTypes';
import { canStand, cellOf, centreOf, reachFrom, type Reach } from './regionPaths';
import { findWalkableSectorPosition, resolveWorldRegionActorCollision } from './worldRegionCollision';

export interface Floor { readonly sector: WorldSectorIR; readonly state: WorldRegionRuntimeState }

export interface Walker extends Vec2 { prevX: number; prevY: number; vx: number; vy: number; facing: number; radius: number }

export interface WalkRules {
  readonly speedPx: number;
  readonly pathEverySec: number;
  readonly lostSec: number;
}

/** What each one is about to do. Worked out again after a save, so it is not part of the run. */
interface Way {
  pathSec: number;
  way: { readonly to: number; readonly reach: Reach } | null;
  lostSec: number;
}
const ways = new WeakMap<Walker, Way>();

export const forgetWay = (w: Walker): void => void ways.delete(w);

export function isStraightWay(world: World, { sector, state }: Floor, from: Vec2, to: Vec2): boolean {
  const far = Math.hypot(to.x - from.x, to.y - from.y);
  for (let d = 16; d < far; d += 16) {
    if (!canStand(world, sector, state, from.x + ((to.x - from.x) * d) / far, from.y + ((to.y - from.y) * d) / far)) return false;
  }
  return canStand(world, sector, state, to.x, to.y);
}

/** One step towards a place by the floor. `home` is where somebody cut off from it is put back. True when that happened. */
export function walkFloor(world: World, floor: Floor, w: Walker, to: Vec2, home: Vec2, rules: WalkRules, dt: number, stopPx = 10): boolean {
  let s = ways.get(w);
  if (!s) ways.set(w, (s = { pathSec: 0, way: null, lostSec: 0 }));
  const { sector } = floor;
  let wasLost = false;
  let next = to;
  let left = Math.hypot(to.x - w.x, to.y - w.y);
  if (left > stopPx && !isStraightWay(world, floor, w, to)) {
    s.pathSec -= dt;
    const goal = cellOf(sector, to);
    if (!s.way || (s.way.to !== goal && s.pathSec <= 0)) {
      s.way = { to: goal, reach: reachFrom(sector, floor.state, goal) };
      s.pathSec = rules.pathEverySec;
    }
    const { reach } = s.way;
    let cell = cellOf(sector, w);
    left = reach.px[cell] ?? Infinity;
    if (!Number.isFinite(left)) {
      // Across a shaft or a shut gate: nobody is left behind for good.
      s.lostSec += dt;
      if (s.lostSec >= rules.lostSec) {
        const at = findWalkableSectorPosition(sector, floor.state, home.x, home.y);
        Object.assign(w, { x: at.x, y: at.y, prevX: at.x, prevY: at.y, vx: 0, vy: 0 });
        s.lostSec = 0;
        wasLost = true;
      }
      left = 0;
      next = w;
    } else {
      next = centreOf(sector, cell);
      for (let i = 0; i < 4 && reach.from[cell] >= 0; i++) {
        cell = reach.from[cell];
        const ahead = centreOf(sector, cell);
        if (i > 0 && !isStraightWay(world, floor, w, ahead)) break;
        next = ahead;
      }
    }
  } else {
    s.way = null;
  }
  if (next !== w && Number.isFinite(left)) s.lostSec = 0;
  const dx = next.x - w.x;
  const dy = next.y - w.y;
  const d = Math.hypot(dx, dy);
  if (left > stopPx && d > 0.5) {
    const speed = Math.min(rules.speedPx, left * 5.6);
    w.vx += ((dx / d) * speed - w.vx) * Math.min(1, dt * 8.5);
    w.vy += ((dy / d) * speed - w.vy) * Math.min(1, dt * 8.5);
    w.facing = Math.atan2(w.vy, w.vx);
  } else {
    const keep = Math.pow(0.85, dt * 60);
    w.vx *= keep;
    w.vy *= keep;
  }
  w.x += w.vx * dt;
  w.y += w.vy * dt;
  resolveWorldRegionActorCollision(world, w);
  return wasLost;
}
