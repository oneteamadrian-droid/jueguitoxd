/** Finds floor for the story markers: reachable on foot, and away from the nodes, gates and levers that also use [E]. */
import type { Vec2 } from '../../core/types';
import { REGION_CELL, type WorldSectorIR } from '../../core/worldRegion/worldRegionTypes';
import { planMachineSpot } from '../roomMachinePlan';
import type { StoryAnchor } from './storyBeatTypes';

const NODE_CLEARANCE = 150;
const GATE_CLEARANCE = 130;
export const STORY_MARKER_SPACING = 176;

const reachableBySector = new WeakMap<WorldSectorIR, readonly Vec2[]>();

function walkable(sector: WorldSectorIR, col: number, row: number): boolean {
  if (col < 0 || row < 0 || col >= sector.cols || row >= sector.rows) return false;
  const code = sector.collisionGrid[row * sector.cols + col];
  return code === REGION_CELL.EMPTY || code === REGION_CELL.BRIDGE;
}

/** Centres of the open tiles a player can walk to from the first spawn. */
function reachableTiles(sector: WorldSectorIR): readonly Vec2[] {
  const known = reachableBySector.get(sector);
  if (known) return known;
  const ts = sector.tileSize;
  const from = sector.spawns[0] ?? { x: sector.widthPx * 0.5, y: sector.heightPx * 0.5 };
  const seen = new Set<number>();
  const queue: Array<[number, number]> = [[Math.floor(from.x / ts), Math.floor(from.y / ts)]];
  const out: Vec2[] = [];
  while (queue.length > 0) {
    const [c, r] = queue.shift()!;
    const key = r * sector.cols + c;
    if (seen.has(key) || !walkable(sector, c, r)) continue;
    seen.add(key);
    if (c > 1 && r > 1 && c < sector.cols - 2 && r < sector.rows - 2) out.push({ x: (c + 0.5) * ts, y: (r + 0.5) * ts });
    queue.push([c + 1, r], [c - 1, r], [c, r + 1], [c, r - 1]);
  }
  reachableBySector.set(sector, out);
  return out;
}

export const isOpenFloor = (sector: WorldSectorIR, x: number, y: number): boolean => walkable(sector, Math.floor(x / sector.tileSize), Math.floor(y / sector.tileSize));

/** Cells under and behind something as big as a table that are not floor. */
function crowding(sector: WorldSectorIR, p: Vec2): number {
  const c = Math.floor(p.x / sector.tileSize);
  const r = Math.floor(p.y / sector.tileSize);
  let busy = 0;
  for (let dr = -2; dr <= 1; dr++) for (let dc = -2; dc <= 2; dc++) if (!walkable(sector, c + dc, r + dr)) busy++;
  return busy;
}

const far = (a: Vec2, b: Vec2, d: number): boolean => Math.hypot(a.x - b.x, a.y - b.y) >= d;

export function placeStoryMarker(
  sector: WorldSectorIR,
  anchor: StoryAnchor | undefined,
  taken: readonly Vec2[],
  ownedNodeIds: readonly string[] = [],
  /** How many of a scene would be inside a wall if it were staged there. */
  crowded: (p: Vec2) => number = () => 0,
): Vec2 | null {
  const node = anchor?.nodeId ? sector.interactables.find((n) => n.nodeId === anchor.nodeId) : undefined;
  const want = anchor?.spot?.(sector) ?? node ?? { x: sector.widthPx * (anchor?.fx ?? 0.5), y: sector.heightPx * (anchor?.fy ?? 0.5) };
  // Planned without the region: at worst it keeps clear of a machine that is not there this time.
  const machine = planMachineSpot(sector);
  const usesInteract = (p: Vec2): boolean =>
    (!machine || (far(p, machine.lever, NODE_CLEARANCE) && far(p, machine.at, NODE_CLEARANCE))) &&
    sector.interactables.every((n) => ownedNodeIds.includes(n.nodeId) || far(p, n, NODE_CLEARANCE)) &&
    sector.switches.every((s) => far(p, s, NODE_CLEARANCE)) &&
    sector.gates.every((g) => far(p, { x: g.x + g.width * 0.5, y: g.y + g.height * 0.5 }, GATE_CLEARANCE));
  let best: Vec2 | null = null;
  let bestDist = Infinity;
  for (const p of reachableTiles(sector)) {
    let d = Math.hypot(p.x - want.x, p.y - want.y) + (anchor?.wide ? crowding(sector, p) * sector.tileSize * 2 : 0);
    if (d >= bestDist) continue;
    d += crowded(p) * sector.tileSize * 1.5;
    if (d < bestDist && taken.every((t) => far(p, t, STORY_MARKER_SPACING)) && usesInteract(p)) {
      best = p;
      bestDist = d;
    }
  }
  return best;
}
