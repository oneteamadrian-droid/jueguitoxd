import { ARENA_CONFIG } from '../config';
import { resolveWorldDifficultyContext } from '../difficultyCurve';
import type { EnemyArchetype } from '../types';
import type { World } from '../World';
import { BOSS_TAUNT_DURATION_SEC, getBossConfig, pickBossForStage } from '../../data/bosses';
import { getCampaignActById } from '../../data/campaignActs';
import { getExpeditionStageDef, MINIBOSS_BALANCE } from '../../data/expeditionStages';
import { ROOM_MUTATOR_MAP } from '../../data/encounters';
import { getActiveStageGraph, getCurrentStageNode } from '../expedition/stageRoomPersistence';
import { computeCampaignActCombatModifiers, getWorldCampaignContext } from '../rpg/campaignAndContracts';
import { createEnemy } from '../../entities/Enemy';
import { INCURSION_PROFILE_MAP } from '../../data/incursionProfiles';
import { spawnArenaBoss } from '../../systems/enemyAI/arenaBossAI';
import { SeededRng } from '../../engine/SeededRng';
import { spawnDirectedEncounter } from '../../systems/encounterDirector';
import { getRiskPactExtraElites } from '../../systems/decisionNodeEffects';
import { maybeInjectRivalHunterElite } from '../../systems/factionWorldState';
import { maybeSpawnFallenEcho } from '../../systems/fallenEchoSystem';
import { getAct1BatteriesExtraElites, onAct1CombatRoomSpawned } from '../../systems/act1RoomsSystem';
import { spawnDuelists } from '../../systems/duelRoom';
import { spawnStalkers } from '../../systems/stalkRoom';
import { spawnTruceSquad } from '../../systems/truceSystem';
import { resetEncounterRuntime } from '../../systems/encounterHooks';
import { configureRoomWavePlan } from '../../systems/waveDirector';
import {
  applyBossVariantToBoss,
  resolveBossVariant,
} from '../rpg/rpgEncounterDirector';
import { initWorldTacticalProps } from './tacticalRoomProps';
import { applyShatteredHorizonCoverReduction } from '../../systems/crucibleRuntime';
import { assignRoomMareaRanks } from '../../systems/mareaMorale';

export function spawnRoomHazards(world: World): void {
  world.hazards = world.room.hazardSpawns.map((h) => ({
    id: world.allocId(),
    kind: h.kind,
    x: h.x,
    y: h.y,
    radius: h.kind === 'crate' ? 20 : 19,
    hp: h.kind === 'crate' ? 22 : 18,
    maxHp: h.kind === 'crate' ? 22 : 18,
    hitFlashTimer: 0,
    detonated: false,
  }));
  initWorldTacticalProps(world);
  applyShatteredHorizonCoverReduction(world);
}

export function spawnRoomTraps(world: World): void {
  world.biomeTraps = world.room.biomeTrapSpawns.map((t, idx) => ({
    id: world.allocId(),
    kind: t.kind,
    x: t.x,
    y: t.y,
    radius: t.radius,
    cycleTimer: (idx * 1.4) % 3.6,
    active: t.kind === 'ice_patch' || t.kind === 'acid_pool',
  }));
}

export function spawnRoomEnemies(world: World, roomNumber: number, ambientTitleMode: boolean): void {
  world.enemies = [];
  world.runtime.nullRings = [];
  world.runtime.deathEchoes = [];
  world.activeAttackTokens = 0;
  world.roomElapsedTime = 0;
  world.roomClearAnnounced = false;
  world.room.encounterSynergyName = undefined;
  resetEncounterRuntime(world, ambientTitleMode ? 'none' : world.room.mutator);

  const spawnRng = new SeededRng(`${world.seed}:spawns:${roomNumber}`);

  if (ambientTitleMode) {
    const count = Math.min(4, world.room.enemySpawns.length);
    for (let i = 0; i < count; i++) {
      const arch: EnemyArchetype = i % 2 === 0 ? 'feinter' : 'zigzag';
      world.enemies.push(createEnemy(world.allocId(), arch, world.room.enemySpawns[i], 1, spawnRng));
    }
    return;
  }

  const campaignCtx = getWorldCampaignContext(world);
  const stageGraph = getActiveStageGraph(world);
  const stageNode = getCurrentStageNode(world);
  const activeActId = stageGraph?.actId ?? (campaignCtx.inCampaignExpedition ? campaignCtx.actId : null);
  const actMods = activeActId ? computeCampaignActCombatModifiers(activeActId, world.rpgProfile) : null;
  const diff = resolveWorldDifficultyContext(world);
  const stageDef = getExpeditionStageDef(stageGraph ? stageGraph.stageIndex : diff.stageIndex);

  if (world.room.isBossRoom) {
    const incursionDef = world.runtime.activeIncursionProfile
      ? INCURSION_PROFILE_MAP[world.runtime.activeIncursionProfile]
      : null;
    const isMiniboss = stageNode?.kind === 'miniboss';
    if (incursionDef?.finalBossId && !isMiniboss) {
      const bossPos = world.room.enemySpawns[0] ?? { x: world.room.width * 0.5, y: 240 };
      spawnArenaBoss(world, incursionDef.finalBossId, bossPos, diff.stageIndex);
      return;
    }
    const campaignAct = activeActId ? getCampaignActById(activeActId) : null;
    const bossCfg = stageNode?.bossArchetypeId
      ? getBossConfig(stageNode.bossArchetypeId, world.room.biomeIndex)
      : campaignAct && world.room.floorNumber === campaignAct.startingStage
        ? getBossConfig(campaignAct.bossId, campaignAct.biomeIndex)
        : pickBossForStage(world.room.biomeIndex, world.seed, world.room.floorNumber);
    const bossPos = world.room.enemySpawns[0] ?? { x: world.room.width * 0.5, y: 240 };
    const boss = createEnemy(world.allocId(), 'boss', bossPos, diff.stageIndex, spawnRng, {
      bossArchetype: bossCfg.id,
      bossName: isMiniboss ? `${MINIBOSS_BALANCE.titlePrefix} · ${bossCfg.name}` : bossCfg.name,
      hasShield: true,
      playerCount: world.playerCount,
      actOrder: diff.actOrder,
      stageIndex: diff.stageIndex,
      roomStepFromEntry: diff.roomStepFromEntry,
    });
    if (actMods && actMods.bossShieldMult > 1) {
      boss.maxShield = Math.round(boss.maxShield * actMods.bossShieldMult);
      boss.shield = boss.maxShield;
    }
    if (isMiniboss) {
      boss.maxHp = Math.max(80, Math.round(boss.maxHp * MINIBOSS_BALANCE.hpMult));
      boss.hp = boss.maxHp;
      boss.maxShield = Math.round(boss.maxShield * MINIBOSS_BALANCE.shieldMult);
      boss.shield = boss.maxShield;
    }
    const variant = resolveBossVariant(
      world.room.floorNumber,
      world.curses,
      world.room.riskSkulls ?? 3,
      world.route.biomeOverrideIndex !== null,
    );
    applyBossVariantToBoss(boss, variant);
    boss.biomeTag = world.room.biomeId;
    world.enemies.push(boss);
    // The variant already shows in the boss name; the line stays in the boss's own voice.
    world.encounter.bossTaunt = bossCfg.phaseTaunts.intro;
    world.encounter.bossTauntTimer = BOSS_TAUNT_DURATION_SEC;

    if (world.room.floorNumber >= 6) {
      const escort1 = world.room.enemySpawns[1] ?? { x: 340, y: 200 };
      const escort2 = world.room.enemySpawns[2] ?? { x: world.room.width - 340, y: 200 };
      world.enemies.push(
        createEnemy(world.allocId(), 'zigzag', escort1, diff.stageIndex, spawnRng, {
          hasShield: true,
          playerCount: world.playerCount,
          actOrder: diff.actOrder,
          stageIndex: diff.stageIndex,
          roomStepFromEntry: diff.roomStepFromEntry,
        }),
      );
      world.enemies.push(
        createEnemy(world.allocId(), 'sniper', escort2, diff.stageIndex, spawnRng, {
          hasShield: true,
          playerCount: world.playerCount,
          actOrder: diff.actOrder,
          stageIndex: diff.stageIndex,
          roomStepFromEntry: diff.roomStepFromEntry,
        }),
      );
    }
    return;
  }

  if (spawnTruceSquad(world)) {
    onAct1CombatRoomSpawned(world);
    return;
  }
  if (spawnStalkers(world)) {
    onAct1CombatRoomSpawned(world);
    return;
  }
  if (spawnDuelists(world)) {
    onAct1CombatRoomSpawned(world);
    return;
  }

  const mutator = world.room.mutator;
  const campaignExtraElite = actMods && spawnRng.chance(actMods.extraEliteChance) ? 1 : 0;
  const riskExtraElite = getRiskPactExtraElites(world) + getAct1BatteriesExtraElites(world);
  spawnDirectedEncounter(world, roomNumber, {
    extraElites: campaignExtraElite + riskExtraElite,
    extraEnemyCount: stageDef.extraEnemyCount,
  });
  const stageIdx = stageGraph?.stageIndex ?? diff.stageIndex;
  if (stageIdx >= 2 && stageIdx <= 4) {
    maybeInjectRivalHunterElite(world, 'stage_2_4');
  }
  maybeSpawnFallenEcho(world);
  onAct1CombatRoomSpawned(world);
  assignRoomMareaRanks(world);

  const isStage1Room1 = Boolean(
    stageGraph
      ? stageGraph.actOrder === 1 && stageGraph.stageIndex === 1 && stageNode?.id === stageGraph.startNodeId
      : diff.actOrder === 1 && diff.stageIndex === 1 && diff.roomStepFromEntry === 0,
  );
  configureRoomWavePlan(world, {
    stageExtraEnemyCount: stageDef.extraEnemyCount,
    isStage1Room1,
    reinforcementThresholdPct: actMods?.reinforcementThresholdPct,
  });

  if (mutator !== 'none') {
    const meta = ROOM_MUTATOR_MAP[mutator];
    world.spawnFloatingText(
      world.room.width * 0.5,
      world.room.height * 0.5 - 70,
      `${meta.icon} ${meta.name.toUpperCase()}`,
      meta.accentColor,
      'callout',
      1.18,
    );
  }
  void ARENA_CONFIG;
}
