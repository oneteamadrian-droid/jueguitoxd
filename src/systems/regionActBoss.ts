/**
 * The boss that closes Acts 2 to 5 inside their connected maps. Outside the campaign those zones keep their own
 * world boss or elite. Pure headless TypeScript (SeededRng only, zero DOM).
 */
import { resolveWorldDifficultyContext } from '../core/difficultyCurve';
import { computeCampaignActCombatModifiers, getWorldCampaignContext } from '../core/rpg/campaignAndContracts';
import { applyBossVariantToBoss, resolveBossVariant } from '../core/rpg/rpgEncounterDirector';
import type { BossArchetypeId, EnemyEntity, Vec2 } from '../core/types';
import type { World } from '../core/World';
import type { EncounterZoneEntityIR, WorldRegionRuntimeState, WorldSectorIR } from '../core/worldRegion/worldRegionTypes';
import { BOSS_TAUNT_DURATION_SEC, getBossConfig } from '../data/bosses';
import { getCampaignActById } from '../data/campaignActs';
import { createEnemy } from '../entities/Enemy';
import { findWalkableSectorPosition } from './worldRegionCollision';

const FINAL_ZONE_BY_ACT: Readonly<Record<string, string>> = {
  act_2_crucible: 'cr1_s9_world_boss',
  act_3_veil: 'vs2_v8_aether_sovereign',
  act_4_ashes: 'cz_l6_ada_rivas',
  act_5_throne: 'tr_l5_ilyan_voss',
};

/** True while this zone is the end of the act being played. */
export function isActFinaleZone(world: World, zoneId: string | null | undefined): boolean {
  const ctx = getWorldCampaignContext(world);
  return Boolean(zoneId && ctx.inCampaignExpedition && FINAL_ZONE_BY_ACT[ctx.actId] === zoneId);
}

/** A boss with its own figure and attacks, standing in a room of the act being played. */
export function spawnRegionBoss(world: World, bossId: BossArchetypeId, pos: Vec2): EnemyEntity {
  const act = getCampaignActById(getWorldCampaignContext(world).actId);
  const cfg = getBossConfig(bossId, act.biomeIndex);
  const diff = resolveWorldDifficultyContext(world);
  const boss = createEnemy(world.allocId(), 'boss', pos, diff.stageIndex, world.rngs.ai, {
    bossArchetype: cfg.id,
    bossName: cfg.name,
    hasShield: true,
    playerCount: world.playerCount,
    actOrder: diff.actOrder,
    stageIndex: diff.stageIndex,
    roomStepFromEntry: diff.roomStepFromEntry,
  });
  boss.biomeTag = world.room.biomeId;
  world.room.isBossRoom = true;
  world.roomElapsedTime = 0;
  world.enemies.push(boss);
  world.encounter.bossTaunt = cfg.phaseTaunts.intro;
  world.encounter.bossTauntTimer = BOSS_TAUNT_DURATION_SEC;
  return boss;
}

export function spawnActFinaleBoss(
  world: World,
  sector: WorldSectorIR,
  state: WorldRegionRuntimeState,
  zone: EncounterZoneEntityIR,
): EnemyEntity {
  const act = getCampaignActById(getWorldCampaignContext(world).actId);
  const boss = spawnRegionBoss(world, act.bossId, findWalkableSectorPosition(sector, state, zone.x + zone.width * 0.5, zone.y + zone.height * 0.45));
  const shieldMult = computeCampaignActCombatModifiers(act.id, world.rpgProfile).bossShieldMult;
  if (shieldMult > 1) {
    boss.maxShield = Math.round(boss.maxShield * shieldMult);
    boss.shield = boss.maxShield;
  }
  applyBossVariantToBoss(
    boss,
    resolveBossVariant(world.room.floorNumber, world.curses, world.room.riskSkulls ?? 3, world.route.biomeOverrideIndex !== null),
  );
  return boss;
}

/** A boss that is recognised leaves its zone to close itself, so the clear is announced exactly once. */
export function announceBossRoomCleared(world: World): void {
  if (world.runtime.worldRegion?.activeEncounterZoneId) return;
  world.bus.emit('roomCleared', { roomNumber: world.room.roomNumber, floorNumber: world.room.floorNumber, isBossRoom: true });
}
