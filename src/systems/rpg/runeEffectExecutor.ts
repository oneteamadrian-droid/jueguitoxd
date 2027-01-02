/**
 * Socketed Rune Effect Executor:
 * Executes the 18 rule-altering socketed Runes under shared ICD, proc-cap, and re-entrancy guards.
 * Headless deterministic TypeScript (SeededRng only, zero DOM).
 */
import { isPlayerRegenShieldPaused, PROC_AND_CADENCE_CAPS } from '../../core/combat/combatCaps';
import type { CompiledSocketedRune } from '../../core/rpg/buildSynergyMatrix';
import { computeBuildCombatSnapshot } from '../../core/rpg/rpgBuilds';
import type { EnemyEntity, PlayerEntity } from '../../core/types';
import type { World } from '../../core/World';
import { EQUIPMENT_BALANCE } from '../../data/balance';
import { breakOverchargeShieldOnCounter } from '../enemyAI/eliteActiveAffixes';
import { scalePassiveProcDamage } from '../weapons/combatCommitmentAndParry';
import { profileOf } from '../../core/rpg/squadLoadout';

export interface RuneCombatContext {
  enemy?: EnemyEntity;
  dirX?: number;
  dirY?: number;
  isCrit?: boolean;
  finalDamage?: number;
}

export interface RuneExecHelpers {
  tryConsumeProc: (player: PlayerEntity, key: string, cooldownSec: number) => boolean;
  runGuarded: (fn: () => void) => void;
}

export function findNearestLivingEnemy(
  world: World,
  x: number,
  y: number,
  maxRange: number,
  excludeId?: number,
): EnemyEntity | null {
  let best: EnemyEntity | null = null;
  let bestDist = maxRange;
  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    if (e.dying || e.id === excludeId) continue;
    const d = Math.hypot(e.x - x, e.y - y);
    if (d < bestDist) {
      bestDist = d;
      best = e;
    }
  }
  return best;
}

export function findApexLivingEnemy(world: World, excludeId?: number): EnemyEntity | null {
  let best: EnemyEntity | null = null;
  let bestScore = -1;
  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    if (e.dying || e.id === excludeId) continue;
    const score = e.hp + (e.isBoss ? 10_000 : e.isElite ? 2_000 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = e;
    }
  }
  return best;
}

export function spawnCappedRuneZone(
  world: World,
  player: PlayerEntity,
  kind: 'fire' | 'poison' | 'cryo',
  x: number,
  y: number,
  radius: number,
  life: number,
  dps: number,
): void {
  if (world.statusZones.length >= 16) world.statusZones.shift();
  world.statusZones.push({
    id: world.allocId(),
    kind,
    x,
    y,
    radius,
    life,
    maxLife: life,
    dps,
    tickAccum: 0,
    ownerSlot: player.slot,
  });
}

export function spawnCappedRuneArc(world: World, x1: number, y1: number, x2: number, y2: number, color: string): void {
  if (world.chainArcs.length >= PROC_AND_CADENCE_CAPS.maxChainArcs) world.chainArcs.shift();
  world.chainArcs.push({ x1, y1, x2, y2, life: 0.2, maxLife: 0.2, color, width: 3.0 });
}

export function spawnRuneRicochetBolt(
  world: World,
  player: PlayerEntity,
  angle: number,
  damage: number,
  color: string,
  excludeEnemyId?: number,
): void {
  const p = world.spawnProjectile({
    owner: 'player', kind: 'bolt', x: player.x + Math.cos(angle) * 14, y: player.y + Math.sin(angle) * 14,
    vx: Math.cos(angle) * 760, vy: Math.sin(angle) * 760, radius: 4.5, damage: Math.max(8, Math.round(damage)),
    manaRefund: 0, maxLife: 0.72, pierceLeft: 0, bouncesLeft: 2, isSplitChild: true, relicGen: 1, color,
  });
  if (excludeEnemyId !== undefined) p.hitIds.push(excludeEnemyId);
}

export function executeSocketedRuneEffect(
  world: World,
  player: PlayerEntity,
  sr: CompiledSocketedRune,
  ctx: RuneCombatContext,
  h: RuneExecHelpers,
): void {
  const def = sr.def;
  const eleBoost = 1 + (player.buildSnapshot?.elementalPotencyPct ?? player.rpgBonuses?.elementalPotencyPct ?? 0);
  const ox = ctx.enemy?.x ?? player.x;
  const oy = ctx.enemy?.y ?? player.y;
  const key = `rune:${sr.sourceUid}:${def.id}`;

  switch (def.effectKind) {
    case 'cinder_flare': {
      if (!ctx.enemy || ctx.enemy.dying || ((ctx.enemy.burnTimer ?? 0) <= 0 && !ctx.isCrit)) return;
      if (!h.tryConsumeProc(player, key, sr.cooldownSec)) return;
      h.runGuarded(() => {
        const rad = def.radius ?? 88;
        world.spawnShockwave(ox, oy, rad, '#f97316', 0.25);
        for (const e of world.enemies) {
          if (!e.dying && Math.hypot(e.x - ox, e.y - oy) <= rad + e.radius) {
            e.burnTimer = Math.max(e.burnTimer ?? 0, 3.0);
            e.fractureTimer = Math.max(e.fractureTimer ?? 0, 2.5);
            world.damageEnemy(e, scalePassiveProcDamage(Math.round(def.value * eleBoost), 6), 0, 0, false);
          }
        }
      });
      break;
    }
    case 'pyre_dash_zone': {
      if (!h.tryConsumeProc(player, key, sr.cooldownSec)) return;
      h.runGuarded(() =>
        spawnCappedRuneZone(world, player, 'fire', player.x, player.y, def.radius ?? 82, def.durationSec ?? 2.6, scalePassiveProcDamage(Math.round(def.value * eleBoost), 5)),
      );
      break;
    }
    case 'corrosive_shield_strip': {
      if (!ctx.enemy || ctx.enemy.dying || (ctx.enemy.shield <= 0 && !ctx.enemy.activeAffixState?.activeWindow)) return;
      if (!h.tryConsumeProc(player, key, sr.cooldownSec)) return;
      h.runGuarded(() => {
        const e = ctx.enemy!;
        e.poisonTimer = Math.max(e.poisonTimer, def.durationSec ?? 3.0);
        if (e.shield > 0) e.shield = Math.max(0, e.shield - Math.round(def.value * 1.4));
        breakOverchargeShieldOnCounter(world, e);
      });
      break;
    }
    case 'blight_spore_burst': {
      if (!ctx.enemy || ctx.enemy.poisonTimer <= 0 || !h.tryConsumeProc(player, key, sr.cooldownSec)) return;
      h.runGuarded(() => {
        const rad = def.radius ?? 108;
        world.spawnShockwave(ox, oy, rad, '#84cc16', 0.26);
        for (const e of world.enemies) {
          if (!e.dying && e.id !== ctx.enemy!.id && Math.hypot(e.x - ox, e.y - oy) <= rad + e.radius) {
            e.poisonTimer = Math.max(e.poisonTimer, def.durationSec ?? 3.2);
            e.fractureTimer = Math.max(e.fractureTimer ?? 0, 2.5);
            world.damageEnemy(e, scalePassiveProcDamage(Math.round(def.value * eleBoost), 6), 0, 0, false);
          }
        }
      });
      break;
    }
    case 'glacial_counter_pulse': {
      if (!h.tryConsumeProc(player, key, sr.cooldownSec)) return;
      h.runGuarded(() => {
        const rad = def.radius ?? 132;
        world.spawnShockwave(player.x, player.y, rad, '#38bdf8', 0.28);
        player.dashCooldownTimer = Math.max(0, player.dashCooldownTimer - 0.5);
        for (const e of world.enemies) {
          if (!e.dying && Math.hypot(e.x - player.x, e.y - player.y) <= rad + e.radius) {
            e.freezeTimer = Math.max(e.freezeTimer, def.durationSec ?? 2.0);
            world.damageEnemy(e, scalePassiveProcDamage(Math.round(def.value * eleBoost), 6), 0, 0, false);
          }
        }
      });
      break;
    }
    case 'cryo_shatter_refund': {
      if (!ctx.enemy || ctx.enemy.dying || ctx.enemy.freezeTimer <= 0 || !ctx.isCrit) return;
      if (!h.tryConsumeProc(player, key, sr.cooldownSec)) return;
      h.runGuarded(() => {
        const rad = def.radius ?? 96;
        world.spawnShockwave(ox, oy, rad, '#7dd3fc', 0.26);
        world.restoreMana(10, false);
        for (const e of world.enemies) {
          if (!e.dying && Math.hypot(e.x - ox, e.y - oy) <= rad + e.radius) {
            world.damageEnemy(e, scalePassiveProcDamage(Math.round(def.value * eleBoost), 6), 0, 0, false);
          }
        }
      });
      break;
    }
    case 'mobile_volt_arc': {
      if ((player.pressureLevel ?? 0) >= 0.25) return;
      const target = findNearestLivingEnemy(world, player.x, player.y, def.radius ?? 195);
      if (!target || !h.tryConsumeProc(player, key, sr.cooldownSec)) return;
      h.runGuarded(() => {
        spawnCappedRuneArc(world, player.x, player.y, target.x, target.y, '#22d3ee');
        world.damageEnemy(target, scalePassiveProcDamage(Math.round(def.value * eleBoost), 6), 0, 0, false);
      });
      break;
    }
    case 'kill_storm_relay': {
      const target = findNearestLivingEnemy(world, ox, oy, def.radius ?? 215, ctx.enemy?.id);
      if (!h.tryConsumeProc(player, key, sr.cooldownSec)) return;
      h.runGuarded(() => {
        player.classSkillCooldownTimer = Math.max(0, (player.classSkillCooldownTimer ?? 0) - 0.6);
        if (target) {
          spawnCappedRuneArc(world, ox, oy, target.x, target.y, '#a855f7');
          world.damageEnemy(target, scalePassiveProcDamage(Math.round(def.value * eleBoost), 6), 0, 0, false);
        }
      });
      break;
    }
    case 'kinetic_prism_shard': {
      if (!h.tryConsumeProc(player, key, sr.cooldownSec)) return;
      h.runGuarded(() => spawnRuneRicochetBolt(world, player, player.aimAngle, scalePassiveProcDamage(def.value, 6), '#fde047'));
      break;
    }
    case 'dash_flank_shards': {
      if (!h.tryConsumeProc(player, key, sr.cooldownSec)) return;
      h.runGuarded(() => {
        const base = ctx.dirX !== undefined && ctx.dirY !== undefined ? Math.atan2(ctx.dirY, ctx.dirX) : player.aimAngle;
        spawnRuneRicochetBolt(world, player, base + Math.PI * 0.5, scalePassiveProcDamage(def.value, 6), '#facc15');
        spawnRuneRicochetBolt(world, player, base - Math.PI * 0.5, scalePassiveProcDamage(def.value, 6), '#facc15');
      });
      break;
    }
    case 'mark_apex_target': {
      const apex = findApexLivingEnemy(world);
      if (!apex || !h.tryConsumeProc(player, key, sr.cooldownSec)) return;
      h.runGuarded(() => { apex.markTimer = Math.max(apex.markTimer ?? 0, def.durationSec ?? 5.0); });
      break;
    }
    case 'verdict_crit_strike': {
      if (!ctx.enemy || ctx.enemy.dying || !ctx.isCrit) return;
      if ((ctx.enemy.markTimer ?? 0) <= 0 && (ctx.enemy.fractureTimer ?? 0) <= 0) return;
      if (!h.tryConsumeProc(player, key, sr.cooldownSec)) return;
      h.runGuarded(() => {
        world.restoreMana(8, false);
        world.damageEnemy(ctx.enemy!, Math.round(def.value), 0, 0, false);
      });
      break;
    }
    case 'mobile_phase_reflex': {
      if ((player.pressureLevel ?? 0) >= 0.35 || !h.tryConsumeProc(player, key, sr.cooldownSec)) return;
      h.runGuarded(() => {
        player.hyperReflexTimer = Math.max(player.hyperReflexTimer, def.durationSec ?? 1.0);
        world.restoreMana(def.value, false);
      });
      break;
    }
    case 'clear_tempo_reset': {
      if (!h.tryConsumeProc(player, key, sr.cooldownSec)) return;
      h.runGuarded(() => {
        player.classSkillCooldownTimer = Math.max(0, (player.classSkillCooldownTimer ?? 0) - def.value);
        player.abilityCooldownTimer = Math.max(0, player.abilityCooldownTimer - def.value);
        player.dashCooldownTimer = 0;
      });
      break;
    }
    case 'enter_ambush_mark': {
      if (!h.tryConsumeProc(player, key, sr.cooldownSec)) return;
      h.runGuarded(() => {
        player.equipmentStealthTimer = Math.max(player.equipmentStealthTimer ?? 0, def.durationSec ?? 2.0);
        const foe = findNearestLivingEnemy(world, player.x, player.y, 900);
        if (foe) foe.markTimer = Math.max(foe.markTimer ?? 0, 4.0);
        player.buildSnapshot = computeBuildCombatSnapshot(player, profileOf(world, player));
      });
      break;
    }
    case 'kill_phantom_veil': {
      if (!ctx.enemy || ((ctx.enemy.markTimer ?? 0) <= 0 && (ctx.enemy.bleedTimer ?? 0) <= 0)) return;
      if (!h.tryConsumeProc(player, key, sr.cooldownSec)) return;
      h.runGuarded(() => {
        player.equipmentStealthTimer = Math.max(player.equipmentStealthTimer ?? 0, def.durationSec ?? 1.4);
        world.restoreMana(def.value, false);
        player.buildSnapshot = computeBuildCombatSnapshot(player, profileOf(world, player));
      });
      break;
    }
    case 'damage_riposte_fracture': {
      if (!h.tryConsumeProc(player, key, sr.cooldownSec)) return;
      h.runGuarded(() => {
        const rad = def.radius ?? 138;
        world.spawnShockwave(player.x, player.y, rad, '#2ea893', 0.28);
        for (const e of world.enemies) {
          if (e.dying) continue;
          const dx = e.x - player.x, dy = e.y - player.y, d = Math.hypot(dx, dy);
          if (d <= rad + e.radius) {
            e.fractureTimer = Math.max(e.fractureTimer ?? 0, 3.5);
            world.damageEnemy(e, def.value, (d > 0.1 ? dx / d : 1) * 220, (d > 0.1 ? dy / d : 0) * 220, false);
          }
        }
      });
      break;
    }
    case 'clear_aegis_temper': {
      if (isPlayerRegenShieldPaused(player) || !h.tryConsumeProc(player, key, sr.cooldownSec)) return;
      h.runGuarded(() => {
        player.equipmentShieldCharges = EQUIPMENT_BALANCE.maxGearShieldCharges;
        player.equipmentShieldRegenTimer = 0;
        world.restoreMana(def.value, false);
      });
      break;
    }
  }
}
