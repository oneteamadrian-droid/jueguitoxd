/**
 * Walls, cover and pits of the active map room as rectangles, so enemies walk around them and do not aim through them.
 * Rebuilt only when the room, its broken cover or its secret walls change,
 * when the wagon of the room leaves or arrives, or when its load falls.
 */
import type { ObstacleRect } from '../core/types';
import type { World } from '../core/World';
import { REGION_CELL, type WorldRegionRuntimeState, type WorldSectorIR } from '../core/worldRegion/worldRegionTypes';
import { getWagonTravel } from './regionWagon';
import { machineOverMark } from './roomMachinePlan';
import { getActiveSectorLookup, getEffectiveCollisionCell } from './worldRegionCollision';

const NONE: readonly ObstacleRect[] = [];
const cache = new WeakMap<WorldSectorIR, { key: string; rects: ObstacleRect[] }>();

type Blocker = 'tall' | 'low' | null;

function blockerAt(sector: WorldSectorIR, state: WorldRegionRuntimeState, col: number, row: number): Blocker {
  const cell = getEffectiveCollisionCell(sector, state, col, row);
  if (cell === REGION_CELL.WALL || cell === REGION_CELL.SECRET_WALL || cell === REGION_CELL.COVER) return 'tall';
  return cell === REGION_CELL.PIT ? 'low' : null;
}

/** Joins equal neighbours into as few rectangles as a greedy pass gives. The outer ring is the arena bound already. */
function buildRects(sector: WorldSectorIR, state: WorldRegionRuntimeState): ObstacleRect[] {
  const { cols, rows, tileSize: ts } = sector;
  const used = new Uint8Array(cols * rows);
  const rects: ObstacleRect[] = [];
  for (let row = 1; row < rows - 1; row++) {
    for (let col = 1; col < cols - 1; col++) {
      const kind = used[row * cols + col] ? null : blockerAt(sector, state, col, row);
      if (!kind) continue;
      const free = (c: number, r: number): boolean => !used[r * cols + c] && blockerAt(sector, state, c, r) === kind;
      let w = 1;
      while (col + w < cols - 1 && free(col + w, row)) w++;
      let h = 1;
      grow: while (row + h < rows - 1) {
        for (let c = col; c < col + w; c++) if (!free(c, row + h)) break grow;
        h++;
      }
      for (let r = row; r < row + h; r++) used.fill(1, r * cols + col, r * cols + col + w);
      rects.push({ x: col * ts, y: row * ts, w: w * ts, h: h * ts, ...(kind === 'low' ? { low: true } : {}) });
    }
  }
  return rects;
}

export function getRegionSolids(world: World): readonly ObstacleRect[] {
  if (!world.runtime.worldRegion) return NONE;
  const active = getActiveSectorLookup(world);
  if (!active) return NONE;
  const { sector, state } = active;
  const wagon = getWagonTravel(sector, state);
  const key = `${state.brokenCoverBySector[sector.id]?.join() ?? ''}:${state.openedSecretCellsBySector?.[sector.id]?.join() ?? ''}:${wagon ? (wagon.x === wagon.target ? wagon.x : 'moving') : ''}:${state.marks?.includes(machineOverMark(sector.id)) ? 1 : 0}`;
  const cached = cache.get(sector);
  if (cached?.key === key) return cached.rects;
  const rects = buildRects(sector, state);
  cache.set(sector, { key, rects });
  return rects;
}
