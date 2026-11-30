import { ARENA_CONFIG } from '../core/config';
import type { EnemyEntity, HazardEntity, ObstacleRect } from '../core/types';
import type { World } from '../core/World';
import type { InputManager } from '../engine/InputManager';

/**
 * Computes distance along ray (ox,oy) + t*(dx,dy) to closest AABB or arena wall,
 * or maxRange if unobstructed.
 */
function raycastSolids(
  ox: number,
  oy: number,
  dx: number,
  dy: number,
  maxRange: number,
  solids: readonly ObstacleRect[],
  roomWidth: number,
  roomHeight: number,
): number {
  let closest = maxRange;
  const invDx = Math.abs(dx) > 1e-6 ? 1 / dx : 1e9;
  const invDy = Math.abs(dy) > 1e-6 ? 1 / dy : 1e9;
  const wall = ARENA_CONFIG.wallThickness;

  // Check outer arena bounds
  if (dx > 1e-6) closest = Math.min(closest, (roomWidth - wall - ox) / dx);
  else if (dx < -1e-6) closest = Math.min(closest, (wall - ox) / dx);
  if (dy > 1e-6) closest = Math.min(closest, (roomHeight - wall - oy) / dy);
  else if (dy < -1e-6) closest = Math.min(closest, (wall - oy) / dy);

  for (let i = 0; i < solids.length; i++) {
    const r = solids[i];
    const t1 = (r.x - ox) * invDx;
    const t2 = (r.x + r.w - ox) * invDx;
    const t3 = (r.y - oy) * invDy;
    const t4 = (r.y + r.h - oy) * invDy;

    const tmin = Math.max(Math.min(t1, t2), Math.min(t3, t4));
    const tmax = Math.min(Math.max(t1, t2), Math.max(t3, t4));

    if (tmax >= 0 && tmin <= tmax && tmin >= 0 && tmin < closest) {
      closest = tmin;
    }
  }
  return Math.max(0, closest);
}

/**
 * Multi-weapon combat system:
 * - Weapon 1 ('flick'): Rapid precision Flick Bolt projectile.
 * - Weapon 2 ('sniper'): Instantaneous direct-aim Rail Sniper (zero travel time;
 *   pinpoint mouse targeting + instant hitscan beam, massive damage).
 * - Weapon 3 ('rocket'): Slower Blast Rocket with large AoE explosion that can
 *   also damage the player at close range.
 * - Secondary (RMB / Shift / K): Continuous Tracking Beam (locks enemies & detonates hazards).
 */
export function updateWeaponSystem(
  world: World,
  input: InputManager,
  dt: number,
  onTrackTick?: (combo: number) => void,
): void {
  const player = world.player;
  if (player.flickCooldownTimer > 0) player.flickCooldownTimer = Math.max(0, player.flickCooldownTimer - dt);
  if (player.sniperCooldownTimer > 0) player.sniperCooldownTimer = Math.max(0, player.sniperCooldownTimer - dt);
  if (player.rocketCooldownTimer > 0) player.rocketCooldownTimer = Math.max(0, player.rocketCooldownTimer - dt);

  if (player.hp <= 0) {
    player.trackingActive = false;
    player.trackingLockedEnemyId = null;
    return;
  }

  const snap = input.getSnapshot();
  const allSolids = [...world.room.wallBlocks, ...world.room.obstacles];

  // 1. Primary Fire — routes to currently equipped weapon
  const wantsFire = input.consumeFlickBuffer() || snap.primaryHeld;

  if (wantsFire) {
    const dirX = Math.cos(player.aimAngle);
    const dirY = Math.sin(player.aimAngle);
    const muzzleX = player.x + dirX * (player.radius + 9);
    const muzzleY = player.y + dirY * (player.radius + 9);

    if (player.activeWeapon === 'flick' && player.flickCooldownTimer <= 0) {
      world.spawnProjectile({
        owner: 'player',
        kind: 'bolt',
        x: muzzleX,
        y: muzzleY,
        vx: dirX * player.stats.flickSpeed,
        vy: dirY * player.stats.flickSpeed,
        radius: 5.5,
        damage: player.stats.flickDamage,
        maxLife: 1.05,
        pierceLeft: player.stats.pierceCount,
        color: '#22d3ee',
      });

      world.shotsFired += 1;
      player.flickCooldownTimer = player.stats.flickCooldown;
      player.scaleX = 0.88;
      player.scaleY = 1.12;
      world.spawnParticles(muzzleX, muzzleY, '#cffafe', 4, 150, [1.8, 3.2]);
      world.bus.emit('shotFired', { x: muzzleX, y: muzzleY, angle: player.aimAngle, weapon: 'flick' });
    } else if (player.activeWeapon === 'sniper' && player.sniperCooldownTimer <= 0) {
      // Instantaneous direct-mouse Rail Sniper (no projectile travel time!)
      const maxRange = 1400;
      const wallDist = raycastSolids(
        muzzleX,
        muzzleY,
        dirX,
        dirY,
        maxRange,
        allSolids,
        world.room.width,
        world.room.height,
      );

      let endX = muzzleX + dirX * wallDist;
      let endY = muzzleY + dirY * wallDist;
      let hitAnything = false;

      // Check direct mouse cursor click-on-target first (when mouse pointer is active and unobstructed)
      let directEnemy: EnemyEntity | null = null;
      let directHazard: HazardEntity | null = null;
      const useMouseDirect = snap.pointer.inside && !snap.virtualAimActive;

      if (useMouseDirect) {
        const cursorDist = Math.hypot(snap.pointer.worldX - muzzleX, snap.pointer.worldY - muzzleY);
        if (cursorDist <= wallDist + 24) {
          for (let i = 0; i < world.enemies.length; i++) {
            const e = world.enemies[i];
            if (e.dying) continue;
            if (Math.hypot(e.x - snap.pointer.worldX, e.y - snap.pointer.worldY) <= e.radius + 14) {
              directEnemy = e;
              break;
            }
          }
          if (!directEnemy) {
            for (let i = 0; i < world.hazards.length; i++) {
              const h = world.hazards[i];
              if (h.detonated) continue;
              if (Math.hypot(h.x - snap.pointer.worldX, h.y - snap.pointer.worldY) <= h.radius + 14) {
                directHazard = h;
                break;
              }
            }
          }
        }
      }

      if (directEnemy) {
        endX = directEnemy.x;
        endY = directEnemy.y;
        hitAnything = true;
        world.damageEnemy(directEnemy, player.stats.sniperDamage, dirX * 260, dirY * 260, true);
        world.spawnParticles(directEnemy.x, directEnemy.y, '#fde047', 16, 280, [2.2, 4.8]);
      } else if (directHazard) {
        endX = directHazard.x;
        endY = directHazard.y;
        hitAnything = true;
        world.damageHazard(directHazard, player.stats.sniperDamage);
      } else {
        // Also evaluate instant hitscan line (pierces up to 2 targets along the sightline!)
        const hitEnemies: Array<{ enemy: EnemyEntity; t: number }> = [];
        for (let i = 0; i < world.enemies.length; i++) {
          const e = world.enemies[i];
          if (e.dying) continue;
          const toEx = e.x - muzzleX;
          const toEy = e.y - muzzleY;
          const proj = toEx * dirX + toEy * dirY;
          if (proj < 0 || proj > wallDist) continue;
          const perpSq = toEx * toEx + toEy * toEy - proj * proj;
          const hitR = e.radius + 7;
          if (perpSq <= hitR * hitR) {
            hitEnemies.push({ enemy: e, t: proj });
          }
        }
        hitEnemies.sort((a, b) => a.t - b.t);

        const maxTargets = 1 + Math.min(2, player.stats.pierceCount);
        for (let k = 0; k < Math.min(maxTargets, hitEnemies.length); k++) {
          const target = hitEnemies[k].enemy;
          hitAnything = true;
          endX = target.x;
          endY = target.y;
          world.damageEnemy(target, player.stats.sniperDamage, dirX * 250, dirY * 250, true);
          world.spawnParticles(target.x, target.y, '#fde047', 14, 260, [2, 4.4]);
        }

        // Check hazard barrel intersection along ray
        for (let i = 0; i < world.hazards.length; i++) {
          const h = world.hazards[i];
          if (h.detonated) continue;
          const toHx = h.x - muzzleX;
          const toHy = h.y - muzzleY;
          const proj = toHx * dirX + toHy * dirY;
          if (proj < 0 || proj > wallDist) continue;
          const perpSq = toHx * toHx + toHy * toHy - proj * proj;
          if (perpSq <= (h.radius + 6) * (h.radius + 6)) {
            hitAnything = true;
            world.damageHazard(h, player.stats.sniperDamage);
          }
        }
      }

      world.shotsFired += 1;
      if (hitAnything) world.shotsHit += 1;
      player.sniperCooldownTimer = player.stats.sniperCooldown;
      player.scaleX = 0.78;
      player.scaleY = 1.24;
      // Subtle sniper recoil kick
      player.vx -= dirX * 140;
      player.vy -= dirY * 140;

      world.spawnBeamFlash(muzzleX, muzzleY, endX, endY, '#fbbf24', 6.5, 0.2);
      world.spawnParticles(endX, endY, '#fef08a', 10, 210, [2, 4]);
      world.bus.emit('shotFired', { x: muzzleX, y: muzzleY, angle: player.aimAngle, weapon: 'sniper' });
    } else if (player.activeWeapon === 'rocket' && player.rocketCooldownTimer <= 0) {
      // Slower high-impact Blast Rocket with AoE + self-damage
      world.spawnProjectile({
        owner: 'player',
        kind: 'rocket',
        x: muzzleX,
        y: muzzleY,
        vx: dirX * 450,
        vy: dirY * 450,
        radius: 8.5,
        damage: player.stats.rocketDamage,
        splashRadius: player.stats.rocketSplashRadius,
        selfDamage: 1,
        maxLife: 2.3,
        pierceLeft: 0,
        color: '#fb7185',
      });

      world.shotsFired += 1;
      player.rocketCooldownTimer = player.stats.rocketCooldown;
      player.scaleX = 0.82;
      player.scaleY = 1.2;
      player.vx -= dirX * 95;
      player.vy -= dirY * 95;
      world.spawnParticles(muzzleX, muzzleY, '#fdba74', 8, 175, [2.2, 4.4]);
      world.bus.emit('shotFired', { x: muzzleX, y: muzzleY, angle: player.aimAngle, weapon: 'rocket' });
    }
  }

  // 2. Continuous Tracking Beam (Secondary hold)
  player.trackingActive = snap.secondaryHeld;
  player.trackingLockedEnemyId = null;

  if (!player.trackingActive) return;

  const dirX = Math.cos(player.aimAngle);
  const dirY = Math.sin(player.aimAngle);
  const maxDist = raycastSolids(
    player.x,
    player.y,
    dirX,
    dirY,
    player.stats.trackRange,
    allSolids,
    world.room.width,
    world.room.height,
  );

  let bestEnemy: EnemyEntity | null = null;
  let bestHazard: HazardEntity | null = null;
  let bestT = maxDist;

  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    if (e.dying) continue;
    const toEx = e.x - player.x;
    const toEy = e.y - player.y;
    const proj = toEx * dirX + toEy * dirY;
    if (proj < 0 || proj > bestT) continue;
    const perpSq = toEx * toEx + toEy * toEy - proj * proj;
    const hitRadius = e.radius + 7;
    if (perpSq <= hitRadius * hitRadius) {
      bestT = proj;
      bestEnemy = e;
    }
  }

  for (let i = 0; i < world.hazards.length; i++) {
    const h = world.hazards[i];
    if (h.detonated) continue;
    const toHx = h.x - player.x;
    const toHy = h.y - player.y;
    const proj = toHx * dirX + toHy * dirY;
    if (proj < 0 || proj > bestT) continue;
    const perpSq = toHx * toHx + toHy * toHy - proj * proj;
    const hitRadius = h.radius + 6;
    if (perpSq <= hitRadius * hitRadius) {
      bestT = proj;
      bestEnemy = null;
      bestHazard = h;
    }
  }

  player.trackingBeamEndX = player.x + dirX * bestT;
  player.trackingBeamEndY = player.y + dirY * bestT;

  if (bestEnemy) {
    player.trackingLockedEnemyId = bestEnemy.id;
    const tickDmg = player.stats.trackDps * dt;
    world.damageEnemy(bestEnemy, tickDmg, dirX * 12, dirY * 12, bestEnemy.reflexWindowTimer > 0);
    if (onTrackTick) onTrackTick(world.combo);
    if (Math.random() < 0.45) {
      world.spawnParticles(player.trackingBeamEndX, player.trackingBeamEndY, '#10b981', 1, 110, [1.5, 3]);
    }
  } else if (bestHazard) {
    world.damageHazard(bestHazard, player.stats.trackDps * dt * 1.15);
    if (Math.random() < 0.45) {
      world.spawnParticles(player.trackingBeamEndX, player.trackingBeamEndY, '#fbbf24', 1, 110, [1.5, 3]);
    }
  }
}
