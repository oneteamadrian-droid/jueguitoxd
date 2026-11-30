import { ARENA_CONFIG } from '../core/config';
import type { EnemyEntity, ObstacleRect } from '../core/types';
import type { World } from '../core/World';

/**
 * Exact swept segment-vs-circle intersection test so high-velocity flick bolts
 * can never tunnel through agile small enemies between fixed ticks.
 */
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

function pointHitsSolids(x: number, y: number, radius: number, solids: readonly ObstacleRect[]): boolean {
  for (let i = 0; i < solids.length; i++) {
    const r = solids[i];
    const cx = Math.max(r.x, Math.min(x, r.x + r.w));
    const cy = Math.max(r.y, Math.min(y, r.y + r.h));
    const dx = x - cx;
    const dy = y - cy;
    if (dx * dx + dy * dy <= radius * radius) return true;
  }
  return false;
}

const queryBuffer: EnemyEntity[] = [];

/**
 * Advances pooled projectiles (including AoE Rockets), detonates elemental hazards,
 * ticks Cryo & Venom status zones on enemies and players alike, triggers Mortar strikes,
 * and resolves enemy contact & magnetic pickups.
 */
export function updateCollisionSystem(world: World, dt: number): void {
  const player = world.player;
  const room = world.room;

  // 1. Rebuild SpatialHashGrid with living enemies
  world.enemyGrid.clear();
  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    if (!e.dying) {
      world.enemyGrid.insert(e);
    }
  }

  // 2. Advance & collide pooled projectiles
  world.projectiles.forEachActive((proj) => {
    proj.prevX = proj.x;
    proj.prevY = proj.y;

    // Rockets accelerate gently and leave exhaust smoke particles
    if (proj.kind === 'rocket') {
      const accel = 1 + 0.55 * dt;
      proj.vx *= accel;
      proj.vy *= accel;
      if (Math.random() < 0.65) {
        world.spawnParticles(proj.x, proj.y, '#94a3b8', 1, 45, [2.4, 4.2]);
      }
    }

    proj.x += proj.vx * dt;
    proj.y += proj.vy * dt;
    proj.life -= dt;

    const hitWall =
      proj.life <= 0 ||
      proj.x < ARENA_CONFIG.wallThickness ||
      proj.x > room.width - ARENA_CONFIG.wallThickness ||
      proj.y < ARENA_CONFIG.wallThickness ||
      proj.y > room.height - ARENA_CONFIG.wallThickness ||
      pointHitsSolids(proj.x, proj.y, proj.radius, room.wallBlocks) ||
      pointHitsSolids(proj.x, proj.y, proj.radius, room.obstacles);

    if (hitWall) {
      if (proj.kind === 'rocket') {
        world.detonateExplosion(proj.x, proj.y, proj.splashRadius, proj.damage, proj.selfDamage, 'rocket', true);
      } else {
        world.spawnParticles(proj.x, proj.y, proj.color, 4, 120, [1.5, 3]);
      }
      world.projectiles.release(proj);
      return;
    }

    // Check impact with destructible elemental hazards (both player & enemy shots can trigger them!)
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
        world.projectiles.release(proj);
        return;
      }
    }

    if (proj.owner === 'player') {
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
        if (enemy.dying || proj.hitIds.includes(enemy.id)) continue;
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
          if (proj.hitIds.length === 1) {
            world.shotsHit += 1;
          }

          if (proj.kind === 'rocket') {
            world.detonateExplosion(proj.x, proj.y, proj.splashRadius, proj.damage, proj.selfDamage, 'rocket', true);
            world.projectiles.release(proj);
            return;
          }

          const speed = Math.hypot(proj.vx, proj.vy) || 1;
          world.damageEnemy(
            enemy,
            proj.damage,
            (proj.vx / speed) * 145,
            (proj.vy / speed) * 145,
            true,
          );
          if (proj.pierceLeft > 0) {
            proj.pierceLeft -= 1;
          } else {
            world.projectiles.release(proj);
            return;
          }
        }
      }
    } else if (player.hp > 0) {
      if (
        segmentIntersectsCircle(
          proj.prevX,
          proj.prevY,
          proj.x,
          proj.y,
          player.x,
          player.y,
          player.radius + proj.radius - 2,
        )
      ) {
        world.damagePlayer(proj.damage, proj.kind === 'boss_orb' ? 'Boss Barrage' : 'enemy fire');
        world.projectiles.release(proj);
      }
    }
  });

  // 3. Tick Elemental Status Zones (Cryo frost & Venom poison affect enemies & player equally)
  for (let z = world.statusZones.length - 1; z >= 0; z--) {
    const zone = world.statusZones[z];
    zone.life -= dt;
    if (zone.life <= 0) {
      world.statusZones.splice(z, 1);
      continue;
    }

    if (Math.random() < 0.25) {
      const a = Math.random() * Math.PI * 2;
      const dist = Math.random() * zone.radius * 0.85;
      world.spawnParticles(
        zone.x + Math.cos(a) * dist,
        zone.y + Math.sin(a) * dist,
        zone.kind === 'cryo' ? '#bae6fd' : '#a3e635',
        1,
        35,
        [2, 3.8],
      );
    }

    // Affect enemies in zone
    for (let i = 0; i < world.enemies.length; i++) {
      const e = world.enemies[i];
      if (e.dying) continue;
      if (Math.hypot(e.x - zone.x, e.y - zone.y) <= zone.radius + e.radius * 0.4) {
        if (zone.kind === 'cryo') {
          e.freezeTimer = Math.max(e.freezeTimer, 1.4);
        } else {
          e.poisonTimer = Math.max(e.poisonTimer, 2.2);
        }
      }
    }

    // Affect player equally in zone
    if (player.hp > 0 && Math.hypot(player.x - zone.x, player.y - zone.y) <= zone.radius) {
      if (zone.kind === 'cryo') {
        player.freezeTimer = Math.max(player.freezeTimer, 0.85);
      } else {
        player.poisonTimer = Math.max(player.poisonTimer, 0.9);
      }
    }
  }

  // 4. Tick Mortar / Boss Ground Impact Telegraphs
  for (let m = world.mortarTelegraphs.length - 1; m >= 0; m--) {
    const mortar = world.mortarTelegraphs[m];
    mortar.timer -= dt;
    if (mortar.timer <= 0) {
      world.bus.emit('explosion', { x: mortar.x, y: mortar.y, radius: mortar.radius, kind: 'explosive' });
      world.spawnShockwave(mortar.x, mortar.y, mortar.radius, mortar.color, 0.3);
      world.spawnParticles(mortar.x, mortar.y, mortar.color, 18, 250, [2.4, 5.2]);

      if (player.hp > 0 && Math.hypot(player.x - mortar.x, player.y - mortar.y) <= mortar.radius + player.radius * 0.4) {
        world.damagePlayer(mortar.damage, 'Artillery Strike');
      }
      // Mortar blasts can also chain-detonate hazards!
      for (let hIdx = 0; hIdx < world.hazards.length; hIdx++) {
        const h = world.hazards[hIdx];
        if (!h.detonated && Math.hypot(h.x - mortar.x, h.y - mortar.y) <= mortar.radius + h.radius) {
          world.triggerHazard(h);
        }
      }
      world.mortarTelegraphs.splice(m, 1);
    }
  }

  // Clean up detonated hazards from list
  for (let h = world.hazards.length - 1; h >= 0; h--) {
    if (world.hazards[h].detonated) {
      world.hazards.splice(h, 1);
    }
  }

  // 5. Enemy-to-Player contact collision
  if (player.hp > 0) {
    const nearby = world.enemyGrid.queryRadius(player.x, player.y, player.radius + 54, queryBuffer);
    for (let i = 0; i < nearby.length; i++) {
      const e = nearby[i];
      if (e.dying) continue;
      const dx = player.x - e.x;
      const dy = player.y - e.y;
      const minDist = player.radius + e.radius - 3;
      if (dx * dx + dy * dy <= minDist * minDist) {
        const label = e.isBoss
          ? e.bossName ?? 'Stage Boss'
          : e.archetype === 'bulwark'
            ? 'Bulwark Charger'
            : e.archetype === 'zigzag'
              ? 'Volt Viper'
              : e.archetype === 'blinker'
                ? 'Phase Blinker'
                : e.archetype === 'mortar'
                  ? 'Artillery Turret'
                  : e.archetype === 'swarmer'
                    ? 'Swarmer'
                    : e.archetype === 'sniper'
                      ? 'Sniper Drone'
                      : 'Feinter Core';
        if (world.damagePlayer(1, label)) {
          const dist = Math.hypot(dx, dy) || 1;
          player.vx += (dx / dist) * 280;
          player.vy += (dy / dist) * 280;
        }
      }
    }
  }

  // 6. Magnetic pickups
  for (let i = world.pickups.length - 1; i >= 0; i--) {
    const p = world.pickups[i];
    p.life -= dt;
    p.bobPhase += dt * 4.5;
    if (p.life <= 0) {
      world.pickups.splice(i, 1);
      continue;
    }

    const dx = player.x - p.x;
    const dy = player.y - p.y;
    const dist = Math.hypot(dx, dy) || 1;

    if (dist < 165 && player.hp > 0) {
      const pull = (1 - dist / 165) * 640;
      p.vx += (dx / dist) * pull * dt;
      p.vy += (dy / dist) * pull * dt;
    }

    p.vx *= 0.91;
    p.vy *= 0.91;
    p.x += p.vx * dt;
    p.y += p.vy * dt;

    if (dist <= player.radius + p.radius + 6 && player.hp > 0) {
      if (p.kind === 'vitality') {
        player.hp = Math.min(player.maxHp, player.hp + p.value);
        player.trailHp = Math.max(player.trailHp, player.hp);
        world.spawnFloatingText(p.x, p.y - 10, `+${p.value} HP`, '#10b981', 1.0);
        world.spawnParticles(p.x, p.y, '#10b981', 8, 150);
      } else {
        world.shards += p.value;
        world.addScore(p.value * 5);
        world.spawnParticles(p.x, p.y, '#f59e0b', 6, 130);
      }
      world.bus.emit('pickupCollected', { kind: p.kind, value: p.value, x: p.x, y: p.y });
      world.pickups.splice(i, 1);
    }
  }
}
