/**
 * Peak Moment ignition, periodic aura pulses, thermal vent, and MP-cycle reaction helpers.
 * Pure headless TypeScript: deterministic (SeededRng only), zero DOM.
 */
import { avoidDangerHue } from '../data/visualPalette';
import { runGuardedProc, tryConsumeUnifiedProc } from '../core/combat/procExecutionContext';
import { recordCodexDiscovery } from '../core/codex';
import type { EnemyEntity, PlayerEntity } from '../core/types';
import type { World } from '../core/World';
import { CATALYST_MAP, RUN_FANTASY_MAP, type CatalystId, type RunFantasyId } from '../data/runFantasies';
import {
  PEAK_MOMENT_CONFIG,
  SYNERGY_COMBAT_VALUES,
  SYNERGY_PROC_ICDS,
  SYNERGY_TIER_THRESHOLDS,
} from '../data/synergyBalance';
import { canSpawnRelicProjectile, spawnChainArc, spawnStatusZoneCapped } from './RelicSystem';
import {
  isHeavyTelegraphedEnemyProjectile,
  sweepGuardDomeProjectiles,
} from './synergyDeployableNetwork';
import { evaluatePlayerSynergies, type PlayerSynergyRuntime } from './synergyEvaluator';
import { scalePassiveProcDamage } from './weapons/combatCommitmentAndParry';
import { getThermalVentDecisionModifiers } from './decisionNodeEffects';
import { damageRegionSecretWallInBlast } from './worldRegionCollision';
import { recordCrucibleStyleEvent } from './crucibleRuntime';
import { completeOnboardingCue } from './diegeticOnboarding';

export function trySynProc(world: World, slot: number, key: string, icd: number): boolean {
  return tryConsumeUnifiedProc(world.runtime.procContext, slot, `syn:${key}`, icd, false);
}

export function findNearestEnemy(
  world: World,
  x: number,
  y: number,
  maxRange: number,
  excludeId = -1,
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

export function emitCatalystProc(world: World, player: PlayerEntity, catalystId: CatalystId): void {
  const def = CATALYST_MAP[catalystId];
  recordCrucibleStyleEvent(world, 'catalyst');
  world.spawnFloatingText(player.x, player.y - 42, `✦ ${def.name.toUpperCase()}`, def.accentColor, 'callout', 1.04);
  world.bus.emit('catalystTriggered', {
    slot: player.slot,
    catalystId,
    name: def.name,
    color: def.accentColor,
    x: player.x,
    y: player.y,
  });
}

export function clearNearbyEnemyBullets(
  world: World,
  player: PlayerEntity,
  radius: number,
  color: string,
  bypassHeavy = true,
): number {
  let cleared = 0;
  world.projectiles.forEachActive((p) => {
    if (p.owner !== 'enemy') return;
    if (bypassHeavy && isHeavyTelegraphedEnemyProjectile(p)) return;
    if (Math.hypot(p.x - player.x, p.y - player.y) <= radius) {
      world.spawnParticles(p.x, p.y, avoidDangerHue(color), 4, 140, [1.8, 3.2]);
      world.projectiles.release(p);
      cleared += 1;
    }
  });
  return cleared;
}

/** Charges a Tier-6 Fantasy toward its Peak Moment and ignites it with unmistakable burst/state. */
export function advancePeakMomentCharge(
  world: World,
  player: PlayerEntity,
  fantasyId: RunFantasyId,
  delta = 1,
): boolean {
  const rt = evaluatePlayerSynergies(world, player, { recordCodex: false });
  if (rt.tiers[fantasyId] < SYNERGY_TIER_THRESHOLDS[2] || rt.peakCooldownSec > 0 || rt.activePeak !== null) return false;
  if (fantasyId === 'guard_counter' && rt.guardDomeIcdSec > 0) return false;
  const def = RUN_FANTASY_MAP[fantasyId];
  const next = (rt.peakCharges[fantasyId] ?? 0) + delta;
  if (next < def.peakChargesRequired) {
    rt.peakCharges[fantasyId] = next;
    return false;
  }

  rt.peakCharges[fantasyId] = 0;
  const isGuardDome = fantasyId === 'guard_counter';
  const durationSec = isGuardDome ? PEAK_MOMENT_CONFIG.guardDomeDurationSec : def.peakDurationSec;
  rt.activePeak = {
    fantasyId,
    remainingSec: durationSec,
    durationSec,
    pulseAccum: 0,
    ...(isGuardDome ? { absorbsRemaining: PEAK_MOMENT_CONFIG.guardDomeMaxAbsorbs } : {}),
  };
  rt.peakCooldownSec = isGuardDome
    ? Math.max(PEAK_MOMENT_CONFIG.cooldownSec, PEAK_MOMENT_CONFIG.guardDomeIcdSec)
    : PEAK_MOMENT_CONFIG.cooldownSec;
  if (isGuardDome) {
    rt.guardDomeIcdSec = PEAK_MOMENT_CONFIG.guardDomeIcdSec;
  }
  recordCodexDiscovery('peakMoments', fantasyId);

  world.spawnShockwave(player.x, player.y, 195, avoidDangerHue(def.accentColor), 0.44);
  world.spawnParticles(player.x, player.y, avoidDangerHue(def.accentColor), 26, 330, [2.6, 5.6]);
  world.spawnFloatingText(player.x, player.y - 48, `★ ${def.peakName.toUpperCase()} ★`, def.accentColor, 'callout', 1.28);
  world.relicBanner = {
    title: `★ MOMENTO CUMBRE: ${def.peakName.toUpperCase()}`,
    subtitle: def.peakSummary,
    accentColor: def.accentColor,
    kind: 'synergy',
    life: 3.4,
    maxLife: 3.4,
  };
  world.bus.emit('peakMomentTriggered', {
    slot: player.slot,
    fantasyId,
    name: def.peakName,
    color: def.accentColor,
    x: player.x,
    y: player.y,
    durationSec,
  });

  triggerPeakBurstEffect(world, player, fantasyId);
  return true;
}

function triggerPeakBurstEffect(world: World, player: PlayerEntity, fantasyId: RunFantasyId): void {
  const def = RUN_FANTASY_MAP[fantasyId];
  if (fantasyId === 'ricochet_artillery') {
    for (let k = 0; k < 8; k++) {
      if (!canSpawnRelicProjectile(world)) break;
      const ang = (k * Math.PI) / 4;
      world.spawnProjectile({
        owner: 'player', kind: 'bolt', x: player.x + Math.cos(ang) * 18, y: player.y + Math.sin(ang) * 18,
        vx: Math.cos(ang) * 860, vy: Math.sin(ang) * 860, radius: 5.2,
        damage: scalePassiveProcDamage(34, 14), manaRefund: 0, maxLife: 1.1,
        pierceLeft: 1, bouncesLeft: 3, isSplitChild: true, derived: true, relicGen: 1, color: def.accentColor,
      });
    }
  } else if (fantasyId === 'overheat_vent') {
    player.triggerHeat = 0;
    world.detonateExplosion(player.x, player.y, 180, scalePassiveProcDamage(64, 24), 0, 'explosive', false);
    spawnStatusZoneCapped(world, {
      kind: 'fire', x: player.x, y: player.y, radius: 112, life: 4.0, maxLife: 4.0,
      dps: 26, tickAccum: 0, ownerSlot: player.slot,
    });
  } else if (fantasyId === 'mp_cycle') {
    world.restoreMana(35, true);
    player.abilityCooldownTimer = 0;
    player.classSkillCooldownTimer = Math.max(0, (player.classSkillCooldownTimer ?? 0) * 0.35);
  } else if (fantasyId === 'crit_execute') {
    player.hyperReflexTimer = Math.max(player.hyperReflexTimer, 2.2);
  } else if (fantasyId === 'guard_counter') {
    sweepGuardDomeProjectiles(world, player);
  }
}

export function tickActivePeakPulse(world: World, player: PlayerEntity, fantasyId: RunFantasyId): void {
  const def = RUN_FANTASY_MAP[fantasyId];
  if (fantasyId === 'parry_riposte') {
    clearNearbyEnemyBullets(world, player, 130, def.accentColor, true);
    const target = findNearestEnemy(world, player.x, player.y, 240);
    if (target) {
      spawnChainArc(world, player.x, player.y, target.x, target.y, def.accentColor, 3.0, 0.2);
      world.damageEnemy(target, scalePassiveProcDamage(30, 12), 0, 0, false);
    }
  } else if (fantasyId === 'guard_counter') {
    // Fortaleza Inquebrantable bullet absorption & shock arcs are enforced continuously via sweepGuardDomeProjectiles (max 12, heavy bypass).
    return;
  } else if (fantasyId === 'status_conduit') {
    const target = findNearestEnemy(world, player.x, player.y, 260);
    if (target) {
      target.freezeTimer = Math.max(target.freezeTimer, 1.8);
      target.poisonTimer = Math.max(target.poisonTimer, 2.4);
      world.triggerElementalReaction(target, 'thermal_shock');
    }
  } else if (fantasyId === 'blood_vampiric') {
    world.spawnShockwave(player.x, player.y, 135, avoidDangerHue(def.accentColor), 0.25);
    for (let i = 0; i < world.enemies.length; i++) {
      const e = world.enemies[i];
      if (!e.dying && Math.hypot(e.x - player.x, e.y - player.y) <= 135 + e.radius) {
        e.bleedTimer = Math.max(e.bleedTimer ?? 0, 3.0);
        world.damageEnemy(e, scalePassiveProcDamage(24, 10), 0, 0, false);
      }
    }
  } else if (fantasyId === 'zone_deployable' && world.turrets.length > 0) {
    for (let i = 0; i < world.turrets.length; i++) {
      const t = world.turrets[i];
      if (t.ownerSlot !== player.slot) continue;
      t.fireCooldown = Math.min(t.fireCooldown, 0.08);
      const next = world.turrets[(i + 1) % world.turrets.length];
      if (next && next !== t) spawnChainArc(world, t.x, t.y, next.x, next.y, def.accentColor, 3.2, 0.24);
    }
  } else if (fantasyId === 'crit_execute') {
    player.hyperReflexTimer = Math.max(player.hyperReflexTimer, 0.95);
  }
}

export function executeThermalVent(world: World, player: PlayerEntity, rt: PlayerSynergyRuntime): void {
  if (!trySynProc(world, player.slot, 'overheat_vent', SYNERGY_PROC_ICDS.overheatVentSec)) return;
  const dmg = scalePassiveProcDamage(SYNERGY_COMBAT_VALUES.overheatVentDamage, 14);
  const ventMod = getThermalVentDecisionModifiers(world);
  const ventRadius = Math.round(SYNERGY_COMBAT_VALUES.overheatVentRadius * ventMod.radiusMult);
  player.triggerHeat = 0;
  if (player.slot === world.localSlot) completeOnboardingCue(world, 'first_heat');
  world.spawnShockwave(player.x, player.y, ventRadius, '#f97316', 0.3);
  world.spawnFloatingText(player.x, player.y - 34, 'PURGA TÉRMICA', '#f97316', 'callout', 0.96);
  damageRegionSecretWallInBlast(world, player.x, player.y, ventRadius, 'explosive');
  runGuardedProc(world.runtime.procContext, () => {
    for (let i = 0; i < world.enemies.length; i++) {
      const e = world.enemies[i];
      if (e.dying) continue;
      if (Math.hypot(e.x - player.x, e.y - player.y) <= ventRadius + e.radius) {
        e.burnTimer = Math.max(e.burnTimer ?? 0, 3.0);
        if (ventMod.applyFracture) e.fractureTimer = Math.max(e.fractureTimer ?? 0, 3.5);
        world.damageEnemy(e, dmg, 0, 0, false);
      }
    }
  });
  if (rt.activeCatalysts.includes('slag_artillery') && trySynProc(world, player.slot, 'cat_slag', SYNERGY_PROC_ICDS.catalystGlobalSec)) {
    spawnStatusZoneCapped(world, {
      kind: 'fire', x: player.x, y: player.y, radius: 92, life: 3.6, maxLife: 3.6,
      dps: 24, tickAccum: 0, ownerSlot: player.slot,
    });
    emitCatalystProc(world, player, 'slag_artillery');
  }
  advancePeakMomentCharge(world, player, 'overheat_vent', 1);
}

export function onMpCycleCompleted(world: World, player: PlayerEntity, rt: PlayerSynergyRuntime): void {
  if (rt.tiers.mp_cycle >= SYNERGY_TIER_THRESHOLDS[1] && trySynProc(world, player.slot, 'mp_arc', SYNERGY_PROC_ICDS.mpCycleArcSec)) {
    const target = findNearestEnemy(world, player.x, player.y, 320);
    if (target) {
      spawnChainArc(world, player.x, player.y, target.x, target.y, '#38bdf8', 3.4, 0.22);
      runGuardedProc(world.runtime.procContext, () => {
        world.damageEnemy(target, scalePassiveProcDamage(SYNERGY_COMBAT_VALUES.tier4HeavyProcDamage, 14), 0, 0, false);
      });
      world.restoreMana(10, true);
    }
  }
  if (rt.activeCatalysts.includes('arcane_conduit') && trySynProc(world, player.slot, 'cat_arcane', SYNERGY_PROC_ICDS.catalystGlobalSec)) {
    let detonated = false;
    runGuardedProc(world.runtime.procContext, () => {
      for (let i = 0; i < world.enemies.length; i++) {
        const e = world.enemies[i];
        if (e.dying) continue;
        if (Math.hypot(e.x - player.x, e.y - player.y) <= SYNERGY_COMBAT_VALUES.catalystArcaneDetonateRadius) {
          if (e.freezeTimer > 0 || e.poisonTimer > 0 || (e.burnTimer ?? 0) > 0) {
            world.triggerElementalReaction(e, e.poisonTimer > 0 ? 'acid_burst' : 'thermal_shock');
            detonated = true;
            break;
          }
        }
      }
    });
    if (detonated) {
      world.restoreMana(SYNERGY_COMBAT_VALUES.catalystArcaneManaRefund, true);
      emitCatalystProc(world, player, 'arcane_conduit');
    }
  }
  advancePeakMomentCharge(world, player, 'mp_cycle', 1);
}
