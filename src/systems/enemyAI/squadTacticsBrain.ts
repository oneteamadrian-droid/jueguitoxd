/**
 * Deterministic Room-Level Squad Tactics Brain (1-4p Co-op Safe, Headless, SeededRng-only).
 * Coordinates enemy squads using cached tactical re-evaluation (~8.3 Hz) separated from 60 Hz physics:
 * - Concrete tactical token tasks: flank, intercept, protect, hold_cover, deny_zone, cut_exit
 * - Geometric opposing-angle pincers (never stacking into a single conga line)
 * - Live role synergy: tanks/elites interpose between player and artillery
 * - Real cover & peek behind room obstacles/wallBlocks with cached line-of-sight checks
 * - Flush & crossfire push vectors when zone-deniers compromise space
 * - Anti-pillar & wall-hugging counter-adaptation (splitting rodeo around both obstacle flanks)
 */
import { ARENA_CONFIG } from '../../core/config';
import type { EnemyEntity, ObstacleRect, PlayerEntity, RoomLayout } from '../../core/types';
import type { World } from '../../core/World';
import { getTacticFlags } from '../../data/levantados';
import { findSafeArenaPosition } from '../../core/world/worldGeometry';
import type { PlayerHabitMemory, SquadBrainState } from '../../core/world/runStateStore';
import {
  computeObstacleAwareSteerAngle,
  hasClearLineOfSight,
  segmentIntersectsRect,
} from './tacticalGeometry';
import { sendSoldiersUnderRoof } from '../corrosiveRain';
import { getRegionSolids } from '../regionSolids';
import { squadAllyTargetFor } from '../squadAllyWounds';
import { applyDefensiveOrilleroSpacing, isEnemySurrendered } from '../mareaMorale';
import {
  computeRelentlessHuntPoint,
  HUNT_PATTERN_CONSTANTS,
  shouldFlushPlayerCover,
} from './relentlessHuntPatterns';

export { computeObstacleAwareSteerAngle, hasClearLineOfSight, segmentIntersectsRect };

export type TacticalTokenTask =
  | 'flank'
  | 'intercept'
  | 'protect'
  | 'press_hunt'
  | 'flush_cover'
  | 'deny_zone'
  | 'cut_exit';

export type CoverState = 'none' | 'seeking' | 'sheltered' | 'peeking';

export interface SquadOrder {
  enemyId: number;
  targetSlot: number;
  task: TacticalTokenTask;
  pincerSlotIndex: number;
  pincerAngle: number;
  desiredX: number;
  desiredY: number;
  coverObstacleIndex: number;
  coverState: CoverState;
  peekX: number;
  peekY: number;
  escortAllyId: number;
  hasLineOfSight: boolean;
  flushVectorX: number;
  flushVectorY: number;
  pillarSplitSide: -1 | 0 | 1;
  cutExitActive: boolean;
}

export const SQUAD_BRAIN_CONSTANTS = {
  revalIntervalSec: 0.12,
  maxCoverHoldSec: 1.9,
  pillarAbuseRadiusPx: 122,
  pillarAbuseTriggerSec: 0.72,
  wallHugMarginPx: 136,
  wallHugTriggerSec: 0.72,
  escortScreenDistPx: 102,
  flushThreatRadiusPx: 280,
} as const;

const PINCER_OFFSETS_2 = [1.45, -1.45] as const;
const PINCER_OFFSETS_3 = [0, 2.09, -2.09] as const;
const PINCER_OFFSETS_4 = [0.78, -0.78, 2.36, -2.36] as const;

function getOrCreateCache(world: World): SquadBrainState {
  return world.runtime.squadBrain;
}

export function resetSquadTacticsBrain(world: World): void {
  const cache = getOrCreateCache(world);
  cache.roomNumber = world.room.roomNumber;
  cache.lastEvalTime = -10;
  cache.lastHabitTime = -10;
  cache.lastLivingCount = -1;
  cache.solidsKey = '';
  cache.solids.length = 0;
  cache.orders = {};
  cache.activeTokenTasks = {};
  cache.coverHoldTimers = {};
  cache.playerHabits = {};
}

function getCachedSolids(room: RoomLayout, cache: SquadBrainState): readonly ObstacleRect[] {
  const key = `${room.roomNumber}:${room.wallBlocks.length}:${room.obstacles.length}`;
  if (cache.solidsKey !== key) {
    cache.solidsKey = key;
    cache.solids.length = 0;
    for (let i = 0; i < room.wallBlocks.length; i++) cache.solids.push(room.wallBlocks[i]);
    for (let i = 0; i < room.obstacles.length; i++) cache.solids.push(room.obstacles[i]);
  }
  return cache.solids;
}

export function getRoomSolids(world: World): readonly ObstacleRect[] {
  // The boss rooms of the maps keep their open floor; the Centinela raises its own walls as room obstacles.
  return world.runtime.worldRegion && !world.room.isBossRoom ? getRegionSolids(world) : getCachedSolids(world.room, getOrCreateCache(world));
}

export function inferDefaultTaskForEnemy(enemy: EnemyEntity): TacticalTokenTask {
  if (enemy.archetype === 'aegis_warden' || enemy.activeAffix === 'tether' || enemy.activeAffix === 'overcharge_aura') {
    return 'protect';
  }
  if (enemy.archetype === 'censor') return 'flush_cover';
  if (enemy.archetype === 'mortar' || enemy.archetype === 'rift_weaver') return 'deny_zone';
  if (enemy.archetype === 'sniper') return 'press_hunt';
  if (enemy.archetype === 'swarmer') return 'intercept';
  if (enemy.archetype === 'harrier' || enemy.archetype === 'lancer' || enemy.archetype === 'blinker') return 'cut_exit';
  return 'flank';
}

export function registerActiveTokenTask(
  world: World,
  enemy: EnemyEntity,
  explicitTask?: TacticalTokenTask,
): TacticalTokenTask {
  const cache = getOrCreateCache(world);
  const task = explicitTask ?? cache.orders[enemy.id]?.task ?? inferDefaultTaskForEnemy(enemy);
  cache.activeTokenTasks[enemy.id] = task;
  return task;
}

export function unregisterActiveTokenTask(world: World, enemyId: number): void {
  delete world.runtime.squadBrain.activeTokenTasks[enemyId];
}

export function getActiveTokenTasks(world: World): ReadonlyMap<number, TacticalTokenTask> {
  const cache = getOrCreateCache(world);
  const out = new Map<number, TacticalTokenTask>();
  for (const key of Object.keys(cache.activeTokenTasks)) {
    const enemyId = Number(key);
    if (!world.enemies.some((e) => e.id === enemyId && !e.dying && e.hasAttackToken)) {
      delete cache.activeTokenTasks[enemyId];
    } else {
      out.set(enemyId, cache.activeTokenTasks[enemyId]);
    }
  }
  return out;
}

export function getEnemySquadOrder(world: World, enemyId: number): SquadOrder | undefined {
  return world.runtime.squadBrain.orders[enemyId];
}

function isArtilleryUnit(e: EnemyEntity): boolean {
  return e.archetype === 'sniper' || e.archetype === 'mortar' || e.archetype === 'rift_weaver' || e.archetype === 'censor';
}

function isProtectorUnit(e: EnemyEntity): boolean {
  return e.archetype === 'aegis_warden' || e.archetype === 'bulwark' || e.activeAffix === 'tether' || e.activeAffix === 'overcharge_aura';
}

function computePincerOffset(index: number, total: number): number {
  if (total <= 1) return 0;
  if (total === 2) return PINCER_OFFSETS_2[index % 2];
  if (total === 3) return PINCER_OFFSETS_3[index % 3];
  if (total === 4) return PINCER_OFFSETS_4[index % 4];
  const step = (Math.PI * 2) / total;
  return index === 0 ? 0 : (index % 2 === 0 ? 1 : -1) * (Math.floor(index / 2) + 1) * step;
}

function updatePlayerHabitMemory(
  room: RoomLayout,
  player: PlayerEntity,
  solids: readonly ObstacleRect[],
  dt: number,
  cache: SquadBrainState,
): PlayerHabitMemory {
  let mem = cache.playerHabits[player.slot];
  if (!mem) {
    mem = { pillarIndex: -1, pillarStaySec: 0, wallHugSec: 0, tangentX: 1, tangentY: 0 };
    cache.playerHabits[player.slot] = mem;
  }
  let nearestIdx = -1;
  let nearestDist: number = SQUAD_BRAIN_CONSTANTS.pillarAbuseRadiusPx;
  for (let i = 0; i < solids.length; i++) {
    const ob = solids[i];
    const d = Math.hypot(player.x - Math.max(ob.x, Math.min(player.x, ob.x + ob.w)), player.y - Math.max(ob.y, Math.min(player.y, ob.y + ob.h)));
    if (d < nearestDist) {
      nearestDist = d;
      nearestIdx = i;
    }
  }
  if (nearestIdx >= 0) {
    mem.pillarStaySec = mem.pillarIndex === nearestIdx ? Math.min(5, mem.pillarStaySec + dt) : dt;
    mem.pillarIndex = nearestIdx;
  } else {
    mem.pillarStaySec = Math.max(0, mem.pillarStaySec - dt * 1.4);
    if (mem.pillarStaySec <= 0) mem.pillarIndex = -1;
  }

  const wall = ARENA_CONFIG.wallThickness;
  const m = SQUAD_BRAIN_CONSTANTS.wallHugMarginPx;
  const nearLR = player.x - wall < m || room.width - wall - player.x < m;
  const nearTB = player.y - wall < m || room.height - wall - player.y < m;
  if (nearLR || nearTB) {
    mem.wallHugSec = Math.min(5, mem.wallHugSec + dt);
    const spd = Math.hypot(player.vx, player.vy);
    if (spd > 28) {
      mem.tangentX = player.vx / spd;
      mem.tangentY = player.vy / spd;
    } else if (nearLR) {
      mem.tangentX = 0;
      mem.tangentY = player.y < room.height * 0.5 ? 1 : -1;
    } else {
      mem.tangentX = player.x < room.width * 0.5 ? 1 : -1;
      mem.tangentY = 0;
    }
  } else {
    mem.wallHugSec = Math.max(0, mem.wallHugSec - dt * 1.5);
  }
  return mem;
}

/** Order of a Levantado, and of whoever goes for the squad ally: straight at the target, with no cover, pincer or exit to cut. */
function buildDirectOrder(e: EnemyEntity, player: PlayerEntity, solids: readonly ObstacleRect[]): SquadOrder {
  return {
    enemyId: e.id, targetSlot: player.slot, task: 'press_hunt', pincerSlotIndex: 0,
    pincerAngle: Math.atan2(e.y - player.y, e.x - player.x), desiredX: player.x, desiredY: player.y,
    coverObstacleIndex: -1, coverState: 'none', peekX: player.x, peekY: player.y, escortAllyId: -1,
    hasLineOfSight: hasClearLineOfSight(solids, e.x, e.y, player.x, player.y, 4),
    flushVectorX: 0, flushVectorY: 0, pillarSplitSide: 0, cutExitActive: false,
  };
}

function findFlushHazardNearPlayer(world: World, player: PlayerEntity): { x: number; y: number } | null {
  let bestX = 0;
  let bestY = 0;
  let bestDist: number = SQUAD_BRAIN_CONSTANTS.flushThreatRadiusPx;
  let found = false;
  const check = (x: number, y: number): void => {
    const d = Math.hypot(x - player.x, y - player.y);
    if (d < bestDist) {
      bestDist = d;
      bestX = x;
      bestY = y;
      found = true;
    }
  };
  for (let i = 0; i < world.mortarTelegraphs.length; i++) check(world.mortarTelegraphs[i].x, world.mortarTelegraphs[i].y);
  for (let i = 0; i < world.bossBeams.length; i++) {
    const b = world.bossBeams[i];
    check((b.x1 + b.x2) * 0.5, (b.y1 + b.y2) * 0.5);
  }
  for (let i = 0; i < world.statusZones.length; i++) {
    if (world.statusZones[i].life > 0.25) check(world.statusZones[i].x, world.statusZones[i].y);
  }
  return found ? { x: bestX, y: bestY } : null;
}

function evaluateSquadOrders(world: World, cache: SquadBrainState, dtHabit: number): void {
  const solids = getRoomSolids(world);
  const livingPlayers = world.players.filter((p) => p.hp > 0).sort((a, b) => a.slot - b.slot);
  const targets = livingPlayers.length > 0 ? livingPlayers : [world.player];
  const livingEnemies = world.enemies
    .filter((e) => !e.dying && !e.isBoss && e.hp > 0 && !isEnemySurrendered(e))
    .sort((a, b) => a.id - b.id);

  cache.orders = {};
  if (livingEnemies.length === 0) return;

  const groups = new Map<number, EnemyEntity[]>();
  for (let i = 0; i < targets.length; i++) groups.set(targets[i].slot, []);
  for (let i = 0; i < livingEnemies.length; i++) {
    const e = livingEnemies[i];
    const allyTarget = squadAllyTargetFor(world, e);
    if (allyTarget) {
      cache.orders[e.id] = buildDirectOrder(e, allyTarget, solids);
      continue;
    }
    let bestTarget = targets[0];
    let bestDistSq = Infinity;
    for (let p = 0; p < targets.length; p++) {
      const pl = targets[p];
      const dSq = (pl.x - e.x) * (pl.x - e.x) + (pl.y - e.y) * (pl.y - e.y);
      if (dSq < bestDistSq - 1e-3) {
        bestDistSq = dSq;
        bestTarget = pl;
      }
    }
    groups.get(bestTarget.slot)!.push(e);
  }

  for (let p = 0; p < targets.length; p++) {
    const player = targets[p];
    const squad = groups.get(player.slot)!;
    if (squad.length === 0) continue;

    const habit = updatePlayerHabitMemory(world.room, player, solids, dtHabit, cache);
    const pillarAbuse = habit.pillarIndex >= 0 && habit.pillarIndex < solids.length && habit.pillarStaySec >= SQUAD_BRAIN_CONSTANTS.pillarAbuseTriggerSec;
    const wallHug = habit.wallHugSec >= SQUAD_BRAIN_CONSTANTS.wallHugTriggerSec;

    const hazard = findFlushHazardNearPlayer(world, player);
    let flushX = 0;
    let flushY = 0;
    let baseAnchor = Math.hypot(player.vx, player.vy) > 35 ? Math.atan2(player.vy, player.vx) : player.aimAngle + Math.PI;
    if (hazard) {
      const flen = Math.hypot(hazard.x - player.x, hazard.y - player.y) || 1;
      flushX = (hazard.x - player.x) / flen;
      flushY = (hazard.y - player.y) / flen;
      baseAnchor = Math.atan2(-flushY, -flushX);
    }

    const artillery: EnemyEntity[] = [];
    const protectors: EnemyEntity[] = [];
    const flankers: EnemyEntity[] = [];
    for (let i = 0; i < squad.length; i++) {
      const e = squad[i];
      if (!getTacticFlags(e).flank) cache.orders[e.id] = buildDirectOrder(e, player, solids);
      else if (isProtectorUnit(e)) protectors.push(e);
      else if (isArtilleryUnit(e)) artillery.push(e);
      else flankers.push(e);
    }

    // 1. Ranged & Artillery: relentless mid-range hunt & cover-flushing (zero passive hiding)
    for (let i = 0; i < artillery.length; i++) {
      const e = artillery[i];
      const hasLOS = hasClearLineOfSight(solids, e.x, e.y, player.x, player.y, 4);
      const flushActive = pillarAbuse || shouldFlushPlayerCover(player, hasLOS);
      const spreadAng = baseAnchor + Math.PI + computePincerOffset(i, Math.max(2, artillery.length)) * 0.58;
      const idealR = e.archetype === 'mortar' ? 320 : 255;
      const huntPt = computeRelentlessHuntPoint(world, e, player, solids, spreadAng, idealR, flushActive);
      const task: TacticalTokenTask = flushActive
        ? 'flush_cover'
        : e.archetype === 'sniper'
          ? 'press_hunt'
          : 'deny_zone';
      delete cache.coverHoldTimers[e.id];

      cache.orders[e.id] = {
        enemyId: e.id, targetSlot: player.slot, task, pincerSlotIndex: i, pincerAngle: spreadAng,
        desiredX: huntPt.x, desiredY: huntPt.y, coverObstacleIndex: pillarAbuse ? habit.pillarIndex : -1,
        coverState: 'peeking', peekX: huntPt.x, peekY: huntPt.y,
        escortAllyId: -1, hasLineOfSight: hasLOS, flushVectorX: flushX, flushVectorY: flushY,
        pillarSplitSide: pillarAbuse ? (i % 2 === 0 ? 1 : -1) : 0, cutExitActive: flushActive,
      };
      applyDefensiveOrilleroSpacing(world, e, player, cache.orders[e.id], solids);
    }

    // 2. Protectors: interpose between player and living artillery allies (screening their firing/peek lane)
    for (let i = 0; i < protectors.length; i++) {
      const e = protectors[i];
      const ally = artillery.length > 0 ? artillery[i % artillery.length] : null;
      if (ally) {
        const allyOrder = cache.orders[ally.id];
        const anchorX = allyOrder && allyOrder.coverState !== 'none' ? allyOrder.peekX : ally.x;
        const anchorY = allyOrder && allyOrder.coverState !== 'none' ? allyOrder.peekY : ally.y;
        const allyToPlayer = Math.atan2(player.y - anchorY, player.x - anchorX);
        const screenDist = Math.min(SQUAD_BRAIN_CONSTANTS.escortScreenDistPx, Math.max(58, Math.hypot(player.x - anchorX, player.y - anchorY) * 0.42));
        const pos = findSafeArenaPosition(world.room, anchorX + Math.cos(allyToPlayer) * screenDist, anchorY + Math.sin(allyToPlayer) * screenDist, e.radius + 4, { x: e.x, y: e.y });
        cache.orders[e.id] = {
          enemyId: e.id, targetSlot: player.slot, task: 'protect', pincerSlotIndex: i, pincerAngle: allyToPlayer,
          desiredX: pos.x, desiredY: pos.y, coverObstacleIndex: -1, coverState: 'none', peekX: pos.x, peekY: pos.y,
          escortAllyId: ally.id, hasLineOfSight: hasClearLineOfSight(solids, e.x, e.y, player.x, player.y, 4),
          flushVectorX: flushX, flushVectorY: flushY, pillarSplitSide: 0, cutExitActive: false,
        };
      } else {
        flankers.push(e);
      }
    }

    // 3. Flankers, Interceptors & Exit-Cutters: opposing pincer + pillar split + wall tangent cut
    const pSpd = Math.hypot(player.vx, player.vy);
    const escapeX = wallHug ? habit.tangentX : pSpd > 30 ? player.vx / pSpd : Math.cos(baseAnchor);
    const escapeY = wallHug ? habit.tangentY : pSpd > 30 ? player.vy / pSpd : Math.sin(baseAnchor);

    for (let i = 0; i < flankers.length; i++) {
      const e = flankers[i];
      const pincerAngle = baseAnchor + computePincerOffset(i, flankers.length);
      const splitSide: -1 | 0 | 1 = pillarAbuse ? (i % 2 === 0 ? 1 : -1) : 0;
      const isExitCutter = (wallHug || pSpd > 110 || Boolean(hazard)) && (e.archetype === 'harrier' || e.archetype === 'lancer' || (i === 0 && flankers.length >= 2));
      const isInterceptor = !isExitCutter && (e.archetype === 'swarmer' || e.archetype === 'zigzag');
      const task: TacticalTokenTask = pillarAbuse ? 'flush_cover' : isExitCutter ? 'cut_exit' : isInterceptor ? 'intercept' : 'press_hunt';

      let rawX: number;
      let rawY: number;
      if (pillarAbuse) {
        const ob = solids[habit.pillarIndex];
        const obCx = ob.x + ob.w * 0.5;
        const obCy = ob.y + ob.h * 0.5;
        const sideAng = Math.atan2(player.y - obCy, player.x - obCx) + splitSide * 1.48;
        const flankR = Math.max(ob.w, ob.h) * 0.65 + e.radius + 36;
        rawX = obCx + Math.cos(sideAng) * flankR;
        rawY = obCy + Math.sin(sideAng) * flankR;
      } else if (isExitCutter) {
        const leadDist = wallHug ? 175 : 150;
        rawX = player.x + escapeX * leadDist - flushX * 36;
        rawY = player.y + escapeY * leadDist - flushY * 36;
      } else if (isInterceptor) {
        const leadT = Math.min(0.62, Math.hypot(player.x - e.x, player.y - e.y) / Math.max(180, e.baseSpeed * 1.25));
        rawX = player.x + player.vx * leadT + Math.cos(pincerAngle) * 58;
        rawY = player.y + player.vy * leadT + Math.sin(pincerAngle) * 58;
      } else {
        const ringDist = e.archetype === 'feinter' || e.archetype === 'blinker' ? 165 : HUNT_PATTERN_CONSTANTS.flankerRingDistPx;
        rawX = player.x + Math.cos(pincerAngle) * ringDist - flushX * 42;
        rawY = player.y + Math.sin(pincerAngle) * ringDist - flushY * 42;
      }

      const safe = findSafeArenaPosition(world.room, rawX, rawY, e.radius + 4, { x: e.x, y: e.y });
      cache.orders[e.id] = {
        enemyId: e.id, targetSlot: player.slot, task, pincerSlotIndex: i, pincerAngle,
        desiredX: safe.x, desiredY: safe.y, coverObstacleIndex: pillarAbuse ? habit.pillarIndex : -1,
        coverState: 'none', peekX: safe.x, peekY: safe.y, escortAllyId: -1,
        hasLineOfSight: hasClearLineOfSight(solids, e.x, e.y, player.x, player.y, 4),
        flushVectorX: flushX, flushVectorY: flushY, pillarSplitSide: splitSide, cutExitActive: isExitCutter,
      };
      applyDefensiveOrilleroSpacing(world, e, player, cache.orders[e.id], solids);
    }
  }
  sendSoldiersUnderRoof(world, livingEnemies, cache.orders);
}

/** Updates cached room-level squad coordination on a deterministic interval (not every 60Hz tick). */
export function updateSquadTacticsBrain(world: World, dt: number, ambientOnly: boolean): void {
  const cache = getOrCreateCache(world);
  if (world.room.roomNumber !== cache.roomNumber || world.roomElapsedTime < cache.lastEvalTime) {
    resetSquadTacticsBrain(world);
  }
  if (ambientOnly) return;

  for (const key of Object.keys(cache.orders)) {
    const id = Number(key);
    const order = cache.orders[id];
    if (order.coverState === 'sheltered') cache.coverHoldTimers[id] = (cache.coverHoldTimers[id] ?? 0) + dt;
    else if (order.coverState === 'none') delete cache.coverHoldTimers[id];
  }

  let livingCount = 0;
  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    if (!e.dying && !e.isBoss && e.hp > 0) livingCount += 1;
  }

  if (cache.lastEvalTime < 0 || world.roomElapsedTime - cache.lastEvalTime >= SQUAD_BRAIN_CONSTANTS.revalIntervalSec || livingCount !== cache.lastLivingCount) {
    const dtHabit = cache.lastHabitTime < 0 ? Math.max(dt, 0.016) : Math.max(dt, world.roomElapsedTime - cache.lastHabitTime);
    cache.lastEvalTime = world.roomElapsedTime;
    cache.lastHabitTime = world.roomElapsedTime;
    cache.lastLivingCount = livingCount;
    evaluateSquadOrders(world, cache, dtHabit);
  }
}

/** Forces an immediate deterministic re-evaluation (e.g. after reinforcements or in unit tests). */
export function forceUpdateSquadTacticsBrain(world: World, dtHabit = 0.16): void {
  const cache = getOrCreateCache(world);
  if (world.room.roomNumber !== cache.roomNumber) resetSquadTacticsBrain(world);
  cache.lastEvalTime = world.roomElapsedTime;
  cache.lastHabitTime = world.roomElapsedTime;
  evaluateSquadOrders(world, cache, dtHabit);
}
