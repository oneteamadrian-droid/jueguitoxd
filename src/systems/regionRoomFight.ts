/**
 * Fights of the connected maps that use the whole room: they start when the player walks in, enemies come from all
 * over the floor, and the doors stay shut until it is over. Boss rooms keep their own threshold.
 * Pure headless TypeScript (no RNG: every place follows from the map and from where the players stand).
 */
import { getNarrativeMemory } from '../core/save/worldSaveStore';
import { getWorldCampaignContext } from '../core/rpg/campaignAndContracts';
import type { PlayerEntity, Vec2 } from '../core/types';
import type { World } from '../core/World';
import { ACT4_CENIZAS_ACT_ID, resolveRefineryValveBypass } from '../core/worldRegion/act4CenizasLoader';
import { ACT5_TRONO_ACT_ID } from '../core/worldRegion/act5TronoLoader';
import {
  REGION_CELL,
  type EncounterZoneEntityIR,
  type WorldRegionRuntimeState,
  type WorldSectorIR,
} from '../core/worldRegion/worldRegionTypes';
import { ensureAct4StoryState } from './act4StorySystem';
import { ensureAct5StoryState } from './act5StorySystem';
import { isCentinelaZone } from './bastionCentinelaZone';
import { BASTION_REGION_ID } from './frontStateSystem';
import { isActFinaleZone } from './regionActBoss';
import { isDescentRoom } from '../data/descent';
import { isDescentDoorHeld } from './descentState';
import { isDepositoHoldingFire } from './depositoBattle';
import { isFalseVoiceOn } from './falseVoice';
import { isInterludeHoldingFire } from './interludeRules';
import { isOnMovingWagon } from './regionWagon';
import { getActiveSectorLookup, getEffectiveCollisionCell } from './worldRegionCollision';

/** Nobody appears closer than this to a player, unless the room leaves no other place. */
export const ROOM_FIGHT_CLEARANCE_PX = 360;
/** Breath between two fights of the same room. */
export const NEXT_ROOM_FIGHT_DELAY_SEC = 2;
const MIN_SETTLE_DISTANCE_PX = 220;
const WANTED_SPAWNS = 28;
const MIN_SPAWNS = 6;
const STRAY_CHECK_SEC = 0.5;
const STRAY_CHECKS_BEFORE_RETURN = 4;

type Point = Readonly<Vec2>;

// ---------------------------------------------------------------- which fights are of the whole room

export function isWholeRoomZone(world: World, regionId: string, sector: WorldSectorIR, zone: EncounterZoneEntityIR): boolean {
  if (zone.bossId || isCentinelaZone(regionId, zone.zoneId) || isActFinaleZone(world, zone.zoneId)) return false;
  return !(sector.id === 'sector_c' && zone.isElite);
}

function isZonePending(state: WorldRegionRuntimeState, zone: EncounterZoneEntityIR): boolean {
  if (state.triggeredZoneIds.includes(zone.zoneId)) return false;
  return zone.respawnMode === 'on_reenter' || !state.clearedZoneIds.includes(zone.zoneId);
}

/** Somebody waits in this room with a story to tell: nobody attacks it. */
function isStoryRoom(world: World, regionId: string): boolean {
  if (regionId !== BASTION_REGION_ID) return false;
  const graph = world.runtime.stageGraph;
  return graph?.nodes[graph.currentNodeId]?.kind === 'historia';
}

/** A choice that only makes sense before the first shot. The doors ahead stay shut, so it is never a way around. */
function isStoryHoldingFire(world: World, zoneId: string): boolean {
  const ctx = getWorldCampaignContext(world);
  if (!ctx.inCampaignExpedition) return false;
  if (ctx.actId === ACT4_CENIZAS_ACT_ID && zoneId === 'cz_l2_refineria_coro') {
    return resolveRefineryValveBypass(getNarrativeMemory(), ensureAct4StoryState(world).bypassesChoir).bypassAvailable;
  }
  return ctx.actId === ACT5_TRONO_ACT_ID && zoneId === 'tr_l4_marga_soler' && !ensureAct5StoryState(world).margaDoorwayHeard;
}

const isInside = (p: Point, z: EncounterZoneEntityIR): boolean =>
  p.x >= z.x && p.x <= z.x + z.width && p.y >= z.y && p.y <= z.y + z.height;

export function findPendingRoomFight(world: World, sector: WorldSectorIR, state: WorldRegionRuntimeState): EncounterZoneEntityIR | null {
  if (isStoryRoom(world, state.regionId)) return null;
  return sector.encounterZones.find((z) => isZonePending(state, z) && isWholeRoomZone(world, state.regionId, sector, z)) ?? null;
}

/** The fight that starts this tick, if any. */
export function pickZoneToStart(
  world: World,
  sector: WorldSectorIR,
  state: WorldRegionRuntimeState,
  alive: readonly PlayerEntity[],
  dt: number,
): EncounterZoneEntityIR | null {
  if (state.activeEncounterZoneId || alive.length === 0) return null;
  const roomFight = findPendingRoomFight(world, sector, state);
  if (roomFight) {
    if ((state.nextFightDelaySec ?? 0) > 0) {
      state.nextFightDelaySec = Math.max(0, state.nextFightDelaySec! - dt);
      return null;
    }
    if (isInterludeHoldingFire(state, roomFight.zoneId) || isDepositoHoldingFire(world, roomFight.zoneId)) return null;
    return isStoryHoldingFire(world, roomFight.zoneId) && !alive.some((p) => isInside(p, roomFight)) ? null : roomFight;
  }
  return (
    sector.encounterZones.find(
      (z) => isZonePending(state, z) && !isWholeRoomZone(world, state.regionId, sector, z) && alive.some((p) => isInside(p, z)),
    ) ?? null
  );
}

/** True while a whole-room fight is on or still to come: no door of the room lets anybody through. */
export function areRegionDoorsHeld(world: World): boolean {
  const active = getActiveSectorLookup(world);
  if (!active) return false;
  if (isDescentDoorHeld(world) || isFalseVoiceOn(world)) return true;
  const { sector, state } = active;
  if (world.netRole === 'client') {
    // The host decides. A client only paints it, from the enemies it can see.
    return (
      world.livingEnemyCount() > 0 &&
      sector.encounterZones.some((z) => isWholeRoomZone(world, state.regionId, sector, z) && !state.clearedZoneIds.includes(z.zoneId))
    );
  }
  const current = state.activeEncounterZoneId;
  if (current) {
    const zone = sector.encounterZones.find((z) => z.zoneId === current);
    return Boolean(zone && isWholeRoomZone(world, state.regionId, sector, zone));
  }
  return findPendingRoomFight(world, sector, state) !== null;
}

// ---------------------------------------------------------------- places

const isFloor = (cell: number): boolean =>
  cell === REGION_CELL.EMPTY || cell === REGION_CELL.BRIDGE || cell === REGION_CELL.VOLTAIC_CONDUIT || cell === REGION_CELL.PHASE_GATE;

/** Cells a player can walk to from `from`, 1 per reachable cell. */
export function findReachableCells(sector: WorldSectorIR, state: WorldRegionRuntimeState, from: readonly Point[]): Uint8Array {
  const { cols, rows, tileSize: ts } = sector;
  const seen = new Uint8Array(cols * rows);
  const queue: number[] = [];
  const visit = (col: number, row: number): void => {
    if (col < 0 || row < 0 || col >= cols || row >= rows) return;
    const idx = row * cols + col;
    if (seen[idx] || !isFloor(getEffectiveCollisionCell(sector, state, col, row))) return;
    seen[idx] = 1;
    queue.push(idx);
  };
  for (const p of from) visit(Math.floor(p.x / ts), Math.floor(p.y / ts));
  for (let head = 0; head < queue.length; head++) {
    const col = queue[head] % cols;
    const row = Math.floor(queue[head] / cols);
    visit(col + 1, row);
    visit(col - 1, row);
    visit(col, row + 1);
    visit(col, row - 1);
  }
  return seen;
}

function reachableNow(world: World, sector: WorldSectorIR, state: WorldRegionRuntimeState): Uint8Array {
  const near = findReachableCells(sector, state, world.livingPlayers());
  // A player in the middle of a dash over a pit stands on no floor: the door they came in by always is.
  return near.includes(1) ? near : findReachableCells(sector, state, [world.room.playerSpawn, ...sector.spawns]);
}

const nearestDistance = (p: Point, others: readonly Point[]): number =>
  others.reduce((best, o) => Math.min(best, Math.hypot(p.x - o.x, p.y - o.y)), Infinity);

/** Places all over the floor, each as far as possible from the ones before, and none next to a player. */
export function collectRoomFightSpawns(world: World, sector: WorldSectorIR, state: WorldRegionRuntimeState): Vec2[] {
  const { cols, rows, tileSize: ts } = sector;
  const reachable = reachableNow(world, sector, state);
  const players = world.livingPlayers();
  const anchors: readonly Point[] = players.length > 0 ? players : [world.room.playerSpawn];
  const all: Vec2[] = [];
  for (let row = 1; row < rows - 1; row++) {
    for (let col = 1; col < cols - 1; col++) {
      if (reachable[row * cols + col]) all.push({ x: (col + 0.5) * ts, y: (row + 0.5) * ts });
    }
  }
  let free = all.filter((p) => nearestDistance(p, anchors) >= ROOM_FIGHT_CLEARANCE_PX);
  if (free.length < MIN_SPAWNS) {
    free = [...all].sort((a, b) => nearestDistance(b, anchors) - nearestDistance(a, anchors)).slice(0, MIN_SPAWNS);
  }
  const chosen: Vec2[] = [];
  const gap = free.map((p) => nearestDistance(p, anchors));
  while (chosen.length < WANTED_SPAWNS && chosen.length < free.length) {
    let best = 0;
    for (let i = 1; i < free.length; i++) if (gap[i] > gap[best]) best = i;
    if (gap[best] <= 0) break;
    const pick = free[best];
    chosen.push(pick);
    for (let i = 0; i < free.length; i++) gap[i] = Math.min(gap[i], Math.hypot(free[i].x - pick.x, free[i].y - pick.y));
  }
  return chosen;
}

const isOn = (cells: Uint8Array, sector: WorldSectorIR, p: Point): boolean =>
  cells[Math.floor(p.y / sector.tileSize) * sector.cols + Math.floor(p.x / sector.tileSize)] === 1;

/** Whoever was placed by a rule that knows nothing of walls and pits ends on floor the player can walk to. */
export function settleRoomFight(world: World, sector: WorldSectorIR, state: WorldRegionRuntimeState): void {
  const reachable = reachableNow(world, sector, state);
  const players = world.livingPlayers();
  const spawns = world.room.enemySpawns;
  if (spawns.length === 0) return;
  const settle = (p: Vec2): boolean => {
    if (isOn(reachable, sector, p) && nearestDistance(p, players) >= MIN_SETTLE_DISTANCE_PX) return false;
    const to = spawns.reduce((best, s) => (Math.hypot(s.x - p.x, s.y - p.y) < Math.hypot(best.x - p.x, best.y - p.y) ? s : best));
    p.x = to.x;
    p.y = to.y;
    return true;
  };
  for (const e of world.enemies) {
    if (e.dying || !settle(e)) continue;
    e.prevX = e.x;
    e.prevY = e.y;
  }
  for (const t of world.encounter.pendingWaveTelegraphs ?? []) settle(t);
}

// ---------------------------------------------------------------- nobody is left where he cannot be fought

interface StrayWatch {
  clock: number;
  strikes: Map<number, number>;
}

const watches = new WeakMap<World, StrayWatch>();

/** The doors need every enemy dead, so one that ends where nobody can walk comes back to the floor. */
export function returnStrayEnemies(world: World, sector: WorldSectorIR, state: WorldRegionRuntimeState, dt: number): void {
  if (!state.activeEncounterZoneId && !isDescentRoom(sector.id)) {
    watches.delete(world);
    return;
  }
  let watch = watches.get(world);
  if (!watch) watches.set(world, (watch = { clock: 0, strikes: new Map() }));
  watch.clock += dt;
  if (watch.clock < STRAY_CHECK_SEC) return;
  watch.clock = 0;
  const reachable = reachableNow(world, sector, state);
  for (const e of world.enemies) {
    if (e.dying || e.truceHold || isOn(reachable, sector, e) || isOnMovingWagon(sector, state, e)) {
      watch.strikes.delete(e.id);
      continue;
    }
    const strikes = (watch.strikes.get(e.id) ?? 0) + 1;
    watch.strikes.set(e.id, strikes);
    if (strikes < STRAY_CHECKS_BEFORE_RETURN) continue;
    watch.strikes.delete(e.id);
    const { cols, tileSize: ts } = sector;
    let to: Vec2 | null = null;
    let best = Infinity;
    for (let i = 0; i < reachable.length; i++) {
      if (!reachable[i]) continue;
      const p = { x: ((i % cols) + 0.5) * ts, y: (Math.floor(i / cols) + 0.5) * ts };
      const d = Math.hypot(p.x - e.x, p.y - e.y);
      if (d < best) {
        best = d;
        to = p;
      }
    }
    if (!to) continue;
    e.x = to.x;
    e.y = to.y;
    e.prevX = to.x;
    e.prevY = to.y;
  }
}
