import type { EnemyEntity, PlayerEntity, ProjectileEntity } from '../../core/types';
import type { World } from '../../core/World';
import { tryOpenSecretWallAt } from '../../core/world/balanceScaling';
import { getVfxRng } from '../../core/world/worldVfx';
import {
  canSpawnRelicProjectile,
  spawnStatusZoneCapped,
  tryConsumeRelicProc,
} from '../RelicSystem';
import { markEnemyDisplaced } from '../systemicInterconnect';

/**
 * Updates exotic projectile movement (chakram boomerang return, singularity gravity pull, acid flask arc).
 * Returns true if the projectile was caught/released on this step.
 */
export function stepExoticProjectileMotion(
  world: World,
  player: PlayerEntity,
  proj: ProjectileEntity,
  dt: number,
): boolean {
  if (proj.kind === 'chakram' && proj.owner === 'player') {
    const isVoidHarvester = proj.color === '#c084fc';
    if (proj.life < proj.maxLife * 0.68 && proj.splashRadius === 0) {
      proj.splashRadius = 1; // Return phase active
      proj.hitIds.length = 0;
      proj.damage = Math.max(1, Math.round(proj.damage * 1.35));
    }
    if (proj.splashRadius === 1) {
      // Void Harvester genuinely pulls nearby enemies along its return vortex!
      if (isVoidHarvester) {
        const pullR = 128;
        for (let i = 0; i < world.enemies.length; i++) {
          const e = world.enemies[i];
          if (e.dying) continue;
          const ex = proj.x - e.x;
          const ey = proj.y - e.y;
          const ed = Math.hypot(ex, ey);
          if (ed > 8 && ed <= pullR) {
            const pull = (1 - ed / pullR) * (e.isBoss ? 70 : 210) * dt;
            e.x += (ex / ed) * pull;
            e.y += (ey / ed) * pull;
          }
        }
      }
      const dx = player.x - proj.x;
      const dy = player.y - proj.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= player.radius + proj.radius + 14) {
        world.restoreMana(isVoidHarvester ? 7 : 4, false);
        if (isVoidHarvester) {
          player.abilityCooldownTimer = Math.max(0, player.abilityCooldownTimer - 0.3);
        }
        world.spawnParticles(proj.x, proj.y, proj.color, 5, 130, [1.8, 3.2]);
        world.projectiles.release(proj);
        return true;
      }
      const speed = 780;
      const inv = 1 / Math.max(1, dist);
      proj.vx = dx * inv * speed;
      proj.vy = dy * inv * speed;
    } else {
      const decel = Math.max(0.25, 1 - 1.3 * dt);
      proj.vx *= decel;
      proj.vy *= decel;
    }
    return false;
  }

  if (proj.kind === 'singularity_orb' && proj.owner === 'player') {
    const pullRadius = 175;
    for (let i = 0; i < world.enemies.length; i++) {
      const e = world.enemies[i];
      if (e.dying) continue;
      const dx = proj.x - e.x;
      const dy = proj.y - e.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 6 && dist <= pullRadius) {
        const strength = (1 - dist / pullRadius) * (e.isBoss ? 95 : 290) * dt;
        e.x += (dx / dist) * strength;
        e.y += (dy / dist) * strength;
      }
    }
    if (getVfxRng(world).chance(0.35)) {
      world.spawnParticles(proj.x, proj.y, '#c084fc', 1, 80, [2.0, 3.8]);
    }
    return false;
  }

  if (proj.kind === 'acid_flask') {
    proj.vx *= Math.max(0.5, 1 - 0.16 * dt);
    proj.vy *= Math.max(0.5, 1 - 0.16 * dt);
  }
  return false;
}

/** Handles wall/expiry detonations for singularity_orb, acid_flask (acid_lobber / clockwork_bomb), and flame. */
export function onExoticProjectileExpireOrWall(
  world: World,
  player: PlayerEntity,
  proj: ProjectileEntity,
): void {
  if (proj.kind === 'singularity_orb') {
    const radius = proj.splashRadius > 0 ? proj.splashRadius : 150;
    world.detonateExplosion(proj.x, proj.y, radius, Math.round(proj.damage * 1.15), 0, 'explosive', true);
    world.spawnShockwave(proj.x, proj.y, radius, '#a855f7', 0.38);
    return;
  }

  if (proj.kind === 'acid_flask') {
    const radius = proj.splashRadius > 0 ? proj.splashRadius : 96;
    if (proj.color === '#c9973e') {
      // Clockwork Bomb shrapnel cluster
      world.detonateExplosion(proj.x, proj.y, radius, proj.damage, proj.selfDamage, 'explosive', true);
      for (let k = 0; k < 4; k++) {
        if (!canSpawnRelicProjectile(world)) break;
        const ang = (k * Math.PI) / 2 + Math.PI / 4;
        world.spawnProjectile({
          owner: 'player',
          kind: 'bolt',
          x: proj.x,
          y: proj.y,
          vx: Math.cos(ang) * 720,
          vy: Math.sin(ang) * 720,
          radius: 4.2,
          damage: Math.max(10, Math.round(proj.damage * 0.45)),
          manaRefund: 0,
          maxLife: 0.45,
          pierceLeft: 0,
          bouncesLeft: 1,
          isSplitChild: true,
          relicGen: 1,
          color: '#fbbf24',
        });
      }
      return;
    }

    // Acid Lobber: splash burst + organic poison pool (can breach cracked secret walls)
    tryOpenSecretWallAt(world, proj.x, proj.y, radius, 'acid_lobber');
    world.spawnShockwave(proj.x, proj.y, radius, '#84cc16', 0.3);
    world.spawnParticles(proj.x, proj.y, '#a3e635', 16, 210, [2.2, 4.8]);
    for (let i = 0; i < world.enemies.length; i++) {
      const e = world.enemies[i];
      if (e.dying) continue;
      if (Math.hypot(e.x - proj.x, e.y - proj.y) <= radius + e.radius) {
        e.poisonTimer = Math.max(e.poisonTimer, 4.2);
        world.damageEnemy(e, proj.damage, 0, 0, false);
      }
    }
    spawnStatusZoneCapped(world, {
      kind: 'poison',
      x: proj.x,
      y: proj.y,
      radius,
      life: 4.5,
      maxLife: 4.5,
      ownerSlot: player.slot,
    });
    return;
  }

  if (proj.kind === 'flame' && tryConsumeRelicProc(world, player, 'flame_zone', 0.2)) {
    spawnStatusZoneCapped(world, {
      kind: 'fire',
      x: proj.x,
      y: proj.y,
      radius: 46,
      life: 1.8,
      maxLife: 1.8,
      dps: 18,
      tickAccum: 0,
      ownerSlot: player.slot,
    });
  }
}

export function onExoticProjectileBounce(proj: ProjectileEntity): void {
  if (proj.kind === 'sawblade') {
    proj.hitIds.length = 0;
    // Accelerating Wall-Bounce Sawblade: +12% velocity on every ricochet (capped at 1.7x)
    const speed = Math.hypot(proj.vx, proj.vy);
    if (speed > 1 && speed < 1160) {
      proj.vx *= 1.12;
      proj.vy *= 1.12;
    }
  } else if (proj.kind === 'chakram') {
    proj.hitIds.length = 0;
  }
}

/**
 * Enemy-impact hooks for exotic projectiles. Returns true if the projectile must be released immediately.
 */
export function onExoticProjectileHitEnemy(
  world: World,
  player: PlayerEntity,
  proj: ProjectileEntity,
  enemy: EnemyEntity,
): boolean {
  if (proj.kind === 'cryo_arrow') {
    enemy.freezeTimer = Math.max(enemy.freezeTimer, 2.8);
    if (proj.splashRadius > 0 && canSpawnRelicProjectile(world)) {
      proj.splashRadius = 0;
      const baseAng = Math.atan2(proj.vy, proj.vx);
      for (const delta of [-0.55, 0, 0.55]) {
        if (!canSpawnRelicProjectile(world)) break;
        const a = baseAng + delta;
        const shard = world.spawnProjectile({
          owner: 'player',
          kind: 'bolt',
          x: enemy.x + Math.cos(a) * (enemy.radius + 6),
          y: enemy.y + Math.sin(a) * (enemy.radius + 6),
          vx: Math.cos(a) * 760,
          vy: Math.sin(a) * 760,
          radius: 4,
          damage: Math.max(12, Math.round(proj.damage * 0.42)),
          manaRefund: 0,
          maxLife: 0.42,
          pierceLeft: 0,
          bouncesLeft: 0,
          isSplitChild: true,
          relicGen: 1,
          relicTint: '#bae6fd',
          color: '#7dd3fc',
        });
        shard.hitIds.push(enemy.id);
      }
    }
  } else if (proj.kind === 'flame') {
    if (tryConsumeRelicProc(world, player, 'flame_hit_zone', 0.16)) {
      spawnStatusZoneCapped(world, {
        kind: 'fire',
        x: enemy.x,
        y: enemy.y,
        radius: 48,
        life: 1.9,
        maxLife: 1.9,
        dps: 18,
        tickAccum: 0,
        ownerSlot: player.slot,
      });
    }
  } else if (proj.kind === 'acid_flask') {
    onExoticProjectileExpireOrWall(world, player, proj);
    return true;
  } else if (proj.kind === 'blood_bolt') {
    enemy.bleedTimer = Math.max(enemy.bleedTimer ?? 0, 3.4);
  } else if (proj.kind === 'bolt' && proj.relicTint === '#84cc16') {
    // Hive Launcher bio-spores infect targets with Poison
    enemy.poisonTimer = Math.max(enemy.poisonTimer, 3.8);
  } else if (proj.kind === 'chakram') {
    if (proj.splashRadius === 1) {
      world.restoreMana(3, false);
      const dx = player.x - enemy.x;
      const dy = player.y - enemy.y;
      const d = Math.hypot(dx, dy) || 1;
      enemy.vx += (dx / d) * 210;
      enemy.vy += (dy / d) * 210;
    }
    markEnemyDisplaced(world, enemy, 'void_harvester', player.slot);
  }
  return false;
}
