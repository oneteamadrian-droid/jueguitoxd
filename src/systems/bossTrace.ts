/**
 * What is left in a room of the boss that did not come in this outing (`climaxPlan.ts`): one painted thing against the
 * wall and one line, once, for whoever comes close. Marga Soler, when she does not fight, is there herself.
 */
import type { Vec2 } from '../core/types';
import type { World } from '../core/World';
import { REGION_CELL, type WorldRegionRuntimeState, type WorldSectorIR } from '../core/worldRegion/worldRegionTypes';
import { CLIMAX_RULES, MID_BOSS_STORY, type MidBossId } from '../data/roomClimax';
import { findSectorBoss } from './climaxPlan';
import { queueStoryLines } from './story/storyLinePlayer';

export interface BossTrace extends Vec2 {
  readonly bossId: MidBossId;
}

const MARGA_NODE_ID = 'trono_l4_marga_door';
const CLEAR_OF_USE_PX = 150;
const traces = new Map<string, BossTrace | null>();

/** Pure: same room, same outing, same place on every machine. */
export function planBossTrace(regionId: string, sector: WorldSectorIR): BossTrace | null {
  const seed = sector.layoutKey;
  if (!seed) return null;
  const key = `${regionId}:${sector.id}:${seed}`;
  const known = traces.get(key);
  if (known !== undefined) return known;
  if (traces.size > 200) traces.clear();
  const boss = findSectorBoss(regionId, seed, sector.id);
  const spot = !boss || boss.present ? null : boss.id === 'marga_soler' ? sector.interactables.find((n) => n.nodeId === MARGA_NODE_ID) : findWallSpot(sector);
  const trace = boss && spot ? { bossId: boss.id, x: spot.x, y: spot.y } : null;
  traces.set(key, trace);
  return trace;
}

/** Three cells of floor under a wall, the nearest to the middle of the room. */
function findWallSpot(sector: WorldSectorIR): Vec2 | null {
  const { cols, rows, tileSize: ts, collisionGrid: grid } = sector;
  const busy = [
    ...sector.spawns, ...sector.switches, ...sector.interactables,
    ...sector.gates.map((g) => ({ x: g.x + g.width / 2, y: g.y + g.height / 2 })),
  ];
  let best: Vec2 | null = null;
  let bestScore = Infinity;
  for (let row = 1; row < rows - 2; row++) {
    for (let col = 2; col < cols - 2; col++) {
      const i = row * cols + col;
      const open = [-1, 0, 1].every((d) => grid[i + d] === REGION_CELL.EMPTY && grid[i + cols + d] === REGION_CELL.EMPTY && grid[i - cols + d] === REGION_CELL.WALL);
      if (!open) continue;
      const p = { x: (col + 0.5) * ts, y: (row + 0.5) * ts };
      if (busy.some((b) => Math.hypot(b.x - p.x, b.y - p.y) < CLEAR_OF_USE_PX)) continue;
      const score = Math.abs(p.x - sector.widthPx / 2) + row * 8;
      if (score < bestScore) {
        bestScore = score;
        best = p;
      }
    }
  }
  return best;
}

/** Host/solo tick. Nothing is said while somebody shoots. */
export function tickBossTrace(world: World, sector: WorldSectorIR, state: WorldRegionRuntimeState): void {
  const trace = planBossTrace(state.regionId, sector);
  if (!trace || trace.bossId === 'marga_soler' || state.activeEncounterZoneId) return;
  const mark = `rastro:${trace.bossId}`;
  if (state.usedInteractableIds.includes(mark)) return;
  if (!world.livingPlayers().some((p) => Math.hypot(p.x - trace.x, p.y - trace.y) <= CLIMAX_RULES.tracePx)) return;
  state.usedInteractableIds.push(mark);
  queueStoryLines(world, [{ speaker: 'narrator', text: MID_BOSS_STORY[trace.bossId].trace }]);
}
