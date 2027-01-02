import { FRIENDLY_WARM_HEX, PLAYER_ROCKET_HEX, PLAYER_THREAT_HEX } from '../../data/visualPalette';
import { resolveCombatDamage } from '../combat/combatDamagePipeline';
import { SUSTAIN_CAPS } from '../combat/combatCaps';
import { ECONOMY_BALANCE } from '../../data/balance';
import { FEEL } from '../../data/feel';
import { getWeaponImpact } from '../../data/weaponImpactTable';
import type { EnemyEntity, HazardEntity, HazardKind } from '../types';
import type { StrikeInfo } from '../woundTypes';
import type { World } from '../World';
import { createPickup } from '../../entities/Pickup';
import { dropCrateAmmo } from '../../systems/ammoDrops';
import { getRelicDamageTakenBonus } from '../../systems/RelicSystem';
import { onBlockedByBossTransition, onEnemyDamagedEncounter } from '../../systems/encounterHooks';
import { onThermalSealDamagedByPlayer } from '../../systems/enemyAI/ruleEliteAffixes';
import { HEAVY_TELEGRAPH_FLOORS } from '../../systems/enemyAI/stageEscalation';
import { primeVolatileHuskBlast } from '../../systems/enemyAI/verbArchetypesAI';
import { checkChannelInterruptOnHit } from '../../systems/enemyAI/verbCounterplayHooks';
import { onEnemyHitRelics, onPlayerDamageAbsorbRelics } from '../../systems/relicCombatHooks';
import { onClassSkillEnemyHit, onClassSkillPlayerDamageAbsorb } from '../../systems/skills/skillCombatHooks';
import { onEquipmentDamageTaken, onEquipmentEnemyHit, onEquipmentPlayerDamageAbsorb } from '../../systems/rpg/equipmentCombatHooks';
import { onSynergyEnemyHit, onSynergyGuardOrDamage } from '../../systems/synergyCombatHooks';
import { damageRegionCoverInBlast } from '../../systems/worldRegionCollision';
import { recordWagerT2Hit } from '../../systems/decisionNodeRuntime';
import { onCoopEnemyHitSynergy, onCoopPlayerDowned } from '../../systems/coopSynergyAndRescue';
import { resetPlayerCombatCommitment } from '../../systems/weapons/combatCommitmentAndParry';
import { markLitTarget } from '../../systems/weapons/weaponMounts';
import { damageArenaBossConstruct } from '../../systems/enemyAI/arenaBossAI';
import { shatterChronoDomesInBlast, tryBreakArcWeaverAnchor } from '../../systems/enemyAI/voltaicCombatAI';
import { damageRiftCrystalsInBlast } from '../../systems/corruptedSectors';
import { onCrucibleEnemyDamaged } from '../../systems/crucibleRuntime';
import { cutCorpsesInBlast } from '../../systems/corpseRising';
import { isCalmComensal, onOddStruck } from '../../systems/enemyAI/oddArchetypesAI';
import { applyStrikeWound, finisherDamage, onFinisher } from '../../systems/wounds';
import { isEnemySurrendered } from '../../systems/mareaMorale';
import { isEchoWavering, isEchoWaverShielded } from '../../systems/echoWavering';
import { isCentinelaThresholdGraceActive } from '../../systems/act1MontesSystem';
import { isOlmedoThresholdGraceActive } from '../../systems/enemyAI/bosses/olmedoNarrativeAI';
import { trySovereignRoutineBlock } from '../../systems/enemyAI/bosses/sovereignNarrativeAI';
import { isAdaThresholdGraceActive } from '../../systems/enemyAI/bosses/adaNarrativeAI';
import { absorbTruceHit } from '../../systems/truceState';
import { cancelMedkitChannel } from '../../systems/medkitSystem';
import { interruptSquadCover } from '../../systems/squadAllyWounds';
import { tryOpenSecretWallAt } from './balanceScaling';
import { finalizeEnemyDeath } from './worldEnemyDeath';
import { writeBestScore } from './worldPersistence';
import { keepStanding } from '../../systems/endings/lastWatchEnding';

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
      Math.round(world.rngs.loot.int(ECONOMY_BALANCE.crateGoldMin, ECONOMY_BALANCE.crateGoldMax) * goldMult),
    );
    world.pickups.push(createPickup(world.allocId(), 'shard', hazard.x, hazard.y, world.rngs.loot.range(-70, 70), world.rngs.loot.range(-70, 70), goldVal));
    if (world.rngs.loot.chance(0.4)) {
      world.pickups.push(createPickup(world.allocId(), 'mana', hazard.x, hazard.y, world.rngs.loot.range(-85, 85), world.rngs.loot.range(-85, 85), 22));
    } else if (world.player.hp < world.player.maxHp && world.rngs.loot.chance(SUSTAIN_CAPS.crateVitalityDropChance)) {
      world.pickups.push(createPickup(world.allocId(), 'vitality', hazard.x, hazard.y, 0, 75, 1));
    }
    dropCrateAmmo(world, hazard);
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
    world.spawnFloatingText(hazard.x, hazard.y - 16, 'NOVA GÉLIDA', '#38bdf8', 'callout', 1.08);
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
  world.spawnFloatingText(hazard.x, hazard.y - 16, 'NUBE TÓXICA', '#a3e635', 'callout', 1.08);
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
  const color = kind === 'rocket' ? PLAYER_ROCKET_HEX : '#f97316';
  world.bus.emit('explosion', { x, y, radius, kind });
  world.spawnShockwave(x, y, radius, color, 0.34);
  world.spawnParticles(x, y, color, FEEL.particles.explosionMain, 340, [2.8, 6.2]);
  world.spawnParticles(x, y, '#fef08a', FEEL.particles.explosionCore, 220, [2, 4.2]);
  world.addFloorDecal(x, y, 'scorch', '#09090b', Math.min(54, radius * 0.42), 0.56);
  tryOpenSecretWallAt(world, x, y, radius);
  damageRegionCoverInBlast(world, x, y, radius, true);
  damageArenaBossConstruct(world, x, y, radius, enemyDamage);
  damageRiftCrystalsInBlast(world, x, y, radius, true);
  shatterChronoDomesInBlast(world, x, y, radius, world.player.slot);
  tryBreakArcWeaverAnchor(world, x, y, radius, world.player.slot);

  let enemiesHit = 0;
  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    if (e.dying || e.hp <= 0) continue;
    const dx = e.x - x;
    const dy = e.y - y;
    const dist = Math.hypot(dx, dy);
    if (dist <= radius + e.radius) {
      enemiesHit += 1;
      const falloff = Math.max(0.6, 1 - (dist / (radius + e.radius)) * 0.4);
      const dmg = Math.round(enemyDamage * falloff);
      const nx = dist > 0.1 ? dx / dist : 0;
      const ny = dist > 0.1 ? dy / dist : -1;
      world.damageEnemy(e, dmg, nx * FEEL.knockback.explosionEnemy, ny * FEEL.knockback.explosionEnemy, false, { x, y, dirX: nx, dirY: ny, kind: 'blast' });
    }
  }
  void enemiesHit;
  cutCorpsesInBlast(world, x, y, radius);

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
  strike?: StrikeInfo,
): { killed: boolean; isReflexCrit: boolean; finalDamage: number; reactionMs?: number } {
  if (enemy.dying || !Number.isFinite(rawDamage) || rawDamage <= 0) {
    return { killed: false, isReflexCrit: false, finalDamage: 0 };
  }
  if (isEchoWaverShielded(enemy)) return { killed: false, isReflexCrit: false, finalDamage: 0 };
  if (isCentinelaThresholdGraceActive(world, enemy)) return { killed: false, isReflexCrit: false, finalDamage: 0 };
  if (isOlmedoThresholdGraceActive(world, enemy)) return { killed: false, isReflexCrit: false, finalDamage: 0 };
  if (isAdaThresholdGraceActive(world, enemy)) return { killed: false, isReflexCrit: false, finalDamage: 0 };
  if (absorbTruceHit(world, enemy)) return { killed: false, isReflexCrit: false, finalDamage: 0 };
  if (enemy.isBoss && enemy.phaseTransitionTimer > 0) {
    onBlockedByBossTransition(world, enemy);
    return { killed: false, isReflexCrit: false, finalDamage: 0 };
  }
  if (trySovereignRoutineBlock(world, enemy, world.player)) {
    return { killed: false, isReflexCrit: false, finalDamage: 0 };
  }

  const resolved = resolveCombatDamage({
    world,
    player: world.player,
    enemy,
    rawDamage: onOddStruck(world, enemy, rawDamage, strike),
    allowReflexCrit,
  });
  const { finalDamage, isReflexCrit, reactionMs } = resolved;
  onCrucibleEnemyDamaged(world, world.player, enemy);

  // Any hit finishes a wavering echo, however weak.
  let remainingToHp = isEchoWavering(enemy) ? Math.max(enemy.hp + enemy.shield, finalDamage) : finalDamage;
  const finisher = finisherDamage(enemy, strike);
  if (finisher > 0) {
    remainingToHp += finisher;
    onFinisher(world, enemy);
  }
  if (enemy.shield > 0) {
    const absorbed = Math.min(enemy.shield, remainingToHp);
    enemy.shield -= absorbed;
    remainingToHp -= absorbed;
    enemy.shieldFlashTimer = FEEL.hitFlash.shieldSec;
    world.spawnDirectionalParticles(enemy.x, enemy.y, knockX || 1, knockY || 0, '#38bdf8', FEEL.particles.shieldSparks, 230);

    if (enemy.shield <= 0) {
      enemy.shield = 0;
      world.spawnFloatingText(enemy.x, enemy.y - enemy.radius - 16, '¡ESCUDO ROTO!', '#38bdf8', 'damage', 1.12);
      world.spawnShockwave(enemy.x, enemy.y, enemy.radius + 38, '#38bdf8', 0.25);
      world.spawnParticles(enemy.x, enemy.y, '#7dd3fc', FEEL.particles.shieldBreakBurst, 260, [2.2, 4.6]);
      world.bus.emit('shieldBroken', { enemyId: enemy.id, x: enemy.x, y: enemy.y });
    }
  }

  if (remainingToHp > 0) {
    markLitTarget(world, enemy);
    enemy.hp -= remainingToHp;
    enemy.hitFlashTimer = FEEL.hitFlash.enemySec;
  }
  if (!Number.isFinite(enemy.hp)) {
    enemy.hp = 0;
  }

  const hitSquash = isReflexCrit ? FEEL.squash.enemyCritHit : FEEL.squash.enemyHit;
  const impact = getWeaponImpact(world.player.activeWeapon);
  const hitDirMag = Math.hypot(knockX, knockY);
  const yieldDirX = hitDirMag > 0.1 ? knockX / hitDirMag : Math.cos(world.player.aimAngle);
  const yieldDirY = hitDirMag > 0.1 ? knockY / hitDirMag : Math.sin(world.player.aimAngle);
  enemy.lastHitDirX = yieldDirX;
  enemy.lastHitDirY = yieldDirY;
  enemy.squashX = hitSquash.x;
  enemy.squashY = hitSquash.y;
  enemy.recoilKick = (isReflexCrit ? impact.enemyYieldPx * 1.25 : impact.enemyYieldPx) * (yieldDirX < 0 ? -1 : 1);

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
    world.spawnLocalFloatingText(enemy.x, enemy.y - enemy.radius - 10, label, '#f59e0b', 'damage', FEEL.particles.damagePopScaleCrit);
    world.spawnDirectionalParticles(enemy.x, enemy.y, hitDirX, hitDirY, '#f59e0b', FEEL.particles.hitSparksCrit, 320);
  } else if (finalDamage >= 8) {
    const isHeavyHit = finalDamage >= FEEL.particles.damagePopHighThreshold;
    const dmgColor = enemy.shield > 0 ? '#7dd3fc' : isHeavyHit ? '#fef08a' : '#ffffff';
    const dmgScale = isHeavyHit ? FEEL.particles.damagePopScaleHigh : 0.96;
    world.spawnLocalFloatingText(enemy.x, enemy.y - enemy.radius - 8, `${Math.round(finalDamage)}`, dmgColor, 'damage', dmgScale, finalDamage);
    world.spawnDirectionalParticles(
      enemy.x,
      enemy.y,
      hitDirX,
      hitDirY,
      enemy.shield > 0 ? '#38bdf8' : FRIENDLY_WARM_HEX,
      FEEL.particles.hitSparksNormal,
      230,
    );
  }

  // A blow without an origin of its own, but with a push, is taken as a shot along the push.
  applyStrikeWound(world, enemy, finalDamage, strike ?? (hitDirMag > 0.1 ? { x: enemy.x - yieldDirX * 120, y: enemy.y - yieldDirY * 120, dirX: yieldDirX, dirY: yieldDirY, kind: 'shot' } : undefined));
  onEnemyHitRelics(world, world.player, enemy, finalDamage, isReflexCrit);
  onClassSkillEnemyHit(world, world.player, enemy, finalDamage, isReflexCrit);
  onEquipmentEnemyHit(world, world.player, enemy, finalDamage, isReflexCrit);
  onSynergyEnemyHit(world, world.player, enemy, finalDamage, isReflexCrit);
  onCoopEnemyHitSynergy(world, world.player, enemy, finalDamage, isReflexCrit);
  if (!enemy.dying && enemy.hp > 0) {
    onEnemyDamagedEncounter(world, enemy);
    checkChannelInterruptOnHit(world, world.player, enemy, finalDamage, false);
    onThermalSealDamagedByPlayer(world, enemy, world.player);
  }

  if (enemy.dying) {
    return { killed: true, isReflexCrit, finalDamage, reactionMs };
  }
  if (!Number.isFinite(enemy.hp) || enemy.hp <= 0) {
    // Volatile Husk primes a readable 0.75s T2 friendly-fire blast on lethal hit instead of vanishing
    if (enemy.archetype === 'volatile_husk' && primeVolatileHuskBlast(world, enemy)) {
      enemy.hp = 1;
      return { killed: false, isReflexCrit, finalDamage, reactionMs };
    }
    finalizeEnemyDeath(world, enemy, finalDamage, hitDirX, hitDirY);
    return { killed: enemy.dying, isReflexCrit, finalDamage, reactionMs };
  }

  return { killed: false, isReflexCrit, finalDamage, reactionMs };
}

export function damagePlayer(world: World, incoming: number, sourceLabel: string): boolean {
  if (world.player.invulnTimer > 0 || world.player.dashTimer > 0 || world.player.hp <= 0) {
    return false;
  }

  // In an ending nobody dies by accident.
  const amount = keepStanding(world, incoming);
  if (amount <= 0) return false;

  // Anti-cheap-death guard: at most 1 heavy (2-HP) hit may resolve on the same player per 0.40s window
  const isHeavyIncoming = amount >= 2;
  if (isHeavyIncoming) {
    const sinceLastHeavy = world.roomElapsedTime - (world.player.lastHeavyHitTime ?? -10);
    if (sinceLastHeavy >= 0 && sinceLastHeavy < HEAVY_TELEGRAPH_FLOORS.playerHeavyHitWindowSec) {
      return false;
    }
  }

  if (onClassSkillPlayerDamageAbsorb(world, world.player)) {
    if (isHeavyIncoming) world.player.lastHeavyHitTime = world.roomElapsedTime;
    onSynergyGuardOrDamage(world, world.player);
    return false;
  }
  if (onEquipmentPlayerDamageAbsorb(world, world.player)) {
    if (isHeavyIncoming) world.player.lastHeavyHitTime = world.roomElapsedTime;
    onSynergyGuardOrDamage(world, world.player);
    return false;
  }

  if (onPlayerDamageAbsorbRelics(world, world.player)) {
    if (isHeavyIncoming) world.player.lastHeavyHitTime = world.roomElapsedTime;
    onSynergyGuardOrDamage(world, world.player);
    return false;
  }

  if (isHeavyIncoming) {
    world.player.lastHeavyHitTime = world.roomElapsedTime;
    recordWagerT2Hit(world);
  }
  let effectiveAmount = amount + getRelicDamageTakenBonus(world.player);
  const gearMit = Math.max(0, world.player.equipmentMods?.mitigationPct ?? 0);
  if (effectiveAmount > 1 && gearMit > 0) effectiveAmount = Math.max(1, Math.round(effectiveAmount * (1 - gearMit)));
  world.player.hp = Math.max(0, world.player.hp - effectiveAmount);
  world.player.invulnTimer = SUSTAIN_CAPS.postHitInvulnSec;
  if (isHeavyIncoming || effectiveAmount >= 2) {
    cancelMedkitChannel(world, world.player, 'heavy_hit');
  }
  interruptSquadCover(world, world.player.slot);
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
  world.spawnFloatingText(world.player.x, world.player.y - 26, `-${effectiveAmount}`, PLAYER_THREAT_HEX, 'damage', 1.2);

  if (world.player.hp <= 0) {
    world.player.downed = true;
    world.player.reviveProgress = 0;
    resetPlayerCombatCommitment(world.player, world);
    onCoopPlayerDowned(world, world.player);
    world.defeatReason = `Caíste ante ${sourceLabel} en Etapa ${world.room.floorNumber} · Sala ${world.room.roomInStage}`;
    if (world.allPlayersDown()) {
      world.defeatBeatTimer = 0.5;
    } else {
      world.spawnFloatingText(world.player.x, world.player.y - 44, `${world.player.name} CAÍDO · ¡REANÍMALO!`, '#fbbf24', 'voice', 1.05);
      world.bus.emit('playerDowned', { slot: world.player.slot, x: world.player.x, y: world.player.y });
    }
  } else {
    onEquipmentDamageTaken(world, world.player, effectiveAmount);
    onSynergyGuardOrDamage(world, world.player);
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
    const e = world.enemies[i];
    if (!e.dying && !isEnemySurrendered(e) && !isCalmComensal(e)) count += 1;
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
