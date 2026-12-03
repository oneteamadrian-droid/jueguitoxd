import { ARENA_CONFIG } from '../../core/config';
import type { EnemyEntity, PlayerEntity } from '../../core/types';
import type { World } from '../../core/World';
import { FEEL } from '../../data/feel';
import { createEnemy } from '../../entities/Enemy';
import { randRange } from './enemyAITactics';

/**
 * Multi-Phase Stage Boss with 3 rotating special attacks + Phase 2 Enrage at <= 50% HP.
 */
export function updateBossAI(
  world: World,
  e: EnemyEntity,
  player: PlayerEntity,
  dt: number,
  ambientOnly: boolean,
  angleToPlayer: number,
  chillMult: number,
): void {
  if (e.bossPhase === 1 && e.hp <= e.maxHp * 0.5) {
    e.bossPhase = 2;
    e.shield = Math.round(e.maxShield * 0.65);
    e.squashX = FEEL.squash.bossPhase.x;
    e.squashY = FEEL.squash.bossPhase.y;
    world.spawnShockwave(e.x, e.y, 210, '#ef4444', 0.45);
    world.spawnFloatingText(e.x, e.y - e.radius - 20, 'FASE II · FURIA', '#fde047', 1.35);
    world.bus.emit('bossPhaseChanged', { x: e.x, y: e.y, phase: 2 });

    if (!e.bossSummonedAdds) {
      e.bossSummonedAdds = true;
      const add1 = { x: Math.max(120, e.x - 110), y: Math.max(120, e.y) };
      const add2 = { x: Math.min(world.room.width - 120, e.x + 110), y: Math.max(120, e.y) };
      world.enemies.push(
        createEnemy(world.allocId(), 'swarmer', add1, world.room.roomNumber, world.rng, {
          playerCount: world.players.length,
        }),
      );
      world.enemies.push(
        createEnemy(world.allocId(), 'zigzag', add2, world.room.roomNumber, world.rng, {
          playerCount: world.players.length,
        }),
      );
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
    const progress = 1 - Math.max(0, e.attackTimer / Math.max(0.01, e.telegraphDuration));
    e.squashX = 1 + (FEEL.squash.enemyTelegraph.x - 1) * progress;
    e.squashY = 1 - (1 - FEEL.squash.enemyTelegraph.y) * progress;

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
        e.squashX = FEEL.squash.enemyFire.x;
        e.squashY = FEEL.squash.enemyFire.y;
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
        e.squashX = FEEL.squash.enemyLunge.x;
        e.squashY = FEEL.squash.enemyLunge.y;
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
        e.squashX = FEEL.squash.enemyFire.x;
        e.squashY = FEEL.squash.enemyFire.y;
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
