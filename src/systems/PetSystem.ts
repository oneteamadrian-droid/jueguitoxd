import { tryConsumeRoomCombatHeal } from '../core/combat/combatCaps';
import { clampEntityToArena, resolveCircleVsRect, type World } from '../core/World';
import type { EnemyEntity } from '../core/types';
import { isWaitingDuelist } from '../data/duelRoom';
import { isHiddenInDark } from '../data/stalkRoom';
import { isEchoWavering } from './echoWavering';
import { isTruceHeld } from './truceState';

/**
 * Updates the active stage companion pet (Hound, Arcane Owl, or Frost Slime).
 * Pets assist with attacks, mana restoration, item attraction, or emergency healing.
 */
export function updatePetSystem(world: World, dt: number): void {
  const pet = world.pet;
  const player = world.player;
  if (!pet || player.hp <= 0) return;

  pet.prevX = pet.x;
  pet.prevY = pet.y;
  pet.bobPhase += dt * 7.5;
  if (pet.actionCooldown > 0) pet.actionCooldown = Math.max(0, pet.actionCooldown - dt);

  // Find closest living enemy
  let nearest: EnemyEntity | null = null;
  let nearestDist = Infinity;
  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    // Companions leave a wavering echo and a held soldier alone: what happens to them is the player's choice.
    // Nor do they see in the dark.
    if (e.dying || isEchoWavering(e) || isTruceHeld(e) || isHiddenInDark(e) || isWaitingDuelist(e)) continue;
    const d = Math.hypot(e.x - pet.x, e.y - pet.y);
    if (d < nearestDist) {
      nearestDist = d;
      nearest = e;
    }
  }

  // Passive utility abilities
  if (pet.kind === 'owl') {
    pet.manaTickTimer += dt;
    if (pet.manaTickTimer >= 3.2) {
      pet.manaTickTimer = 0;
      if (player.mana < player.maxMana) {
        player.mana = Math.min(player.maxMana, player.mana + 6);
        world.spawnParticles(pet.x, pet.y, '#38bdf8', 5, 95, [2, 3.4]);
        world.spawnFloatingText(pet.x, pet.y - 16, '+6 Maná', '#38bdf8', 'reward', 0.85);
      }
    }
  } else if (pet.kind === 'hound') {
    // Magnetically pull pickups across wider range toward player
    for (let i = 0; i < world.pickups.length; i++) {
      const p = world.pickups[i];
      const dx = player.x - p.x;
      const dy = player.y - p.y;
      const dist = Math.hypot(dx, dy) || 1;
      if (dist < 310) {
        p.vx += (dx / dist) * 420 * dt;
        p.vy += (dy / dist) * 420 * dt;
      }
    }
  } else if (pet.kind === 'frost_slime') {
    // Emergency heal once per stage when player drops to <= 50% HP (respects room combat heal cap)
    if (!pet.healUsedThisStage && player.hp <= Math.ceil(player.maxHp * 0.5)) {
      if (tryConsumeRoomCombatHeal(world, player, 1, '+1 Vida (Slime)', '#34d399') > 0) {
        pet.healUsedThisStage = true;
        world.spawnParticles(player.x, player.y, '#34d399', 14, 180, [2.2, 4.4]);
      }
    }
  }

  // Movement & combat behavior
  if (pet.kind === 'hound' && nearest && nearestDist < 260) {
    const dx = nearest.x - pet.x;
    const dy = nearest.y - pet.y;
    const ang = Math.atan2(dy, dx);
    pet.facing = ang;
    pet.vx += (Math.cos(ang) * 290 - pet.vx) * Math.min(1, dt * 8);
    pet.vy += (Math.sin(ang) * 290 - pet.vy) * Math.min(1, dt * 8);

    if (nearestDist <= pet.radius + nearest.radius + 14 && pet.actionCooldown <= 0) {
      pet.actionCooldown = 1.05;
      world.damageEnemy(nearest, 22, Math.cos(ang) * 210, Math.sin(ang) * 210, false);
      world.spawnParticles(nearest.x, nearest.y, '#fbbf24', 8, 160, [2, 3.8]);
      pet.vx = -Math.cos(ang) * 140;
      pet.vy = -Math.sin(ang) * 140;
    }
  } else {
    // Follow comfortably beside the hero
    const orbitAngle = player.aimAngle + Math.PI * 0.72;
    const anchorX = player.x + Math.cos(orbitAngle) * 58;
    const anchorY = player.y + Math.sin(orbitAngle) * 58;
    const dx = anchorX - pet.x;
    const dy = anchorY - pet.y;
    const dist = Math.hypot(dx, dy);

    if (dist > 14) {
      const speed = Math.min(340, dist * 5.2);
      pet.vx += ((dx / dist) * speed - pet.vx) * Math.min(1, dt * 8);
      pet.vy += ((dy / dist) * speed - pet.vy) * Math.min(1, dt * 8);
      pet.facing = Math.atan2(dy, dx);
    } else {
      pet.vx *= 0.86;
      pet.vy *= 0.86;
    }

    // Ranged pet support shots
    if (nearest && nearestDist < 420 && pet.actionCooldown <= 0) {
      const shotAng = Math.atan2(nearest.y - pet.y, nearest.x - pet.x);
      pet.facing = shotAng;
      if (pet.kind === 'owl') {
        pet.actionCooldown = 1.65;
        world.spawnProjectile({
          owner: 'player',
          kind: 'pet_bolt',
          x: pet.x,
          y: pet.y,
          vx: Math.cos(shotAng) * 580,
          vy: Math.sin(shotAng) * 580,
          radius: 4.5,
          damage: 16,
          manaRefund: 0,
          maxLife: 1.1,
          pierceLeft: 0,
          color: '#7dd3fc',
        });
      } else if (pet.kind === 'frost_slime') {
        pet.actionCooldown = 2.05;
        world.spawnProjectile({
          owner: 'player',
          kind: 'pet_frost',
          x: pet.x,
          y: pet.y,
          vx: Math.cos(shotAng) * 460,
          vy: Math.sin(shotAng) * 460,
          radius: 5.5,
          damage: 14,
          manaRefund: 0,
          maxLife: 1.2,
          pierceLeft: 0,
          color: '#67e8f9',
        });
      }
    }
  }

  pet.x += pet.vx * dt;
  pet.y += pet.vy * dt;

  for (let i = 0; i < world.room.wallBlocks.length; i++) {
    resolveCircleVsRect(pet, world.room.wallBlocks[i]);
  }
  for (let i = 0; i < world.room.obstacles.length; i++) {
    resolveCircleVsRect(pet, world.room.obstacles[i]);
  }
  clampEntityToArena(pet, world.room);
}
