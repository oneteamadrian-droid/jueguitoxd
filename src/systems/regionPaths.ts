/** Shortest ways over the floor of a room, for whoever comes after you. Pure headless TypeScript. */
import type { Vec2 } from '../core/types';
import type { World } from '../core/World';
import { REGION_CELL, type WorldRegionRuntimeState, type WorldSectorIR } from '../core/worldRegion/worldRegionTypes';
import { getEffectiveCollisionCell } from './worldRegionCollision';

export const WALKABLE: ReadonlySet<number> = new Set([REGION_CELL.EMPTY, REGION_CELL.BRIDGE, REGION_CELL.VOLTAIC_CONDUIT]);
const AROUND = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const;

export interface Reach { readonly from: Int32Array; readonly px: Float32Array }

/** Shortest way to every cell of the floor from one of them, without cutting corners. */
export function reachFrom(sector: WorldSectorIR, state: WorldRegionRuntimeState | null, start: number): Reach {
  const { cols, rows, tileSize: ts } = sector;
  const floor = (c: number, r: number): boolean => WALKABLE.has(getEffectiveCollisionCell(sector, state, c, r));
  const from = new Int32Array(cols * rows).fill(-1);
  const px = new Float32Array(cols * rows).fill(Infinity);
  px[start] = 0;
  const queue = [start];
  for (let head = 0; head < queue.length; head++) {
    const at = queue[head];
    const c = at % cols;
    const r = Math.floor(at / cols);
    for (const [dc, dr] of AROUND) {
      if (!floor(c + dc, r + dr) || (dc !== 0 && dr !== 0 && (!floor(c + dc, r) || !floor(c, r + dr)))) continue;
      const next = (r + dr) * cols + c + dc;
      const cost = px[at] + ts * Math.hypot(dc, dr);
      if (cost >= px[next] - 0.01) continue;
      px[next] = cost;
      from[next] = at;
      queue.push(next);
    }
  }
  return { from, px };
}

export const cellOf = (s: WorldSectorIR, p: Vec2): number => Math.floor(p.y / s.tileSize) * s.cols + Math.floor(p.x / s.tileSize);
export const centreOf = (s: WorldSectorIR, i: number): Vec2 => ({ x: ((i % s.cols) + 0.5) * s.tileSize, y: (Math.floor(i / s.cols) + 0.5) * s.tileSize });

export function canStand(world: World, sector: WorldSectorIR, state: WorldRegionRuntimeState, x: number, y: number): boolean {
  const r = world.player.radius;
  return [[-r, 0], [r, 0], [0, -r], [0, r]].every(([dx, dy]) =>
    WALKABLE.has(getEffectiveCollisionCell(sector, state, Math.floor((x + dx) / sector.tileSize), Math.floor((y + dy) / sector.tileSize))));
}

/** A shot of a player passes this close to a place during the step. */
export function isShotNear(world: World, at: Vec2, reachPx: number, dt: number): boolean {
  let hit = false;
  world.projectiles.forEachActive((b) => {
    if (hit || b.owner !== 'player') return;
    const len = Math.hypot(b.vx, b.vy) * dt;
    const t = len > 0 ? Math.max(0, Math.min(1, ((at.x - b.x) * b.vx + (at.y - b.y) * b.vy) / (len * Math.hypot(b.vx, b.vy)))) : 0;
    hit = Math.hypot(b.x + b.vx * dt * t - at.x, b.y + b.vy * dt * t - at.y) <= reachPx;
  });
  return hit;
}
