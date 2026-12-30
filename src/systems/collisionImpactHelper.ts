import { computeCappedHitManaRefund } from '../core/combat/combatCaps';
import { ARENA_CONFIG } from '../core/config';
import type { EnemyEntity, ObstacleRect, PlayerEntity, ProjectileEntity, RoomLayout } from '../core/types';
import type { World } from '../core/World';
import { applyStingerNeedleHit } from '../core/world/balanceScaling';
import { damageTacticalProp, getWorldTacticalProps, isSolidTacticalProp } from '../core/world/tacticalRoomProps';
import { FEEL } from '../data/feel';
import { shotTouchesBossPart } from './bossBreaking';
import { checkFrontalShieldReflection } from './enemyAI/eliteActiveAffixes';
import {
  checkNewArchetypeOrAffixShieldBlock,
  detonateReflectedCinderShell,
  isEnemyPhasedIntangible,
} from './enemyAI/verbCounterplayHooks';
import { getRelicCount } from './RelicSystem';
import { onProjectileBounceRelics, onProjectileHitEnemyRelics } from './relicCombatHooks';
import { onSynergyProjectileBounce } from './synergyCombatHooks';
import {
  onExoticProjectileBounce,
  onExoticProjectileExpireOrWall,
  onExoticProjectileHitEnemy,
} from './weapons/exoticProjectileCollision';
import { resolveWorldRegionProjectileCollision } from './worldRegionCollision';
import { tryHitRiftCrystalWithProjectile } from './corruptedSectors';
import { onCruciblePrismaAstilladoBounce } from './crucibleRuntime';
import { tryBreakArcWeaverAnchor } from './enemyAI/voltaicCombatAI';
import { isTruceComrade } from './truceState';
import { isEnemyAutoTargetable, isEnemyPassiveDamageTarget } from './enemyTargetability';
import { tryHitStoryRoomTargetWithSegment } from './storyRoomSystem';

export function segmentIntersectsCircle(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  cx: number,
  cy: number,
  radius: number,
): boolean {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) {
    const px = cx - x1;
    const py = cy - y1;
    return px * px + py * py <= radius * radius;
  }
  const t = Math.max(0, Math.min(1, ((cx - x1) * dx + (cy - y1) * dy) / lenSq));
  const nearX = x1 + t * dx;
  const nearY = y1 + t * dy;
  const ox = cx - nearX;
  const oy = cy - nearY;
  return ox * ox + oy * oy <= radius * radius;
}

export function findHitSolid(x: number, y: number, radius: number, solids: readonly ObstacleRect[]): ObstacleRect | null {
  for (let i = 0; i < solids.length; i++) {
    const r = solids[i];
    const cx = Math.max(r.x, Math.min(x, r.x + r.w));
    const cy = Math.max(r.y, Math.min(y, r.y + r.h));
    const dx = x - cx;
    const dy = y - cy;
    if (dx * dx + dy * dy <= radius * radius) return r;
  }
  return null;
}

export function applyChainLightning(world: World, originEnemy: EnemyEntity, proj: ProjectileEntity): void {
  const chainCount = proj.chainLeft;
  if (chainCount <= 0) return;

  let currentX = originEnemy.x;
  let currentY = originEnemy.y;
  const visited = new Set<number>([originEnemy.id]);
  let chainsRemaining = chainCount;
  const arcDamage = Math.max(12, Math.round(proj.damage * 0.65));

  while (chainsRemaining > 0) {
    let best: EnemyEntity | null = null;
    let bestDist = 220;
    for (let i = 0; i < world.enemies.length; i++) {
      const e = world.enemies[i];
      if (!isEnemyAutoTargetable(e) || visited.has(e.id)) continue;
      const d = Math.hypot(e.x - currentX, e.y - currentY);
      if (d < bestDist) {
        bestDist = d;
        best = e;
      }
    }
    if (!best) break;
    visited.add(best.id);
    chainsRemaining -= 1;

    world.spawnBeamFlash(currentX, currentY, best.x, best.y, '#c084fc', 3.4, 0.14);
    world.damageEnemy(best, arcDamage, 0, 0, false);

    if (best.freezeTimer > 0) {
      best.freezeTimer = 0;
      world.triggerElementalReaction(best, 'thermal_shock');
    } else if (best.poisonTimer > 0) {
      best.poisonTimer = 0;
      world.triggerElementalReaction(best, 'acid_burst');
    }

    currentX = best.x;
    currentY = best.y;
  }
}

/**
 * Resolves WorldRegion tile walls, arena boundary/obstacle bounces, hazards, and tactical props.
 * Returns `true` if the projectile was released and processing should stop.
 */
export function resolveProjectileEnvironmentImpact(
  world: World,
  player: PlayerEntity,
  proj: ProjectileEntity,
  room: RoomLayout,
  allSolids: readonly ObstacleRect[],
): boolean {
  if (resolveWorldRegionProjectileCollision(world, proj)) return true;

  if (proj.owner === 'player') {
    const isDirectPlayerShot = proj.kind !== 'pet_bolt' && proj.kind !== 'pet_frost' && !proj.derived;
    if (isDirectPlayerShot && tryHitStoryRoomTargetWithSegment(world, proj.prevX, proj.prevY, proj.x, proj.y, proj.radius)) {
      if (proj.pierceLeft > 0) proj.pierceLeft -= 1;
      else { world.projectiles.release(proj); return true; }
    }
    if (tryBreakArcWeaverAnchor(world, proj.x, proj.y, proj.radius, proj.ownerSlot)) {
      if (proj.pierceLeft > 0) proj.pierceLeft -= 1;
      else { world.projectiles.release(proj); return true; }
    }
    const isT2 = proj.kind === 'rocket' || proj.kind === 'singularity_orb';
    if (tryHitRiftCrystalWithProjectile(world, proj.x, proj.y, proj.radius, isT2)) {
      if (proj.kind === 'rocket') {
        world.detonateExplosion(proj.x, proj.y, proj.splashRadius, proj.damage, proj.selfDamage, 'rocket', true);
      }
      world.projectiles.release(proj);
      return true;
    }
  }

  const wall = ARENA_CONFIG.wallThickness;
  const hitLeft = proj.x < wall;
  const hitRight = proj.x > room.width - wall;
  const hitTop = proj.y < wall;
  const hitBottom = proj.y > room.height - wall;
  const solidList = proj.kind === 'acid_flask' && proj.life > 0.08 ? room.wallBlocks : allSolids;
  const hitObs = findHitSolid(proj.x, proj.y, proj.radius, solidList);

  if (hitLeft || hitRight || hitTop || hitBottom || hitObs) {
    if (proj.kind !== 'rocket' && proj.bouncesLeft > 0) {
      proj.bouncesLeft -= 1;
      if (proj.owner === 'player') {
        onProjectileBounceRelics(player, proj);
        onExoticProjectileBounce(proj);
        onSynergyProjectileBounce(world, player, proj);
        onCruciblePrismaAstilladoBounce(world, player, proj);
      }

      if (hitLeft || hitRight) {
        proj.vx = -proj.vx;
        proj.x = hitLeft ? wall + 2 : room.width - wall - 2;
      } else if (hitTop || hitBottom) {
        proj.vy = -proj.vy;
        proj.y = hitTop ? wall + 2 : room.height - wall - 2;
      } else if (hitObs) {
        const prevInsideX = proj.prevX >= hitObs.x && proj.prevX <= hitObs.x + hitObs.w;
        if (prevInsideX) {
          proj.vy = -proj.vy;
          proj.y = proj.prevY;
        } else {
          proj.vx = -proj.vx;
          proj.x = proj.prevX;
        }
      }
      world.spawnParticles(proj.x, proj.y, '#fbbf24', 5, 165, [1.8, 3.4]);
    } else {
      if (proj.kind === 'rocket') {
        world.detonateExplosion(proj.x, proj.y, proj.splashRadius, proj.damage, proj.selfDamage, 'rocket', true);
      } else if (proj.kind === 'singularity_orb' || proj.kind === 'acid_flask' || proj.kind === 'flame') {
        onExoticProjectileExpireOrWall(world, player, proj);
      } else {
        world.spawnParticles(proj.x, proj.y, proj.color, 4, 120, [1.5, 3]);
      }
      world.projectiles.release(proj);
      return true;
    }
  }

  for (let hIdx = 0; hIdx < world.hazards.length; hIdx++) {
    const hazard = world.hazards[hIdx];
    if (hazard.detonated) continue;
    if (
      segmentIntersectsCircle(
        proj.prevX,
        proj.prevY,
        proj.x,
        proj.y,
        hazard.x,
        hazard.y,
        hazard.radius + proj.radius,
      )
    ) {
      if (proj.owner === 'player') world.shotsHit += 1;
      if (proj.kind === 'rocket') {
        world.detonateExplosion(proj.x, proj.y, proj.splashRadius, proj.damage, proj.selfDamage, 'rocket', true);
      } else {
        world.damageHazard(hazard, Math.max(12, proj.damage));
      }
      if (proj.kind !== 'slash_wave' && proj.kind !== 'chakram' && proj.kind !== 'sawblade') {
        if (proj.pierceLeft > 0) proj.pierceLeft -= 1;
        else {
          world.projectiles.release(proj);
          return true;
        }
      }
    }
  }

  const tacticalProps = getWorldTacticalProps(world);
  for (let tIdx = 0; tIdx < tacticalProps.length; tIdx++) {
    const tp = tacticalProps[tIdx];
    if (tp.state !== 'intact') continue;
    const canHit = proj.owner === 'player' ? tp.kind !== 'risk_altar' : isSolidTacticalProp(tp);
    if (!canHit) continue;
    if (segmentIntersectsCircle(proj.prevX, proj.prevY, proj.x, proj.y, tp.x, tp.y, tp.radius + proj.radius)) {
      const hitAng = Math.atan2(proj.vy, proj.vx);
      if (proj.kind === 'rocket') {
        world.detonateExplosion(proj.x, proj.y, proj.splashRadius, proj.damage, proj.selfDamage, 'rocket', true);
        damageTacticalProp(world, tp, Math.max(45, proj.damage), hitAng, false, proj.ownerSlot);
      } else {
        damageTacticalProp(world, tp, proj.owner === 'player' ? Math.max(12, proj.damage) : 14, hitAng, false, proj.ownerSlot);
      }
      if (proj.kind !== 'slash_wave' && proj.kind !== 'chakram' && proj.kind !== 'sawblade') {
        if (proj.pierceLeft > 0) proj.pierceLeft -= 1;
        else {
          world.projectiles.release(proj);
          return true;
        }
      }
    }
  }

  return false;
}

/** Resolves a player projectile against queried enemy candidates. */
export function resolvePlayerProjectileEnemyHits(
  world: World,
  player: PlayerEntity,
  proj: ProjectileEntity,
  candidates: readonly EnemyEntity[],
): void {
  const isPetShot = proj.kind === 'pet_bolt' || proj.kind === 'pet_frost';
  for (let c = 0; c < candidates.length; c++) {
    const enemy = candidates[c];
    if (enemy.dying || proj.hitIds.includes(enemy.id) || isEnemyPhasedIntangible(enemy)) continue;
    if (isPetShot && !isEnemyPassiveDamageTarget(enemy)) continue;
    if (
      !segmentIntersectsCircle(
        proj.prevX,
        proj.prevY,
        proj.x,
        proj.y,
        enemy.x,
        enemy.y,
        enemy.radius + proj.radius,
      ) &&
      !shotTouchesBossPart(enemy, proj.prevX, proj.prevY, proj.x, proj.y, proj.radius)
    ) {
      continue;
    }

    // It goes through whoever fights beside the player: the hit is only written down.
    if (isTruceComrade(world, enemy)) {
      proj.hitIds.push(enemy.id);
      world.damageEnemy(enemy, proj.damage, 0, 0, false);
      continue;
    }

    const isFirstHit = proj.hitIds.every((id) => world.enemies.some((e) => e.id === id && isTruceComrade(world, e)));
    proj.hitIds.push(enemy.id);
    if (isFirstHit && proj.kind !== 'pet_bolt' && proj.kind !== 'pet_frost' && !proj.isSplitChild) {
      world.shotsHit += 1;
    }

    if (proj.kind === 'rocket' || proj.kind === 'acid_flask' || (proj.cinderShell && proj.owner === 'player')) {
      if (proj.kind === 'rocket') world.detonateExplosion(proj.x, proj.y, proj.splashRadius, proj.damage, proj.selfDamage, 'rocket', true);
      else if (proj.cinderShell) detonateReflectedCinderShell(world, proj);
      else onExoticProjectileExpireOrWall(world, player, proj);
      world.projectiles.release(proj);
      return;
    }

    if (checkFrontalShieldReflection(world, enemy, proj) || checkNewArchetypeOrAffixShieldBlock(world, enemy, proj)) {
      world.projectiles.release(proj);
      return;
    }

    const isPlayerShot = proj.kind !== 'pet_bolt' && proj.kind !== 'pet_frost';
    if (proj.kind === 'pet_frost' || (isPlayerShot && (player.synergies.cryoRounds || getRelicCount(player, 'brittle_frost') > 0))) {
      enemy.freezeTimer = Math.max(enemy.freezeTimer, 2.6);
    }
    if (isPlayerShot && player.synergies.venomRounds) {
      enemy.poisonTimer = Math.max(enemy.poisonTimer, 3.6);
    }

    const isElectric = proj.kind === 'plasma' || (isPlayerShot && player.synergies.chainLightning);
    if (isElectric) {
      if (enemy.freezeTimer > 0) {
        enemy.freezeTimer = 0;
        world.triggerElementalReaction(enemy, 'thermal_shock');
      } else if (enemy.poisonTimer > 0) {
        enemy.poisonTimer = 0;
        world.triggerElementalReaction(enemy, 'acid_burst');
      }
    }

    const speed = Math.hypot(proj.vx, proj.vy) || 1;
    const allowCrit = isPlayerShot && proj.kind !== 'slash_wave' && proj.kind !== 'singularity_orb';
    if (proj.parryReflected) enemy.reflexWindowTimer = Math.max(enemy.reflexWindowTimer, 0.05);
    const hitRes = world.damageEnemy(
      enemy,
      proj.kind === 'singularity_orb' ? Math.max(8, Math.round(proj.damage * 0.35)) : proj.damage,
      (proj.vx / speed) * FEEL.knockback.projectile,
      (proj.vy / speed) * FEEL.knockback.projectile,
      allowCrit,
      { x: proj.prevX, y: proj.prevY, dirX: proj.vx / speed, dirY: proj.vy / speed, kind: proj.kind === 'slash_wave' ? 'blade' : 'shot' },
    );
    if (proj.manaRefund > 0 && proj.kind === 'slash_wave') {
      const refunded = computeCappedHitManaRefund(
        player,
        proj.manaRefund,
        proj.shotManaCost ?? 0,
        hitRes.isReflexCrit,
      );
      if (refunded > 0) world.restoreMana(refunded, false);
    }

    if (proj.kind === 'stinger' && !enemy.dying) applyStingerNeedleHit(world, player, enemy);
    if (proj.chainLeft > 0) applyChainLightning(world, enemy, proj);

    if (
      isPlayerShot &&
      !proj.isSplitChild &&
      proj.relicGen < 1 &&
      player.synergies.splitOnHit &&
      getRelicCount(player, 'fractured_prism') <= 0 &&
      proj.kind !== 'slash_wave'
    ) {
      const baseAng = Math.atan2(proj.vy, proj.vx);
      const childSpeed = Math.max(640, speed * 0.85);
      const childDmg = Math.max(10, Math.round(proj.damage * 0.55));
      for (const delta of [-0.48, 0.48]) {
        const ca = baseAng + delta;
        const child = world.spawnProjectile({
          owner: 'player',
          kind: 'bolt',
          x: enemy.x + Math.cos(ca) * (enemy.radius + 6),
          y: enemy.y + Math.sin(ca) * (enemy.radius + 6),
          vx: Math.cos(ca) * childSpeed,
          vy: Math.sin(ca) * childSpeed,
          radius: 4,
          damage: childDmg,
          manaRefund: 0,
          maxLife: 0.42,
          pierceLeft: 0,
          bouncesLeft: Math.min(1, proj.bouncesLeft),
          isSplitChild: true,
          relicGen: 1,
          chainLeft: 0,
          color: '#fde047',
        });
        child.hitIds.push(enemy.id);
      }
    }

    onProjectileHitEnemyRelics(world, player, proj, enemy);
    if (onExoticProjectileHitEnemy(world, player, proj, enemy)) {
      world.projectiles.release(proj);
      return;
    }

    if (proj.pierceLeft > 0) {
      proj.pierceLeft -= 1;
    } else {
      world.projectiles.release(proj);
      return;
    }
  }
}
