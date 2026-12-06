import { FEEL } from '../../data/feel';
import { ENEMY_CONFIGS } from '../../entities/Enemy';
import { createPickup } from '../../entities/Pickup';
import { onEnemyKilledEncounter } from '../../systems/encounterHooks';
import { onEnemyKilledRelics } from '../../systems/relicCombatHooks';
import { getExpandedRelicStats } from '../../systems/relicExpandedHooks';
import { onClassSkillEnemyKilled } from '../../systems/skills/skillCombatHooks';
import { onEquipmentEnemyKilled } from '../../systems/rpg/equipmentCombatHooks';
import { recordCodexDiscovery } from '../codex';
import type { EnemyEntity } from '../types';
import type { World } from '../World';
import { spawnBalancedEnemyGoldDrops } from './balanceScaling';

/**
 * Finalizes an enemy's death exactly once: marks `dying`, releases attack tokens,
 * records codex/boss progress, emits death effects/explosions/hooks, and spawns drops.
 */
export function finalizeEnemyDeath(
  world: World,
  enemy: EnemyEntity,
  finalDamage: number,
  hitDirX: number,
  hitDirY: number,
): void {
  if (enemy.dying) return;
  enemy.hp = 0;
  enemy.dying = true;
  enemy.deathTimer = enemy.maxDeathTimer;
  if (enemy.hasAttackToken) {
    enemy.hasAttackToken = false;
    world.activeAttackTokens = Math.max(0, world.activeAttackTokens - 1);
  }
  if (enemy.isBoss) {
    world.route.bossesDefeated += 1;
    if (enemy.bossArchetype) recordCodexDiscovery('bosses', enemy.bossArchetype);
  } else {
    recordCodexDiscovery('enemies', enemy.archetype);
  }

  const cfg = ENEMY_CONFIGS[enemy.archetype];
  const eliteMult = enemy.isElite ? 2.2 : 1.0;
  const awarded = Math.round(cfg.scoreValue * eliteMult * world.combo);
  world.addScore(awarded);

  world.addFloorDecal(enemy.x, enemy.y, 'splatter', cfg.color, enemy.isBoss ? 48 : enemy.radius * 1.18, 0.38);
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
  world.spawnFloatingText(
    enemy.x,
    enemy.y - enemy.radius - 16,
    enemy.isBoss ? `¡JEFE CAÍDO! +${awarded}` : `+${awarded}`,
    enemy.isBoss ? '#fde047' : '#fbbf24',
    enemy.isBoss ? 1.38 : 1.12,
  );

  if (world.player.synergies.bloodSiphon) {
    world.player.synergies.killCounter += 1;
    if (world.player.synergies.killCounter >= 5) {
      world.player.synergies.killCounter = 0;
      if (world.player.hp < world.player.maxHp) {
        world.player.hp = Math.min(world.player.maxHp, world.player.hp + 1);
        world.player.trailHp = Math.max(world.player.trailHp, world.player.hp);
        world.spawnFloatingText(world.player.x, world.player.y - 30, '+1 VIDA (SIFÓN)', '#f43f5e', 1.04);
      }
    }
  }

  const killBlast = getExpandedRelicStats(world.player).onKillExplodeDmg;
  if (world.player.synergies.volatileKills || killBlast > 0) {
    world.detonateExplosion(enemy.x, enemy.y, 92, Math.max(38, killBlast), 0, 'explosive', false);
  }

  onEnemyKilledRelics(world, world.player, enemy, finalDamage);
  onEnemyKilledEncounter(world, enemy);
  onClassSkillEnemyKilled(world, world.player, enemy);
  onEquipmentEnemyKilled(world, world.player, enemy);

  const dropAngle = world.rng.range(0, Math.PI * 2);
  spawnBalancedEnemyGoldDrops(world, enemy, dropAngle);

  if (enemy.isBoss || enemy.isElite || (world.player.hp < world.player.maxHp && world.rng.chance(0.22))) {
    world.pickups.push(
      createPickup(
        world.allocId(),
        'vitality',
        enemy.x,
        enemy.y,
        -Math.cos(dropAngle) * 95,
        -Math.sin(dropAngle) * 95,
        enemy.isBoss ? 2 : 1,
      ),
    );
  }

  if (enemy.isBoss || enemy.isElite || (world.player.mana < world.player.maxMana * 0.75 && world.rng.chance(0.3))) {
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

  world.bus.emit('enemyKilled', {
    enemyId: enemy.id,
    archetype: enemy.archetype,
    x: enemy.x,
    y: enemy.y,
    scoreAwarded: awarded,
    isBoss: enemy.isBoss,
    isElite: enemy.isElite,
  });
}
