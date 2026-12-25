/**
 * Combat execution hooks for all 10 Run Fantasies (Tier 2 rule-verbs, Tier 4 ProcExecutionContext procs,
 * Tier 6 Peak Moments) and all 8 Cross-Fantasy Catalysts (unlocked at tier 2+2).
 * Delegates Peak Moment ignition/pulse, thermal vent, and MP-cycle reactions to `synergyPeakMoments.ts`.
 * Pure headless TypeScript: deterministic (SeededRng only), zero DOM, zero-alloc per 60 Hz tick.
 */
import { HEAL_HEX } from '../data/visualPalette';
import { tryConsumeRoomCombatHeal } from '../core/combat/combatCaps';
import { runGuardedProc, tickProcCooldowns } from '../core/combat/procExecutionContext';
import type { EnemyEntity, PlayerEntity, ProjectileEntity } from '../core/types';
import type { World } from '../core/World';
import {
  PEAK_MOMENT_CONFIG,
  SYNERGY_COMBAT_VALUES,
  SYNERGY_PROC_ICDS,
  SYNERGY_TIER_THRESHOLDS,
} from '../data/synergyBalance';
import { canSpawnRelicProjectile, spawnChainArc } from './RelicSystem';
import {
  applyZoneDeployableShotOverdrive,
  sweepGuardDomeProjectiles,
} from './synergyDeployableNetwork';
import { ensurePlayerSynergyRuntime, evaluatePlayerSynergies, hasCatalyst, isPeakMomentActive } from './synergyEvaluator';
import {
  advancePeakMomentCharge,
  clearNearbyEnemyBullets,
  emitCatalystProc,
  executeThermalVent,
  findNearestEnemy,
  onMpCycleCompleted,
  tickActivePeakPulse,
  trySynProc,
} from './synergyPeakMoments';
import { scalePassiveProcDamage } from './weapons/combatCommitmentAndParry';
import { onDecisionParrySuccess } from './decisionNodeEffects';
import { applyClutchReviveShortcut, recordCoopParryOrFractureSetup } from './coopSynergyAndRescue';
import { getVaporConductorChainBonus, markEnemyDisplaced } from './systemicInterconnect';
import { onCrucibleParryOrT3Interrupt } from './crucibleRuntime';

export { advancePeakMomentCharge } from './synergyPeakMoments';

/**
 * 60 Hz zero-alloc-per-frame runtime tick for timers, MP-cycle transitions, overheat vent release,
 * and active Peak Moment periodic pulses.
 */
export function tickSynergyCombatRuntime(world: World, player: PlayerEntity, dt: number): void {
  const rt = ensurePlayerSynergyRuntime(world, player.slot);
  tickProcCooldowns(world.runtime.procContext, player.slot, dt, 'syn:');
  if (rt.dirty || (!rt.codexSynced && player.slot === world.localSlot)) {
    evaluatePlayerSynergies(world, player, { recordCodex: player.slot === world.localSlot, force: !rt.codexSynced });
  }
  if (rt.peakCooldownSec > 0) rt.peakCooldownSec = Math.max(0, rt.peakCooldownSec - dt);
  if (rt.guardDomeIcdSec > 0) rt.guardDomeIcdSec = Math.max(0, rt.guardDomeIcdSec - dt);
  if (rt.riposteBuffTimer > 0) rt.riposteBuffTimer = Math.max(0, rt.riposteBuffTimer - dt);
  if (rt.dashAmbushTimer > 0) rt.dashAmbushTimer = Math.max(0, rt.dashAmbushTimer - dt);
  if ((player.chaliceDryCueTimer ?? 0) > 0) {
    player.chaliceDryCueTimer = Math.max(0, (player.chaliceDryCueTimer ?? 0) - dt);
  }
  if (rt.eclipseDashResetTimers.length > 0) {
    let write = 0;
    for (let i = 0; i < rt.eclipseDashResetTimers.length; i++) {
      const rem = rt.eclipseDashResetTimers[i] - dt;
      if (rem > 0) rt.eclipseDashResetTimers[write++] = rem;
    }
    rt.eclipseDashResetTimers.length = write;
  }

  if (rt.tiers.mp_cycle >= SYNERGY_TIER_THRESHOLDS[0] && player.maxMana > 0) {
    const ratio = player.mana / player.maxMana;
    if (ratio <= SYNERGY_COMBAT_VALUES.mpCycleLowRatio) {
      rt.mpCycleDippedLow = true;
    } else if (rt.mpCycleDippedLow && ratio >= SYNERGY_COMBAT_VALUES.mpCycleHighRatio) {
      rt.mpCycleDippedLow = false;
      rt.mpCycleArmed = true;
      world.spawnFloatingText(player.x, player.y - 34, 'SOBRETENSIÓN ARCANA', '#38bdf8', 'callout', 0.96);
      onMpCycleCompleted(world, player, rt);
    }
  }

  const curHeat = player.triggerHeat ?? 0;
  if (
    rt.tiers.overheat_vent >= SYNERGY_TIER_THRESHOLDS[0] &&
    rt.prevTriggerHeat >= SYNERGY_COMBAT_VALUES.overheatVentMinHeat &&
    curHeat < rt.prevTriggerHeat - 0.015
  ) {
    executeThermalVent(world, player, rt);
  }
  rt.prevTriggerHeat = curHeat;

  if (rt.activePeak) {
    rt.activePeak.remainingSec -= dt;
    if (rt.activePeak.fantasyId === 'guard_counter' && rt.activePeak.remainingSec > 0) {
      sweepGuardDomeProjectiles(world, player);
    }
    rt.activePeak.pulseAccum += dt;
    if (rt.activePeak.pulseAccum >= PEAK_MOMENT_CONFIG.pulseIntervalSec) {
      rt.activePeak.pulseAccum -= PEAK_MOMENT_CONFIG.pulseIntervalSec;
      tickActivePeakPulse(world, player, rt.activePeak.fantasyId);
    }
    if (rt.activePeak.remainingSec <= 0) {
      rt.activePeak = null;
    }
  }
}

export function shouldSkipHeatPenalty(world: World, player: PlayerEntity): boolean {
  return isPeakMomentActive(world, player, 'overheat_vent');
}

export function consumeZeroMpCycleCharge(world: World, player: PlayerEntity): boolean {
  const rt = world.runtime.synergyBySlot[player.slot];
  if (!rt || !rt.mpCycleArmed) return false;
  rt.mpCycleArmed = false;
  return true;
}

export function onSynergyParrySuccess(world: World, player: PlayerEntity, meleeDmg: number): void {
  const rt = evaluatePlayerSynergies(world, player, { recordCodex: false });
  if (rt.tiers.parry_riposte >= SYNERGY_TIER_THRESHOLDS[0]) {
    rt.riposteBuffTimer = SYNERGY_COMBAT_VALUES.parryRiposteWindowSec;
  }
  if (rt.tiers.parry_riposte >= SYNERGY_TIER_THRESHOLDS[1] && trySynProc(world, player.slot, 'parry_echo', SYNERGY_PROC_ICDS.parryEchoSec)) {
    for (const off of [-0.32, 0.32]) {
      if (!canSpawnRelicProjectile(world)) break;
      const ang = player.aimAngle + off;
      world.spawnProjectile({
        owner: 'player', kind: 'slash_wave', x: player.x + Math.cos(ang) * 24, y: player.y + Math.sin(ang) * 24,
        vx: Math.cos(ang) * 860, vy: Math.sin(ang) * 860, radius: 15,
        damage: scalePassiveProcDamage(Math.max(28, meleeDmg), 14), manaRefund: 0, maxLife: 0.52,
        pierceLeft: 2, bouncesLeft: 1, isSplitChild: true, derived: true, relicGen: 1, color: '#fde047',
      });
    }
  }
  if (hasCatalyst(world, player, 'thermal_riposte') && trySynProc(world, player.slot, 'cat_thermal_riposte', SYNERGY_PROC_ICDS.catalystGlobalSec)) {
    player.triggerHeat = 0;
    world.detonateExplosion(
      player.x, player.y, SYNERGY_COMBAT_VALUES.catalystThermalWaveRadius,
      scalePassiveProcDamage(SYNERGY_COMBAT_VALUES.catalystThermalWaveDamage, 20), 0, 'explosive', false,
    );
    emitCatalystProc(world, player, 'thermal_riposte');
  }
  if (hasCatalyst(world, player, 'sanguine_parry') && trySynProc(world, player.slot, 'cat_sanguine_parry', SYNERGY_PROC_ICDS.catalystGlobalSec)) {
    for (const off of [-0.22, 0, 0.22]) {
      if (!canSpawnRelicProjectile(world)) break;
      const ang = player.aimAngle + off;
      world.spawnProjectile({
        owner: 'player', kind: 'blood_bolt', x: player.x + Math.cos(ang) * 20, y: player.y + Math.sin(ang) * 20,
        vx: Math.cos(ang) * 900, vy: Math.sin(ang) * 900, radius: 5.5,
        damage: scalePassiveProcDamage(32, 14), manaRefund: 0, maxLife: 0.7,
        pierceLeft: 1, bouncesLeft: 0, isSplitChild: true, derived: true, relicGen: 1, color: '#e11d48',
      });
    }
    player.bloodStrain = Math.min(10, player.bloodStrain + 2);
    emitCatalystProc(world, player, 'sanguine_parry');
  }
  advancePeakMomentCharge(world, player, 'parry_riposte', 1);
  onDecisionParrySuccess(world, player);
  onCrucibleParryOrT3Interrupt(world, player, 'parry');
  recordCoopParryOrFractureSetup(world, player);
  applyClutchReviveShortcut(world, player, 'parry');
}

export function onSynergyDash(world: World, player: PlayerEntity, _dirX: number, _dirY: number): void {
  const rt = evaluatePlayerSynergies(world, player, { recordCodex: false });
  if (rt.tiers.overheat_vent >= SYNERGY_TIER_THRESHOLDS[0] && (player.triggerHeat ?? 0) >= SYNERGY_COMBAT_VALUES.overheatVentMinHeat) {
    executeThermalVent(world, player, rt);
  }
  if (rt.tiers.dash_assassin >= SYNERGY_TIER_THRESHOLDS[0]) {
    rt.dashAmbushTimer = SYNERGY_COMBAT_VALUES.dashAmbushWindowSec;
    const nearest = findNearestEnemy(world, player.x, player.y, 340);
    if (nearest) {
      nearest.markTimer = Math.max(nearest.markTimer ?? 0, 3.0);
      if (rt.tiers.dash_assassin >= SYNERGY_TIER_THRESHOLDS[1] && trySynProc(world, player.slot, 'dash_needles', SYNERGY_PROC_ICDS.dashPhantomNeedlesSec)) {
        const baseAng = Math.atan2(nearest.y - player.y, nearest.x - player.x);
        for (const off of [-0.14, 0.14]) {
          if (!canSpawnRelicProjectile(world)) break;
          const a = baseAng + off;
          world.spawnProjectile({
            owner: 'player', kind: 'bolt', x: player.x, y: player.y,
            vx: Math.cos(a) * 920, vy: Math.sin(a) * 920, radius: 4.5,
            damage: scalePassiveProcDamage(SYNERGY_COMBAT_VALUES.tier4BaseProcDamage, 12),
            manaRefund: 0, maxLife: 0.65, pierceLeft: 1, bouncesLeft: 0,
            isSplitChild: true, derived: true, relicGen: 1, color: '#22d3ee',
          });
        }
      }
    }
    advancePeakMomentCharge(world, player, 'dash_assassin', 1);
  }
  if (rt.activeCatalysts.includes('phase_shatter') && trySynProc(world, player.slot, 'cat_phase_shatter', SYNERGY_PROC_ICDS.catalystGlobalSec)) {
    const toSplit: Array<{ x: number; y: number; ang: number; spd: number; dmg: number }> = [];
    world.projectiles.forEachActive((p) => {
      if (toSplit.length >= SYNERGY_COMBAT_VALUES.catalystPhaseSplitMaxProjectiles) return;
      if (p.owner !== 'player' || p.ownerSlot !== player.slot || p.derived || p.isSplitChild || p.relicGen > 0) return;
      toSplit.push({ x: p.x, y: p.y, ang: Math.atan2(p.vy, p.vx), spd: Math.max(680, Math.hypot(p.vx, p.vy)), dmg: p.damage });
    });
    if (toSplit.length > 0) {
      for (let i = 0; i < toSplit.length; i++) {
        const src = toSplit[i];
        for (const off of [-0.28, 0.28]) {
          if (!canSpawnRelicProjectile(world)) break;
          const a = src.ang + off;
          world.spawnProjectile({
            owner: 'player', kind: 'bolt', x: src.x, y: src.y,
            vx: Math.cos(a) * src.spd * 1.12, vy: Math.sin(a) * src.spd * 1.12,
            radius: 4.2, damage: scalePassiveProcDamage(Math.max(14, Math.round(src.dmg * 0.6)), 10),
            manaRefund: 0, maxLife: 0.72, pierceLeft: 0, bouncesLeft: 2,
            isSplitChild: true, derived: true, relicGen: 1, color: '#fde047',
          });
        }
      }
      emitCatalystProc(world, player, 'phase_shatter');
    }
  }
}

export function onSynergyProjectileBounce(world: World, player: PlayerEntity, proj: ProjectileEntity): void {
  const rt = evaluatePlayerSynergies(world, player, { recordCodex: false });
  if (rt.tiers.ricochet_artillery < SYNERGY_TIER_THRESHOLDS[0] || proj.derived || proj.isSplitChild) return;
  rt.ricochetCounter += 1;
  const target = findNearestEnemy(world, proj.x, proj.y, 380);
  const baseAng = target ? Math.atan2(target.y - proj.y, target.x - proj.x) : Math.atan2(proj.vy, proj.vx) + 0.35;
  if (canSpawnRelicProjectile(world) && trySynProc(world, player.slot, 'ricochet_split', SYNERGY_PROC_ICDS.ricochetSalvoSec)) {
    const count = rt.tiers.ricochet_artillery >= SYNERGY_TIER_THRESHOLDS[1] && rt.ricochetCounter % 2 === 0 ? 2 : 1;
    for (let k = 0; k < count; k++) {
      if (!canSpawnRelicProjectile(world)) break;
      const a = baseAng + (count === 2 ? (k === 0 ? -0.18 : 0.18) : 0);
      world.spawnProjectile({
        owner: 'player', kind: 'bolt', x: proj.x, y: proj.y,
        vx: Math.cos(a) * 860, vy: Math.sin(a) * 860, radius: 4.2,
        damage: scalePassiveProcDamage(Math.max(16, Math.round(proj.damage * 0.65)), 10),
        manaRefund: 0, maxLife: 0.65, pierceLeft: 0, bouncesLeft: 1,
        isSplitChild: true, derived: true, relicGen: 1, color: '#facc15',
      });
    }
  }
  advancePeakMomentCharge(world, player, 'ricochet_artillery', 1);
}

export function onSynergyEnemyHit(
  world: World,
  player: PlayerEntity,
  enemy: EnemyEntity,
  finalDamage: number,
  isReflexCrit: boolean,
): void {
  const rt = evaluatePlayerSynergies(world, player, { recordCodex: false });
  if (rt.riposteBuffTimer > 0) {
    rt.riposteBuffTimer = 0;
    if (enemy.shield > 0) enemy.shield = Math.max(0, enemy.shield - Math.round(finalDamage * 0.8));
    enemy.fractureTimer = Math.max(enemy.fractureTimer ?? 0, 3.0);
    advancePeakMomentCharge(world, player, 'parry_riposte', 1);
  }
  if (rt.dashAmbushTimer > 0) {
    rt.dashAmbushTimer = 0;
    enemy.fractureTimer = Math.max(enemy.fractureTimer ?? 0, 2.5);
    if (rt.activeCatalysts.includes('voltaic_ambush') && trySynProc(world, player.slot, 'cat_voltaic_ambush', SYNERGY_PROC_ICDS.catalystGlobalSec)) {
      player.hyperReflexTimer = Math.max(player.hyperReflexTimer, 0.75);
      const jumps = 1 + getVaporConductorChainBonus(world, enemy.x, enemy.y);
      let srcX = enemy.x;
      let srcY = enemy.y;
      const hitIds = new Set<number>([enemy.id]);
      for (let j = 0; j < jumps; j++) {
        let other: EnemyEntity | null = null;
        let bestD = 260;
        for (let ei = 0; ei < world.enemies.length; ei++) {
          const cand = world.enemies[ei];
          if (cand.dying || hitIds.has(cand.id)) continue;
          const d = Math.hypot(cand.x - srcX, cand.y - srcY);
          if (d <= bestD) { bestD = d; other = cand; }
        }
        if (!other) break;
        hitIds.add(other.id);
        spawnChainArc(world, srcX, srcY, other.x, other.y, '#38bdf8', 3.0, 0.18);
        const target = other;
        runGuardedProc(world.runtime.procContext, () => {
          world.damageEnemy(target, scalePassiveProcDamage(34, 14), 0, 0, false);
        });
        srcX = target.x;
        srcY = target.y;
      }
      emitCatalystProc(world, player, 'voltaic_ambush');
    }
  }
  if (
    rt.tiers.overheat_vent >= SYNERGY_TIER_THRESHOLDS[1] &&
    (player.triggerHeat ?? 0) >= SYNERGY_COMBAT_VALUES.overheatVentMinHeat &&
    trySynProc(world, player.slot, 'overheat_ignite', SYNERGY_PROC_ICDS.overheatIgniteSec)
  ) {
    enemy.burnTimer = Math.max(enemy.burnTimer ?? 0, 3.2);
    runGuardedProc(world.runtime.procContext, () => {
      world.detonateExplosion(enemy.x, enemy.y, 76, scalePassiveProcDamage(SYNERGY_COMBAT_VALUES.tier4BaseProcDamage, 12), 0, 'explosive', false);
    });
  }
  if (rt.tiers.guard_counter >= SYNERGY_TIER_THRESHOLDS[1] && (enemy.fractureTimer ?? 0) > 0 && trySynProc(world, player.slot, 'guard_avenger', SYNERGY_PROC_ICDS.guardAvengerPulseSec)) {
    player.abilityCooldownTimer = Math.max(0, player.abilityCooldownTimer - 0.6);
    player.classSkillCooldownTimer = Math.max(0, (player.classSkillCooldownTimer ?? 0) - 0.6);
    world.spawnShockwave(enemy.x, enemy.y, 82, '#2ea893', 0.22);
  }
  const statusCount = (enemy.freezeTimer > 0 ? 1 : 0) + (enemy.poisonTimer > 0 ? 1 : 0) + ((enemy.burnTimer ?? 0) > 0 ? 1 : 0);
  if (rt.tiers.status_conduit >= SYNERGY_TIER_THRESHOLDS[0] && statusCount >= 2 && trySynProc(world, player.slot, 'status_cross', SYNERGY_PROC_ICDS.statusContagionSec)) {
    const kind = enemy.poisonTimer > 0 ? 'acid_burst' : 'thermal_shock';
    runGuardedProc(world.runtime.procContext, () => world.triggerElementalReaction(enemy, kind));
    if (rt.tiers.status_conduit >= SYNERGY_TIER_THRESHOLDS[1]) {
      const jumps = 1 + getVaporConductorChainBonus(world, enemy.x, enemy.y);
      let srcX = enemy.x;
      let srcY = enemy.y;
      const hitIds = new Set<number>([enemy.id]);
      for (let j = 0; j < jumps; j++) {
        let other: EnemyEntity | null = null;
        let bestD = 240;
        for (let ei = 0; ei < world.enemies.length; ei++) {
          const cand = world.enemies[ei];
          if (cand.dying || hitIds.has(cand.id)) continue;
          const d = Math.hypot(cand.x - srcX, cand.y - srcY);
          if (d <= bestD) { bestD = d; other = cand; }
        }
        if (!other) break;
        hitIds.add(other.id);
        other.poisonTimer = Math.max(other.poisonTimer, 3.0);
        spawnChainArc(world, srcX, srcY, other.x, other.y, '#a855f7', 2.8, 0.18);
        srcX = other.x;
        srcY = other.y;
      }
    }
    advancePeakMomentCharge(world, player, 'status_conduit', 1);
  }
  if (rt.tiers.blood_vampiric >= SYNERGY_TIER_THRESHOLDS[0] && player.maxHp > 0 && player.hp / player.maxHp <= 0.5) {
    enemy.bleedTimer = Math.max(enemy.bleedTimer ?? 0, SYNERGY_COMBAT_VALUES.bloodBleedSec);
  }
  if (isReflexCrit && rt.tiers.crit_execute >= SYNERGY_TIER_THRESHOLDS[0]) {
    const hpRatio = enemy.hp / Math.max(1, enemy.maxHp);
    if (!enemy.dying && enemy.hp > 0 && hpRatio <= SYNERGY_COMBAT_VALUES.critExecuteNonBossRatio) {
      if (!enemy.isBoss) {
        runGuardedProc(world.runtime.procContext, () => world.damageEnemy(enemy, enemy.hp + 99, 0, 0, false));
        world.spawnFloatingText(enemy.x, enemy.y - 26, '¡SENTENCIA! +12 MP', '#f59e0b', 'callout', 1.05);
      } else {
        enemy.fractureTimer = Math.max(enemy.fractureTimer ?? 0, 3.5);
      }
      world.restoreMana(SYNERGY_COMBAT_VALUES.critExecuteManaGain, true);
    }
    if (rt.tiers.crit_execute >= SYNERGY_TIER_THRESHOLDS[1] && trySynProc(world, player.slot, 'crit_verdict', SYNERGY_PROC_ICDS.critVerdictEchoSec)) {
      const nextTarget = findNearestEnemy(world, enemy.x, enemy.y, 260, enemy.id);
      if (nextTarget) nextTarget.markTimer = Math.max(nextTarget.markTimer ?? 0, 3.2);
      world.spawnShockwave(enemy.x, enemy.y, 68, '#f59e0b', 0.2);
    }
    if (
      rt.activeCatalysts.includes('crimson_verdict') &&
      ((enemy.bleedTimer ?? 0) > 0 || hpRatio <= 0.45) &&
      trySynProc(world, player.slot, 'cat_crimson_verdict', SYNERGY_PROC_ICDS.catalystGlobalSec)
    ) {
      enemy.fractureTimer = Math.max(enemy.fractureTimer ?? 0, 3.2);
      player.bloodStrain = Math.min(10, player.bloodStrain + 2);
      emitCatalystProc(world, player, 'crimson_verdict');
    }
    advancePeakMomentCharge(world, player, 'crit_execute', 1);
  }
}

export function onSynergyEnemyKilled(world: World, player: PlayerEntity, enemy: EnemyEntity, _finalDamage: number): void {
  const rt = evaluatePlayerSynergies(world, player, { recordCodex: false });
  if (rt.activePeak?.fantasyId === 'dash_assassin' && player.dashCooldownTimer > 0) {
    if (rt.eclipseDashResetTimers.length < SYNERGY_COMBAT_VALUES.eclipseDashResetMaxInWindow) {
      player.dashCooldownTimer = 0;
      rt.eclipseDashResetTimers.push(SYNERGY_COMBAT_VALUES.eclipseDashResetWindowSec);
    }
  }
  if (rt.tiers.blood_vampiric >= SYNERGY_TIER_THRESHOLDS[1] && (enemy.bleedTimer ?? 0) > 0 && trySynProc(world, player.slot, 'blood_nova', SYNERGY_PROC_ICDS.bloodNovaSec)) {
    runGuardedProc(world.runtime.procContext, () => {
      world.detonateExplosion(enemy.x, enemy.y, 102, scalePassiveProcDamage(34, 14), 0, 'explosive', false);
    });
    if (player.hp < player.maxHp) tryConsumeRoomCombatHeal(world, player, 1, '+1 HP PACTO CARMESÍ', HEAL_HEX);
    advancePeakMomentCharge(world, player, 'blood_vampiric', 1);
  } else if (rt.tiers.blood_vampiric >= SYNERGY_TIER_THRESHOLDS[2] && (enemy.bleedTimer ?? 0) > 0) {
    advancePeakMomentCharge(world, player, 'blood_vampiric', 1);
  }
}

export function onSynergyGuardOrDamage(world: World, player: PlayerEntity): void {
  const rt = evaluatePlayerSynergies(world, player, { recordCodex: false });
  if (rt.tiers.guard_counter < SYNERGY_TIER_THRESHOLDS[0]) return;
  world.spawnShockwave(player.x, player.y, SYNERGY_COMBAT_VALUES.guardFractureRadius, '#2ea893', 0.3);
  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    const dx = e.x - player.x;
    const dy = e.y - player.y;
    const dist = Math.hypot(dx, dy);
    if (!e.dying && dist <= SYNERGY_COMBAT_VALUES.guardFractureRadius + e.radius) {
      e.fractureTimer = Math.max(e.fractureTimer ?? 0, SYNERGY_COMBAT_VALUES.guardFractureSec);
      const nx = dist > 0.1 ? dx / dist : 1;
      const ny = dist > 0.1 ? dy / dist : 0;
      e.vx += nx * 260;
      e.vy += ny * 260;
      markEnemyDisplaced(world, e, 'guard_counter', player.slot);
    }
  }
  if (
    rt.activeCatalysts.includes('aegis_turret_grid') &&
    (world.turrets.length > 0 || world.statusZones.length > 0) &&
    trySynProc(world, player.slot, 'cat_aegis_grid', SYNERGY_PROC_ICDS.catalystGlobalSec)
  ) {
    clearNearbyEnemyBullets(world, player, 165, '#34d399');
    for (let i = 0; i < world.turrets.length; i++) {
      const t = world.turrets[i];
      if (t.ownerSlot === player.slot) world.spawnShockwave(t.x, t.y, 115, '#34d399', 0.28);
    }
    emitCatalystProc(world, player, 'aegis_turret_grid');
  }
  advancePeakMomentCharge(world, player, 'guard_counter', player.hp <= 2 ? 2 : 1);
}

export function onSynergyAbilityOrSkillUsed(world: World, player: PlayerEntity): void {
  const rt = evaluatePlayerSynergies(world, player, { recordCodex: false });
  if (rt.tiers.mp_cycle >= SYNERGY_TIER_THRESHOLDS[0]) {
    rt.mpCycleArmed = true;
    onMpCycleCompleted(world, player, rt);
  }
}

export function onSynergyShotFired(world: World, player: PlayerEntity): void {
  const rt = evaluatePlayerSynergies(world, player, { recordCodex: false });
  if (rt.tiers.zone_deployable < SYNERGY_TIER_THRESHOLDS[0]) return;
  const nearNode = applyZoneDeployableShotOverdrive(world, player);
  if (nearNode && rt.tiers.zone_deployable >= SYNERGY_TIER_THRESHOLDS[1] && trySynProc(world, player.slot, 'zone_node_pulse', SYNERGY_PROC_ICDS.zoneNodePulseSec)) {
    const pulseDmg = scalePassiveProcDamage(26, 10);
    runGuardedProc(world.runtime.procContext, () => {
      for (let i = 0; i < world.turrets.length; i++) {
        const t = world.turrets[i];
        if (t.ownerSlot !== player.slot) continue;
        world.spawnShockwave(t.x, t.y, 90, '#10b981', 0.24);
        for (let ei = 0; ei < world.enemies.length; ei++) {
          const e = world.enemies[ei];
          if (!e.dying && Math.hypot(e.x - t.x, e.y - t.y) <= 90 + e.radius) world.damageEnemy(e, pulseDmg, 0, 0, false);
        }
      }
    });
    advancePeakMomentCharge(world, player, 'zone_deployable', 1);
  }
}
