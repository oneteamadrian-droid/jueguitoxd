import { ARENA_CONFIG } from '../core/config';
import type { EnemyEntity } from '../core/types';
import { clampEntityToArena, resolveCircleVsCircle, resolveCircleVsRect, type World } from '../core/World';
import type { PointerState } from '../engine/InputManager';
import { createEnemy } from '../entities/Enemy';

function randRange(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

/**
 * Triggers a NEURO-AIM-inspired unpredictable feint (sharp inertia break,
 * sudden brake, or reactive evade) and opens the Reflex Crit counter window.
 */
export function triggerEnemyFeint(
  world: World,
  enemy: EnemyEntity,
  pointer: PointerState,
  reason: 'random' | 'evade',
): void {
  const roll = Math.random();
  enemy.feintFlash = 1.0;
  enemy.reflexWindowTimer = 0.52;
  enemy.feintTimestampMs = performance.now();

  if (reason === 'evade') {
    const away = Math.atan2(enemy.y - pointer.worldY, enemy.x - pointer.worldX);
    const side = Math.random() < 0.5 ? 1 : -1;
    enemy.angle = away + side * randRange(0.45, 1.2);
    enemy.speed = enemy.baseSpeed * randRange(1.2, 1.45);
    enemy.angVel = side * randRange(2.4, 5.4);
    enemy.evadeCooldown = 0.72;
  } else if (roll < 0.42) {
    const turn = (Math.random() < 0.5 ? 1 : -1) * randRange(1.6, 2.85);
    enemy.angle += turn;
    enemy.speed = enemy.baseSpeed * randRange(0.95, 1.25);
    enemy.angVel = randRange(-4.8, 4.8);
    enemy.maneuverTimer = randRange(0.5, 1.1);
  } else if (roll < 0.72) {
    enemy.speed = enemy.baseSpeed * 0.25;
    enemy.angVel = (Math.random() < 0.5 ? 1 : -1) * randRange(4.5, 7.2);
    enemy.maneuverTimer = randRange(0.22, 0.36);
  } else {
    enemy.angle += randRange(-0.85, 0.85);
    enemy.speed = enemy.baseSpeed * randRange(1.15, 1.38);
    enemy.angVel = randRange(-2.2, 2.2);
    enemy.maneuverTimer = randRange(0.45, 0.95);
  }

  world.spawnParticles(enemy.x, enemy.y, '#f43f5e', 6, 145, [2, 3.6]);
  world.bus.emit('enemyFeint', { enemyId: enemy.id, archetype: enemy.archetype, x: enemy.x, y: enemy.y });
}

function tryAcquireAttackToken(world: World, enemy: EnemyEntity): boolean {
  if (enemy.isBoss) return true;
  if (enemy.hasAttackToken) return true;
  if (world.activeAttackTokens >= ARENA_CONFIG.maxAttackTokens + world.getCoop().attackTokensBonus) return false;
  enemy.hasAttackToken = true;
  world.activeAttackTokens += 1;
  return true;
}

function releaseAttackToken(world: World, enemy: EnemyEntity): void {
  if (!enemy.hasAttackToken) return;
  enemy.hasAttackToken = false;
  world.activeAttackTokens = Math.max(0, world.activeAttackTokens - 1);
}

/**
 * Updates all 8 enemy AI policies:
 * Feinter, Swarmer, Sniper, Bulwark, ZigZag Dasher, Phase Blinker, Mortar Bomber, and Multi-Phase Stage Boss.
 * Applies Cryo chill slowdowns, Venom DoT ticks, Elite attack enhancements, and non-square wall collisions.
 */
export function updateEnemyAISystem(
  world: World,
  pointer: PointerState,
  dt: number,
  ambientOnly = false,
): void {
  // Pact modifiers (cursed pacts) live on whichever squad member took them: the strongest one applies to the room.
  let pactStat = 1;
  for (let k = 0; k < world.players.length; k++) {
    pactStat = Math.max(pactStat, world.players[k].stats.enemySpeedModifier);
  }

  for (let i = world.enemies.length - 1; i >= 0; i--) {
    const e = world.enemies[i];
    e.prevX = e.x;
    e.prevY = e.y;
    // Every enemy hunts the closest living squad member (falls back to the acting player when all are down).
    const player = world.nearestLivingPlayer(e.x, e.y) ?? world.player;

    // KO dissolve transition instead of abrupt disappearance
    if (e.dying) {
      e.deathTimer -= dt;
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      e.vx *= 0.88;
      e.vy *= 0.88;
      if (e.deathTimer <= 0) {
        world.enemies.splice(i, 1);
      }
      continue;
    }

    // Status effects: Cryo chill & Poison DoT
    if (e.freezeTimer > 0) {
      e.freezeTimer = Math.max(0, e.freezeTimer - dt);
      if (Math.random() < 0.16) {
        world.spawnParticles(e.x, e.y, '#7dd3fc', 1, 45, [1.8, 3.2]);
      }
    }
    const pactSpeedMult = pactStat * (1 + world.curses * 0.07);
    const chillMult = (e.freezeTimer > 0 ? (e.isBoss ? 0.68 : 0.45) : 1.0) * pactSpeedMult;

    if (e.poisonTimer > 0) {
      e.poisonTimer = Math.max(0, e.poisonTimer - dt);
      e.poisonTickAccum += dt;
      if (Math.random() < 0.2) {
        world.spawnParticles(e.x, e.y, '#84cc16', 1, 55, [2, 3.5]);
      }
      if (e.poisonTickAccum >= 0.45) {
        e.poisonTickAccum = 0;
        const poisonDmg = e.isBoss ? 14 : 10;
        world.damageEnemy(e, poisonDmg, 0, 0, false);
        if (e.dying) continue;
      }
    }

    if (e.feintFlash > 0) e.feintFlash = Math.max(0, e.feintFlash - dt * 3.2);
    if (e.reflexWindowTimer > 0) e.reflexWindowTimer = Math.max(0, e.reflexWindowTimer - dt);
    if (e.evadeCooldown > 0) e.evadeCooldown = Math.max(0, e.evadeCooldown - dt);
    if (e.attackCooldown > 0) e.attackCooldown = Math.max(0, e.attackCooldown - dt * chillMult);

    const dxToPlayer = player.x - e.x;
    const dyToPlayer = player.y - e.y;
    const distToPlayer = Math.hypot(dxToPlayer, dyToPlayer) || 1;
    const angleToPlayer = Math.atan2(dyToPlayer, dxToPlayer);
    const eliteCadence = e.isElite ? 0.78 : 1.0;

    if (e.archetype === 'feinter') {
      e.maneuverTimer -= dt * chillMult;
      if (!ambientOnly && pointer.inside && e.evadeCooldown <= 0) {
        const dMouse = Math.hypot(pointer.worldX - e.x, pointer.worldY - e.y);
        if (dMouse < 118 && dMouse > e.radius * 0.8 && Math.random() < 0.08) {
          triggerEnemyFeint(world, e, pointer, 'evade');
        }
      }
      if (e.maneuverTimer <= 0) {
        triggerEnemyFeint(world, e, pointer, 'random');
      }

      e.angVel += randRange(-11, 11) * dt;
      e.angVel = Math.max(-6.4, Math.min(6.4, e.angVel));
      e.angle += e.angVel * dt * chillMult;

      if (!ambientOnly && distToPlayer > 460) {
        const diff = Math.atan2(Math.sin(angleToPlayer - e.angle), Math.cos(angleToPlayer - e.angle));
        e.angle += diff * dt * 2.2;
      }

      const desiredVx = Math.cos(e.angle) * e.speed * chillMult;
      const desiredVy = Math.sin(e.angle) * e.speed * chillMult;
      e.vx += (desiredVx - e.vx) * Math.min(1, dt * 8);
      e.vy += (desiredVy - e.vy) * Math.min(1, dt * 8);

      if (!ambientOnly && world.roomElapsedTime > 1.7 && e.attackState === 'idle' && e.attackCooldown <= 0) {
        if (distToPlayer < 430 && tryAcquireAttackToken(world, e)) {
          e.attackState = 'windup';
          e.telegraphDuration = 0.48;
          e.attackTimer = e.telegraphDuration;
          e.telegraphAngle = angleToPlayer;
          world.bus.emit('enemyTelegraph', { enemyId: e.id, archetype: e.archetype, x: e.x, y: e.y });
        }
      } else if (e.attackState === 'windup') {
        e.telegraphAngle = angleToPlayer;
        e.attackTimer -= dt * chillMult;
        if (e.attackTimer <= 0) {
          const spreads = e.isElite ? [-0.18, 0, 0.18] : [0];
          for (const off of spreads) {
            const a = e.telegraphAngle + off;
            world.spawnProjectile({
              owner: 'enemy',
              x: e.x + Math.cos(a) * (e.radius + 6),
              y: e.y + Math.sin(a) * (e.radius + 6),
              vx: Math.cos(a) * 350,
              vy: Math.sin(a) * 350,
              radius: 6,
              damage: 1,
              maxLife: 2.2,
              pierceLeft: 0,
              color: '#f43f5e',
            });
          }
          world.bus.emit('enemyAttack', { enemyId: e.id, archetype: e.archetype, x: e.x, y: e.y });
          releaseAttackToken(world, e);
          e.attackState = 'idle';
          e.attackCooldown = randRange(2.2, 3.3) * eliteCadence;
        }
      }
    } else if (e.archetype === 'zigzag') {
      // Zig-Zag Dasher: rapid alternating diagonal bursts toward the player
      e.maneuverTimer -= dt * chillMult;
      if (e.maneuverTimer <= 0) {
        e.zigzagSign *= -1;
        e.maneuverTimer = randRange(0.36, 0.56);
        e.feintFlash = 0.85;
        e.reflexWindowTimer = 0.42;
        e.feintTimestampMs = performance.now();

        const targetAngle = ambientOnly
          ? e.angle + e.zigzagSign * 1.15
          : angleToPlayer + e.zigzagSign * (distToPlayer > 170 ? 0.78 : 0.42);
        e.angle = targetAngle;
        const burst = e.baseSpeed * (e.isElite ? 1.72 : 1.52) * chillMult;
        e.vx = Math.cos(targetAngle) * burst;
        e.vy = Math.sin(targetAngle) * burst;
        world.spawnParticles(e.x, e.y, '#10b981', 5, 130, [1.8, 3.4]);
        if (!ambientOnly) {
          world.bus.emit('enemyFeint', { enemyId: e.id, archetype: 'zigzag', x: e.x, y: e.y });
        }
      } else {
        e.vx *= Math.pow(0.95, dt * 60);
        e.vy *= Math.pow(0.95, dt * 60);
      }

      // Elite Zig-Zag occasionally fires a quick flanking shard mid-dash
      if (!ambientOnly && e.isElite && world.roomElapsedTime > 1.8 && e.attackCooldown <= 0 && distToPlayer < 380) {
        world.spawnProjectile({
          owner: 'enemy',
          x: e.x + Math.cos(angleToPlayer) * (e.radius + 6),
          y: e.y + Math.sin(angleToPlayer) * (e.radius + 6),
          vx: Math.cos(angleToPlayer) * 390,
          vy: Math.sin(angleToPlayer) * 390,
          radius: 5.5,
          damage: 1,
          maxLife: 1.8,
          pierceLeft: 0,
          color: '#34d399',
        });
        world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'zigzag', x: e.x, y: e.y });
        e.attackCooldown = 1.9;
      }
    } else if (e.archetype === 'blinker') {
      // Phase Blinker: telegraphs destination ring, teleports there, then fires a 3-shot fan
      if (e.attackState === 'windup') {
        e.vx *= 0.82;
        e.vy *= 0.82;
        e.attackTimer -= dt * chillMult;
        if (e.attackTimer <= 0) {
          world.spawnParticles(e.x, e.y, '#ec4899', 12, 180, [2, 4]);
          e.x = e.blinkTargetX;
          e.y = e.blinkTargetY;
          e.prevX = e.x;
          e.prevY = e.y;
          e.reflexWindowTimer = 0.55;
          e.feintTimestampMs = performance.now();
          world.spawnParticles(e.x, e.y, '#f472b6', 14, 210, [2, 4.4]);

          const postAngle = Math.atan2(player.y - e.y, player.x - e.x);
          const count = e.isElite ? 5 : 3;
          const half = (count - 1) * 0.5;
          for (let k = 0; k < count; k++) {
            const a = postAngle + (k - half) * 0.22;
            world.spawnProjectile({
              owner: 'enemy',
              x: e.x + Math.cos(a) * (e.radius + 6),
              y: e.y + Math.sin(a) * (e.radius + 6),
              vx: Math.cos(a) * 355,
              vy: Math.sin(a) * 355,
              radius: 6,
              damage: 1,
              maxLife: 2.1,
              pierceLeft: 0,
              color: '#ec4899',
            });
          }
          world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'blinker', x: e.x, y: e.y });
          releaseAttackToken(world, e);
          e.attackState = 'recovery';
          e.attackTimer = 0.5;
        }
      } else if (e.attackState === 'recovery') {
        e.vx *= 0.88;
        e.vy *= 0.88;
        e.attackTimer -= dt;
        if (e.attackTimer <= 0) {
          e.attackState = 'idle';
          e.attackCooldown = randRange(2.1, 3.0) * eliteCadence;
        }
      } else {
        const orbitAngle = angleToPlayer + (e.id % 2 === 0 ? 1.25 : -1.25);
        const desiredVx = Math.cos(orbitAngle) * e.baseSpeed * chillMult;
        const desiredVy = Math.sin(orbitAngle) * e.baseSpeed * chillMult;
        e.vx += (desiredVx - e.vx) * Math.min(1, dt * 5);
        e.vy += (desiredVy - e.vy) * Math.min(1, dt * 5);
        e.angle = angleToPlayer;

        if (!ambientOnly && world.roomElapsedTime > 1.6 && e.attackCooldown <= 0) {
          if (tryAcquireAttackToken(world, e)) {
            const flankAngle = angleToPlayer + (Math.random() < 0.5 ? 1 : -1) * randRange(0.9, 1.8);
            const dist = randRange(210, 310);
            const wall = ARENA_CONFIG.wallThickness + 56;
            e.blinkTargetX = Math.max(wall, Math.min(world.room.width - wall, player.x + Math.cos(flankAngle) * dist));
            e.blinkTargetY = Math.max(wall, Math.min(world.room.height - wall, player.y + Math.sin(flankAngle) * dist));
            e.attackState = 'windup';
            e.telegraphDuration = 0.62;
            e.attackTimer = e.telegraphDuration;
            e.telegraphAngle = Math.atan2(e.blinkTargetY - e.y, e.blinkTargetX - e.x);
            world.bus.emit('enemyTelegraph', { enemyId: e.id, archetype: e.archetype, x: e.x, y: e.y });
          }
        }
      }
    } else if (e.archetype === 'mortar') {
      // Artillery Bomber: maintains long range and lobs telegraphed AoE ground strikes
      if (e.attackState === 'windup') {
        e.vx *= 0.84;
        e.vy *= 0.84;
        e.angle = angleToPlayer;
        e.attackTimer -= dt * chillMult;
        if (e.attackTimer <= 0) {
          const leadX = player.x + player.vx * 0.32;
          const leadY = player.y + player.vy * 0.32;
          const wall = ARENA_CONFIG.wallThickness + 44;
          const tx = Math.max(wall, Math.min(world.room.width - wall, leadX));
          const ty = Math.max(wall, Math.min(world.room.height - wall, leadY));
          world.spawnMortarTelegraph(tx, ty, 68, 0.95, 1, '#f97316');
          if (e.isElite) {
            world.spawnMortarTelegraph(
              Math.max(wall, Math.min(world.room.width - wall, player.x + randRange(-85, 85))),
              Math.max(wall, Math.min(world.room.height - wall, player.y + randRange(-85, 85))),
              62,
              1.1,
              1,
              '#fb923c',
            );
          }
          world.spawnParticles(e.x, e.y, '#fb923c', 10, 170);
          world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'mortar', x: e.x, y: e.y });
          releaseAttackToken(world, e);
          e.attackState = 'recovery';
          e.attackTimer = 0.5;
        }
      } else if (e.attackState === 'recovery') {
        e.vx *= 0.9;
        e.vy *= 0.9;
        e.attackTimer -= dt;
        if (e.attackTimer <= 0) {
          e.attackState = 'idle';
          e.attackCooldown = randRange(2.4, 3.4) * eliteCadence;
        }
      } else {
        let dir = 0;
        if (distToPlayer < 310) dir = -1;
        else if (distToPlayer > 520) dir = 1;
        const desiredVx = Math.cos(angleToPlayer) * dir * e.baseSpeed * chillMult;
        const desiredVy = Math.sin(angleToPlayer) * dir * e.baseSpeed * chillMult;
        e.vx += (desiredVx - e.vx) * Math.min(1, dt * 4);
        e.vy += (desiredVy - e.vy) * Math.min(1, dt * 4);
        e.angle = angleToPlayer;

        if (!ambientOnly && world.roomElapsedTime > 1.8 && e.attackCooldown <= 0) {
          if (tryAcquireAttackToken(world, e)) {
            e.attackState = 'windup';
            e.telegraphDuration = 0.52;
            e.attackTimer = e.telegraphDuration;
            e.telegraphAngle = angleToPlayer;
            world.bus.emit('enemyTelegraph', { enemyId: e.id, archetype: e.archetype, x: e.x, y: e.y });
          }
        }
      }
    } else if (e.archetype === 'swarmer') {
      const flankOffset = Math.sin(world.roomElapsedTime * 3.1 + e.id) * 0.45;
      const moveAngle = angleToPlayer + (distToPlayer > 130 ? flankOffset : 0);
      let sepX = 0;
      let sepY = 0;
      for (let j = 0; j < world.enemies.length; j++) {
        const other = world.enemies[j];
        if (other.id === e.id || other.dying) continue;
        const sdx = e.x - other.x;
        const sdy = e.y - other.y;
        const sdist = Math.hypot(sdx, sdy);
        if (sdist > 0.1 && sdist < 54) {
          sepX += (sdx / sdist) * (54 - sdist) * 4;
          sepY += (sdy / sdist) * (54 - sdist) * 4;
        }
      }

      const desiredVx = (Math.cos(moveAngle) * e.baseSpeed + sepX) * chillMult;
      const desiredVy = (Math.sin(moveAngle) * e.baseSpeed + sepY) * chillMult;
      e.vx += (desiredVx - e.vx) * Math.min(1, dt * 6);
      e.vy += (desiredVy - e.vy) * Math.min(1, dt * 6);
      e.angle = Math.atan2(e.vy, e.vx);
    } else if (e.archetype === 'sniper') {
      if (e.attackState === 'windup') {
        e.vx *= 0.85;
        e.vy *= 0.85;
        if (e.attackTimer > e.telegraphDuration * 0.3) {
          e.telegraphAngle = angleToPlayer;
        }
        e.angle = e.telegraphAngle;
        e.attackTimer -= dt * chillMult;
        if (e.attackTimer <= 0) {
          const spreads = e.isElite ? [-0.1, 0, 0.1] : [0];
          for (const off of spreads) {
            const a = e.telegraphAngle + off;
            world.spawnProjectile({
              owner: 'enemy',
              x: e.x + Math.cos(a) * (e.radius + 8),
              y: e.y + Math.sin(a) * (e.radius + 8),
              vx: Math.cos(a) * 580,
              vy: Math.sin(a) * 580,
              radius: 6.5,
              damage: 1,
              maxLife: 2.0,
              pierceLeft: 0,
              color: '#f59e0b',
            });
          }
          world.spawnParticles(e.x, e.y, '#f59e0b', 8, 170);
          world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'sniper', x: e.x, y: e.y });
          releaseAttackToken(world, e);
          e.attackState = 'recovery';
          e.attackTimer = 0.45;
        }
      } else if (e.attackState === 'recovery') {
        e.vx *= 0.9;
        e.vy *= 0.9;
        e.attackTimer -= dt;
        if (e.attackTimer <= 0) {
          e.attackState = 'idle';
          e.attackCooldown = randRange(1.7, 2.5) * eliteCadence;
        }
      } else {
        let dir = 0;
        if (distToPlayer < 270) dir = -1;
        else if (distToPlayer > 460) dir = 1;
        const strafeDir = e.id % 2 === 0 ? 1 : -1;
        const strafeAngle = angleToPlayer + Math.PI * 0.5 * strafeDir;
        const desiredVx =
          (Math.cos(angleToPlayer) * dir * e.baseSpeed + Math.cos(strafeAngle) * e.baseSpeed * 0.65) * chillMult;
        const desiredVy =
          (Math.sin(angleToPlayer) * dir * e.baseSpeed + Math.sin(strafeAngle) * e.baseSpeed * 0.65) * chillMult;
        e.vx += (desiredVx - e.vx) * Math.min(1, dt * 5);
        e.vy += (desiredVy - e.vy) * Math.min(1, dt * 5);
        e.angle = angleToPlayer;

        if (!ambientOnly && world.roomElapsedTime > 1.5 && e.attackCooldown <= 0 && distToPlayer < 620) {
          if (tryAcquireAttackToken(world, e)) {
            e.attackState = 'windup';
            e.telegraphDuration = 0.65;
            e.attackTimer = e.telegraphDuration;
            e.telegraphAngle = angleToPlayer;
            world.bus.emit('enemyTelegraph', { enemyId: e.id, archetype: e.archetype, x: e.x, y: e.y });
          }
        }
      }
    } else if (e.archetype === 'bulwark') {
      if (e.attackState === 'windup') {
        e.vx *= 0.8;
        e.vy *= 0.8;
        if (e.attackTimer > e.telegraphDuration * 0.4) {
          e.telegraphAngle = angleToPlayer;
        }
        e.angle = e.telegraphAngle;
        e.attackTimer -= dt * chillMult;
        if (e.attackTimer <= 0) {
          e.attackState = 'active';
          e.attackTimer = 0.42;
          e.vx = Math.cos(e.telegraphAngle) * (e.baseSpeed * 4.4 * chillMult);
          e.vy = Math.sin(e.telegraphAngle) * (e.baseSpeed * 4.4 * chillMult);
          world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'bulwark', x: e.x, y: e.y });
        }
      } else if (e.attackState === 'active') {
        e.attackTimer -= dt;
        if (Math.random() < 0.6) {
          world.spawnParticles(e.x, e.y, '#a855f7', 1, 90, [2.5, 4.5]);
        }
        if (e.attackTimer <= 0) {
          releaseAttackToken(world, e);
          e.attackState = 'recovery';
          e.attackTimer = 0.55;
        }
      } else if (e.attackState === 'recovery') {
        e.vx *= 0.88;
        e.vy *= 0.88;
        e.attackTimer -= dt;
        if (e.attackTimer <= 0) {
          e.attackState = 'idle';
          e.attackCooldown = randRange(1.8, 2.8) * eliteCadence;
        }
      } else {
        const desiredVx = Math.cos(angleToPlayer) * e.baseSpeed * chillMult;
        const desiredVy = Math.sin(angleToPlayer) * e.baseSpeed * chillMult;
        e.vx += (desiredVx - e.vx) * Math.min(1, dt * 4);
        e.vy += (desiredVy - e.vy) * Math.min(1, dt * 4);
        e.angle = angleToPlayer;

        if (!ambientOnly && world.roomElapsedTime > 1.8 && e.attackCooldown <= 0 && distToPlayer < 410) {
          if (tryAcquireAttackToken(world, e)) {
            e.attackState = 'windup';
            e.telegraphDuration = 0.58;
            e.attackTimer = e.telegraphDuration;
            e.telegraphAngle = angleToPlayer;
            world.bus.emit('enemyTelegraph', { enemyId: e.id, archetype: e.archetype, x: e.x, y: e.y });
          }
        }
      }
    } else if (e.archetype === 'boss') {
      // Multi-Phase Stage Boss with 3 rotating special attacks + Phase 2 Enrage at <= 50% HP
      if (e.bossPhase === 1 && e.hp <= e.maxHp * 0.5) {
        e.bossPhase = 2;
        e.shield = Math.round(e.maxShield * 0.65);
        world.spawnShockwave(e.x, e.y, 210, '#ef4444', 0.45);
        world.spawnFloatingText(e.x, e.y - e.radius - 20, 'FASE II · FURIA', '#fde047', 1.35);
        world.bus.emit('bossPhaseChanged', { x: e.x, y: e.y, phase: 2 });

        if (!e.bossSummonedAdds) {
          e.bossSummonedAdds = true;
          const add1 = { x: Math.max(120, e.x - 110), y: Math.max(120, e.y) };
          const add2 = { x: Math.min(world.room.width - 120, e.x + 110), y: Math.max(120, e.y) };
          world.enemies.push(createEnemy(world.allocId(), 'swarmer', add1, world.room.roomNumber, world.rng, { playerCount: world.players.length }));
          world.enemies.push(createEnemy(world.allocId(), 'zigzag', add2, world.room.roomNumber, world.rng, { playerCount: world.players.length }));
        }
      }

      const p2 = e.bossPhase === 2;
      const pattern = e.bossPatternIndex % 3;

      if (e.attackState === 'windup') {
        e.vx *= 0.84;
        e.vy *= 0.84;
        if (pattern !== 0 || e.attackTimer > e.telegraphDuration * 0.35) {
          e.telegraphAngle = angleToPlayer;
        }
        e.angle = e.telegraphAngle;
        e.attackTimer -= dt * chillMult;

        if (e.attackTimer <= 0) {
          if (pattern === 0) {
            // Special Attack 1: Radial Spiral Barrage + Mortar Strikes
            const spokes = p2 ? 14 : 10;
            const offset = world.roomElapsedTime * 1.4;
            for (let k = 0; k < spokes; k++) {
              const a = offset + (k * Math.PI * 2) / spokes;
              world.spawnProjectile({
                owner: 'enemy',
                kind: 'boss_orb',
                x: e.x + Math.cos(a) * (e.radius + 8),
                y: e.y + Math.sin(a) * (e.radius + 8),
                vx: Math.cos(a) * (p2 ? 330 : 280),
                vy: Math.sin(a) * (p2 ? 330 : 280),
                radius: 7.5,
                damage: 1,
                maxLife: 3.1,
                pierceLeft: 0,
                color: '#ef4444',
              });
            }
            const strikeCount = p2 ? 3 : 2;
            const wall = ARENA_CONFIG.wallThickness + 55;
            for (let s = 0; s < strikeCount; s++) {
              world.spawnMortarTelegraph(
                Math.max(wall, Math.min(world.room.width - wall, player.x + randRange(-140, 140))),
                Math.max(wall, Math.min(world.room.height - wall, player.y + randRange(-140, 140))),
                70,
                1.05,
                1,
                '#ef4444',
              );
            }
            world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'boss', x: e.x, y: e.y, variant: 'spiral' });
            e.attackState = 'recovery';
            e.attackTimer = p2 ? 0.45 : 0.65;
          } else if (pattern === 1) {
            // Special Attack 2: High-Speed Charge Slam -> Shockwave Burst
            e.attackState = 'active';
            e.attackTimer = 0.46;
            const chargeSpeed = e.baseSpeed * (p2 ? 4.3 : 3.7) * chillMult;
            e.vx = Math.cos(e.telegraphAngle) * chargeSpeed;
            e.vy = Math.sin(e.telegraphAngle) * chargeSpeed;
            e.reflexWindowTimer = 0.55;
            e.feintTimestampMs = performance.now();
            world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'boss', x: e.x, y: e.y, variant: 'charge' });
          } else {
            // Special Attack 3: Twin Fan Sniper Volley
            const count = p2 ? 7 : 5;
            const half = (count - 1) * 0.5;
            for (let k = 0; k < count; k++) {
              const a = e.telegraphAngle + (k - half) * 0.16;
              world.spawnProjectile({
                owner: 'enemy',
                kind: 'boss_orb',
                x: e.x + Math.cos(a) * (e.radius + 10),
                y: e.y + Math.sin(a) * (e.radius + 10),
                vx: Math.cos(a) * (p2 ? 520 : 460),
                vy: Math.sin(a) * (p2 ? 520 : 460),
                radius: 7,
                damage: 1,
                maxLife: 2.3,
                pierceLeft: 0,
                color: '#fde047',
              });
            }
            world.spawnParticles(e.x, e.y, '#fde047', 16, 220);
            world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'boss', x: e.x, y: e.y, variant: 'volley' });
            e.attackState = 'recovery';
            e.attackTimer = p2 ? 0.42 : 0.6;
          }
        }
      } else if (e.attackState === 'active') {
        // Boss Charge Slam active phase
        e.attackTimer -= dt;
        if (Math.random() < 0.75) {
          world.spawnParticles(e.x, e.y, '#ef4444', 2, 120, [3, 5.5]);
        }
        if (e.attackTimer <= 0) {
          // Slam shockwave ring
          const ringCount = p2 ? 10 : 8;
          for (let k = 0; k < ringCount; k++) {
            const a = (k * Math.PI * 2) / ringCount;
            world.spawnProjectile({
              owner: 'enemy',
              kind: 'boss_orb',
              x: e.x + Math.cos(a) * (e.radius + 6),
              y: e.y + Math.sin(a) * (e.radius + 6),
              vx: Math.cos(a) * 300,
              vy: Math.sin(a) * 300,
              radius: 7,
              damage: 1,
              maxLife: 2.4,
              pierceLeft: 0,
              color: '#f97316',
            });
          }
          world.spawnShockwave(e.x, e.y, 130, '#ef4444', 0.35);
          world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'boss', x: e.x, y: e.y, variant: 'slam' });
          e.attackState = 'recovery';
          e.attackTimer = p2 ? 0.48 : 0.68;
        }
      } else if (e.attackState === 'recovery') {
        e.vx *= 0.88;
        e.vy *= 0.88;
        e.attackTimer -= dt;
        if (e.attackTimer <= 0) {
          e.bossPatternIndex += 1;
          e.attackState = 'idle';
          e.attackCooldown = p2 ? 0.95 : 1.45;
        }
      } else {
        // Boss stalking movement
        const orbit = angleToPlayer + Math.sin(world.roomElapsedTime * 1.4) * 0.45;
        const speed = e.baseSpeed * (p2 ? 1.24 : 1.0) * chillMult;
        const desiredVx = Math.cos(orbit) * speed;
        const desiredVy = Math.sin(orbit) * speed;
        e.vx += (desiredVx - e.vx) * Math.min(1, dt * 4);
        e.vy += (desiredVy - e.vy) * Math.min(1, dt * 4);
        e.angle = angleToPlayer;

        if (!ambientOnly && world.roomElapsedTime > 1.2 && e.attackCooldown <= 0) {
          e.attackState = 'windup';
          e.telegraphDuration = p2 ? 0.56 : 0.72;
          e.attackTimer = e.telegraphDuration;
          e.telegraphAngle = angleToPlayer;
          world.bus.emit('enemyTelegraph', { enemyId: e.id, archetype: e.archetype, x: e.x, y: e.y });
        }
      }
    }

    e.x += e.vx * dt;
    e.y += e.vy * dt;

    // Non-square wallBlocks, interior pillars, intact hazards, and outer bounds resolution
    let hitWall = false;
    for (let w = 0; w < world.room.wallBlocks.length; w++) {
      if (resolveCircleVsRect(e, world.room.wallBlocks[w])) hitWall = true;
    }
    for (let o = 0; o < world.room.obstacles.length; o++) {
      if (resolveCircleVsRect(e, world.room.obstacles[o])) hitWall = true;
    }
    for (let h = 0; h < world.hazards.length; h++) {
      const haz = world.hazards[h];
      if (!haz.detonated) {
        resolveCircleVsCircle(e, haz);
      }
    }
    if (clampEntityToArena(e, world.room)) {
      hitWall = true;
    }

    if (hitWall) {
      if (e.archetype === 'feinter' || e.archetype === 'zigzag') {
        const toCenter = Math.atan2(world.room.height * 0.5 - e.y, world.room.width * 0.5 - e.x);
        e.angle = toCenter + randRange(-0.6, 0.6);
      } else if ((e.archetype === 'bulwark' || e.archetype === 'boss') && e.attackState === 'active') {
        releaseAttackToken(world, e);
        e.attackState = 'recovery';
        e.attackTimer = 0.55;
        e.vx *= -0.2;
        e.vy *= -0.2;
        world.spawnParticles(e.x, e.y, e.isBoss ? '#ef4444' : '#c084fc', 14, 210);
        world.bus.emit('enemyAttack', {
          enemyId: e.id,
          archetype: e.archetype,
          x: e.x,
          y: e.y,
          variant: e.isBoss ? 'slam' : 'wall_slam',
        });
      }
    }

    // Visual trail for fast movers & charging bosses
    if (
      e.archetype === 'feinter' ||
      e.archetype === 'zigzag' ||
      ((e.archetype === 'bulwark' || e.archetype === 'boss') && e.attackState === 'active')
    ) {
      e.trail.push({ x: e.x, y: e.y, r: e.radius });
      if (e.trail.length > 9) e.trail.shift();
    } else if (e.trail.length > 0) {
      e.trail.shift();
    }
  }
}
