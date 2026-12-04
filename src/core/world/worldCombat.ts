import { WEAPON_META_MAP } from '../config';
import { ECONOMY_BALANCE } from '../../data/balance';
import { FEEL } from '../../data/feel';
import type { EnemyEntity, HazardEntity, HazardKind } from '../types';
import type { World } from '../World';
import { ENEMY_CONFIGS } from '../../entities/Enemy';
import { createPickup } from '../../entities/Pickup';
import { getRelicCritChance, getRelicCritMultiplier, getRelicDamageTakenBonus } from '../../systems/RelicSystem';
import { onBlockedByBossTransition, onEnemyDamagedEncounter, onEnemyKilledEncounter } from '../../systems/encounterHooks';
import { onEnemyHitRelics, onEnemyKilledRelics } from '../../systems/relicCombatHooks';
import { applyExpandedRelicOnHit, getExpandedRelicStats, hasAnchorRule } from '../../systems/relicExpandedHooks';
import { applyClassSkillDamageModifiers, onClassSkillEnemyHit, onClassSkillEnemyKilled, onClassSkillPlayerDamageAbsorb } from '../../systems/skills/skillCombatHooks';
import { recordCodexDiscovery } from '../codex';
import { applyExtendedAffixDamageMitigation } from '../rpg/rpgEncounterDirector';
import { clampIncomingBossDamage, computeEffectivePlayerDamageMultiplier, spawnBalancedEnemyGoldDrops, tryOpenSecretWallAt } from './balanceScaling';
import { writeBestScore } from './worldPersistence';

export function damageHazard(world: World, hazard: HazardEntity, amount: number): boolean {
  if (hazard.detonated) return false;
  hazard.hp -= amount;
  hazard.hitFlashTimer = FEEL.hitFlash.hazardSec;
  if (hazard.hp <= 0) {
    world.triggerHazard(hazard);
    return true;
  }
  return false;
}

export function triggerHazard(world: World, hazard: HazardEntity): void {
  if (hazard.detonated) return;
  hazard.detonated = true;

  if (hazard.kind === 'crate') {
    world.bus.emit('explosion', { x: hazard.x, y: hazard.y, radius: 38, kind: 'crate' });
    world.spawnParticles(hazard.x, hazard.y, '#d97706', 14, 210, [2.4, 5.0]);
    world.spawnParticles(hazard.x, hazard.y, '#78350f', 8, 160, [2.0, 4.2]);
    world.addFloorDecal(hazard.x, hazard.y, 'crack', '#57534e', 22, 0.45);
    const goldMult = 1 + world.curses * 0.35;
    const goldVal = Math.max(
      2,
      Math.round(world.rng.int(ECONOMY_BALANCE.crateGoldMin, ECONOMY_BALANCE.crateGoldMax) * goldMult),
    );
    world.pickups.push(createPickup(world.allocId(), 'shard', hazard.x, hazard.y, world.rng.range(-70, 70), world.rng.range(-70, 70), goldVal));
    if (world.rng.chance(0.4)) {
      world.pickups.push(createPickup(world.allocId(), 'mana', hazard.x, hazard.y, world.rng.range(-85, 85), world.rng.range(-85, 85), 22));
    } else if (world.player.hp < world.player.maxHp && world.rng.chance(0.28)) {
      world.pickups.push(createPickup(world.allocId(), 'vitality', hazard.x, hazard.y, 0, 75, 1));
    }
    return;
  }

  if (hazard.kind === 'explosive') {
    world.detonateExplosion(hazard.x, hazard.y, 145, 86, 1, 'explosive', true);
    return;
  }

  if (hazard.kind === 'cryo') {
    world.bus.emit('explosion', { x: hazard.x, y: hazard.y, radius: 148, kind: 'cryo' });
    world.spawnShockwave(hazard.x, hazard.y, 150, '#38bdf8', 0.38);
    world.spawnParticles(hazard.x, hazard.y, '#7dd3fc', 26, 280, [2.5, 5.5]);
    world.spawnFloatingText(hazard.x, hazard.y - 16, 'NOVA GÉLIDA', '#38bdf8', 1.08);
    world.addFloorDecal(hazard.x, hazard.y, 'splatter', '#0284c7', 42, 0.3);

    for (let i = 0; i < world.enemies.length; i++) {
      const e = world.enemies[i];
      if (e.dying) continue;
      if (Math.hypot(e.x - hazard.x, e.y - hazard.y) <= 150 + e.radius) {
        e.freezeTimer = Math.max(e.freezeTimer, 4.0);
        world.damageEnemy(e, 26, 0, 0, false);
      }
    }
    if (Math.hypot(world.player.x - hazard.x, world.player.y - hazard.y) <= 140) {
      world.player.freezeTimer = Math.max(world.player.freezeTimer, 2.4);
    }

    world.statusZones.push({
      id: world.allocId(),
      kind: 'cryo',
      x: hazard.x,
      y: hazard.y,
      radius: 142,
      life: 5.2,
      maxLife: 5.2,
    });
    return;
  }

  world.bus.emit('explosion', { x: hazard.x, y: hazard.y, radius: 140, kind: 'poison' });
  world.spawnShockwave(hazard.x, hazard.y, 142, '#84cc16', 0.38);
  world.spawnParticles(hazard.x, hazard.y, '#a3e635', 24, 240, [2.5, 5.2]);
  world.spawnFloatingText(hazard.x, hazard.y - 16, 'NUBE TÓXICA', '#a3e635', 1.08);
  world.addFloorDecal(hazard.x, hazard.y, 'splatter', '#4d7c0f', 42, 0.34);

  world.statusZones.push({
    id: world.allocId(),
    kind: 'poison',
    x: hazard.x,
    y: hazard.y,
    radius: 138,
    life: 6.2,
    maxLife: 6.2,
  });
}

export function detonateExplosion(
  world: World,
  x: number,
  y: number,
  radius: number,
  enemyDamage: number,
  playerSelfDamage: number,
  kind: HazardKind | 'rocket',
  canChainHazards: boolean,
): void {
  const color = kind === 'rocket' ? '#fb7185' : '#f97316';
  world.bus.emit('explosion', { x, y, radius, kind });
  world.spawnShockwave(x, y, radius, color, 0.34);
  world.spawnParticles(x, y, color, FEEL.particles.explosionMain, 340, [2.8, 6.2]);
  world.spawnParticles(x, y, '#fef08a', FEEL.particles.explosionCore, 220, [2, 4.2]);
  world.addFloorDecal(x, y, 'scorch', '#09090b', Math.min(54, radius * 0.42), 0.56);
  tryOpenSecretWallAt(world, x, y, radius);

  let enemiesHit = 0;
  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    if (e.dying) continue;
    const dx = e.x - x;
    const dy = e.y - y;
    const dist = Math.hypot(dx, dy);
    if (dist <= radius + e.radius) {
      enemiesHit += 1;
      const falloff = Math.max(0.6, 1 - (dist / (radius + e.radius)) * 0.4);
      const dmg = Math.round(enemyDamage * falloff);
      const nx = dist > 0.1 ? dx / dist : 0;
      const ny = dist > 0.1 ? dy / dist : -1;
      world.damageEnemy(e, dmg, nx * FEEL.knockback.explosionEnemy, ny * FEEL.knockback.explosionEnemy, false);
    }
  }

  if (kind === 'rocket' && enemiesHit > 0) {
    world.restoreMana(enemiesHit * WEAPON_META_MAP.rocket.manaRefund, true);
  }

  if (playerSelfDamage > 0 && world.player.hp > 0) {
    const pdx = world.player.x - x;
    const pdy = world.player.y - y;
    const pdist = Math.hypot(pdx, pdy);
    if (pdist <= radius + world.player.radius * 0.55) {
      const label = kind === 'rocket' ? 'tu propio Cohete' : 'Explosión';
      if (world.damagePlayer(playerSelfDamage, label)) {
        const nx = pdist > 0.1 ? pdx / pdist : 0;
        const ny = pdist > 0.1 ? pdy / pdist : 1;
        world.player.vx += nx * FEEL.knockback.explosionPlayer;
        world.player.vy += ny * FEEL.knockback.explosionPlayer;
      }
    }
  }

  if (canChainHazards) {
    for (let i = 0; i < world.hazards.length; i++) {
      const h = world.hazards[i];
      if (h.detonated) continue;
      if (Math.hypot(h.x - x, h.y - y) <= radius + h.radius) {
        world.triggerHazard(h);
      }
    }
  }
}

export function damageEnemy(
  world: World,
  enemy: EnemyEntity,
  rawDamage: number,
  knockX: number,
  knockY: number,
  allowReflexCrit: boolean,
): { killed: boolean; isReflexCrit: boolean; finalDamage: number; reactionMs?: number } {
  if (enemy.dying) {
    return { killed: false, isReflexCrit: false, finalDamage: 0 };
  }
  if (enemy.isBoss && enemy.phaseTransitionTimer > 0) {
    onBlockedByBossTransition(world, enemy);
    return { killed: false, isReflexCrit: false, finalDamage: 0 };
  }

  let isReflexCrit = false;
  let reactionMs: number | undefined;
  const scaledRaw = Math.max(1, Math.round(rawDamage * computeEffectivePlayerDamageMultiplier(world.player)));
  let finalDamage = scaledRaw;

  if (allowReflexCrit) {
    const windowCrit = enemy.reflexWindowTimer > 0 || world.player.hyperReflexTimer > 0;
    const relicCritChance = windowCrit ? 0 : getRelicCritChance(world.player);
    const rollCrit = !windowCrit && relicCritChance > 0 && world.rng.chance(relicCritChance);
    if (windowCrit || rollCrit) {
      isReflexCrit = true;
      finalDamage = Math.round(scaledRaw * getRelicCritMultiplier(world.player, enemy));
      if (enemy.reflexWindowTimer > 0) {
        enemy.reflexWindowTimer = 0;
        const elapsed = Math.round(world.roomElapsedTime * 1000 - enemy.feintTimestampMs);
        if (elapsed >= 70 && elapsed <= 1200) {
          reactionMs = elapsed;
          world.reactionSamples.push(elapsed);
          if (world.reactionSamples.length > 32) world.reactionSamples.shift();
        }
      }
      world.reflexCrits += 1;
    }
  }

  finalDamage = applyClassSkillDamageModifiers(world, world.player, enemy, finalDamage, isReflexCrit);
  if (enemy.isBoss) {
    finalDamage = clampIncomingBossDamage(enemy, finalDamage);
  }
  finalDamage = applyExtendedAffixDamageMitigation(enemy, finalDamage, isReflexCrit);

  let remainingToHp = finalDamage;
  if (enemy.shield > 0) {
    const absorbed = Math.min(enemy.shield, remainingToHp);
    enemy.shield -= absorbed;
    remainingToHp -= absorbed;
    enemy.shieldFlashTimer = FEEL.hitFlash.shieldSec;
    world.spawnDirectionalParticles(enemy.x, enemy.y, knockX || 1, knockY || 0, '#38bdf8', FEEL.particles.shieldSparks, 230);

    if (enemy.shield <= 0) {
      enemy.shield = 0;
      world.spawnFloatingText(enemy.x, enemy.y - enemy.radius - 16, '¡ESCUDO ROTO!', '#38bdf8', 1.12);
      world.spawnShockwave(enemy.x, enemy.y, enemy.radius + 38, '#38bdf8', 0.25);
      world.spawnParticles(enemy.x, enemy.y, '#7dd3fc', FEEL.particles.shieldBreakBurst, 260, [2.2, 4.6]);
      world.bus.emit('shieldBroken', { enemyId: enemy.id, x: enemy.x, y: enemy.y });
    }
  }

  if (remainingToHp > 0) {
    enemy.hp -= remainingToHp;
    enemy.hitFlashTimer = FEEL.hitFlash.enemySec;
  }

  const hitSquash = isReflexCrit ? FEEL.squash.enemyCritHit : FEEL.squash.enemyHit;
  enemy.squashX = hitSquash.x;
  enemy.squashY = hitSquash.y;
  enemy.recoilKick = hitSquash.recoil * (knockX < 0 ? -1 : 1);

  const knockResist = enemy.isBoss
    ? FEEL.knockback.resistBoss
    : enemy.isElite
      ? FEEL.knockback.resistElite
      : FEEL.knockback.resistNormal;
  enemy.vx += knockX * knockResist;
  enemy.vy += knockY * knockResist;

  world.combo = Math.min(8.0, +(world.combo + (isReflexCrit ? 0.35 : 0.08)).toFixed(2));
  world.comboDecayTimer = 3.2;

  world.bus.emit('enemyHit', {
    enemyId: enemy.id,
    damage: finalDamage,
    x: enemy.x,
    y: enemy.y,
    isReflexCrit,
    reactionMs,
  });

  const hitDirX = Math.abs(knockX) + Math.abs(knockY) > 0.1 ? knockX : 1;
  const hitDirY = Math.abs(knockX) + Math.abs(knockY) > 0.1 ? knockY : 0;

  if (isReflexCrit) {
    const label = reactionMs ? `CRÍT ${finalDamage} · ${reactionMs}ms` : `CRÍT ${finalDamage}!`;
    world.spawnFloatingText(enemy.x, enemy.y - enemy.radius - 10, label, '#f59e0b', FEEL.particles.damagePopScaleCrit);
    world.spawnDirectionalParticles(enemy.x, enemy.y, hitDirX, hitDirY, '#f59e0b', FEEL.particles.hitSparksCrit, 320);
  } else if (finalDamage >= 8) {
    const isHeavyHit = finalDamage >= FEEL.particles.damagePopHighThreshold;
    const dmgColor = enemy.shield > 0 ? '#7dd3fc' : isHeavyHit ? '#fef08a' : '#ffffff';
    const dmgScale = isHeavyHit ? FEEL.particles.damagePopScaleHigh : 0.96;
    world.spawnFloatingText(enemy.x, enemy.y - enemy.radius - 8, `${Math.round(finalDamage)}`, dmgColor, dmgScale);
    world.spawnDirectionalParticles(
      enemy.x,
      enemy.y,
      hitDirX,
      hitDirY,
      enemy.shield > 0 ? '#38bdf8' : '#f43f5e',
      FEEL.particles.hitSparksNormal,
      230,
    );
  }

  onEnemyHitRelics(world, world.player, enemy, finalDamage, isReflexCrit);
  applyExpandedRelicOnHit(world, world.player, enemy);
  onClassSkillEnemyHit(world, world.player, enemy, finalDamage, isReflexCrit);
  if (enemy.hp > 0) {
    onEnemyDamagedEncounter(world, enemy);
  }

  if (enemy.hp <= 0) {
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

    return { killed: true, isReflexCrit, finalDamage, reactionMs };
  }

  return { killed: false, isReflexCrit, finalDamage, reactionMs };
}

export function damagePlayer(world: World, amount: number, sourceLabel: string): boolean {
  if (world.player.invulnTimer > 0 || world.player.dashTimer > 0 || world.player.hp <= 0) {
    return false;
  }

  if (onClassSkillPlayerDamageAbsorb(world, world.player)) return false;

  // Anchor Relic: Égida de Éter absorbs incoming hit with 55 Mana before HP
  if (hasAnchorRule(world.player, 'mana_shield') && world.player.mana >= 55) {
    world.player.mana = Math.max(0, world.player.mana - 55);
    world.player.invulnTimer = 0.7;
    world.spawnShockwave(world.player.x, world.player.y, 64, '#38bdf8', 0.25);
    world.spawnFloatingText(world.player.x, world.player.y - 28, 'ESCUDO DE ÉTER (-55 MP)', '#38bdf8', 1.02);
    return false;
  }

  const effectiveAmount = amount + getRelicDamageTakenBonus(world.player);
  world.player.hp = Math.max(0, world.player.hp - effectiveAmount);
  world.player.invulnTimer = 0.85;
  world.player.hitFlashTimer = FEEL.hitFlash.playerSec;
  world.player.squashX = FEEL.squash.playerDamage.x;
  world.player.squashY = FEEL.squash.playerDamage.y;
  world.player.scaleX = world.player.squashX;
  world.player.scaleY = world.player.squashY;
  world.player.recoilKick = FEEL.squash.playerDamage.recoil;
  if (world.players.length <= 1) {
    world.combo = 1.0;
    world.comboDecayTimer = 0;
  } else {
    world.combo = Math.max(1.0, +(world.combo * 0.8).toFixed(2));
  }

  world.spawnParticles(world.player.x, world.player.y, '#f43f5e', 18, 270);
  world.spawnFloatingText(world.player.x, world.player.y - 26, `-${effectiveAmount}`, '#f43f5e', 1.2);

  if (world.player.hp <= 0) {
    world.player.downed = true;
    world.player.reviveProgress = 0;
    world.defeatReason = `Derrotado por ${sourceLabel} en Etapa ${world.room.floorNumber} · Sala ${world.room.roomInStage}`;
    if (world.allPlayersDown()) {
      world.defeatBeatTimer = 0.5;
    } else {
      world.spawnFloatingText(world.player.x, world.player.y - 44, `${world.player.name} CAÍDO · ¡REANÍMALO!`, '#fbbf24', 1.05);
      world.bus.emit('playerDowned', { slot: world.player.slot, x: world.player.x, y: world.player.y });
    }
  }

  world.bus.emit('playerDamaged', { amount: effectiveAmount, remainingHp: world.player.hp, slot: world.player.slot });
  return true;
}

export function addScore(world: World, points: number): void {
  world.score += Math.round(points);
  if (world.players.length <= 1 && world.netRole === 'solo' && world.score > world.bestScore) {
    world.bestScore = world.score;
    writeBestScore(world.bestScore);
  }
}

export function livingEnemyCount(world: World): number {
  let count = 0;
  for (let i = 0; i < world.enemies.length; i++) {
    if (!world.enemies[i].dying) count += 1;
  }
  return count;
}

export function getLivingBoss(world: World): EnemyEntity | null {
  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    if (e.isBoss && !e.dying) return e;
  }
  return null;
}
