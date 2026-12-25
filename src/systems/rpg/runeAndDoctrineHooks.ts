/**
 * Multi-Source Build Doctrine & Rune Combat Coordinator:
 * - Connects socketed Runes (`runeEffectExecutor.ts`) & 6 Build Doctrines to equipment events + EventBus
 * - Enforces ICD >= 0.45s, shared <= 4 procs/tick, re-entrancy guard, `world.damageEnemy` caps,
 *   `tryConsumeRoomCombatHeal`, and deterministic SeededRng drops of `craftMaterials` & Runes.
 * Headless deterministic TypeScript (SeededRng only, zero DOM).
 */
import { tryConsumeRoomCombatHeal } from '../../core/combat/combatCaps';
import {
  runGuardedProc,
  tickProcCooldowns,
  tryConsumeUnifiedProc,
} from '../../core/combat/procExecutionContext';
import {
  grantCraftMaterials,
  grantRuneToInventory,
  rollDeterministicRuneDrop,
} from '../../core/rpg/blacksmithCrafting';
import { computeBuildSynergyMatrix, type BuildSynergyMatrix } from '../../core/rpg/buildSynergyMatrix';
import { updateCachedRpgProfile } from '../../core/rpg/rpgPersistence';
import type { PlayerEntity } from '../../core/types';
import type { World } from '../../core/World';
import { EQUIPMENT_BALANCE } from '../../data/balance';
import type { EquipmentTriggerEvent } from '../../data/equipment';
import { RUNE_MAP, type DoctrineId } from '../../data/runes';
import { resolveBlacksmithSlagDrop } from '../riftPressureRuntime';
import { scalePassiveProcDamage } from '../weapons/combatCommitmentAndParry';
import {
  executeSocketedRuneEffect,
  findApexLivingEnemy,
  findNearestLivingEnemy,
  spawnCappedRuneArc,
  spawnCappedRuneZone,
  spawnRuneRicochetBolt,
  type RuneCombatContext,
} from './runeEffectExecutor';

export interface RuneDoctrineRuntimeState {
  cds: Record<string, number>;
  riposteWindowTimer: number;
  mobileDashCounter: number;
  arcOverchargeShots: number;
  plagueKillCounter: number;
  prevClassSkillCd: number;
}

const boundWorlds = new WeakSet<World>();

function getRuntime(player: PlayerEntity): RuneDoctrineRuntimeState {
  if (!player.runeDoctrineState) {
    player.runeDoctrineState = {
      cds: {},
      riposteWindowTimer: 0,
      mobileDashCounter: 0,
      arcOverchargeShots: 0,
      plagueKillCounter: 0,
      prevClassSkillCd: player.classSkillCooldownTimer ?? 0,
    };
  }
  return player.runeDoctrineState;
}

function getMatrix(world: World, player: PlayerEntity): BuildSynergyMatrix {
  return (
    player.buildSnapshot?.synergyMatrix ??
    computeBuildSynergyMatrix({
      profile: world.rpgProfile,
      activeWeapon: player.activeWeapon,
      unlockedWeapons: player.unlockedWeapons,
      relics: player.relics,
    })
  );
}

function getDoctrineTier(matrix: BuildSynergyMatrix, id: DoctrineId): 0 | 1 | 2 | 3 {
  for (let i = 0; i < matrix.activeDoctrines.length; i++) {
    if (matrix.activeDoctrines[i].id === id) return matrix.activeDoctrines[i].activeTier;
  }
  return 0;
}

function tryConsumeProc(world: World, player: PlayerEntity, key: string, cooldownSec: number): boolean {
  return tryConsumeUnifiedProc(
    world.runtime.procContext,
    player.slot,
    key,
    Math.max(EQUIPMENT_BALANCE.minTriggerCooldownSec, cooldownSec),
  );
}

function runGuarded(world: World, fn: () => void): void {
  runGuardedProc(world.runtime.procContext, fn);
}

function executeDoctrinesForEvent(
  world: World,
  player: PlayerEntity,
  event: EquipmentTriggerEvent,
  ctx: RuneCombatContext,
): void {
  const matrix = getMatrix(world, player);
  if (matrix.activeDoctrines.length === 0) return;
  const rt = getRuntime(player);
  const eleBoost = 1 + (player.buildSnapshot?.elementalPotencyPct ?? player.rpgBonuses?.elementalPotencyPct ?? 0);

  const riposteTier = getDoctrineTier(matrix, 'doctrine_riposte_vanguard');
  const cascadeTier = getDoctrineTier(matrix, 'doctrine_elemental_cascade');
  const verdictTier = getDoctrineTier(matrix, 'doctrine_verdict_execution');
  const flowTier = getDoctrineTier(matrix, 'doctrine_kinetic_flow');
  const plagueTier = getDoctrineTier(matrix, 'doctrine_plague_crucible');
  const arcTier = getDoctrineTier(matrix, 'doctrine_arc_conductor');
  const consume = (key: string, cd: number) => tryConsumeProc(world, player, key, cd);
  const guarded = (fn: () => void) => runGuarded(world, fn);

  if (event === 'onDash') {
    if (riposteTier >= 1) rt.riposteWindowTimer = Math.max(rt.riposteWindowTimer, 2.0);
    if (flowTier >= 1 && (player.pressureLevel ?? 0) < 0.3) {
      if (consume('doc:flow:t1', 1.2)) {
        guarded(() => {
          const base = ctx.dirX !== undefined && ctx.dirY !== undefined ? Math.atan2(ctx.dirY, ctx.dirX) : player.aimAngle;
          spawnRuneRicochetBolt(world, player, base - 0.3, scalePassiveProcDamage(20, 6), '#38bdf8');
          spawnRuneRicochetBolt(world, player, base + 0.3, scalePassiveProcDamage(20, 6), '#38bdf8');
        });
      }
      if (flowTier >= 2) {
        rt.mobileDashCounter += 1;
        if (rt.mobileDashCounter >= 2 && consume('doc:flow:t2', 1.0)) {
          rt.mobileDashCounter = 0;
          player.classSkillCooldownTimer = Math.max(0, (player.classSkillCooldownTimer ?? 0) - 1.0);
          world.restoreMana(12, false);
        }
      }
    }
  }

  if (event === 'onFire' && arcTier >= 2 && rt.arcOverchargeShots > 0) {
    const target = findNearestLivingEnemy(world, player.x, player.y, 260);
    if (target && consume('doc:arc:t2', 0.5)) {
      rt.arcOverchargeShots -= 1;
      guarded(() => {
        spawnCappedRuneArc(world, player.x, player.y, target.x, target.y, '#22d3ee');
        world.damageEnemy(target, scalePassiveProcDamage(Math.round(24 * eleBoost), 8), 0, 0, false);
      });
    }
  }

  if (event === 'onHit' && ctx.enemy && !ctx.enemy.dying) {
    const e = ctx.enemy;
    if (riposteTier >= 1 && rt.riposteWindowTimer > 0 && consume('doc:riposte:t1', 1.2)) {
      rt.riposteWindowTimer = 0;
      guarded(() => {
        e.fractureTimer = Math.max(e.fractureTimer ?? 0, 3.5);
        world.spawnShockwave(e.x, e.y, 96, '#2ea893', 0.24);
        world.damageEnemy(e, 28, 0, 0, false);
      });
    }
    if (cascadeTier >= 2 && ((e.burnTimer ?? 0) > 0 || e.freezeTimer > 0) && consume('doc:cascade:t2', 1.2)) {
      guarded(() => {
        world.restoreMana(10, false);
        world.spawnShockwave(e.x, e.y, 95, '#a855f7', 0.25);
        for (const o of world.enemies) {
          if (!o.dying && Math.hypot(o.x - e.x, o.y - e.y) <= 95 + o.radius) world.damageEnemy(o, scalePassiveProcDamage(Math.round(24 * eleBoost), 8), 0, 0, false);
        }
      });
    }
    if (verdictTier >= 1 && ctx.isCrit && ((e.markTimer ?? 0) > 0 || (e.fractureTimer ?? 0) > 0) && consume('doc:verdict:t1', 0.9)) {
      guarded(() => { world.restoreMana(8, false); world.damageEnemy(e, scalePassiveProcDamage(26, 8), 0, 0, false); });
    }
    if (verdictTier >= 3 && ctx.isCrit && e.hp / Math.max(1, e.maxHp) <= 0.45 && consume('doc:verdict:t3', 1.4)) {
      guarded(() => { e.fractureTimer = Math.max(e.fractureTimer ?? 0, 3.5); world.damageEnemy(e, scalePassiveProcDamage(34, 10), 0, 0, false); });
    }
    if (flowTier >= 3 && ctx.isCrit && (player.pressureLevel ?? 0) < 0.25 && consume('doc:flow:t3', 0.9)) {
      guarded(() => spawnRuneRicochetBolt(world, player, player.aimAngle, scalePassiveProcDamage(22, 7), '#38bdf8', e.id));
    }
    if (plagueTier >= 1 && e.poisonTimer > 0 && (ctx.isCrit || (e.burnTimer ?? 0) > 0) && consume('doc:plague:t1', 1.2)) {
      guarded(() => {
        world.spawnShockwave(e.x, e.y, 92, '#84cc16', 0.26);
        for (const o of world.enemies) {
          if (!o.dying && Math.hypot(o.x - e.x, o.y - e.y) <= 92 + o.radius) world.damageEnemy(o, scalePassiveProcDamage(Math.round(22 * eleBoost), 7), 0, 0, false);
        }
      });
    }
    if (arcTier >= 1 && ctx.isCrit && consume('doc:arc:t1', 0.95)) {
      guarded(() => {
        const hop1 = findNearestLivingEnemy(world, e.x, e.y, 210, e.id);
        if (hop1) {
          spawnCappedRuneArc(world, e.x, e.y, hop1.x, hop1.y, '#22d3ee');
          world.damageEnemy(hop1, scalePassiveProcDamage(Math.round(22 * eleBoost), 7), 0, 0, false);
        }
      });
    }
  }

  if (event === 'onKill' && ctx.enemy) {
    const e = ctx.enemy;
    if (verdictTier >= 2 && (e.markTimer ?? 0) > 0 && consume('doc:verdict:t2', 0.9)) {
      guarded(() => {
        const nextApex = findApexLivingEnemy(world, e.id);
        if (nextApex) nextApex.markTimer = Math.max(nextApex.markTimer ?? 0, 4.5);
        player.equipmentStealthTimer = Math.max(player.equipmentStealthTimer ?? 0, 1.2);
      });
    }
    if (plagueTier >= 2 && e.poisonTimer > 0 && consume('doc:plague:t2', 0.9)) {
      guarded(() => {
        for (const o of world.enemies) {
          if (!o.dying && o.id !== e.id && Math.hypot(o.x - e.x, o.y - e.y) <= 130 + o.radius) {
            o.poisonTimer = Math.max(o.poisonTimer, 3.0);
            if (o.shield > 0) o.shield = Math.max(0, Math.round(o.shield * 0.7));
          }
        }
      });
    }
    if (plagueTier >= 3 && e.poisonTimer > 0) {
      world.restoreMana(10, false);
      rt.plagueKillCounter += 1;
      if (rt.plagueKillCounter >= 4 && consume('doc:plague:t3', 4.0)) {
        rt.plagueKillCounter = 0;
        tryConsumeRoomCombatHeal(world, player, 1, '+1 HP (CRISOL)', '#84cc16');
      }
    }
    if (arcTier >= 3 && consume('doc:arc:t3', 1.2)) {
      guarded(() => {
        player.classSkillCooldownTimer = Math.max(0, (player.classSkillCooldownTimer ?? 0) - 0.8);
        world.spawnShockwave(e.x, e.y, 110, '#22d3ee', 0.25);
        for (const o of world.enemies) {
          if (!o.dying && o.id !== e.id && Math.hypot(o.x - e.x, o.y - e.y) <= 110 + o.radius) {
            world.damageEnemy(o, scalePassiveProcDamage(Math.round(22 * eleBoost), 7), 0, 0, false);
          }
        }
      });
    }
  }
}

export function onRuneAndDoctrineClassSkillUsed(world: World, player: PlayerEntity): void {
  const matrix = getMatrix(world, player);
  const rt = getRuntime(player);
  if (getDoctrineTier(matrix, 'doctrine_elemental_cascade') >= 1 && tryConsumeProc(world, player, 'doc:cascade:t1', 1.0)) {
    runGuarded(world, () => {
      const t = findNearestLivingEnemy(world, player.x, player.y, 290);
      if (t) {
        t.burnTimer = Math.max(t.burnTimer ?? 0, 3.0);
        t.freezeTimer = Math.max(t.freezeTimer, 1.5);
        spawnCappedRuneArc(world, player.x, player.y, t.x, t.y, '#a855f7');
        world.damageEnemy(t, 24, 0, 0, false);
      }
    });
  }
  if (getDoctrineTier(matrix, 'doctrine_arc_conductor') >= 2) {
    rt.arcOverchargeShots = Math.min(2, rt.arcOverchargeShots + 2);
  }
  if (getDoctrineTier(matrix, 'doctrine_riposte_vanguard') >= 3 && tryConsumeProc(world, player, 'doc:riposte:t3', 2.0)) {
    runGuarded(world, () => {
      for (const e of world.enemies) {
        if (!e.dying && e.shield > 0 && Math.hypot(e.x - player.x, e.y - player.y) <= 230 + e.radius) {
          e.shield = Math.max(0, Math.round(e.shield * 0.5));
        }
      }
      tryConsumeRoomCombatHeal(world, player, 1, '+1 HP (CONTRAGOLPE)', '#2ea893');
    });
  }
}

export function ensureRuneDoctrineEventBusBound(world: World): void {
  if (boundWorlds.has(world)) return;
  boundWorlds.add(world);

  world.bus.on('shieldBroken', ({ enemyId, x, y }) => {
    const p = world.player;
    if (!p || p.hp <= 0) return;
    const m = getMatrix(world, p);
    if (getDoctrineTier(m, 'doctrine_riposte_vanguard') >= 2 && tryConsumeProc(world, p, 'doc:riposte:t2', 1.0)) {
      p.classSkillCooldownTimer = Math.max(0, (p.classSkillCooldownTimer ?? 0) - 1.2);
      p.hyperReflexTimer = Math.max(p.hyperReflexTimer, 1.0);
    }
    if (getDoctrineTier(m, 'doctrine_arc_conductor') >= 1 && tryConsumeProc(world, p, 'doc:arc:shield', 0.95)) {
      runGuarded(world, () => {
        const foe = findNearestLivingEnemy(world, x, y, 220, enemyId);
        if (foe) { spawnCappedRuneArc(world, x, y, foe.x, foe.y, '#22d3ee'); world.damageEnemy(foe, 26, 0, 0, false); }
      });
    }
    if (getDoctrineTier(m, 'doctrine_verdict_execution') >= 3 && tryConsumeProc(world, p, 'doc:verdict:shield', 1.4)) {
      const broken = world.enemies.find((e) => e.id === enemyId && !e.dying);
      if (broken) { broken.fractureTimer = Math.max(broken.fractureTimer ?? 0, 3.5); runGuarded(world, () => world.damageEnemy(broken, 30, 0, 0, false)); }
    }
  });

  world.bus.on('meleeSwung', ({ deflected }) => {
    const p = world.player;
    if (!p || p.hp <= 0 || deflected <= 0) return;
    const tier = getDoctrineTier(getMatrix(world, p), 'doctrine_riposte_vanguard');
    if (tier >= 1) getRuntime(p).riposteWindowTimer = Math.max(getRuntime(p).riposteWindowTimer, 2.0);
    if (tier >= 2 && tryConsumeProc(world, p, 'doc:riposte:parry', 1.0)) {
      p.classSkillCooldownTimer = Math.max(0, (p.classSkillCooldownTimer ?? 0) - 1.2);
      p.hyperReflexTimer = Math.max(p.hyperReflexTimer, 1.0);
    }
    if (tier >= 3 && tryConsumeProc(world, p, 'doc:riposte:parryheal', 3.0)) {
      tryConsumeRoomCombatHeal(world, p, 1, '+1 HP (PARRY)', '#2ea893');
    }
  });

  world.bus.on('abilityUsed', () => {
    if (world.player && world.player.hp > 0) onRuneAndDoctrineClassSkillUsed(world, world.player);
  });

  world.bus.on('elementalReaction', ({ x, y, kind }) => {
    const p = world.player;
    if (!p || p.hp <= 0) return;
    if (getDoctrineTier(getMatrix(world, p), 'doctrine_elemental_cascade') >= 3 && tryConsumeProc(world, p, 'doc:cascade:t3', 1.2)) {
      p.classSkillCooldownTimer = Math.max(0, (p.classSkillCooldownTimer ?? 0) - 1.0);
      p.abilityCooldownTimer = Math.max(0, p.abilityCooldownTimer - 1.0);
      spawnCappedRuneZone(world, p, kind === 'thermal_shock' ? 'cryo' : 'poison', x, y, 86, 2.5, 14);
    }
  });
}

export function tickRuneAndDoctrineTimers(world: World, player: PlayerEntity, dt: number): void {
  ensureRuneDoctrineEventBusBound(world);
  const rt = getRuntime(player);
  if (rt.riposteWindowTimer > 0) rt.riposteWindowTimer = Math.max(0, rt.riposteWindowTimer - dt);
  tickProcCooldowns(world.runtime.procContext, player.slot, dt, 'rune:');
  tickProcCooldowns(world.runtime.procContext, player.slot, dt, 'doc:');
  const curQCd = player.classSkillCooldownTimer ?? 0;
  if (curQCd > rt.prevClassSkillCd + 1.5 && rt.prevClassSkillCd <= 0.2) {
    onRuneAndDoctrineClassSkillUsed(world, player);
  }
  rt.prevClassSkillCd = curQCd;
}

export function onRuneAndDoctrineShieldAbsorbed(world: World, player: PlayerEntity): void {
  if (getDoctrineTier(getMatrix(world, player), 'doctrine_riposte_vanguard') >= 1) {
    getRuntime(player).riposteWindowTimer = Math.max(getRuntime(player).riposteWindowTimer, 2.0);
  }
}

export function onRuneAndDoctrineEvent(
  world: World,
  player: PlayerEntity,
  event: EquipmentTriggerEvent,
  ctx: RuneCombatContext = {},
): void {
  ensureRuneDoctrineEventBusBound(world);
  const matrix = getMatrix(world, player);
  const helpers = {
    tryConsumeProc: (p: PlayerEntity, key: string, cooldownSec: number) => tryConsumeProc(world, p, key, cooldownSec),
    runGuarded: (fn: () => void) => runGuarded(world, fn),
  };
  for (let i = 0; i < matrix.socketedRunes.length; i++) {
    const sr = matrix.socketedRunes[i];
    if (sr.def.event === event) executeSocketedRuneEffect(world, player, sr, ctx, helpers);
  }
  executeDoctrinesForEvent(world, player, event, ctx);
}

export function awardBlacksmithCombatDrops(
  world: World,
  source: 'elite' | 'boss' | 'secret',
  x: number,
  y: number,
): void {
  if (world.netRole === 'client') return;
  const stage = Math.max(1, Math.floor(world.room.floorNumber));
  const baseSlag = source === 'boss' ? 14 + stage * 2 : source === 'secret' ? 10 + stage * 2 : 6 + stage;
  const slag = resolveBlacksmithSlagDrop(world, baseSlag);
  const essence = source === 'boss' ? 2 + Math.min(3, Math.floor(stage / 2)) : source === 'secret' ? 2 : world.rngs.loot.chance(0.4) ? 1 : 0;
  const dropRune = source === 'boss' || source === 'secret' || world.rngs.loot.chance(0.32)
    ? rollDeterministicRuneDrop(world.rngs.loot, source, stage)
    : null;

  let next = grantCraftMaterials(world.rpgProfile, { slag_shard: slag, rune_essence: essence });
  if (dropRune) next = grantRuneToInventory(next, dropRune, 1);
  world.rpgProfile = updateCachedRpgProfile(next);

  const label = dropRune
    ? `+${slag} ESCORIA · ${RUNE_MAP[dropRune].glyph} ${RUNE_MAP[dropRune].name.toUpperCase()}`
    : `+${slag} ESCORIA${essence > 0 ? ` · +${essence} ESENCIA` : ''}`;
  world.spawnLocalFloatingText(x, y - 48, label, dropRune ? RUNE_MAP[dropRune].accentColor : '#fb923c', 'reward', 0.96);
}
