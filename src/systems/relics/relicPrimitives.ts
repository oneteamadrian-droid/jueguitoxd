import { clampOffensiveRelicIcd, PROC_AND_CADENCE_CAPS } from '../../core/combat/combatCaps';
import type { PlayerEntity, StatusZoneEntity } from '../../core/types';
import type { World } from '../../core/World';
import {
  computeActiveTagSynergies,
  getRelicStacks,
  type RelicId,
  type TagSynergyId,
} from '../../data/relics';

/** Hard anti-lag ceiling: max relic procs allowed across a single 60 Hz simulation tick. */
export const MAX_RELIC_PROCS_PER_TICK = PROC_AND_CADENCE_CAPS.maxRelicProcsPerTick;
export const MAX_ORBITAL_ORBS = 5;
export const MAX_CHAIN_ARCS = PROC_AND_CADENCE_CAPS.maxChainArcs;
export const MAX_STATUS_ZONES = 16;
export const MAX_RELIC_PROJECTILES_CAP = PROC_AND_CADENCE_CAPS.maxRelicProjectilesCap;
export const RELIC_BANNER_DURATION_SEC = 2.4;

export function beginRelicTick(world: World): void {
  world.relicProcsThisTick = 0;
}

export function getRelicCount(player: PlayerEntity, id: RelicId): number {
  return getRelicStacks(player.relics, id);
}

export function hasTagSynergy(player: PlayerEntity, synergyId: TagSynergyId): boolean {
  const active = computeActiveTagSynergies(player.relics);
  for (let i = 0; i < active.length; i++) {
    if (active[i].id === synergyId) return true;
  }
  return false;
}

/**
 * Enforces both the global per-tick proc cap and per-relic anti-spam cooldown (60-100 ms).
 */
export function tryConsumeRelicProc(
  world: World,
  player: PlayerEntity,
  key: string,
  cooldownSec: number = PROC_AND_CADENCE_CAPS.minOffensiveRelicIcdSec,
): boolean {
  if (world.relicProcsThisTick >= MAX_RELIC_PROCS_PER_TICK) return false;
  const remaining = player.relicProcCooldowns[key] ?? 0;
  if (remaining > 0) return false;
  world.relicProcsThisTick += 1;
  player.relicProcCooldowns[key] = clampOffensiveRelicIcd(cooldownSec);
  return true;
}

export function countActiveProjectiles(world: World): number {
  let count = 0;
  world.projectiles.forEachActive(() => {
    count += 1;
  });
  return count;
}

export function canSpawnRelicProjectile(world: World): boolean {
  return countActiveProjectiles(world) < MAX_RELIC_PROJECTILES_CAP;
}

export function spawnStatusZoneCapped(
  world: World,
  params: Omit<StatusZoneEntity, 'id'>,
): StatusZoneEntity {
  while (world.statusZones.length >= MAX_STATUS_ZONES) {
    world.statusZones.shift();
  }
  const zone: StatusZoneEntity = {
    id: world.allocId(),
    ...params,
  };
  world.statusZones.push(zone);
  return zone;
}

export function spawnChainArc(
  world: World,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  width = 3.2,
  maxLife = 0.2,
): void {
  if (!Number.isFinite(x1) || !Number.isFinite(y1) || !Number.isFinite(x2) || !Number.isFinite(y2)) {
    return;
  }
  if (world.chainArcs.length >= MAX_CHAIN_ARCS) {
    world.chainArcs.shift();
  }
  world.chainArcs.push({ x1, y1, x2, y2, life: maxLife, maxLife, color, width });
}
