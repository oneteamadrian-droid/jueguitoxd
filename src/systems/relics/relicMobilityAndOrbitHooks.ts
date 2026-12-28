import type { EnemyEntity, PlayerEntity } from '../../core/types';
import { RELIC_MAP, TAG_SYNERGY_MAP } from '../../data/relics';
import { isEchoWavering } from '../echoWavering';
import { isEnemyAutoTargetable, isEnemyPassiveDamageTarget } from '../enemyTargetability';
import { scalePassiveProcDamage } from '../weapons/combatCommitmentAndParry';
import { defineRelicHooks, type RelicHooks } from './relicHookTypes';
import {
  getRelicCount,
  hasTagSynergy,
  MAX_ORBITAL_ORBS,
  spawnChainArc,
  spawnStatusZoneCapped,
  tryConsumeRelicProc,
} from './relicPrimitives';

export function getOrbitalOrbCount(player: PlayerEntity): number {
  const stacks = getRelicCount(player, 'orbital_aegis');
  if (stacks <= 0) return 0;
  return Math.min(MAX_ORBITAL_ORBS, RELIC_MAP.orbital_aegis.params.baseOrbs + (stacks - 1));
}

export function getOrbitalOrbPosition(
  player: PlayerEntity,
  orbIndex: number,
  totalOrbs: number,
): { x: number; y: number } {
  const radius = RELIC_MAP.orbital_aegis.params.orbitRadius;
  const angle = player.relicOrbAngle + (orbIndex * Math.PI * 2) / Math.max(1, totalOrbs);
  return {
    x: player.x + Math.cos(angle) * radius,
    y: player.y + Math.sin(angle) * radius,
  };
}

export const ORBITAL_AEGIS_HOOKS: RelicHooks = defineRelicHooks({
  id: 'orbital_aegis',
  onTick({ world, player, dt }, stacks) {
    if (player.hp <= 0) return;
    const orbCfg = RELIC_MAP.orbital_aegis.params;
    const orbCount = Math.min(MAX_ORBITAL_ORBS, orbCfg.baseOrbs + (stacks - 1));
    const angularSpeed = orbCfg.baseSpeed + (stacks - 1) * orbCfg.speedPerStack;
    player.relicOrbAngle = (player.relicOrbAngle + angularSpeed * dt) % (Math.PI * 2);

    const orbDamage = orbCfg.damage + (stacks - 1) * 6;
    const orbRadius = orbCfg.orbRadius;

    for (let oi = 0; oi < orbCount; oi++) {
      const pos = getOrbitalOrbPosition(player, oi, orbCount);

      // 1. Intercept and destroy enemy projectiles touching the orbital shield
      world.projectiles.forEachActive((proj) => {
        if (proj.owner !== 'enemy') return;
        const dx = proj.x - pos.x;
        const dy = proj.y - pos.y;
        const hitDist = orbRadius + proj.radius + 3;
        if (dx * dx + dy * dy <= hitDist * hitDist) {
          world.spawnParticles(proj.x, proj.y, '#22d3ee', 6, 175, [1.8, 3.6]);
          world.projectiles.release(proj);
        }
      });

      // 2. Contact damage against nearby living enemies (with per-enemy hit cooldown)
      for (let ei = 0; ei < world.enemies.length; ei++) {
        const enemy = world.enemies[ei];
        if (!isEnemyPassiveDamageTarget(enemy) || isEchoWavering(enemy)) continue;
        if ((player.relicOrbHitTimers[enemy.id] ?? 0) > 0) continue;
        const dx = enemy.x - pos.x;
        const dy = enemy.y - pos.y;
        const hitDist = orbRadius + enemy.radius;
        if (dx * dx + dy * dy <= hitDist * hitDist) {
          player.relicOrbHitTimers[enemy.id] = 0.38;
          const dist = Math.hypot(enemy.x - player.x, enemy.y - player.y) || 1;
          const nx = (enemy.x - player.x) / dist;
          const ny = (enemy.y - player.y) / dist;
          world.withPlayer(player, () => {
            world.damageEnemy(enemy, orbDamage, nx * 165, ny * 165, false);
          });
          world.spawnParticles(pos.x, pos.y, '#67e8f9', 5, 140, [1.8, 3.4]);
        }
      }
    }
  },
});

export const NAPALM_TRAIL_HOOKS: RelicHooks = defineRelicHooks({
  id: 'napalm_trail',
  onDash({ world, player, nx, ny }, stacks) {
    if (!tryConsumeRelicProc(world, player, 'napalm_trail', 0.08)) return;
    const inferno = hasTagSynergy(player, 'sustained_inferno');
    const radiusMult = inferno ? TAG_SYNERGY_MAP.sustained_inferno.params.radiusMult : 1;
    const fireDmgMult = inferno ? TAG_SYNERGY_MAP.sustained_inferno.params.damageMult : 1;
    const cfg = RELIC_MAP.napalm_trail.params;
    const emberDps = scalePassiveProcDamage(Math.round((cfg.emberDps + (stacks - 1) * 10) * fireDmgMult), 6);
    for (let i = 0; i < cfg.emberCount; i++) {
      const dist = i * cfg.emberSpacing;
      spawnStatusZoneCapped(world, {
        kind: 'fire',
        x: player.x - nx * dist,
        y: player.y - ny * dist,
        radius: Math.round(cfg.emberRadius * radiusMult),
        life: cfg.emberDuration,
        maxLife: cfg.emberDuration,
        dps: emberDps,
        tickAccum: 0,
        ownerSlot: player.slot,
      });
    }
    world.spawnParticles(player.x, player.y, '#fb923c', 12, 185, [2.2, 4.6]);
  },
});

export const SPECTRAL_STEP_HOOKS: RelicHooks = defineRelicHooks({
  id: 'spectral_step',
  onDash({ world, player }, stacks) {
    if (!tryConsumeRelicProc(world, player, 'spectral_step', 0.08)) return;
    const cfg = RELIC_MAP.spectral_step.params;
    const radius = cfg.radius + (stacks - 1) * 16;
    const dmg = scalePassiveProcDamage(cfg.damage + (stacks - 1) * 7, 5);
    const manaGain = Math.round(player.maxMana * cfg.manaRestorePct);
    world.restoreMana(manaGain, true);
    world.spawnShockwave(player.x, player.y, radius, '#a3e635', 0.24);
    for (let i = 0; i < world.enemies.length; i++) {
      const e = world.enemies[i];
      if (!isEnemyAutoTargetable(e) || isEchoWavering(e)) continue;
      if (Math.hypot(e.x - player.x, e.y - player.y) <= radius + e.radius) {
        e.poisonTimer = Math.max(e.poisonTimer, cfg.poisonSec);
        world.damageEnemy(e, dmg, 0, 0, false);
      }
    }
  },
});

export const OVERCHARGED_PARRY_HOOKS: RelicHooks = defineRelicHooks({
  id: 'overcharged_parry',
  onMeleeDeflect({ world, player, deflectedCount }, stacks) {
    if (deflectedCount <= 0) return;
    const cfg = RELIC_MAP.overcharged_parry.params;
    const cdCut = cfg.abilityCdReductionSec + (stacks - 1) * 1.5;
    player.abilityCooldownTimer = Math.max(0, player.abilityCooldownTimer - cdCut);

    if (!tryConsumeRelicProc(world, player, 'overcharged_parry', 0.1)) return;
    const radius = cfg.shockRadius + (stacks - 1) * 22;
    const dmg = cfg.shockDamage + (stacks - 1) * 12;
    world.spawnShockwave(player.x, player.y, radius, '#a855f7', 0.34);
    world.spawnFloatingText(player.x, player.y - 46, '¡PARRY SOBRECARGADO!', '#c084fc', 'callout', 1.08);

    for (let i = 0; i < world.enemies.length; i++) {
      const e = world.enemies[i];
      if (!isEnemyAutoTargetable(e) || isEchoWavering(e)) continue;
      const dx = e.x - player.x;
      const dy = e.y - player.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= radius + e.radius) {
        const nx = dist > 0.1 ? dx / dist : 1;
        const ny = dist > 0.1 ? dy / dist : 0;
        world.damageEnemy(e, dmg, nx * 280, ny * 280, false);
      }
    }
  },
});

export const MIDAS_SPARK_HOOKS: RelicHooks = defineRelicHooks({
  id: 'midas_spark',
  accumulateStats(_player, stacks, out) {
    out.goldBonus += stacks * RELIC_MAP.midas_spark.params.goldBonus;
  },
  onGoldPickup({ world, player, originX, originY }, stacks) {
    if (!tryConsumeRelicProc(world, player, 'midas_spark', 0.08)) return;
    const cfg = RELIC_MAP.midas_spark.params;
    let nearest: EnemyEntity | null = null;
    let bestDist = cfg.sparkRange;
    for (let i = 0; i < world.enemies.length; i++) {
      const e = world.enemies[i];
      if (!isEnemyAutoTargetable(e) || isEchoWavering(e)) continue;
      const d = Math.hypot(e.x - originX, e.y - originY);
      if (d < bestDist) {
        bestDist = d;
        nearest = e;
      }
    }
    if (!nearest) return;

    const dmg = scalePassiveProcDamage(cfg.sparkDamage + (stacks - 1) * 10, 6);
    spawnChainArc(world, originX, originY, nearest.x, nearest.y, '#facc15', 3.2, 0.22);
    world.spawnParticles(nearest.x, nearest.y, '#fde047', 8, 190, [2, 4]);
    world.withPlayer(player, () => {
      world.damageEnemy(nearest, dmg, 0, 0, false);
    });
  },
});
