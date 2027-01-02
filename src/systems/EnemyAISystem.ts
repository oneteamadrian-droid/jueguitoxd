import type { World } from '../core/World';
import { getVfxRng } from '../core/world/worldVfx';
import { BOSS_BALANCE, getStageEnemyCadenceMultiplier } from '../data/balance';
import { getDifficultyModeDef } from '../data/difficultyModes';
import { ENCOUNTER_CONSTANTS } from '../data/encounters';
import type { PointerState } from '../engine/InputManager';
import {
  getRoomEnemyCadenceMultiplier,
  getRoomEnemySpeedMultiplier,
  updateEliteAffixTick,
} from './encounterHooks';
import { getTetherCadenceMultiplier, updateActiveEliteAffixTick } from './enemyAI/eliteActiveAffixes';
import {
  getRoomPactSpeedStat,
  integrateAndResolveEnemyMotion,
  resolveEnemyTarget,
  triggerEnemyFeint,
  updatePlayerCampingState,
} from './enemyAI/enemyAITactics';
import { updateBossAI } from './enemyAI/enemyBossAI';
import { updateBlinkerAI, updateMortarAI, updateSniperAI } from './enemyAI/enemyRangedAI';
import { updateBulwarkAI, updateFeinterAI, updateSwarmerAI, updateZigZagAI } from './enemyAI/enemySkirmisherAI';
import { updateCensorAI, updateLancerAI } from './enemyAI/enemySpecialistAI';
import { updateAegisWardenAI, updateHarrierAI, updateRiftWeaverAI } from './enemyAI/newArchetypesAI';
import { tickDeathEchoPhantoms, updateRuleEliteAffixTick } from './enemyAI/ruleEliteAffixes';
import { getEnemySquadOrder, updateSquadTacticsBrain } from './enemyAI/squadTacticsBrain';
import { tickEncounterHeavyStagger, trySpawnMidRoomReinforcements } from './enemyAI/stageEscalation';
import {
  updateAegisLancerAI,
  updateCinderMortarAI,
  updateNullSentinelAI,
  updatePhaseStalkerAI,
  updateRiftSiphonAI,
  updateVolatileHuskAI,
} from './enemyAI/verbArchetypesAI';
import {
  getEnemyVerbCadenceMultiplier,
  getEnemyVerbSpeedMultiplier,
  tickNullSentinelRings,
} from './enemyAI/verbCounterplayHooks';
import { tickTelegraphLockInCues } from './telegraphSystem';
import { enforceLegacyEnemyTickOverhaul } from './enemyAI/legacyRosterOverhaul';
import {
  tickVoltaicCombatEntities,
  updateArcWeaverAI,
  updateChronoBulwarkAI,
} from './enemyAI/voltaicCombatAI';
import { updatePortavozAI, updateRepetidorAI } from './enemyAI/resonantesAI';
import { updateCorpseRisingSystem } from './corpseRising';
import { recordPlayerCombatHabitSample, stepLevantadoBehavior } from './levantadoBehavior';
import { tickSomaticFearSystem } from './somaticFearSystem';
import { stepCompanionEcho } from './companionEchoes';
import { updateFallenEchoSystem } from './fallenEchoSystem';
import { updateAct1RoomsSystem } from './act1RoomsSystem';
import { updateAct1MontesSystem } from './act1MontesSystem';
import { updateAct2StorySystem } from './act2StorySystem';
import { updateAct3StorySystem } from './act3StorySystem';
import { updateAct4StorySystem } from './act4StorySystem';
import { updateAct5StorySystem } from './act5StorySystem';
import { updateOlmedoDefeatAndAftermath } from './enemyAI/bosses/olmedoNarrativeAI';
import { updateSovereignAftermath } from './enemyAI/bosses/sovereignNarrativeAI';
import { updateAdaDefeatAndAftermath } from './enemyAI/bosses/adaNarrativeAI';
import { updateVossAftermath } from './enemyAI/bosses/vossNarrativeAI';
import { isEchoWavering, updateEchoNamesSystem } from './echoWavering';
import { isTruceHeld } from './truceState';
import { stepTruceActor, updateTruceSystem } from './truceSystem';
import { updateReyesSystem } from './reyesSystem';
import { updateYharaSystem } from './yharaSystem';
import { huntTruceSoldier } from './truceTogether';
import {
  onMareaEnemyActionTransition,
  stepMudoPunishment,
  stepSurrenderedOrHesitatingMarea,
  updateMareaMoraleSystem,
} from './mareaMorale';
import { stepLampCutter, updateRoomLampsSystem } from './roomLamps';
import { stepStalker, updateStalkSystem } from './stalkRoom';
import { stepDuelist, updateDuelSystem } from './duelRoom';
import { updateStoryRoomSystem } from './storyRoomSystem';
import { stepOddArchetype } from './enemyAI/oddArchetypesAI';
import { stepWounded, tickWounds } from './wounds';
import { stepMachineLure } from './roomMachines';
import { updateStoryBeats } from './story/storyBeatDriver';
import { huntDoorGuard } from './endings/lastWatchEnding';

export { triggerEnemyFeint };

/**
 * Updates all 10 enemy AI policies:
 * Feinter, Swarmer, Sniper, Bulwark, ZigZag Dasher, Phase Blinker, Mortar Bomber,
 * Inquisitorial Censor, Iron Lancer, and Multi-Phase Stage Boss.
 * Applies Cryo chill, Venom DoT, Stinger stack decay, Anti-Camping pressure, Stage scaling, and Elite Affixes.
 */
export function updateEnemyAISystem(
  world: World,
  pointer: PointerState,
  dt: number,
  ambientOnly = false,
): void {
  const pactStat = getRoomPactSpeedStat(world);
  const mutatorSpeedMult = getRoomEnemySpeedMultiplier(world);
  const mutatorCadenceMult = getRoomEnemyCadenceMultiplier(world);
  const difficultyCadenceMult = getDifficultyModeDef(world.difficultyMode).enemyCadenceMult;
  const stageCadenceMult = getStageEnemyCadenceMultiplier(world.room.floorNumber);
  const vfxRng = getVfxRng(world);

  // Track real sliding-window displacement & 3-level anti-static pressure per player + mid-room reinforcements
  tickEncounterHeavyStagger(world, dt);
  if (!ambientOnly) {
    tickNullSentinelRings(world, dt);
    tickDeathEchoPhantoms(world, dt);
    tickVoltaicCombatEntities(world, dt);
    updateFallenEchoSystem(world, dt);
    updateEchoNamesSystem(world, dt);
    updateCorpseRisingSystem(world, dt);
    updateTruceSystem(world, dt);
    updateReyesSystem(world, dt);
    updateYharaSystem(world, dt);
    updateMareaMoraleSystem(world, dt);
    updateRoomLampsSystem(world, dt);
    updateStalkSystem(world, dt);
    updateDuelSystem(world, dt);
    updateAct1RoomsSystem(world, dt);
    updateAct1MontesSystem(world, dt);
    updateAct2StorySystem(world, dt);
    updateOlmedoDefeatAndAftermath(world, dt);
    updateAct3StorySystem(world, dt);
    updateSovereignAftermath(world, dt);
    updateAct4StorySystem(world, dt);
    updateAdaDefeatAndAftermath(world, dt);
    updateAct5StorySystem(world, dt);
    updateVossAftermath(world, dt);
    updateStoryBeats(world, dt);
    updateStoryRoomSystem(world, dt);
    tickSomaticFearSystem(world, dt);
    tickTelegraphLockInCues(world);
    for (let p = 0; p < world.players.length; p++) {
      updatePlayerCampingState(world.players[p], dt, world);
      recordPlayerCombatHabitSample(world, world.players[p], dt);
    }
    if ((world.encounter.totalWaves ?? 1) <= 1) {
      trySpawnMidRoomReinforcements(world);
    }
  }
  updateSquadTacticsBrain(world, dt, ambientOnly);

  for (let i = world.enemies.length - 1; i >= 0; i--) {
    const e = world.enemies[i];
    e.prevX = e.x;
    e.prevY = e.y;
    const player = resolveEnemyTarget(world, e);

    // KO dissolve transition instead of abrupt disappearance
    if (e.dying) {
      e.deathTimer -= dt;
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      e.vx *= 0.88;
      e.vy *= 0.88;
      if (e.deathTimer <= 0) {
        world.enemies.splice(i, 1);
      }
      continue;
    }
    if (isEchoWavering(e)) continue;
    if (isTruceHeld(e)) {
      stepTruceActor(world, e, dt);
      continue;
    }
    if (stepSurrenderedOrHesitatingMarea(e, dt)) {
      integrateAndResolveEnemyMotion(world, e, dt);
      continue;
    }

    if (!Number.isFinite(e.hp) || e.hp <= 0) {
      e.hp = 0;
      if (e.isBoss) e.phaseTransitionTimer = 0;
      world.damageEnemy(e, 1, 0, 0, false);
      if (e.dying) continue;
    }

    tickWounds(world, e, dt);
    if (e.dying) continue;

    // Decay rolling boss 1s burst damage window and embedded Stinger crystal stacks
    if (e.isBoss && e.bossRecentDamage > 0) {
      const decayRate = e.maxHp * (BOSS_BALANCE.dpsSoftThresholdRatio / BOSS_BALANCE.dpsWindowSec);
      e.bossRecentDamage = Math.max(0, e.bossRecentDamage - decayRate * dt);
    }
    if (e.stingerTimer > 0) {
      e.stingerTimer = Math.max(0, e.stingerTimer - dt);
      if (e.stingerTimer <= 0) {
        e.stingerStacks = 0;
      }
    }

    // Elite affix periodic behaviors (classic, RPG extended, active, and 6 rule-altering affixes)
    updateEliteAffixTick(world, e, dt);
    updateActiveEliteAffixTick(world, e, player, dt);
    updateRuleEliteAffixTick(world, e, player, dt);

    // Status effects: Cryo chill & Poison DoT
    if (e.freezeTimer > 0) {
      e.freezeTimer = Math.max(0, e.freezeTimer - dt);
      if (vfxRng.chance(0.16)) {
        world.spawnParticles(e.x, e.y, '#7dd3fc', 1, 45, [1.8, 3.2]);
      }
    }
    const pactSpeedMult = pactStat * (1 + world.curses * 0.07) * (e.isBoss ? 1 : mutatorSpeedMult);
    const chillMult = (e.freezeTimer > 0 ? (e.isBoss ? 0.68 : 0.45) : 1.0) * pactSpeedMult * getEnemyVerbSpeedMultiplier(e);

    if (e.poisonTimer > 0) {
      e.poisonTimer = Math.max(0, e.poisonTimer - dt);
      e.poisonTickAccum += dt;
      if (vfxRng.chance(0.2)) {
        world.spawnParticles(e.x, e.y, '#84cc16', 1, 55, [2, 3.5]);
      }
      if (e.poisonTickAccum >= 0.45 && !(e.isBoss && e.phaseTransitionTimer > 0)) {
        e.poisonTickAccum = 0;
        const poisonDmg = e.isBoss ? 14 : 10;
        world.damageEnemy(e, poisonDmg, 0, 0, false);
        if (e.dying) continue;
      }
    }

    if (e.feintFlash > 0) e.feintFlash = Math.max(0, e.feintFlash - dt * 3.2);
    if (e.reflexWindowTimer > 0) e.reflexWindowTimer = Math.max(0, e.reflexWindowTimer - dt);
    if (e.evadeCooldown > 0) e.evadeCooldown = Math.max(0, e.evadeCooldown - dt);
    if (e.attackCooldown > 0) e.attackCooldown = Math.max(0, e.attackCooldown - dt * chillMult);

    const dxToPlayer = player.x - e.x;
    const dyToPlayer = player.y - e.y;
    const distToPlayer = Math.hypot(dxToPlayer, dyToPlayer) || 1;
    const angleToPlayer = Math.atan2(dyToPlayer, dxToPlayer);
    const berserkerCadence = e.eliteAffix === 'berserker' && e.eliteTriggered ? ENCOUNTER_CONSTANTS.berserkerCadenceMult : 1.0;
    const tetherCadence = getTetherCadenceMultiplier(e) * getEnemyVerbCadenceMultiplier(e);
    const eliteCadence =
      (e.isElite ? 0.78 : 1.0) * berserkerCadence * tetherCadence * mutatorCadenceMult * stageCadenceMult * difficultyCadenceMult;

    const order = getEnemySquadOrder(world, e.id);
    const prevAttackState = e.attackState;
    if (
      stepCompanionEcho(world, e, dt, ambientOnly, chillMult) ||
      huntTruceSoldier(world, e, player, dt, chillMult) ||
      huntDoorGuard(world, e, player, dt, chillMult) ||
      stepMudoPunishment(world, e, dt, chillMult) ||
      stepLampCutter(world, e, dt, chillMult) ||
      stepStalker(world, e, dt, chillMult) ||
      stepDuelist(world, e) ||
      stepWounded(world, e, player, dt, chillMult) ||
      stepMachineLure(world, e, dt, chillMult) ||
      stepLevantadoBehavior(world, e, player, dt, chillMult) ||
      stepOddArchetype(world, e, player, dt, ambientOnly, chillMult)
    ) {
      // Nadir or Anhel fight as they did, a Levantado of the truce hunts a soldier, a Mudo punishes a surrendering Orillero, a Marea cutter pulls the
      // lamp panel, somebody is blind or goes to the bell, a stalker prowls, or a duelist waits or drops his shield.
    } else if (e.archetype === 'feinter') {
      updateFeinterAI(world, e, player, pointer, dt, ambientOnly, distToPlayer, angleToPlayer, chillMult, eliteCadence, order);
    } else if (e.archetype === 'zigzag') {
      updateZigZagAI(world, e, player, dt, ambientOnly, distToPlayer, angleToPlayer, chillMult, order);
    } else if (e.archetype === 'blinker') {
      updateBlinkerAI(world, e, player, dt, ambientOnly, angleToPlayer, chillMult, eliteCadence, order);
    } else if (e.archetype === 'mortar') {
      updateMortarAI(world, e, player, dt, ambientOnly, distToPlayer, angleToPlayer, chillMult, eliteCadence, order);
    } else if (e.archetype === 'swarmer') {
      updateSwarmerAI(world, e, player, dt, distToPlayer, angleToPlayer, chillMult, order);
    } else if (e.archetype === 'sniper') {
      updateSniperAI(world, e, player, dt, ambientOnly, distToPlayer, angleToPlayer, chillMult, eliteCadence, order);
    } else if (e.archetype === 'bulwark') {
      updateBulwarkAI(world, e, player, dt, ambientOnly, distToPlayer, angleToPlayer, chillMult, eliteCadence, order);
    } else if (e.archetype === 'censor') {
      updateCensorAI(world, e, player, dt, ambientOnly, distToPlayer, angleToPlayer, chillMult, eliteCadence, order);
    } else if (e.archetype === 'lancer') {
      updateLancerAI(world, e, player, dt, ambientOnly, distToPlayer, angleToPlayer, chillMult, eliteCadence, order);
    } else if (e.archetype === 'aegis_warden') {
      updateAegisWardenAI(world, e, player, dt, ambientOnly, distToPlayer, angleToPlayer, chillMult, eliteCadence, order);
    } else if (e.archetype === 'rift_weaver') {
      updateRiftWeaverAI(world, e, player, dt, ambientOnly, distToPlayer, angleToPlayer, chillMult, eliteCadence, order);
    } else if (e.archetype === 'harrier') {
      updateHarrierAI(world, e, player, dt, ambientOnly, distToPlayer, angleToPlayer, chillMult, eliteCadence, order);
    } else if (e.archetype === 'aegis_lancer') {
      updateAegisLancerAI(world, e, player, dt, ambientOnly, distToPlayer, angleToPlayer, chillMult, eliteCadence, order);
    } else if (e.archetype === 'rift_siphon') {
      updateRiftSiphonAI(world, e, player, dt, ambientOnly, distToPlayer, angleToPlayer, chillMult, eliteCadence, order);
    } else if (e.archetype === 'cinder_mortar') {
      updateCinderMortarAI(world, e, player, dt, ambientOnly, distToPlayer, angleToPlayer, chillMult, eliteCadence, order);
    } else if (e.archetype === 'phase_stalker') {
      updatePhaseStalkerAI(world, e, player, dt, ambientOnly, distToPlayer, angleToPlayer, chillMult, eliteCadence, order);
    } else if (e.archetype === 'null_sentinel') {
      updateNullSentinelAI(world, e, player, dt, ambientOnly, distToPlayer, angleToPlayer, chillMult, eliteCadence, order);
    } else if (e.archetype === 'volatile_husk') {
      updateVolatileHuskAI(world, e, player, dt, ambientOnly, distToPlayer, angleToPlayer, chillMult, order);
    } else if (e.archetype === 'arc_weaver') {
      updateArcWeaverAI(world, e, player, dt, ambientOnly, distToPlayer, angleToPlayer, chillMult, eliteCadence, order);
    } else if (e.archetype === 'chrono_bulwark') {
      updateChronoBulwarkAI(world, e, player, dt, ambientOnly, distToPlayer, angleToPlayer, chillMult, eliteCadence, order);
    } else if (e.archetype === 'resonante_repetidor') {
      updateRepetidorAI(world, e, player, dt, ambientOnly, distToPlayer, angleToPlayer, chillMult);
    } else if (e.archetype === 'resonante_portavoz') {
      updatePortavozAI(world, e, player, dt, ambientOnly, distToPlayer, angleToPlayer, chillMult, eliteCadence);
    } else if (e.archetype === 'boss') {
      updateBossAI(world, e, player, dt, ambientOnly, angleToPlayer, chillMult);
    }

    onMareaEnemyActionTransition(world, e, prevAttackState);
    enforceLegacyEnemyTickOverhaul(world, e);
    integrateAndResolveEnemyMotion(world, e, dt);
  }
}
