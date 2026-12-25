import { FRIENDLY_WARM_HEX, HEAL_HEX } from '../../data/visualPalette';
import { tryConsumeRoomCombatHeal } from '../../core/combat/combatCaps';
import { runGuardedProc } from '../../core/combat/procExecutionContext';
import type { EnemyEntity, PlayerEntity } from '../../core/types';
import type { World } from '../../core/World';
import { RELIC_MAP, TAG_SYNERGY_MAP } from '../../data/relics';
import { getExpandedRelicStats } from '../relicExpandedHooks';
import { scalePassiveProcDamage } from '../weapons/combatCommitmentAndParry';
import { defineRelicHooks, type RelicHooks } from './relicHookTypes';
import {
  canSpawnRelicProjectile,
  hasTagSynergy,
  spawnChainArc,
  spawnStatusZoneCapped,
  tryConsumeRelicProc,
} from './relicPrimitives';

/**
 * Fires visible jagged voltaic arcs jumping between nearby living enemies.
 * Shared between `voltaic_coil` (Relics 1.0) and Relics 2.0 `onHitChainTargets`.
 */
export function fireVoltaicArcs(
  world: World,
  player: PlayerEntity,
  originEnemy: EnemyEntity,
  baseDamage: number,
  procKey: string,
  voltaicStacks: number,
): void {
  const expandedChains = getExpandedRelicStats(player).onHitChainTargets;
  if (voltaicStacks <= 0 && expandedChains <= 0) return;
  if (!tryConsumeRelicProc(world, player, procKey, 0.18)) return;

  const cfg = RELIC_MAP.voltaic_coil.params;
  const extraTargets = hasTagSynergy(player, 'voltaic_storm')
    ? TAG_SYNERGY_MAP.voltaic_storm.params.extraChainTargets
    : 0;
  let jumpsLeft = (voltaicStacks > 0 ? cfg.baseTargets + (voltaicStacks - 1) : 0) + expandedChains + extraTargets;
  const arcDamage = scalePassiveProcDamage(Math.max(cfg.minDamage, Math.round(baseDamage * cfg.damageRatio)), 6);

  let fromX = originEnemy.x;
  let fromY = originEnemy.y;
  const visited = new Set<number>([originEnemy.id]);

  runGuardedProc(world.runtime.procContext, () => {
    while (jumpsLeft > 0) {
      let best: EnemyEntity | null = null;
      let bestDist = cfg.range;
      for (let i = 0; i < world.enemies.length; i++) {
        const e = world.enemies[i];
        if (e.dying || visited.has(e.id)) continue;
        const d = Math.hypot(e.x - fromX, e.y - fromY);
        if (d < bestDist) {
          bestDist = d;
          best = e;
        }
      }
      if (!best) break;
      visited.add(best.id);
      jumpsLeft -= 1;

      spawnChainArc(world, fromX, fromY, best.x, best.y, '#38bdf8', 3.4, 0.2);
      world.spawnParticles(best.x, best.y, '#7dd3fc', 5, 160, [1.8, 3.4]);
      world.damageEnemy(best, arcDamage, 0, 0, false);

      fromX = best.x;
      fromY = best.y;
    }
  });
}

export const GLASS_CANNON_HOOKS: RelicHooks = defineRelicHooks({
  id: 'glass_cannon',
  accumulateStats(_player, stacks, out) {
    const cfg = RELIC_MAP.glass_cannon.params;
    out.damageBonus += stacks * cfg.damageBonus;
    out.extraDamageTaken += stacks * cfg.extraDamageTaken;
    out.critChanceBonus += stacks * cfg.critChanceBonus;
  },
});

export const VOLTAIC_COIL_HOOKS: RelicHooks = defineRelicHooks({
  id: 'voltaic_coil',
  killStage: 'chain',
  onEnemyHit(ctx, stacks) {
    if (!ctx.isCrit) return;
    ctx.voltaicArcsFired = true;
    fireVoltaicArcs(ctx.world, ctx.player, ctx.enemy, ctx.finalDamage, 'voltaic_crit', stacks);
  },
  onEnemyKilled(ctx, stacks) {
    ctx.voltaicArcsFired = true;
    fireVoltaicArcs(ctx.world, ctx.player, ctx.enemy, Math.max(24, ctx.finalDamage), 'voltaic_kill', stacks);
  },
});

export const VOLATILE_CORPSE_HOOKS: RelicHooks = defineRelicHooks({
  id: 'volatile_corpse',
  killStage: 'explosion',
  onEnemyKilled(ctx, stacks) {
    const { world, player, enemy } = ctx;
    if (!tryConsumeRelicProc(world, player, 'volatile_corpse', 0.18)) return;
    ctx.volatileCorpseProcced = true;
    const cfg = RELIC_MAP.volatile_corpse.params;
    const inferno = hasTagSynergy(player, 'sustained_inferno');
    const radiusMult = inferno ? TAG_SYNERGY_MAP.sustained_inferno.params.radiusMult : 1;
    const dmgMult = inferno ? TAG_SYNERGY_MAP.sustained_inferno.params.damageMult : 1;
    const blastRadius = Math.round(cfg.explosionRadius * radiusMult);
    const blastDamage = scalePassiveProcDamage(Math.round((cfg.explosionDamage + (stacks - 1) * 14) * dmgMult), 10);
    runGuardedProc(world.runtime.procContext, () => {
      world.detonateExplosion(enemy.x, enemy.y, blastRadius, blastDamage, 0, 'explosive', false);
    });
    spawnStatusZoneCapped(world, {
      kind: 'fire',
      x: enemy.x,
      y: enemy.y,
      radius: Math.round(cfg.fireRadius * radiusMult),
      life: cfg.fireDuration,
      maxLife: cfg.fireDuration,
      dps: scalePassiveProcDamage(Math.round((cfg.fireDps + (stacks - 1) * 8) * dmgMult), 6),
      tickAccum: 0,
      ownerSlot: player.slot,
    });
  },
});

export const NECROTIC_SPORES_HOOKS: RelicHooks = defineRelicHooks({
  id: 'necrotic_spores',
  killStage: 'status',
  onEnemyKilled({ world, player, enemy }, stacks) {
    if (!tryConsumeRelicProc(world, player, 'necrotic_spores', 0.18)) return;
    const cfg = RELIC_MAP.necrotic_spores.params;
    spawnStatusZoneCapped(world, {
      kind: 'poison',
      x: enemy.x,
      y: enemy.y,
      radius: cfg.zoneRadius + (stacks - 1) * cfg.radiusPerStack,
      life: cfg.zoneDuration,
      maxLife: cfg.zoneDuration,
      ownerSlot: player.slot,
    });
    world.spawnParticles(enemy.x, enemy.y, '#a3e635', 14, 180, [2.2, 4.4]);
  },
});

export const BRITTLE_FROST_HOOKS: RelicHooks = defineRelicHooks({
  id: 'brittle_frost',
  projectileTint: Object.freeze({ color: '#7dd3fc', priority: 1 }),
  projectileHitStage: 'status',
  killStage: 'status',
  getCritMultiplierBonus(_player, enemy) {
    return enemy.freezeTimer > 0 ? RELIC_MAP.brittle_frost.params.critBonusVsFrozen : 0;
  },
  onProjectileHitEnemy({ enemy }, stacks) {
    const freezeDur = RELIC_MAP.brittle_frost.params.freezeSec + (stacks - 1) * 0.6;
    enemy.freezeTimer = Math.max(enemy.freezeTimer, freezeDur);
  },
  onEnemyKilled({ world, player, enemy }, stacks) {
    if (!canSpawnRelicProjectile(world) || !tryConsumeRelicProc(world, player, 'brittle_frost_kill', 0.18)) {
      return;
    }
    const cfg = RELIC_MAP.brittle_frost.params;
    const needleDmg = scalePassiveProcDamage(cfg.needleDamage + (stacks - 1) * 7, 5);
    const baseAngle = world.rngs.combat.range(0, Math.PI * 0.5);
    for (let k = 0; k < cfg.needleCount; k++) {
      if (!canSpawnRelicProjectile(world)) break;
      const a = baseAngle + (k * Math.PI * 2) / cfg.needleCount;
      const needle = world.spawnProjectile({
        owner: 'player',
        kind: 'bolt',
        x: enemy.x + Math.cos(a) * (enemy.radius + 4),
        y: enemy.y + Math.sin(a) * (enemy.radius + 4),
        vx: Math.cos(a) * cfg.needleSpeed,
        vy: Math.sin(a) * cfg.needleSpeed,
        radius: 4.2,
        damage: needleDmg,
        manaRefund: 0,
        maxLife: 0.52,
        pierceLeft: 0,
        bouncesLeft: 0,
        isSplitChild: true,
        relicGen: 1,
        relicTint: '#7dd3fc',
        chainLeft: 0,
        color: '#7dd3fc',
      });
      needle.hitIds.push(enemy.id);
    }
  },
});

export const CRIMSON_FANG_HOOKS: RelicHooks = defineRelicHooks({
  id: 'crimson_fang',
  killStage: 'sustain',
  onEnemyKilled({ world, player }, stacks) {
    const cfg = RELIC_MAP.crimson_fang.params;
    player.relicKills += 1;
    if (player.relicKills < cfg.killsRequired) return;
    player.relicKills = 0;
    if (player.hp < player.maxHp) {
      if (tryConsumeRoomCombatHeal(world, player, cfg.healAmount, '+1 HP (COLMILLO)', HEAL_HEX) > 0) {
        world.spawnParticles(player.x, player.y, HEAL_HEX, 14, 190);
      }
      return;
    }
    if (!tryConsumeRelicProc(world, player, 'crimson_fang_wave', 0.18)) return;
    const waveDmg = scalePassiveProcDamage(cfg.fullHpDamage + (stacks - 1) * 14, 12);
    player.relicTempCritTimer = cfg.tempCritSec + (stacks - 1) * 1.5;
    world.spawnShockwave(player.x, player.y, cfg.fullHpRadius, FRIENDLY_WARM_HEX, 0.34);
    world.spawnFloatingText(player.x, player.y - 36, '¡ONDA CARMESÍ · +15% CRÍT!', '#fbbf24', 'callout', 1.08);
    runGuardedProc(world.runtime.procContext, () => {
      for (let i = 0; i < world.enemies.length; i++) {
        const e = world.enemies[i];
        if (e.dying) continue;
        const dx = e.x - player.x;
        const dy = e.y - player.y;
        const dist = Math.hypot(dx, dy);
        if (dist <= cfg.fullHpRadius + e.radius) {
          const nx = dist > 0.1 ? dx / dist : 1;
          const ny = dist > 0.1 ? dy / dist : 0;
          world.damageEnemy(e, waveDmg, nx * 240, ny * 240, false);
        }
      }
    });
  },
});
