/**
 * Act 1 finale inside the connected Bastión (`bz_b4_centinela`, Núcleo del Monolito):
 * spawns the real `iron_warden`, closes the zone after either ending and restarts the fight cleanly on resume.
 * Pure headless TypeScript (SeededRng only, zero DOM).
 */
import { computeCampaignActCombatModifiers } from '../core/rpg/campaignAndContracts';
import { applyBossVariantToBoss, resolveBossVariant } from '../core/rpg/rpgEncounterDirector';
import { resolveWorldDifficultyContext } from '../core/difficultyCurve';
import type { EnemyEntity } from '../core/types';
import type { World } from '../core/World';
import type {
  EncounterZoneEntityIR,
  WorldRegionRuntimeState,
  WorldSectorIR,
} from '../core/worldRegion/worldRegionTypes';
import {
  ANTESALA_SECTOR_ID,
  CENTINELA_ZONE_ID,
  MONTES_CONSOLE_NODE_ID,
  NUCLEO_SECTOR_ID,
  RETURN_AMARRA_NODE_ID,
} from '../data/act1CentinelaData';
import { BOSS_TAUNT_DURATION_SEC, getBossConfig } from '../data/bosses';
import { createEnemy } from '../entities/Enemy';
import { enterAntesalaMonolito } from './act1MontesSystem';
import { standDown } from './echoWavering';
import { resetEncounterRuntime } from './encounterHooks';
import { BASTION_REGION_ID } from './frontStateSystem';
import { findWalkableSectorPosition } from './worldRegionCollision';

export function isCentinelaZone(regionId: string, zoneId: string | null | undefined): boolean {
  return regionId === BASTION_REGION_ID && zoneId === CENTINELA_ZONE_ID;
}

/** The fight was already closed in this run, even if a death at a waypoint rebuilt the region state. */
function isCentinelaClosedInRun(world: World): boolean {
  return (world.runtime.act1Montes?.climaxOutcome ?? null) !== null;
}

function spawnCentinela(
  world: World,
  sector: WorldSectorIR,
  state: WorldRegionRuntimeState,
  zone: EncounterZoneEntityIR,
): EnemyEntity {
  const cfg = getBossConfig('iron_warden');
  const diff = resolveWorldDifficultyContext(world);
  const pos = findWalkableSectorPosition(sector, state, zone.x + zone.width * 0.5, zone.y + zone.height * 0.5);
  const boss = createEnemy(world.allocId(), 'boss', pos, diff.stageIndex, world.rngs.ai, {
    bossArchetype: cfg.id,
    bossName: cfg.name,
    hasShield: true,
    playerCount: world.playerCount,
    actOrder: diff.actOrder,
    stageIndex: diff.stageIndex,
    roomStepFromEntry: diff.roomStepFromEntry,
  });
  const shieldMult = computeCampaignActCombatModifiers('act_1_bastion', world.rpgProfile).bossShieldMult;
  if (shieldMult > 1) {
    boss.maxShield = Math.round(boss.maxShield * shieldMult);
    boss.shield = boss.maxShield;
  }
  applyBossVariantToBoss(
    boss,
    resolveBossVariant(
      world.room.floorNumber,
      world.curses,
      world.room.riskSkulls ?? 3,
      world.route.biomeOverrideIndex !== null,
    ),
  );
  boss.biomeTag = world.room.biomeId;
  world.enemies = [boss];
  world.encounter.bossTaunt = cfg.phaseTaunts.intro;
  world.encounter.bossTauntTimer = BOSS_TAUNT_DURATION_SEC;
  return boss;
}

/** Handles `bz_b4_centinela`. Returns `false` for any other zone, so the caller keeps its normal flow. */
export function triggerCentinelaZone(
  world: World,
  sector: WorldSectorIR,
  state: WorldRegionRuntimeState,
  zone: EncounterZoneEntityIR,
): boolean {
  if (!isCentinelaZone(state.regionId, zone.zoneId)) return false;
  world.room.isBossRoom = true;
  if (isCentinelaClosedInRun(world)) {
    state.activeEncounterZoneId = null;
    if (!state.clearedZoneIds.includes(zone.zoneId)) state.clearedZoneIds.push(zone.zoneId);
    world.room.exitGate.unlocked = true;
    return true;
  }
  resetEncounterRuntime(world, 'none');
  world.runtime.centinelaNarrative = null;
  if (world.runtime.act1Montes) world.runtime.act1Montes.defeatThreshold = null;
  world.roomElapsedTime = 0;
  spawnCentinela(world, sector, state, zone);
  return true;
}

/** True once either ending resolved: the zone closes at once, without waiting for leftover boss adds. */
export function isCentinelaClosurePending(world: World, state: WorldRegionRuntimeState): boolean {
  return (
    isCentinelaZone(state.regionId, state.activeEncounterZoneId) &&
    isCentinelaClosedInRun(world) &&
    !world.getLivingBoss()
  );
}

/** Everything stops with her: whatever she called in leaves the room without a fight. */
export function dismissCentinelaAdds(world: World): void {
  const stays = (e: EnemyEntity): boolean => e.dying || e.isBoss;
  if (world.enemies.every(stays)) return;
  for (const e of world.enemies) if (!stays(e)) standDown(world, e);
  world.enemies = world.enemies.filter(stays);
}

/**
 * While she waits at the threshold nothing else fights: a leftover add or bullet that hurts the player would set off
 * automatic retaliation gear, and that stray damage would finish her in the middle of the relief.
 */
export function holdCentinelaThreshold(world: World, state: WorldRegionRuntimeState): void {
  if (!isCentinelaZone(state.regionId, state.activeEncounterZoneId) || !world.runtime.act1Montes?.defeatThreshold) return;
  dismissCentinelaAdds(world);
  world.projectiles.forEachActive((proj) => {
    if (proj.owner === 'enemy') world.projectiles.release(proj);
  });
  world.mortarTelegraphs = world.mortarTelegraphs.filter((m) => !m.fromBoss);
  world.bossBeams = [];
}

/**
 * Nodes that must not answer to `[E]`: Montes's console is only a landmark, and the way back to Amarra waits for
 * the end of the fight (holding `[E]` to relieve her beside it would otherwise abandon the run).
 */
export function isInertBastionNode(state: WorldRegionRuntimeState, nodeId: string): boolean {
  if (state.regionId !== BASTION_REGION_ID) return false;
  if (nodeId === MONTES_CONSOLE_NODE_ID) return true;
  return nodeId === RETURN_AMARRA_NODE_ID && state.activeEncounterZoneId === CENTINELA_ZONE_ID;
}

/**
 * Resuming a run: the Antesala gets its plaque back on its node, a half-played fight starts again from the door
 * and a finished one stays finished.
 */
export function resumeCentinelaSectors(world: World): void {
  const state = world.runtime.worldRegion;
  if (!state || state.regionId !== BASTION_REGION_ID) return;
  if (state.activeSectorId === ANTESALA_SECTOR_ID) {
    world.room.routeNodeId = ANTESALA_SECTOR_ID;
    world.room.exitGate.unlocked = true;
    enterAntesalaMonolito(world);
    return;
  }
  if (state.activeSectorId !== NUCLEO_SECTOR_ID) return;
  world.room.routeNodeId = NUCLEO_SECTOR_ID;
  world.room.isBossRoom = true;
  if (state.clearedZoneIds.includes(CENTINELA_ZONE_ID)) {
    world.room.exitGate.unlocked = true;
    return;
  }
  const wasFighting = world.enemies.length > 0;
  world.enemies = [];
  world.runtime.risingCorpses = [];
  world.runtime.centinelaNarrative = null;
  world.runtime.act1Montes = null;
  resetEncounterRuntime(world, 'none');
  if (!wasFighting) return;
  const p = world.player;
  p.x = world.room.playerSpawn.x;
  p.y = world.room.playerSpawn.y;
  p.prevX = p.x;
  p.prevY = p.y;
}
