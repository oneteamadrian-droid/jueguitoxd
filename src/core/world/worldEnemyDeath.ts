import { BLOOD_DARK_HEX, HEAL_HEX } from '../../data/visualPalette';
import { FEEL } from '../../data/feel';
import { ENEMY_CONFIGS } from '../../entities/Enemy';
import { createPickup } from '../../entities/Pickup';
import { dropEnemyAmmo } from '../../systems/ammoDrops';
import { onEnemyKilledEncounter } from '../../systems/encounterHooks';
import { onRuleEliteAffixKilled } from '../../systems/enemyAI/ruleEliteAffixes';
import { onEnemyKilledRelics } from '../../systems/relicCombatHooks';
import { onClassSkillEnemyKilled } from '../../systems/skills/skillCombatHooks';
import { onEquipmentEnemyKilled } from '../../systems/rpg/equipmentCombatHooks';
import { onSynergyEnemyKilled } from '../../systems/synergyCombatHooks';
import { isLevantado, settleLevantadoDeath, tryLeaveBeatingCorpse } from '../../systems/corpseRising';
import { recordEnemyLastActionOnDeath } from '../../systems/levantadoBehavior';
import { onMareaEnemyKilled } from '../../systems/mareaMorale';
import { onDecisionEnemyKilled } from '../../systems/decisionNodeEffects';
import { onRivalHunterKilled } from '../../systems/factionWorldState';
import { getEchoNameId, tryHoldEchoDeath } from '../../systems/echoWavering';
import { tryHoldCentinelaDefeatThreshold } from '../../systems/act1MontesSystem';
import { cleanupCentinelaArenaWalls } from '../../systems/enemyAI/bosses/centinelaNarrativeAI';
import { isArenaBossEntity } from '../../systems/enemyAI/arenaBossAI';
import { tryHoldOlmedoDefeatThreshold } from '../../systems/enemyAI/bosses/olmedoNarrativeAI';
import { onSovereignDefeated } from '../../systems/enemyAI/bosses/sovereignNarrativeAI';
import { tryHoldAdaDefeatThreshold } from '../../systems/enemyAI/bosses/adaNarrativeAI';
import { onVossDefeatedStartEchoTurn } from '../../systems/enemyAI/bosses/vossNarrativeAI';
import { onArenaBossDefeated } from '../../systems/enemyAI/arenaBossAI';
import { onFurnaceKill } from '../../systems/furnace';
import { onRiftPressureEnemyKilled } from '../../systems/riftPressureRuntime';
import { onCrucibleEnemyKilled } from '../../systems/crucibleRuntime';
import { tryConsumeRoomCombatHeal } from '../combat/combatCaps';
import { runGuardedProc } from '../combat/procExecutionContext';
import { recordCodexDiscovery } from '../codex';
import { getCachedWorldSaveV2, recordWeaponMasteryKill, updateCachedWorldSaveV2 } from '../save/worldSaveStore';
import type { EnemyEntity } from '../types';
import type { World } from '../World';
import { rememberFallen } from '../../systems/enemyAI/oddArchetypesAI';
import { spawnBalancedEnemyGoldDrops } from './balanceScaling';

/**
 * Finalizes an enemy's death exactly once: marks `dying`, releases attack tokens,
 * records codex/boss progress, emits death effects/explosions/hooks, and spawns drops.
 * A named echo wavers first: the call then returns with the enemy still alive (`dying === false`).
 * A Levantado was already killed once: it settles on the floor and grants nothing.
 */
export function finalizeEnemyDeath(
  world: World,
  enemy: EnemyEntity,
  finalDamage: number,
  hitDirX: number,
  hitDirY: number,
): void {
  if (enemy.dying || tryHoldEchoDeath(world, enemy)) return;
  if (tryHoldCentinelaDefeatThreshold(world, enemy)) return;
  // The world bosses borrow the body of the act bosses, not their story.
  const isWorldBoss = isArenaBossEntity(world, enemy) !== null;
  if (!isWorldBoss && tryHoldOlmedoDefeatThreshold(world, enemy)) return;
  if (tryHoldAdaDefeatThreshold(world, enemy)) return;
  if (enemy.isBoss && enemy.bossArchetype === 'iron_warden' && world.runtime.centinelaNarrative) {
    cleanupCentinelaArenaWalls(world, world.runtime.centinelaNarrative);
  }
  if (enemy.isBoss && enemy.bossArchetype === 'glass_sovereign') {
    onSovereignDefeated(world, enemy);
  }
  if (!isWorldBoss && enemy.isBoss && enemy.bossArchetype === 'abyss_architect') {
    onVossDefeatedStartEchoTurn(world, enemy);
  }
  const echoNameId = getEchoNameId(enemy);
  rememberFallen(world, enemy);
  enemy.hp = 0;
  enemy.dying = true;
  enemy.deathTimer = enemy.maxDeathTimer;
  if (enemy.hasAttackToken) {
    enemy.hasAttackToken = false;
    world.activeAttackTokens = Math.max(0, world.activeAttackTokens - 1);
  }
  if (isLevantado(enemy)) {
    settleLevantadoDeath(world, enemy);
    return;
  }
  const wasSurrendered = enemy.mareaMorale?.phase === 'surrendered';
  onMareaEnemyKilled(world, enemy);
  recordEnemyLastActionOnDeath(world, enemy);
  // Before the kill hooks: a blast set off by this death also cuts the body.
  tryLeaveBeatingCorpse(world, enemy);
  if (enemy.isBoss) {
    world.route.bossesDefeated += 1;
    if (enemy.bossArchetype) recordCodexDiscovery('bosses', enemy.bossArchetype);
  } else {
    recordCodexDiscovery('enemies', enemy.archetype);
    for (const affixId of enemy.ruleAffixes ?? []) recordCodexDiscovery('affixes', affixId);
  }

  const cfg = ENEMY_CONFIGS[enemy.archetype];
  const eliteMult = enemy.isElite ? 2.2 : 1.0;
  const awarded = Math.round(cfg.scoreValue * eliteMult * world.combo);
  world.addScore(awarded);

  world.addFloorDecal(enemy.x, enemy.y, 'splatter', BLOOD_DARK_HEX, enemy.isBoss ? 48 : enemy.radius * 1.18, 0.38);
  if (enemy.isBoss || enemy.isElite) {
    world.addFloorDecal(enemy.x, enemy.y, 'scorch', '#09090b', enemy.isBoss ? 34 : 20, 0.44);
  }

  const burstCount = enemy.isBoss
    ? FEEL.particles.killBurstBoss
    : enemy.isElite
      ? FEEL.particles.killBurstElite
      : FEEL.particles.killBurstNormal;
  const sparkCount = enemy.isBoss
    ? FEEL.particles.killDirectionalBoss
    : enemy.isElite
      ? FEEL.particles.killDirectionalElite
      : FEEL.particles.killDirectionalNormal;
  world.spawnParticles(enemy.x, enemy.y, cfg.color, burstCount, enemy.isBoss ? 400 : 320, [2.5, 6.0]);
  world.spawnDirectionalParticles(enemy.x, enemy.y, hitDirX, hitDirY, '#fef08a', sparkCount, enemy.isBoss ? 420 : 340, 0.72);
  if (enemy.isBoss) {
    world.spawnShockwave(enemy.x, enemy.y, 230, '#fde047', 0.55);
  }
  if (!wasSurrendered) {
    world.spawnFloatingText(
      enemy.x,
      enemy.y - enemy.radius - 16,
      enemy.isBoss ? `¡JEFE CAÍDO! +${awarded}` : `+${awarded}`,
      enemy.isBoss ? '#fde047' : '#fbbf24',
      enemy.isBoss ? 'callout' : 'reward',
      enemy.isBoss ? 1.38 : 1.12,
    );
  }

  if (world.player.synergies.bloodSiphon) {
    world.player.synergies.killCounter += 1;
    if (world.player.synergies.killCounter >= 5) {
      world.player.synergies.killCounter = 0;
      tryConsumeRoomCombatHeal(world, world.player, 1, '+1 VIDA (SIFÓN)', HEAL_HEX);
    }
  }

  if (world.player.synergies.volatileKills) {
    runGuardedProc(world.runtime.procContext, () => {
      world.detonateExplosion(enemy.x, enemy.y, 92, 38, 0, 'explosive', false);
    });
  }

  onEnemyKilledRelics(world, world.player, enemy, finalDamage);
  onEnemyKilledEncounter(world, enemy);
  onRuleEliteAffixKilled(world, enemy);
  onRiftPressureEnemyKilled(world, enemy);
  onClassSkillEnemyKilled(world, world.player, enemy);
  onEquipmentEnemyKilled(world, world.player, enemy);
  onSynergyEnemyKilled(world, world.player, enemy, finalDamage);
  onDecisionEnemyKilled(world, enemy);
  onRivalHunterKilled(world, enemy);
  onCrucibleEnemyKilled(world, world.player, enemy);
  if (enemy.isBoss) onArenaBossDefeated(world, enemy);
  const ws = getCachedWorldSaveV2();
  const masteryRes = recordWeaponMasteryKill(ws, world.player.activeWeapon, enemy.isBoss);
  updateCachedWorldSaveV2(ws);
  const killer = world.player;
  const kills = killer.weaponKills ??= {};
  // Yours are counted for life; the ones of a squadmate, since the run began.
  kills[killer.activeWeapon] = killer.slot === world.localSlot ? masteryRes.kills : (kills[killer.activeWeapon] ?? 0) + 1;
  if (masteryRes.masteredNow) {
    world.spawnLocalFloatingText(world.player.x, world.player.y - 46, '★ MAESTRÍA DE ARMA DESBLOQUEADA', '#fde047', 'callout', 1.18);
  }

  const dropAngle = world.rngs.loot.range(0, Math.PI * 2);
  spawnBalancedEnemyGoldDrops(world, enemy, dropAngle);

  // Hybrid-aggressive combat weight: enemy deaths drop 0 instant HP orbs;
  // vitality comes from scarce manual medkits, parries, and finishers.
  if (enemy.isBoss || enemy.isElite || (world.player.mana < world.player.maxMana * 0.75 && world.rngs.loot.chance(0.3))) {
    world.pickups.push(
      createPickup(
        world.allocId(),
        'mana',
        enemy.x,
        enemy.y,
        Math.cos(dropAngle + 1.4) * 105,
        Math.sin(dropAngle + 1.4) * 105,
        25,
      ),
    );
  }
  dropEnemyAmmo(world, enemy);
  onFurnaceKill(world, enemy);

  world.bus.emit('enemyKilled', {
    enemyId: enemy.id,
    archetype: enemy.archetype,
    x: enemy.x,
    y: enemy.y,
    scoreAwarded: awarded,
    isBoss: enemy.isBoss,
    isElite: enemy.isElite,
    ...(enemy.fallenEchoAllyId ? { fallenEchoAllyId: enemy.fallenEchoAllyId } : {}),
    ...(echoNameId ? { echoNameId } : {}),
  });
}
