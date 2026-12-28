import { FRIENDLY_WARM_HEX } from '../../data/visualPalette';
import {
  computeCappedHitManaRefund,
  SUSTAIN_CAPS,
} from '../../core/combat/combatCaps';
import { runGuardedProc } from '../../core/combat/procExecutionContext';
import type { EnemyEntity, PlayerEntity } from '../../core/types';
import type { World } from '../../core/World';
import { TAG_SYNERGY_MAP } from '../../data/relics';
import {
  applyExpandedRelicOnHit,
  getExpandedRelicStats,
  hasAnchorRule,
} from '../relicExpandedHooks';
import { scalePassiveProcDamage } from '../weapons/combatCommitmentAndParry';
import { resetWeaponCooldowns } from '../weapons/weaponStats';
import type {
  RelicBounceContext,
  RelicDashContext,
  RelicPrepareShotContext,
} from './relicHookTypes';
import {
  hasTagSynergy,
  spawnChainArc,
  spawnStatusZoneCapped,
  tryConsumeRelicProc,
} from './relicPrimitives';

/**
 * Relics 2.0 & emergent tag-synergy bridge functions invoked by RelicHookRegistry.
 * Stateless and pure-dispatch (zero module-level mutable state).
 */

export function applyPrepareShotExpandedBridge(ctx: RelicPrepareShotContext): void {
  const { player, baseManaCost, plan } = ctx;
  const expanded = getExpandedRelicStats(player);
  if (hasAnchorRule(player, 'no_dash_double_shot')) {
    plan.extraParallel = true;
  }
  if (!plan.overcharged) {
    const bloodCastFree =
      hasAnchorRule(player, 'blood_cast') && player.maxMana > 0 && player.mana / player.maxMana < 0.25;
    plan.free = bloodCastFree;
    plan.manaCost = bloodCastFree ? 0 : Math.max(0, Math.round(baseManaCost * expanded.manaCostMult));
  }
}

export function applyBounceSynergyBridge(ctx: RelicBounceContext): void {
  const { player, proj } = ctx;
  if (!hasTagSynergy(player, 'prismatic_rain')) return;
  const syn = TAG_SYNERGY_MAP.prismatic_rain.params;
  ctx.damageMult *= syn.damageMult;
  const speed = Math.hypot(proj.vx, proj.vy);
  if (speed > 1 && speed < 1400) {
    const boost = Math.min(syn.speedMult, 1400 / speed);
    proj.vx *= boost;
    proj.vy *= boost;
  }
  proj.relicTint = '#fde047';
}

export function applyEnemyHitExpandedAndAffixBridge(
  world: World,
  player: PlayerEntity,
  enemy: EnemyEntity,
  finalDamage: number,
  isCrit: boolean,
): boolean {
  // Relics 2.0 on-hit bridge (freeze, poison, burn)
  applyExpandedRelicOnHit(world, player, enemy);
  if (!Number.isFinite(enemy.hp)) {
    enemy.hp = 0;
  }

  const build = player.buildSnapshot;
  const elem = build?.itemBonuses.elementalApply;
  if (elem) {
    if (elem === 'frost') enemy.freezeTimer = Math.max(enemy.freezeTimer, 1.5);
    else if (elem === 'poison') enemy.poisonTimer = Math.max(enemy.poisonTimer, 2.4);
    else if (elem === 'fire' && tryConsumeRelicProc(world, player, 'affix_burn', 0.25)) {
      spawnStatusZoneCapped(world, {
        kind: 'fire',
        x: enemy.x,
        y: enemy.y,
        radius: 42,
        life: 1.6,
        maxLife: 1.6,
        dps: Math.round(14 * (1 + (player.rpgBonuses?.elementalPotencyPct ?? 0))),
        tickAccum: 0,
        ownerSlot: player.slot,
      });
    }
  }
  if (!isCrit) return false;

  if (hasTagSynergy(player, 'executioner')) {
    const refunded = computeCappedHitManaRefund(player, TAG_SYNERGY_MAP.executioner.params.manaOnCrit, 12, true);
    if (refunded > 0) world.restoreMana(refunded, false);
  }
  if (build && build.critManaRefund > 0) {
    const refunded = computeCappedHitManaRefund(player, build.critManaRefund, 12, true);
    if (refunded > 0) world.restoreMana(refunded, false);
  }
  if (build && build.itemBonuses.critExplosionDmg > 0 && tryConsumeRelicProc(world, player, 'rpg_crit_blast', 0.22)) {
    runGuardedProc(world.runtime.procContext, () => {
      world.detonateExplosion(enemy.x, enemy.y, 76, scalePassiveProcDamage(build.itemBonuses.critExplosionDmg, 8), 0, 'explosive', false);
    });
  }
  if (build && build.itemBonuses.critChainArcs > 0 && tryConsumeRelicProc(world, player, 'rpg_crit_chain', 0.18)) {
    let jumps = build.itemBonuses.critChainArcs;
    runGuardedProc(world.runtime.procContext, () => {
      for (let i = 0; i < world.enemies.length && jumps > 0; i++) {
        const other = world.enemies[i];
        if (other.dying || other.id === enemy.id) continue;
        if (Math.hypot(other.x - enemy.x, other.y - enemy.y) <= 210) {
          jumps -= 1;
          spawnChainArc(world, enemy.x, enemy.y, other.x, other.y, '#c084fc', 3.0, 0.18);
          world.damageEnemy(other, scalePassiveProcDamage(Math.max(10, Math.round(finalDamage * 0.35)), 6), 0, 0, false);
        }
      }
    });
  }
  return true;
}

export function applyExpandedKillBlastBridge(
  world: World,
  player: PlayerEntity,
  enemy: EnemyEntity,
): void {
  const expandedBlast = getExpandedRelicStats(player).onKillExplodeDmg;
  if (expandedBlast > 0 && tryConsumeRelicProc(world, player, 'expanded_kill_blast', 0.18)) {
    runGuardedProc(world.runtime.procContext, () => {
      world.detonateExplosion(enemy.x, enemy.y, 92, scalePassiveProcDamage(expandedBlast, 8), 0, 'explosive', false);
    });
  }
}

export function applyCryoPlagueKillSynergy(
  world: World,
  player: PlayerEntity,
  enemy: EnemyEntity,
): void {
  if (
    (enemy.freezeTimer > 0 || enemy.poisonTimer > 0) &&
    hasTagSynergy(player, 'cryo_plague') &&
    tryConsumeRelicProc(world, player, 'cryo_plague', 0.18)
  ) {
    world.triggerElementalReaction(enemy, enemy.freezeTimer > 0 ? 'thermal_shock' : 'acid_burst');
  }
}

export function applyPlayerDamageAbsorbExpandedBridge(world: World, player: PlayerEntity): boolean {
  if (!hasAnchorRule(player, 'mana_shield') || player.mana < 55) return false;
  player.mana = Math.max(0, player.mana - 55);
  player.invulnTimer = SUSTAIN_CAPS.postHitInvulnSec;
  world.spawnShockwave(player.x, player.y, 64, '#38bdf8', 0.25);
  world.spawnFloatingText(player.x, player.y - 28, 'ESCUDO DE ÉTER (-55 MP)', '#38bdf8', 'callout', 1.02);
  return true;
}

export function applyDashSynergyAndExpandedBridge(ctx: RelicDashContext): void {
  const { world, player, nx, ny } = ctx;

  // Synergy Velocista Fantasma (2× dash): pushback micro-pulse
  if (hasTagSynergy(player, 'phantom_sprinter') && tryConsumeRelicProc(world, player, 'phantom_sprinter', 0.08)) {
    const cfg = TAG_SYNERGY_MAP.phantom_sprinter.params;
    world.spawnShockwave(player.x, player.y, cfg.pulseRadius, '#22d3ee', 0.24);
    runGuardedProc(world.runtime.procContext, () => {
      for (let i = 0; i < world.enemies.length; i++) {
        const e = world.enemies[i];
        if (e.dying) continue;
        const dx = e.x - player.x;
        const dy = e.y - player.y;
        const dist = Math.hypot(dx, dy);
        if (dist <= cfg.pulseRadius + e.radius) {
          const px = dist > 0.1 ? dx / dist : nx;
          const py = dist > 0.1 ? dy / dist : ny;
          world.damageEnemy(e, scalePassiveProcDamage(cfg.pulseDamage, 5), px * cfg.pulseKnockback, py * cfg.pulseKnockback, false);
        }
      }
    });
  }

  // Relics 2.0 dash shockwave
  const expanded = getExpandedRelicStats(player);
  if (expanded.onDashShockDmg > 0 && tryConsumeRelicProc(world, player, 'expanded_dash_shock', 0.12)) {
    const r = 112;
    world.spawnShockwave(player.x, player.y, r, FRIENDLY_WARM_HEX, 0.26);
    runGuardedProc(world.runtime.procContext, () => {
      for (let i = 0; i < world.enemies.length; i++) {
        const e = world.enemies[i];
        if (e.dying) continue;
        if (Math.hypot(e.x - player.x, e.y - player.y) <= r + e.radius) {
          world.damageEnemy(e, scalePassiveProcDamage(expanded.onDashShockDmg, 6), nx * 160, ny * 160, false);
        }
      }
    });
  }

  // Relics 2.0 Anchor Rule hyper_dash_assassin
  if (hasAnchorRule(player, 'hyper_dash_assassin')) {
    resetWeaponCooldowns(player);
    player.relicTempCritTimer = Math.max(player.relicTempCritTimer, 1.6);
  }
}
