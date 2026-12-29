/**
 * Strict Timing Parry, Tactical MP Economy & Weapon Commitment System.
 * - Zero free MP on ranged hits (no infinite 1-finger firing)
 * - Sustained-fire trigger heat (up to +65% MP cost after 1.4s, cools in ~0.55s, mild auto-spread bloom)
 * - 3 real MP recovery pillars: tactical pause/cover (>0.85s), risky melee hits (+14 MP), Perfect Parry (+28 MP)
 * - Strict 0.16s parry window on melee swing with 0.78s miss cooldown, 1.75x reflected crit bolt,
 *   0.075s hitstop (FEEL.hitstop.perfectParry), -0.45s dash CD, and chain-parry cooldown reset on success
 * - Passive non-parry proc damage scale (0.65x) to stop automatic room-clearing builds
 * Pure headless TypeScript (SeededRng only, zero DOM).
 */
import { BASE_PLAYER_STATS } from '../../core/config';
import type { PlayerEntity, ProjectileEntity, WeaponCommitmentFamily, WeaponId } from '../../core/types';
import type { World } from '../../core/World';
import type { ParryWindowRuntime } from '../../core/world/runStateStore';
import { getDifficultyModeDef } from '../../data/difficultyModes';
import { FEEL } from '../../data/feel';
import { HEAL_HEX } from '../../data/visualPalette';
import { getWeaponImpact } from '../../data/weaponImpactTable';
import { WEAPON_META_MAP } from '../../data/weapons';
import { onMeleeDeflectRelics } from '../relicMobilityHooks';
import { onClassSkillMeleeOrParry } from '../skills/skillCombatHooks';
import {
  consumeZeroMpCycleCharge,
  onSynergyParrySuccess,
  shouldSkipHeatPenalty,
} from '../synergyCombatHooks';
import { getDecisionHeatBuildMult, getDecisionHeatCoolMult, isOrbOrRestHealingBlocked } from '../decisionNodeEffects';
import { shouldBlockPassiveHeatCooling } from '../crucibleRuntime';
import {
  reflectCinderMortarShell,
  tryParryIncomingMortarTelegraphs,
} from '../enemyAI/verbCounterplayHooks';
import { normalizeAngleDiff } from './weaponBallistics';
import { capWeaponCooldown } from './weaponStats';
import { markEnemyDisplaced } from '../systemicInterconnect';
import { triggerVoltaicConduitPulse } from '../voltaicTerrainSystem';

export type { WeaponCommitmentFamily };

export const PARRY_CONFIG = {
  windowSec: 0.16,
  missCooldownSec: 0.78,
  reflectSpeedMult: 1.75,
  minReflectedSpeed: 620,
  perfectManaGain: 28,
  perfectDashCdCutSec: 0.45,
  chainMeleeCdCapSec: 0.14,
  hitstopSec: FEEL.hitstop.perfectParry,
} as const;

export const MP_ECONOMY_CONFIG = {
  rangedHitManaRefund: 0,
  pauseDelaySec: 0.85,
  basePauseRegenPerSec: 14,
  openMovingRegenMult: 0.65,
  coverPauseRegenMult: 1.2,
  meleeHitManaGain: 14,
  heatRampSec: 1.4,
  heatCoolSec: 0.55,
  maxHeatManaPenaltyRatio: 0.65,
} as const;

export const AGGRESSIVE_VITALITY_TRICKLE = {
  parryHeal: 1,
  finisherHeal: 1,
  maxPerRoom: 2,
} as const;

/**
 * Rewards bold aggression (Parry or Finisher/`remate`) with a small capped vitality trickle (+1 HP pip)
 * alongside scarce manual medkits. Respects room cap and healing-block oaths.
 */
export function grantAggressiveVitalityTrickle(
  world: World,
  player: PlayerEntity,
  source: 'parry' | 'finisher',
): number {
  if (player.hp <= 0 || player.hp >= player.maxHp || isOrbOrRestHealingBlocked(world)) return 0;
  if (!world.runtime.trickleHealsBySlot) world.runtime.trickleHealsBySlot = {};
  const used = world.runtime.trickleHealsBySlot[player.slot] ?? 0;
  const remaining = Math.max(0, AGGRESSIVE_VITALITY_TRICKLE.maxPerRoom - used);
  if (remaining <= 0) return 0;
  const rawGrant = source === 'parry' ? AGGRESSIVE_VITALITY_TRICKLE.parryHeal : AGGRESSIVE_VITALITY_TRICKLE.finisherHeal;
  const grant = Math.min(rawGrant, remaining, player.maxHp - player.hp);
  if (grant <= 0) return 0;
  world.runtime.trickleHealsBySlot[player.slot] = used + grant;
  player.hp = Math.min(player.maxHp, player.hp + grant);
  player.trailHp = Math.max(player.trailHp, player.hp);
  world.spawnFloatingText(
    player.x,
    player.y - 46,
    source === 'parry' ? '+1 VIDA · DESVÍO' : '+1 VIDA · REMATE',
    HEAL_HEX,
    'reward',
    0.96,
  );
  return grant;
}

/** Passive non-parry automatic proc damage multiplier (~-35% damage) so builds cannot autoclear rooms. */
export const PASSIVE_PROC_DAMAGE_SCALE = 0.65;

export function scalePassiveProcDamage(rawDamage: number, minDamage = 4): number {
  if (!Number.isFinite(rawDamage) || rawDamage <= 0) return 0;
  return Math.max(minDamage, Math.round(rawDamage * PASSIVE_PROC_DAMAGE_SCALE));
}

export interface WeaponCommitmentProfile {
  readonly family: WeaponCommitmentFamily;
  readonly heatRampMult: number;
  readonly maxSpreadRad: number;
  readonly recoverySlowSec: number;
  readonly recoverySpeedMult: number;
  readonly recoilMult: number;
  readonly sweetSpotDamageMult: number;
}

const COMMITMENT_PROFILES: Readonly<Record<WeaponCommitmentFamily, WeaponCommitmentProfile>> = {
  rapid: { family: 'rapid', heatRampMult: 1.12, maxSpreadRad: 0.13, recoverySlowSec: 0, recoverySpeedMult: 1.0, recoilMult: 1.0, sweetSpotDamageMult: 1.0 },
  heavy: { family: 'heavy', heatRampMult: 1.0, maxSpreadRad: 0.035, recoverySlowSec: 0.22, recoverySpeedMult: 0.78, recoilMult: 1.25, sweetSpotDamageMult: 1.08 },
  precision: { family: 'precision', heatRampMult: 0.9, maxSpreadRad: 0, recoverySlowSec: 0.14, recoverySpeedMult: 0.86, recoilMult: 1.12, sweetSpotDamageMult: 1.14 },
  melee: { family: 'melee', heatRampMult: 0, maxSpreadRad: 0, recoverySlowSec: 0, recoverySpeedMult: 1.0, recoilMult: 1.0, sweetSpotDamageMult: 1.0 },
};

export function getWeaponCommitmentProfile(weaponId: WeaponId): WeaponCommitmentProfile {
  return COMMITMENT_PROFILES[WEAPON_META_MAP[weaponId].commitmentClass];
}

export function resetPlayerCombatCommitment(player: PlayerEntity, world?: World): void {
  player.parryWindowTimer = 0;
  player.parryCooldown = 0;
  player.triggerHeat = 0;
  player.manaSpendPauseSec = 0;
  player.commitmentSlowTimer = 0;
  if (world) delete world.runtime.parryRuntime[player.slot];
}

/** Called whenever a player spends MP so passive tactical regeneration pauses for 0.85s. */
export function recordPlayerManaSpent(player: PlayerEntity): void {
  player.manaSpendPauseSec = 0;
}

/** Extra cost and spread from a hot trigger belong to energy weapons only. */
function suffersTriggerHeat(weaponId: WeaponId): boolean {
  return getWeaponImpact(weaponId).family === 'energy';
}

/** Computes effective MP cost including progressive sustained-fire trigger heat (up to +65%, energy only). */
export function computeHeatScaledManaCost(player: PlayerEntity, weaponId: WeaponId, baseManaCost: number): number {
  if (baseManaCost <= 0) return 0;
  if (!suffersTriggerHeat(weaponId)) return baseManaCost;
  const heat = Math.max(0, Math.min(1, player.triggerHeat ?? 0));
  const mult = 1 + heat * MP_ECONOMY_CONFIG.maxHeatManaPenaltyRatio;
  return Math.max(1, Math.round(baseManaCost * mult));
}

export interface CommittedShotModifiers {
  manaCost: number;
  aimAngle: number;
  damageMult: number;
  recoilMult: number;
  profile: WeaponCommitmentProfile;
}

/**
 * Evaluates weapon commitment before firing a ranged shot:
 * - Applies sustained-fire MP surcharge to energy weapons (up to +65% at 1.4s continuous fire)
 * - Applies mild deterministic spread bloom on overheated rapid energy weapons
 * - Grants disciplined burst sweet-spot bonus on precision/heavy weapons when cool
 */
export function evaluateRangedShotCommitment(
  world: World,
  player: PlayerEntity,
  weaponId: WeaponId,
  baseManaCost: number,
): CommittedShotModifiers {
  const profile = getWeaponCommitmentProfile(weaponId);
  const heat = Math.max(0, Math.min(1, player.triggerHeat ?? 0));
  const zeroMpCycle = baseManaCost > 0 && consumeZeroMpCycleCharge(world, player);
  const manaCost = zeroMpCycle
    ? 0
    : shouldSkipHeatPenalty(world, player)
      ? baseManaCost
      : computeHeatScaledManaCost(player, weaponId, baseManaCost);

  let aimAngle = player.aimAngle;
  if (profile.maxSpreadRad > 0 && heat > 0.25 && suffersTriggerHeat(weaponId)) {
    const heatRatio = (heat - 0.25) / 0.75;
    const maxJitter = profile.maxSpreadRad * heatRatio;
    aimAngle += world.rngs.combat.range(-maxJitter, maxJitter);
  }

  const disciplinedShot = heat < 0.22 && (player.manaSpendPauseSec ?? 0) >= 0.35;
  const damageMult = disciplinedShot ? profile.sweetSpotDamageMult : 1.0;

  return {
    manaCost,
    aimAngle,
    damageMult,
    recoilMult: profile.recoilMult,
    profile,
  };
}

/** Records a completed ranged shot, advancing trigger heat and brief heavy-weapon commitment slow. */
export function commitRangedShotAfterFire(
  player: PlayerEntity,
  weaponId: WeaponId,
  effectiveCooldownSec: number,
): void {
  const profile = getWeaponCommitmentProfile(weaponId);
  if (profile.family === 'melee') return;

  // Each shot advances heat proportionally to its cadence so 1.4s of continuous fire reaches 1.0.
  const stepHeat = Math.max(0.08, Math.min(0.42, (Math.max(0.11, effectiveCooldownSec) / MP_ECONOMY_CONFIG.heatRampSec) * profile.heatRampMult));
  player.triggerHeat = Math.min(1, +((player.triggerHeat ?? 0) + stepHeat).toFixed(4));
  player.manaSpendPauseSec = 0;

  if (profile.recoverySlowSec > 0) {
    player.commitmentSlowTimer = Math.max(player.commitmentSlowTimer ?? 0, profile.recoverySlowSec);
  }
}

/** Returns true if player is currently sheltering close to a solid wallBlock or room obstacle. */
export function isPlayerNearTacticalCover(world: World, player: PlayerEntity): boolean {
  const margin = player.radius + 46;
  const solids = world.room.obstacles;
  for (let i = 0; i < solids.length; i++) {
    const ob = solids[i];
    const cx = Math.max(ob.x, Math.min(player.x, ob.x + ob.w));
    const cy = Math.max(ob.y, Math.min(player.y, ob.y + ob.h));
    if (Math.hypot(player.x - cx, player.y - cy) <= margin) return true;
  }
  const walls = world.room.wallBlocks;
  for (let i = 0; i < walls.length; i++) {
    const wb = walls[i];
    const cx = Math.max(wb.x, Math.min(player.x, wb.x + wb.w));
    const cy = Math.max(wb.y, Math.min(player.y, wb.y + wb.h));
    if (Math.hypot(player.x - cx, player.y - cy) <= margin) return true;
  }
  return false;
}

function isProjectileInParryArc(player: PlayerEntity, proj: ProjectileEntity, rt: ParryWindowRuntime): boolean {
  const dx = proj.x - player.x;
  const dy = proj.y - player.y;
  const dist = Math.hypot(dx, dy);
  if (dist > rt.range + proj.radius + 10) return false;
  if (dist <= player.radius + proj.radius + 16) return true;
  const ang = Math.atan2(dy, dx);
  return Math.abs(normalizeAngleDiff(ang, rt.aimAngle)) <= rt.arcHalf + 0.22;
}

function reflectEnemyProjectile(
  world: World,
  player: PlayerEntity,
  proj: ProjectileEntity,
  rt: ParryWindowRuntime,
  emitAsyncEvent: boolean,
): void {
  if (proj.cinderShell) {
    reflectCinderMortarShell(world, player, proj);
  } else {
    const origSpeed = Math.max(240, Math.hypot(proj.vx, proj.vy));
    const reflectedSpeed = Math.max(PARRY_CONFIG.minReflectedSpeed, origSpeed * PARRY_CONFIG.reflectSpeedMult);
    const reflectAngle = player.aimAngle;
    const baseDmg = Math.max(48, Math.round(rt.meleeDmg * (proj.isHeavyTelegraph ? 1.7 : 1.35)));

    proj.owner = 'player';
    proj.ownerSlot = player.slot;
    proj.kind = 'bolt';
    proj.parryReflected = true;
    proj.vx = Math.cos(reflectAngle) * reflectedSpeed;
    proj.vy = Math.sin(reflectAngle) * reflectedSpeed;
    proj.damage = baseDmg;
    proj.initialDamage = baseDmg;
    proj.damageAmount = 1;
    proj.isHeavyTelegraph = false;
    proj.manaRefund = 0;
    proj.shotManaCost = 0;
    proj.life = Math.max(proj.life, 1.35);
    proj.maxLife = Math.max(proj.maxLife, 1.35);
    proj.pierceLeft = Math.max(proj.pierceLeft, 1);
    proj.bouncesLeft = Math.max(proj.bouncesLeft, 0);
    proj.overcharged = false;
    proj.relicTint = '#fef08a';
    proj.color = '#fef08a';
    proj.hitIds.length = 0;
  }

  rt.succeeded = true;
  rt.reflectedInWindow += 1;

  world.spawnParticles(proj.x, proj.y, '#fef08a', 12, 240, [2.2, 4.4]);

  if (rt.reflectedInWindow === 1) {
    world.withPlayer(player, () => {
      world.restoreMana(PARRY_CONFIG.perfectManaGain, true);
      grantAggressiveVitalityTrickle(world, player, 'parry');
      player.parryCooldown = 0;
      player.dashCooldownTimer = Math.max(0, player.dashCooldownTimer - PARRY_CONFIG.perfectDashCdCutSec);
      player.meleeCooldownTimer = Math.min(player.meleeCooldownTimer, PARRY_CONFIG.chainMeleeCdCapSec);
      capWeaponCooldown(player, player.activeWeapon, PARRY_CONFIG.chainMeleeCdCapSec);
      player.hyperReflexTimer = Math.max(player.hyperReflexTimer, 0.45);

      world.spawnShockwave(proj.x, proj.y, 84, '#fef08a', 0.24);
      world.spawnFloatingText(player.x, player.y - 38, '¡PARRY PERFECTO! +28 MP', '#fde047', 'callout', 1.15);
      triggerVoltaicConduitPulse(world, player.x, player.y, 'perfect_parry', player.slot, 160);
      onMeleeDeflectRelics(world, player, 1);
      onClassSkillMeleeOrParry(world, player, 0, 1);
      onSynergyParrySuccess(world, player, rt.meleeDmg);
      for (let i = 0; i < world.enemies.length; i++) {
        const e = world.enemies[i];
        const dx = e.x - player.x;
        const dy = e.y - player.y;
        const d = Math.hypot(dx, dy);
        if (!e.dying && d <= 128 + e.radius) {
          const nx = d > 0.1 ? dx / d : Math.cos(player.aimAngle);
          const ny = d > 0.1 ? dy / d : Math.sin(player.aimAngle);
          e.vx += nx * 240;
          e.vy += ny * 240;
          markEnemyDisplaced(world, e, 'parry_knockback', player.slot);
          if (rt.bladeRank >= 5) world.damageEnemy(e, Math.round(rt.meleeDmg * 0.65), 0, 0, false);
        }
      }
      if (rt.bladeRank >= 5) world.spawnShockwave(player.x, player.y, 128, '#fde047', 0.26);

      if (emitAsyncEvent) {
        world.bus.emit('meleeSwung', {
          x: player.x,
          y: player.y,
          angle: player.aimAngle,
          hits: 0,
          deflected: 1,
        });
      }
    });
  }
}

/**
 * Opens a strict 0.16s Parry Window when executing a melee swing (only if parryCooldown <= 0).
 * Immediately reflects any enemy projectile already inside the parry arc.
 */
export function openStrictParryWindow(
  world: World,
  player: PlayerEntity,
  range: number,
  arcHalf: number,
  meleeDmg: number,
  bladeRank = 0,
): { opened: boolean; deflectedNow: number } {
  if ((player.parryCooldown ?? 0) > 0) {
    return { opened: false, deflectedNow: 0 };
  }

  const rt: ParryWindowRuntime = {
    range,
    arcHalf,
    aimAngle: player.aimAngle,
    succeeded: false,
    reflectedInWindow: 0,
    bladeRank,
    meleeDmg,
  };
  world.runtime.parryRuntime[player.slot] = rt;
  const parryMult = getDifficultyModeDef(world.difficultyMode).parryWindowMult;
  player.parryWindowTimer = +(PARRY_CONFIG.windowSec * parryMult).toFixed(4);

  let deflectedNow = tryParryIncomingMortarTelegraphs(world, player, range);
  if (deflectedNow > 0) {
    rt.succeeded = true;
    rt.reflectedInWindow += deflectedNow;
  }
  world.projectiles.forEachActive((proj) => {
    if (proj.owner !== 'enemy') return;
    if (isProjectileInParryArc(player, proj, rt)) {
      reflectEnemyProjectile(world, player, proj, rt, false);
      deflectedNow += 1;
    }
  });

  return { opened: true, deflectedNow };
}

/**
 * Called by CollisionSystem before an enemy projectile damages a player:
 * if the player's strict 0.16s parry window is open, reflects the projectile instead!
 */
export function tryInterceptProjectileWithParry(
  world: World,
  player: PlayerEntity,
  proj: ProjectileEntity,
): boolean {
  if ((player.parryWindowTimer ?? 0) <= 0 || proj.owner !== 'enemy') return false;
  const rt = world.runtime.parryRuntime[player.slot] ?? {
    range: player.stats.meleeRange,
    arcHalf: (135 * Math.PI) / 360,
    aimAngle: player.aimAngle,
    succeeded: false,
    reflectedInWindow: 0,
    bladeRank: 0,
    meleeDmg: player.stats.meleeDamage,
  };
  if (!isProjectileInParryArc(player, proj, rt)) return false;
  world.runtime.parryRuntime[player.slot] = rt;
  reflectEnemyProjectile(world, player, proj, rt, true);
  return true;
}

/**
 * Ticks strict parry window, miss cooldown, trigger heat cooling, and controlled tactical MP regen.
 * Must be called once per fixed simulation tick per player from WeaponSystem.
 */
export function tickCombatCommitmentAndParry(
  world: World,
  player: PlayerEntity,
  holdingRangedFire: boolean,
  dt: number,
): void {
  if ((player.commitmentSlowTimer ?? 0) > 0) {
    player.commitmentSlowTimer = Math.max(0, (player.commitmentSlowTimer ?? 0) - dt);
  }

  // 1. Active 0.16s parry window: scan incoming enemy projectiles, then resolve miss cooldown on close
  if ((player.parryWindowTimer ?? 0) > 0) {
    const rt = world.runtime.parryRuntime[player.slot];
    if (rt) {
      world.projectiles.forEachActive((proj) => {
        if (proj.owner !== 'enemy') return;
        if (isProjectileInParryArc(player, proj, rt)) {
          reflectEnemyProjectile(world, player, proj, rt, true);
        }
      });
    }
    player.parryWindowTimer = Math.max(0, (player.parryWindowTimer ?? 0) - dt);
    if (player.parryWindowTimer <= 0) {
      const succeeded = rt?.succeeded ?? false;
      delete world.runtime.parryRuntime[player.slot];
      player.parryCooldown = succeeded ? 0 : PARRY_CONFIG.missCooldownSec;
    }
  } else if ((player.parryCooldown ?? 0) > 0) {
    player.parryCooldown = Math.max(0, (player.parryCooldown ?? 0) - dt);
  }

  // 2. Trigger heat ramp/dissipation (~1.4s continuous fire to max, ~0.55s cool on release)
  const profile = getWeaponCommitmentProfile(player.activeWeapon);
  const pauseSec = holdingRangedFire && profile.family !== 'melee'
    ? 0
    : Math.min(10, (player.manaSpendPauseSec ?? 0) + dt);
  player.manaSpendPauseSec = pauseSec;

  if (holdingRangedFire && profile.family !== 'melee') {
    if (player.mana > 0) {
      // Keep heat topped up smoothly while holding trigger (ranged shots also bump per-shot heat)
      const heatBuildMult = getDecisionHeatBuildMult(world, player.slot);
      const passiveRamp = (dt / MP_ECONOMY_CONFIG.heatRampSec) * 0.25 * profile.heatRampMult * heatBuildMult;
      player.triggerHeat = Math.min(1, +((player.triggerHeat ?? 0) + passiveRamp).toFixed(4));
    }
  } else if (pauseSec >= 0.12 && (player.triggerHeat ?? 0) > 0 && !shouldBlockPassiveHeatCooling(world, player)) {
    const heatCoolMult = getDecisionHeatCoolMult(world);
    player.triggerHeat = Math.max(0, +((player.triggerHeat ?? 0) - (dt / MP_ECONOMY_CONFIG.heatCoolSec) * heatCoolMult).toFixed(4));
  }

  // 3. Controlled tactical MP regeneration ONLY after >= 0.85s without spending MP firing
  if (player.hp > 0 && player.mana < player.maxMana && pauseSec >= MP_ECONOMY_CONFIG.pauseDelaySec) {
    const bonusRegen = Math.max(0, player.stats.manaRegen - BASE_PLAYER_STATS.manaRegen);
    const nearCover = isPlayerNearTacticalCover(world, player);
    const moving = Math.hypot(player.vx, player.vy) > 42;
    const contextMult = nearCover
      ? MP_ECONOMY_CONFIG.coverPauseRegenMult
      : moving
        ? MP_ECONOMY_CONFIG.openMovingRegenMult
        : 1.0;
    const rate = MP_ECONOMY_CONFIG.basePauseRegenPerSec * contextMult + bonusRegen;
    player.mana = Math.min(player.maxMana, player.mana + rate * dt);
  }
}
