import { clampEntityToArena, resolveCircleVsCircle, resolveCircleVsRect, type World } from '../core/World';
import type { InputManager } from '../engine/InputManager';

const DASH_DURATION = 0.14;

/**
 * Updates player locomotion, buffered dash with i-frames, elemental status effects
 * (cryo slow & venom exposure), squash-and-stretch recovery, and non-square arena collisions.
 */
export function updateMovementSystem(world: World, input: InputManager, dt: number): void {
  const player = world.player;
  player.prevX = player.x;
  player.prevY = player.y;

  // Timers
  if (player.invulnTimer > 0) player.invulnTimer = Math.max(0, player.invulnTimer - dt);
  if (player.dashCooldownTimer > 0) player.dashCooldownTimer = Math.max(0, player.dashCooldownTimer - dt);
  if (player.freezeTimer > 0) player.freezeTimer = Math.max(0, player.freezeTimer - dt);
  if (player.poisonTimer > 0) {
    player.poisonTimer = Math.max(0, player.poisonTimer - dt);
    player.poisonExposure += dt;
    if (Math.random() < 0.22) {
      world.spawnParticles(player.x, player.y, '#84cc16', 1, 55, [2, 3.5]);
    }
    if (player.poisonExposure >= 1.45) {
      player.poisonExposure = 0;
      world.damagePlayer(1, 'Venom Cloud');
    }
  } else if (player.poisonExposure > 0) {
    player.poisonExposure = Math.max(0, player.poisonExposure - dt * 0.6);
  }

  // Delayed trailing damage bar
  if (player.trailHp > player.hp) {
    player.trailHp = Math.max(player.hp, player.trailHp - dt * 2.4);
  } else {
    player.trailHp = player.hp;
  }

  // Exponentially damp squash-and-stretch back to (1, 1)
  const scaleDamp = 1 - Math.exp(-16 * dt);
  player.scaleX += (1 - player.scaleX) * scaleDamp;
  player.scaleY += (1 - player.scaleY) * scaleDamp;

  // Combo decay if player stops landing hits
  if (world.comboDecayTimer > 0) {
    world.comboDecayTimer = Math.max(0, world.comboDecayTimer - dt);
  } else if (world.combo > 1.0) {
    world.combo = Math.max(1.0, +(world.combo - dt * 0.65).toFixed(2));
  }

  if (player.hp <= 0) {
    player.vx *= 0.85;
    player.vy *= 0.85;
    return;
  }

  const snap = input.getSnapshot();

  // Aim orientation toward virtual twin-stick or world pointer
  if (snap.virtualAimActive) {
    player.aimAngle = snap.virtualAimAngle;
  } else if (snap.pointer.inside) {
    player.aimAngle = Math.atan2(snap.pointer.worldY - player.y, snap.pointer.worldX - player.x);
  }

  // Trigger buffered Dash
  if (player.dashTimer <= 0 && player.dashCooldownTimer <= 0 && input.consumeDashBuffer()) {
    const hasMove = Math.abs(snap.moveX) > 0.01 || Math.abs(snap.moveY) > 0.01;
    player.dashDirX = hasMove ? snap.moveX : Math.cos(player.aimAngle);
    player.dashDirY = hasMove ? snap.moveY : Math.sin(player.aimAngle);
    player.dashTimer = DASH_DURATION;
    player.dashCooldownTimer = player.stats.dashCooldown;
    player.scaleX = 1.26;
    player.scaleY = 0.78;
    world.spawnParticles(player.x, player.y, '#22d3ee', 10, 210, [2, 4]);
    world.bus.emit('playerDashed', {
      x: player.x,
      y: player.y,
      dirX: player.dashDirX,
      dirY: player.dashDirY,
    });
  }

  if (player.dashTimer > 0) {
    player.dashTimer = Math.max(0, player.dashTimer - dt);
    player.vx = player.dashDirX * player.stats.dashSpeed;
    player.vy = player.dashDirY * player.stats.dashSpeed;
    if (Math.random() < 0.65) {
      world.spawnParticles(player.x, player.y, '#38bdf8', 1, 60, [2, 3.5]);
    }
  } else {
    const trackFactor = player.trackingActive ? 0.84 : 1.0;
    const chillFactor = player.freezeTimer > 0 ? 0.65 : 1.0;
    const targetVx = snap.moveX * player.stats.moveSpeed * trackFactor * chillFactor;
    const targetVy = snap.moveY * player.stats.moveSpeed * trackFactor * chillFactor;
    const accel = 1 - Math.exp(-18 * dt);
    player.vx += (targetVx - player.vx) * accel;
    player.vy += (targetVy - player.vy) * accel;
  }

  player.x += player.vx * dt;
  player.y += player.vy * dt;

  const movedDist = Math.hypot(player.x - player.prevX, player.y - player.prevY);
  player.walkDistance += movedDist;

  // Non-square perimeter wall blocks, interior pillars, intact hazard barrels, and arena bounds
  for (let i = 0; i < world.room.wallBlocks.length; i++) {
    resolveCircleVsRect(player, world.room.wallBlocks[i]);
  }
  for (let i = 0; i < world.room.obstacles.length; i++) {
    resolveCircleVsRect(player, world.room.obstacles[i]);
  }
  for (let i = 0; i < world.hazards.length; i++) {
    const h = world.hazards[i];
    if (!h.detonated) {
      resolveCircleVsCircle(player, h);
    }
  }
  clampEntityToArena(player, world.room);
}
