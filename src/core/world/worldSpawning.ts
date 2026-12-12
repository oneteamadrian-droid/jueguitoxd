import { ARENA_CONFIG, getCoopScaling } from '../config';
import type { EnemyArchetype } from '../types';
import type { World } from '../World';
import { getStageExtraEnemyCount } from '../../data/balance';
import { BOSS_TAUNT_DURATION_SEC, getBossConfig, pickBossForStage } from '../../data/bosses';
import { getCampaignActById } from '../../data/campaignActs';
import { getExpeditionStageDef, MINIBOSS_BALANCE } from '../../data/expeditionStages';
import { ROOM_MUTATOR_MAP, rollEliteAffix } from '../../data/encounters';
import { getActiveStageGraph, getCurrentStageNode } from '../expedition/stageRoomPersistence';
import { computeCampaignActCombatModifiers, getWorldCampaignContext } from '../rpg/campaignAndContracts';
import { createEnemy } from '../../entities/Enemy';
import { SeededRng } from '../../engine/SeededRng';
import { resetEncounterRuntime } from '../../systems/encounterHooks';
import {
  assignActiveEliteAffix,
  rollActiveEliteAffix,
  rollStage3PairedClassicAffix,
} from '../../systems/enemyAI/eliteActiveAffixes';
import {
  applyBiomeAndExtendedAffix,
  applyBossVariantToBoss,
  resolveBossVariant,
  rollExtendedEliteAffix,
  selectSpecialEncounterEvent,
} from '../rpg/rpgEncounterDirector';
import {
  assignGeometryAwareSpawns,
  composeTacticalSquad,
  selectTacticalEncounterCategory,
} from '../rpg/tacticalEncounterDirector';
import type { ExtendedEliteAffixId } from '../../data/rpgEncounters';
import { initWorldTacticalProps } from './tacticalRoomProps';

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
  const actMods = campaignCtx.inCampaignExpedition
    ? computeCampaignActCombatModifiers(campaignCtx.actId, world.rpgProfile)
    : null;

  const stageGraph = getActiveStageGraph(world);
  const stageNode = getCurrentStageNode(world);
  const stageDef = stageGraph ? getExpeditionStageDef(stageGraph.stageIndex) : null;

  if (world.room.isBossRoom) {
    const campaignAct = actMods ? getCampaignActById(campaignCtx.actId) : null;
    const isMiniboss = stageNode?.kind === 'miniboss';
    const bossCfg = stageNode?.bossArchetypeId
      ? getBossConfig(stageNode.bossArchetypeId, world.room.biomeIndex)
      : campaignAct && world.room.floorNumber === campaignAct.startingStage
        ? getBossConfig(campaignAct.bossId, campaignAct.biomeIndex)
        : pickBossForStage(world.room.biomeIndex, world.seed, world.room.floorNumber);
    const bossPos = world.room.enemySpawns[0] ?? { x: world.room.width * 0.5, y: 240 };
    const boss = createEnemy(world.allocId(), 'boss', bossPos, roomNumber, spawnRng, {
      bossArchetype: bossCfg.id,
      bossName: isMiniboss ? `${MINIBOSS_BALANCE.titlePrefix} · ${bossCfg.name}` : bossCfg.name,
      hasShield: true,
      playerCount: world.playerCount,
    });
    if (actMods) {
      boss.maxHp = Math.round(boss.maxHp * actMods.enemyHpMult);
      boss.hp = boss.maxHp;
      if (actMods.bossShieldMult > 1) {
        boss.maxShield = Math.round(boss.maxShield * actMods.bossShieldMult);
        boss.shield = boss.maxShield;
      }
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
    world.encounter.bossTaunt =
      variant.id === 'standard' ? bossCfg.phaseTaunts.intro : `${variant.titleSuffix}: ${bossCfg.phaseTaunts.intro}`;
    world.encounter.bossTauntTimer = BOSS_TAUNT_DURATION_SEC;

    if (world.room.floorNumber >= 6) {
      const escort1 = world.room.enemySpawns[1] ?? { x: 340, y: 200 };
      const escort2 = world.room.enemySpawns[2] ?? { x: world.room.width - 340, y: 200 };
      world.enemies.push(createEnemy(world.allocId(), 'zigzag', escort1, roomNumber, spawnRng, { hasShield: true, playerCount: world.playerCount }));
      world.enemies.push(createEnemy(world.allocId(), 'sniper', escort2, roomNumber, spawnRng, { hasShield: true, playerCount: world.playerCount }));
    }
    return;
  }

  const coop = getCoopScaling(world.playerCount);
  const mutator = world.room.mutator;
  const stageBonus = getStageExtraEnemyCount(world.room.floorNumber) + (stageDef?.extraEnemyCount ?? 0);
  const baseCount = Math.min(world.room.enemySpawns.length, 7 + Math.floor((roomNumber - 1) * 0.95) + stageBonus);
  let desiredCount = Math.min(26, baseCount + coop.enemyCountBonus);
  if (mutator === 'ambush_waves') {
    desiredCount = Math.max(4, Math.round(desiredCount * 0.68));
  } else if (mutator === 'elite_hunt') {
    desiredCount = Math.max(6, desiredCount);
  }

  const stageNumber = world.room.floorNumber;
  const blueprint = selectTacticalEncounterCategory(
    spawnRng,
    stageNumber,
    world.route.lastEncounterType,
    world.room.isEliteRoom,
  );
  world.route.lastEncounterType = blueprint.id;
  world.encounter.encounterType = blueprint.label;

  const specialEvent = selectSpecialEncounterEvent(
    spawnRng,
    roomNumber,
    world.room.riskSkulls ?? 1,
    world.room.isEliteRoom,
  );
  world.room.encounterSynergyName = specialEvent ? specialEvent.name : blueprint.label;

  const shieldChance = roomNumber <= 1 ? 0 : Math.min(0.68, 0.2 + (roomNumber - 2) * 0.065);
  const specialEliteSlots =
    stageNumber >= 2
      ? specialEvent?.id === 'double_elite_duel'
        ? 2
        : specialEvent?.id === 'optional_guardian'
          ? 1
          : blueprint.bonusElites
      : 0;
  const campaignExtraElite = actMods && spawnRng.chance(actMods.extraEliteChance) ? 1 : 0;
  const eliteSlots = Math.max(mutator === 'elite_hunt' ? 2 : world.room.isEliteRoom ? 1 : 0, specialEliteSlots) + campaignExtraElite;
  const roster = composeTacticalSquad(
    spawnRng,
    stageNumber,
    roomNumber,
    world.room.biomeId,
    desiredCount,
    blueprint,
    specialEvent?.coreSquad,
  );
  const assignedSpawns = assignGeometryAwareSpawns(world.room, roster);
  const usedRpgAffixes: ExtendedEliteAffixId[] = [];

  for (let i = 0; i < desiredCount; i++) {
    const isElite = i < eliteSlots;
    const archetype: EnemyArchetype = roster[i] ?? 'feinter';
    const baseClassicAffix = isElite ? rollEliteAffix(spawnRng, roomNumber) : undefined;
    const activeAffix = isElite ? rollActiveEliteAffix(spawnRng, archetype, baseClassicAffix) : undefined;
    const eliteAffix =
      isElite && activeAffix
        ? rollStage3PairedClassicAffix(spawnRng, stageNumber, activeAffix, baseClassicAffix)
        : baseClassicAffix;
    const rpgAffix = isElite ? rollExtendedEliteAffix(spawnRng, world.room.biomeId, usedRpgAffixes) : undefined;
    if (rpgAffix) usedRpgAffixes.push(rpgAffix);
    const hasShield = isElite ? spawnRng.chance(0.75) : shieldChance > 0 && spawnRng.chance(shieldChance);
    const basePos = assignedSpawns[i] ?? world.room.enemySpawns[i % world.room.enemySpawns.length];
    const edge = ARENA_CONFIG.wallThickness + 36;
    const pos =
      i < world.room.enemySpawns.length
        ? basePos
        : {
            x: Math.max(edge, Math.min(world.room.width - edge, basePos.x + spawnRng.range(-52, 52))),
            y: Math.max(edge, Math.min(world.room.height - edge, basePos.y + spawnRng.range(-52, 52))),
          };
    const enemy = createEnemy(world.allocId(), archetype, pos, roomNumber, spawnRng, {
      isElite,
      eliteAffix,
      hasShield,
      playerCount: world.playerCount,
    });
    if (activeAffix) {
      assignActiveEliteAffix(enemy, activeAffix);
    }
    const combinedHpMult = (actMods?.enemyHpMult ?? 1) * (stageDef?.enemyHpScale ?? 1);
    if (combinedHpMult > 1) {
      enemy.maxHp = Math.round(enemy.maxHp * combinedHpMult);
      enemy.hp = enemy.maxHp;
    }
    if (roomNumber >= 2 || rpgAffix) {
      applyBiomeAndExtendedAffix(enemy, world.room.biomeId, rpgAffix);
    }
    world.enemies.push(enemy);
  }
  world.encounter.initialEnemyCount = world.enemies.length;
  world.encounter.midRoomReinforcementsSpawned = false;

  if (mutator !== 'none') {
    const meta = ROOM_MUTATOR_MAP[mutator];
    world.spawnFloatingText(
      world.room.width * 0.5,
      world.room.height * 0.5 - 70,
      `${meta.icon} ${meta.name.toUpperCase()}`,
      meta.accentColor,
      1.18,
    );
  } else if (specialEvent) {
    world.spawnFloatingText(
      world.room.width * 0.5,
      world.room.height * 0.5 - 70,
      `☠ ${specialEvent.name.toUpperCase()}`,
      '#d92638',
      1.16,
    );
  }
}
