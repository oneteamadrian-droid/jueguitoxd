import type { World } from '../core/World';
import { ENCOUNTER_CONSTANTS } from '../data/encounters';
import type { PointerState } from '../engine/InputManager';
import {
  getRoomEnemyCadenceMultiplier,
  getRoomEnemySpeedMultiplier,
  updateEliteAffixTick,
} from './encounterHooks';
import {
  getRoomPactSpeedStat,
  integrateAndResolveEnemyMotion,
  resolveEnemyTarget,
  triggerEnemyFeint,
} from './enemyAI/enemyAITactics';
import { updateBossAI } from './enemyAI/enemyBossAI';
import { updateBlinkerAI, updateMortarAI, updateSniperAI } from './enemyAI/enemyRangedAI';
import { updateBulwarkAI, updateFeinterAI, updateSwarmerAI, updateZigZagAI } from './enemyAI/enemySkirmisherAI';

export { triggerEnemyFeint };

/**
 * Updates all 8 enemy AI policies:
 * Feinter, Swarmer, Sniper, Bulwark, ZigZag Dasher, Phase Blinker, Mortar Bomber, and Multi-Phase Stage Boss.
 * Applies Cryo chill slowdowns, Venom DoT ticks, Elite Affixes, Room Mutators, and non-square wall collisions.
 */
export function updateEnemyAISystem(
  world: World,
  pointer: PointerState,
  dt: number,
  ambientOnly = false,
): void {
  const pactStat = getRoomPactSpeedStat(world);
  const mutatorSpeedMult = getRoomEnemySpeedMultiplier(world);
  const mutatorCadenceMult = getRoomEnemyCadenceMultiplier(world);

  for (let i = world.enemies.length - 1; i >= 0; i--) {
    const e = world.enemies[i];
    e.prevX = e.x;
    e.prevY = e.y;
    const player = resolveEnemyTarget(world, e);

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

    // Elite affix periodic behaviors (Berserker <=50% rage, Bastion 4s shield regen)
    updateEliteAffixTick(world, e, dt);

    // Status effects: Cryo chill & Poison DoT
    if (e.freezeTimer > 0) {
      e.freezeTimer = Math.max(0, e.freezeTimer - dt);
      if (Math.random() < 0.16) {
        world.spawnParticles(e.x, e.y, '#7dd3fc', 1, 45, [1.8, 3.2]);
      }
    }
    const pactSpeedMult = pactStat * (1 + world.curses * 0.07) * (e.isBoss ? 1 : mutatorSpeedMult);
    const chillMult = (e.freezeTimer > 0 ? (e.isBoss ? 0.68 : 0.45) : 1.0) * pactSpeedMult;

    if (e.poisonTimer > 0) {
      e.poisonTimer = Math.max(0, e.poisonTimer - dt);
      e.poisonTickAccum += dt;
      if (Math.random() < 0.2) {
        world.spawnParticles(e.x, e.y, '#84cc16', 1, 55, [2, 3.5]);
      }
      if (e.poisonTickAccum >= 0.45 && !(e.isBoss && e.phaseTransitionTimer > 0)) {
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
    const berserkerCadence = e.eliteAffix === 'berserker' && e.eliteTriggered ? ENCOUNTER_CONSTANTS.berserkerCadenceMult : 1.0;
    const eliteCadence = (e.isElite ? 0.78 : 1.0) * berserkerCadence * mutatorCadenceMult;

    if (e.archetype === 'feinter') {
      updateFeinterAI(world, e, pointer, dt, ambientOnly, distToPlayer, angleToPlayer, chillMult, eliteCadence);
    } else if (e.archetype === 'zigzag') {
      updateZigZagAI(world, e, dt, ambientOnly, distToPlayer, angleToPlayer, chillMult);
    } else if (e.archetype === 'blinker') {
      updateBlinkerAI(world, e, player, dt, ambientOnly, angleToPlayer, chillMult, eliteCadence);
    } else if (e.archetype === 'mortar') {
      updateMortarAI(world, e, player, dt, ambientOnly, distToPlayer, angleToPlayer, chillMult, eliteCadence);
    } else if (e.archetype === 'swarmer') {
      updateSwarmerAI(world, e, dt, distToPlayer, angleToPlayer, chillMult);
    } else if (e.archetype === 'sniper') {
      updateSniperAI(world, e, dt, ambientOnly, distToPlayer, angleToPlayer, chillMult, eliteCadence);
    } else if (e.archetype === 'bulwark') {
      updateBulwarkAI(world, e, dt, ambientOnly, distToPlayer, angleToPlayer, chillMult, eliteCadence);
    } else if (e.archetype === 'boss') {
      updateBossAI(world, e, player, dt, ambientOnly, angleToPlayer, chillMult);
    }

    integrateAndResolveEnemyMotion(world, e, dt);
  }
}
