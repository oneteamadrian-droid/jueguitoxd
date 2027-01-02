import type { EnemyEntity, ProjectileEntity } from '../core/types';
import type { World } from '../core/World';
import { getVfxRng } from '../core/world/worldVfx';
import { updateEnvironmentCollisions } from './collisionEnvironment';
import {
  resolvePlayerProjectileEnemyHits,
  resolveProjectileEnvironmentImpact,
  segmentIntersectsCircle,
} from './collisionImpactHelper';
import { detonateReflectedCinderShell } from './enemyAI/verbCounterplayHooks';
import { tryInterceptProjectileWithParry } from './weapons/combatCommitmentAndParry';
import { hitAlly, hittableAllies } from './squadAllyWounds';
import {
  onExoticProjectileExpireOrWall,
  stepExoticProjectileMotion,
} from './weapons/exoticProjectileCollision';
import {
  applyZoneNetworkPierceToPassingProjectile,
  isHeavyTelegraphedEnemyProjectile,
  tryAbsorbEnemyProjectileWithGuardDome,
} from './synergyDeployableNetwork';
import { getChronoDomeProjectileSpeedMult } from './enemyAI/voltaicCombatAI';
import { isEnemyAutoTargetable } from './enemyTargetability';

export { segmentIntersectsCircle };

const queryBuffer: EnemyEntity[] = [];

/**
 * Advances pooled projectiles with real mechanical synergies:
 * - Ricochet off arena walls & obstacles (+25% dmg per bounce)
 * - Split-on-hit angled shrapnel
 * - Stinger bone needles with gentle homing & 5-stack Supercombine explosions
 * - Cryo / Venom / Chain Lightning & Elemental Reactions (Choque Térmico, Explosión Ácida)
 * - Destructible crates, secret walls & biome-specific environmental traps
 */
export function updateCollisionSystem(world: World, dt: number): void {
  const room = world.room;
  const allSolids = [...room.wallBlocks, ...room.obstacles];

  world.enemyGrid.clear();
  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    if (!e.dying) world.enemyGrid.insert(e);
  }

  // The pieces of a boss stick out of its round body.
  const candidatePadPx = world.getLivingBoss() ? 150 : 46;
  const stepProjectile = (proj: ProjectileEntity): void => {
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
      let nearest: EnemyEntity | null = null;
      let bestDist = 250;
      for (let i = 0; i < world.enemies.length; i++) {
        const cand = world.enemies[i];
        if (!isEnemyAutoTargetable(cand) || proj.hitIds.includes(cand.id)) continue;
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

    if (stepExoticProjectileMotion(world, player, proj, dt)) return;

    const domeSlow = getChronoDomeProjectileSpeedMult(world, proj);
    proj.x += proj.vx * domeSlow * dt;
    proj.y += proj.vy * domeSlow * dt;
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

    if (resolveProjectileEnvironmentImpact(world, player, proj, room, allSolids)) return;

    if (proj.owner === 'player') {
      applyZoneNetworkPierceToPassingProjectile(world, player, proj);
      const candidates = world.enemyGrid.querySegment(
        proj.prevX,
        proj.prevY,
        proj.x,
        proj.y,
        proj.radius + candidatePadPx,
        queryBuffer,
      );
      resolvePlayerProjectileEnemyHits(world, player, proj, candidates);
    } else {
      for (let pi = 0; pi < world.players.length; pi++) {
        const target = world.players[pi];
        if (target.hp <= 0) continue;
        if (tryAbsorbEnemyProjectileWithGuardDome(world, target, proj)) return;
        if (
          segmentIntersectsCircle(
            proj.prevX,
            proj.prevY,
            proj.x,
            proj.y,
            target.x,
            target.y,
            target.radius + proj.radius - 2,
          )
        ) {
          if (tryInterceptProjectileWithParry(world, target, proj)) return;
          world.withPlayer(target, () =>
            world.damagePlayer(
              Math.max(proj.damage, proj.damageAmount ?? 1),
              proj.kind === 'boss_orb'
                ? 'Ráfaga del Jefe'
                : proj.isHeavyTelegraph
                  ? 'Disparo Pesado'
                  : 'proyectil enemigo',
            ),
          );
          world.projectiles.release(proj);
          break;
        }
      }
      // The squad ally stops a shot with its body, like a player. What a boss throws goes past it.
      if (!proj.active || proj.fromBoss) return;
      const ally = hittableAllies(world).find(({ body }) => segmentIntersectsCircle(proj.prevX, proj.prevY, proj.x, proj.y, body.x, body.y, body.radius + proj.radius - 2));
      if (ally) {
        hitAlly(world, ally, { source: 'enemy', heavy: isHeavyTelegraphedEnemyProjectile(proj) });
        world.projectiles.release(proj);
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
