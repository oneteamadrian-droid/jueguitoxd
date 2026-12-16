import { computeCappedHitManaRefund } from '../core/combat/combatCaps';
import { ARENA_CONFIG } from '../core/config';
import type { EnemyEntity, ObstacleRect, ProjectileEntity } from '../core/types';
import type { World } from '../core/World';
import { applyStingerNeedleHit } from '../core/world/balanceScaling';
import { damageTacticalProp, getWorldTacticalProps, isSolidTacticalProp } from '../core/world/tacticalRoomProps';
import { getVfxRng } from '../core/world/worldVfx';
import { FEEL } from '../data/feel';
import { updateEnvironmentCollisions } from './collisionEnvironment';
import { resolveWorldRegionProjectileCollision } from './worldRegionCollision';
import { checkFrontalShieldReflection } from './enemyAI/eliteActiveAffixes';
import { checkNewArchetypeOrAffixShieldBlock, detonateReflectedCinderShell, isEnemyPhasedIntangible } from './enemyAI/verbCounterplayHooks';
import { getRelicCount } from './RelicSystem';
import { onProjectileBounceRelics, onProjectileHitEnemyRelics } from './relicCombatHooks';
import { tryInterceptProjectileWithParry } from './weapons/combatCommitmentAndParry';
import {
  onExoticProjectileBounce,
  onExoticProjectileExpireOrWall,
  onExoticProjectileHitEnemy,
  stepExoticProjectileMotion,
} from './weapons/exoticProjectileCollision';
import { onSynergyProjectileBounce } from './synergyCombatHooks';
import {
  applyZoneNetworkPierceToPassingProjectile,
  tryAbsorbEnemyProjectileWithGuardDome,
} from './synergyDeployableNetwork';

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

function findHitSolid(x: number, y: number, radius: number, solids: readonly ObstacleRect[]): ObstacleRect | null {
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

function applyChainLightning(world: World, originEnemy: EnemyEntity, proj: ProjectileEntity): void {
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
      if (e.dying || visited.has(e.id)) continue;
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

    // Trigger elemental reactions on chained targets too!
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

const queryBuffer: EnemyEntity[] = [];

/**
 * Advances pooled projectiles with real mechanical synergies:
 * - Ricochet off arena walls & obstacles (+25% dmg per bounce)
 * - Split-on-hit angled shrapnel
 * - Stinger bone needles with gentle homing & 5-stack Supercombine explosions
 * - Cryo / Venom / Chain Lightning & Elemental Reactions (Choque Térmico, Explosión Ácida)
 * - Destructible crates & biome-specific environmental traps
 */
export function updateCollisionSystem(world: World, dt: number): void {
  const room = world.room;
  const allSolids = [...room.wallBlocks, ...room.obstacles];

  world.enemyGrid.clear();
  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    if (!e.dying) {
      world.enemyGrid.insert(e);
    }
  }

  const stepProjectile = (proj: ProjectileEntity): void => {
    // `world.player` is the shot's OWNER while this runs (synergies, kill credit, mana refunds, blood siphon...).
    const player = world.player;
    proj.prevX = proj.x;
    proj.prevY = proj.y;

    if (proj.kind === 'rocket') {
      const accel = 1 + 0.55 * dt;
      proj.vx *= accel;
      proj.vy *= accel;
      if (getVfxRng(world).chance(0.65)) {
        world.spawnParticles(proj.x, proj.y, '#94a3b8', 1, 45, [2.4, 4.2]);
      }
    } else if (proj.kind === 'stinger' && proj.owner === 'player') {
      // Gentle magnetic curve toward nearest enemy within cone
      let nearest: EnemyEntity | null = null;
      let bestDist = 250;
      for (let i = 0; i < world.enemies.length; i++) {
        const cand = world.enemies[i];
        if (cand.dying || proj.hitIds.includes(cand.id)) continue;
        const d = Math.hypot(cand.x - proj.x, cand.y - proj.y);
        if (d < bestDist) {
          bestDist = d;
          nearest = cand;
        }
      }
      if (nearest) {
        const curSpeed = Math.hypot(proj.vx, proj.vy) || 880;
        const curAng = Math.atan2(proj.vy, proj.vx);
        const wantAng = Math.atan2(nearest.y - proj.y, nearest.x - proj.x);
        const diff = Math.atan2(Math.sin(wantAng - curAng), Math.cos(wantAng - curAng));
        if (Math.abs(diff) < 1.05) {
          const nextAng = curAng + Math.max(-4.5 * dt, Math.min(4.5 * dt, diff));
          proj.vx = Math.cos(nextAng) * curSpeed;
          proj.vy = Math.sin(nextAng) * curSpeed;
        }
      }
    }

    if (stepExoticProjectileMotion(world, player, proj, dt)) {
      return;
    }

    proj.x += proj.vx * dt;
    proj.y += proj.vy * dt;
    proj.life -= dt;

    if (proj.life <= 0) {
      if (proj.kind === 'rocket') {
        world.detonateExplosion(proj.x, proj.y, proj.splashRadius, proj.damage, proj.selfDamage, 'rocket', true);
      } else if (proj.cinderShell && proj.owner === 'player') {
        detonateReflectedCinderShell(world, proj);
      } else {
        onExoticProjectileExpireOrWall(world, player, proj);
      }
      world.projectiles.release(proj);
      return;
    }

    if (resolveWorldRegionProjectileCollision(world, proj)) return;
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
        return;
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
        if (proj.owner === 'player') {
          world.shotsHit += 1;
        }
        if (proj.kind === 'rocket') {
          world.detonateExplosion(proj.x, proj.y, proj.splashRadius, proj.damage, proj.selfDamage, 'rocket', true);
        } else {
          world.damageHazard(hazard, Math.max(12, proj.damage));
        }
        if (proj.kind !== 'slash_wave' && proj.kind !== 'chakram' && proj.kind !== 'sawblade') {
          if (proj.pierceLeft > 0) {
            proj.pierceLeft -= 1;
          } else {
            world.projectiles.release(proj);
            return;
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
          if (proj.pierceLeft > 0) {
            proj.pierceLeft -= 1;
          } else {
            world.projectiles.release(proj);
            return;
          }
        }
      }
    }

    if (proj.owner === 'player') {
      applyZoneNetworkPierceToPassingProjectile(world, player, proj);
      const candidates = world.enemyGrid.querySegment(
        proj.prevX,
        proj.prevY,
        proj.x,
        proj.y,
        proj.radius + 46,
        queryBuffer,
      );

      for (let c = 0; c < candidates.length; c++) {
        const enemy = candidates[c];
        if (enemy.dying || proj.hitIds.includes(enemy.id) || isEnemyPhasedIntangible(enemy)) continue;
        if (
          segmentIntersectsCircle(
            proj.prevX,
            proj.prevY,
            proj.x,
            proj.y,
            enemy.x,
            enemy.y,
            enemy.radius + proj.radius,
          )
        ) {
          proj.hitIds.push(enemy.id);
          if (proj.hitIds.length === 1 && proj.kind !== 'pet_bolt' && proj.kind !== 'pet_frost' && !proj.isSplitChild) {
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

          // Elemental statuses & reactions!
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

          // Stinger weapon: embed needle & detonate Supercombine at 5 stacks (4 upgraded)
          if (proj.kind === 'stinger' && !enemy.dying) {
            applyStingerNeedleHit(world, player, enemy);
          }

          // Chain lightning arcs to nearby targets
          if (proj.chainLeft > 0) {
            applyChainLightning(world, enemy, proj);
          }

          // Legacy Synergy: Split-on-hit spawns 2 angled shrapnel bolts (skip if fractured_prism already handles it)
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

          // Data-driven relic projectile impact hooks (Prisma Fracturado, Batería, Núcleo Perforante)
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
    } else {
      for (let pi = 0; pi < world.players.length; pi++) {
        const target = world.players[pi];
        if (target.hp <= 0) continue;
        if (tryAbsorbEnemyProjectileWithGuardDome(world, target, proj)) return;
        if (segmentIntersectsCircle(proj.prevX, proj.prevY, proj.x, proj.y, target.x, target.y, target.radius + proj.radius - 2)) {
          if (tryInterceptProjectileWithParry(world, target, proj)) return;
          world.withPlayer(target, () => world.damagePlayer(Math.max(proj.damage, proj.damageAmount ?? 1), proj.kind === 'boss_orb' ? 'Ráfaga del Jefe' : proj.isHeavyTelegraph ? 'Disparo Pesado' : 'proyectil enemigo'));
          world.projectiles.release(proj);
          break;
        }
      }
    }
  };

  world.projectiles.forEachActive((proj) => {
    const owner = proj.owner === 'player' ? (world.getPlayerBySlot(proj.ownerSlot) ?? world.player) : world.player;
    const acting = world.player;
    world.player = owner;
    try {
      stepProjectile(proj);
    } finally {
      world.player = acting;
    }
  });

  updateEnvironmentCollisions(world, dt, queryBuffer);
}
