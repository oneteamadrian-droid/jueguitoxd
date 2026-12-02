import { ARENA_CONFIG } from '../core/config';
import type { EnemyEntity, ObstacleRect, PlayerEntity, ProjectileEntity } from '../core/types';
import type { World } from '../core/World';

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
      if (Math.random() < 0.65) {
        world.spawnParticles(proj.x, proj.y, '#94a3b8', 1, 45, [2.4, 4.2]);
      }
    }

    proj.x += proj.vx * dt;
    proj.y += proj.vy * dt;
    proj.life -= dt;

    if (proj.life <= 0) {
      if (proj.kind === 'rocket') {
        world.detonateExplosion(proj.x, proj.y, proj.splashRadius, proj.damage, proj.selfDamage, 'rocket', true);
      }
      world.projectiles.release(proj);
      return;
    }

    const wall = ARENA_CONFIG.wallThickness;
    const hitLeft = proj.x < wall;
    const hitRight = proj.x > room.width - wall;
    const hitTop = proj.y < wall;
    const hitBottom = proj.y > room.height - wall;
    const hitObs = findHitSolid(proj.x, proj.y, proj.radius, allSolids);

    if (hitLeft || hitRight || hitTop || hitBottom || hitObs) {
      if (proj.owner === 'player' && proj.kind !== 'rocket' && proj.bouncesLeft > 0) {
        proj.bouncesLeft -= 1;
        proj.damage = Math.round(proj.damage * 1.25);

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
        if (proj.kind !== 'slash_wave') {
          world.projectiles.release(proj);
          return;
        }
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
          if (proj.hitIds.length === 1 && proj.kind !== 'pet_bolt' && proj.kind !== 'pet_frost' && !proj.isSplitChild) {
            world.shotsHit += 1;
          }

          if (proj.kind === 'rocket') {
            world.detonateExplosion(proj.x, proj.y, proj.splashRadius, proj.damage, proj.selfDamage, 'rocket', true);
            world.projectiles.release(proj);
            return;
          }

          if (proj.manaRefund > 0) {
            world.restoreMana(proj.manaRefund, false);
          }

          // Elemental statuses & reactions!
          const isPlayerShot = proj.kind !== 'pet_bolt' && proj.kind !== 'pet_frost';
          if (proj.kind === 'pet_frost' || (isPlayerShot && player.synergies.cryoRounds)) {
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
          world.damageEnemy(
            enemy,
            proj.damage,
            (proj.vx / speed) * 145,
            (proj.vy / speed) * 145,
            proj.kind === 'bolt' || proj.kind === 'pellet' || proj.kind === 'plasma',
          );

          // Chain lightning arcs to nearby targets
          if (proj.chainLeft > 0) {
            applyChainLightning(world, enemy, proj);
          }

          // Synergy: Split-on-hit spawns 2 angled shrapnel bolts
          if (isPlayerShot && !proj.isSplitChild && player.synergies.splitOnHit && proj.kind !== 'slash_wave') {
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
                chainLeft: 0,
                color: '#fde047',
              });
              child.hitIds.push(enemy.id);
            }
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
          world.withPlayer(target, () =>
            world.damagePlayer(proj.damage, proj.kind === 'boss_orb' ? 'Ráfaga del Jefe' : 'proyectil enemigo'),
          );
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

  // Biome-specific environmental traps
  for (let t = 0; t < world.biomeTraps.length; t++) {
    const trap = world.biomeTraps[t];
    trap.cycleTimer += dt;

    if (trap.kind === 'spikes' || trap.kind === 'lava_vent' || trap.kind === 'void_rift') {
      const cycle = trap.cycleTimer % 3.6;
      const wasActive = trap.active;
      trap.active = cycle >= 2.2 && cycle < 3.2;
      if (trap.active && !wasActive) {
        world.spawnParticles(
          trap.x,
          trap.y,
          trap.kind === 'lava_vent' ? '#f97316' : trap.kind === 'void_rift' ? '#ec4899' : '#e2e8f0',
          10,
          140,
          [2, 4],
        );
      }
      if (trap.active) {
        const label =
          trap.kind === 'lava_vent'
            ? 'Respiradero de Magma'
            : trap.kind === 'void_rift'
              ? 'Grieta del Vacío'
              : 'Pinchos de Hierro';
        for (const victim of world.playersInCircle(trap.x, trap.y, trap.radius - 4)) {
          world.withPlayer(victim, () => world.damagePlayer(1, label));
        }
        for (let i = 0; i < world.enemies.length; i++) {
          const e = world.enemies[i];
          if (!e.dying && !e.isBoss && Math.hypot(e.x - trap.x, e.y - trap.y) <= trap.radius) {
            e.hp -= 18 * dt;
            if (e.hp <= 0) {
              world.damageEnemy(e, 1, 0, 0, false);
            }
          }
        }
      }
    } else if (trap.kind === 'ice_patch') {
      for (const victim of world.playersInCircle(trap.x, trap.y, trap.radius)) {
        victim.vx *= 1 + 0.14 * dt * 6;
        victim.vy *= 1 + 0.14 * dt * 6;
      }
    } else if (trap.kind === 'acid_pool') {
      for (const victim of world.playersInCircle(trap.x, trap.y, trap.radius - 4)) {
        victim.poisonTimer = Math.max(victim.poisonTimer, 0.75);
      }
      for (let i = 0; i < world.enemies.length; i++) {
        const e = world.enemies[i];
        if (!e.dying && Math.hypot(e.x - trap.x, e.y - trap.y) <= trap.radius) {
          e.poisonTimer = Math.max(e.poisonTimer, 1.5);
        }
      }
    }
  }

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

    for (const victim of world.playersInCircle(zone.x, zone.y, zone.radius)) {
      if (zone.kind === 'cryo') {
        victim.freezeTimer = Math.max(victim.freezeTimer, 0.85);
      } else {
        victim.poisonTimer = Math.max(victim.poisonTimer, 0.9);
      }
    }
  }

  for (let m = world.mortarTelegraphs.length - 1; m >= 0; m--) {
    const mortar = world.mortarTelegraphs[m];
    mortar.timer -= dt;
    if (mortar.timer <= 0) {
      world.bus.emit('explosion', { x: mortar.x, y: mortar.y, radius: mortar.radius, kind: 'explosive' });
      world.spawnShockwave(mortar.x, mortar.y, mortar.radius, mortar.color, 0.3);
      world.spawnParticles(mortar.x, mortar.y, mortar.color, 18, 250, [2.4, 5.2]);
      world.addFloorDecal(mortar.x, mortar.y, 'scorch', '#09090b', mortar.radius * 0.45, 0.48);

      for (const victim of world.playersInCircle(mortar.x, mortar.y, mortar.radius + 16 * 0.4)) {
        world.withPlayer(victim, () => world.damagePlayer(mortar.damage, 'Impacto de Mortero'));
      }
      for (let hIdx = 0; hIdx < world.hazards.length; hIdx++) {
        const h = world.hazards[hIdx];
        if (!h.detonated && Math.hypot(h.x - mortar.x, h.y - mortar.y) <= mortar.radius + h.radius) {
          world.triggerHazard(h);
        }
      }
      world.mortarTelegraphs.splice(m, 1);
    }
  }

  for (let h = world.hazards.length - 1; h >= 0; h--) {
    if (world.hazards[h].detonated) {
      world.hazards.splice(h, 1);
    }
  }

  // Enemy body contact vs every living squad member
  for (let pi = 0; pi < world.players.length; pi++) {
    const victim = world.players[pi];
    if (victim.hp <= 0) continue;
    const nearby = world.enemyGrid.queryRadius(victim.x, victim.y, victim.radius + 54, queryBuffer);
    for (let i = 0; i < nearby.length; i++) {
      const e = nearby[i];
      if (e.dying) continue;
      const dx = victim.x - e.x;
      const dy = victim.y - e.y;
      const minDist = victim.radius + e.radius - 3;
      if (dx * dx + dy * dy <= minDist * minDist) {
        const label = e.isBoss
          ? e.bossName ?? 'Jefe de Etapa'
          : e.archetype === 'bulwark'
            ? 'Ariete Blindado'
            : e.archetype === 'zigzag'
              ? 'Acosador Voltaico'
              : e.archetype === 'blinker'
                ? 'Acechador de Fase'
                : e.archetype === 'mortar'
                  ? 'Artillero de Escoria'
                  : e.archetype === 'swarmer'
                    ? 'Enjambre Cuchilla'
                    : e.archetype === 'sniper'
                      ? 'Francotirador Óptico'
                      : 'Centinela de Hoja';
        if (world.withPlayer(victim, () => world.damagePlayer(1, label))) {
          const dist = Math.hypot(dx, dy) || 1;
          victim.vx += (dx / dist) * 280;
          victim.vy += (dy / dist) * 280;
        }
      }
    }
  }

  const goldMult = world.getCoop().goldMult;
  for (let i = world.pickups.length - 1; i >= 0; i--) {
    const p = world.pickups[i];
    p.life -= dt;
    p.bobPhase += dt * 4.5;
    if (p.life <= 0) {
      world.pickups.splice(i, 1);
      continue;
    }

    // Hearts prefer a hurt squad member; everything else goes to whoever is closest.
    let target: PlayerEntity | null = null;
    let bestD = Infinity;
    for (let k = 0; k < world.players.length; k++) {
      const cand = world.players[k];
      if (cand.hp <= 0) continue;
      if (p.kind === 'vitality' && world.players.length > 1 && cand.hp >= cand.maxHp) continue;
      const d = Math.hypot(cand.x - p.x, cand.y - p.y);
      if (d < bestD) {
        bestD = d;
        target = cand;
      }
    }
    if (!target && p.kind === 'vitality') {
      for (let k = 0; k < world.players.length; k++) {
        const cand = world.players[k];
        if (cand.hp <= 0) continue;
        const d = Math.hypot(cand.x - p.x, cand.y - p.y);
        if (d < bestD) {
          bestD = d;
          target = cand;
        }
      }
    }

    if (target) {
      const dx = target.x - p.x;
      const dy = target.y - p.y;
      const dist = Math.hypot(dx, dy) || 1;
      if (dist < 175) {
        const pull = (1 - dist / 175) * 660;
        p.vx += (dx / dist) * pull * dt;
        p.vy += (dy / dist) * pull * dt;
      }
    }

    p.vx *= 0.91;
    p.vy *= 0.91;
    p.x += p.vx * dt;
    p.y += p.vy * dt;

    if (target && Math.hypot(target.x - p.x, target.y - p.y) <= target.radius + p.radius + 6) {
      const collector = target;
      if (p.kind === 'vitality') {
        collector.hp = Math.min(collector.maxHp, collector.hp + p.value);
        collector.trailHp = Math.max(collector.trailHp, collector.hp);
        world.spawnFloatingText(p.x, p.y - 10, `+${p.value} Vida`, '#10b981', 1.0);
        world.spawnParticles(p.x, p.y, '#10b981', 8, 150);
      } else if (p.kind === 'mana') {
        world.withPlayer(collector, () => world.restoreMana(p.value, false));
        world.spawnFloatingText(p.x, p.y - 10, `+${p.value} Maná`, '#38bdf8', 0.95);
        world.spawnParticles(p.x, p.y, '#38bdf8', 8, 150);
      } else {
        const gained = Math.max(1, Math.round(p.value * goldMult));
        world.shards += gained;
        world.addScore(gained * 5);
        world.spawnFloatingText(p.x, p.y - 10, `+${gained} Oro`, '#fbbf24', 0.85);
        world.spawnParticles(p.x, p.y, '#f59e0b', 6, 130);
      }
      world.bus.emit('pickupCollected', { kind: p.kind, value: p.value, x: p.x, y: p.y });
      world.pickups.splice(i, 1);
    }
  }
}
