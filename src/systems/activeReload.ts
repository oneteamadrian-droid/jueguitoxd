/**
 * Active Reload / Tactical Vent (`Recarga con decisión`, `activeReload.ts`):
 * - Triggered voluntarily via `[R]` on any ranged weapon (ballistic reload or energy vent).
 * - Pressing `[R]` a second time inside the sweet spot cuts the cycle short, vents trigger heat,
 *   starts passive MP recovery immediately, and arms 2–3 empowered rounds (crisp gold flash + feel).
 * - Mistiming jams the cycle (`+0.45s` extension).
 * - In Rift-touched zones, the sweet spot locks to the double-beat pulse (`dos golpes`) of the
 *   nearest fallen/echo presence (`docs/design/SENSACION.md`).
 * - A finished cycle moves counted rounds from the reserve into a ballistic magazine (`ammo.ts`).
 *   Energy weapons have no magazine: their cycle only vents heat.
 * - Pure deterministic simulation helper (zero DOM, deterministic timing).
 */
import type { PlayerEntity, WeaponId } from '../core/types';
import type { World } from '../core/World';
import { AMMO_RULES, getWeaponCalibre } from '../data/ammoTable';
import { getWeaponImpact } from '../data/weaponImpactTable';
import { getAmmoReadout, refillMagazine } from './ammo';
import { MP_ECONOMY_CONFIG } from './weapons/combatCommitmentAndParry';
import { setWeaponCooldown } from './weapons/weaponStats';

export const ACTIVE_RELOAD_CONFIG = {
  jamPenaltySec: 0.45,
  sweetSpotGrace: 0.03,
  feedbackHoldSec: 0.55,
  riftBeatCycleSec: 1.35,
  riftSweetWidth: 0.18,
} as const;

export interface ActiveReloadState {
  weaponId: WeaponId;
  active: boolean;
  progress: number;
  durationSec: number;
  sweetStart: number;
  sweetEnd: number;
  riftSynced: boolean;
  riftPulsePhase: number;
  jammed: boolean;
  empoweredRounds: number;
  feedbackKind: 'none' | 'perfect' | 'jammed';
  feedbackTimer: number;
}

export function createActiveReloadState(weaponId: WeaponId = 'flick'): ActiveReloadState {
  return {
    weaponId,
    active: false,
    progress: 0,
    durationSec: 1.1,
    sweetStart: 0.52,
    sweetEnd: 0.70,
    riftSynced: false,
    riftPulsePhase: 0,
    jammed: false,
    empoweredRounds: 0,
    feedbackKind: 'none',
    feedbackTimer: 0,
  };
}

export function getActiveReloadState(world: World, slot: number, weaponId?: WeaponId): ActiveReloadState {
  let st = world.runtime.activeReloadBySlot[slot];
  if (!st) {
    st = createActiveReloadState(weaponId ?? world.player.activeWeapon);
    world.runtime.activeReloadBySlot[slot] = st;
  }
  return st;
}

/** True when the current room carries active Rift presence (double-beat sync for active reload). */
export function isRiftPresentInRoom(world: World): boolean {
  if ((world.runtime.crucible?.riftPressure ?? 0) > 0) return true;
  if (world.room.mutator === 'cursed_bounty' || world.room.biomeId === 'void') return true;
  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    if (e.echoName || e.fallenEchoAllyId) return true;
  }
  return false;
}

/** Computes a double-beat pulse envelope (0..1) mimicking two sharp knocks (`dos golpes`). */
export function evaluateRiftDoubleBeat(phase01: number): number {
  const p = ((phase01 % 1) + 1) % 1;
  const b1 = Math.exp(-Math.pow((p - 0.54) / 0.045, 2));
  const b2 = Math.exp(-Math.pow((p - 0.67) / 0.045, 2));
  return Math.min(1, b1 + b2 * 0.92);
}

/** Swapping weapons drops the cycle in progress and any armed rounds. It never refills a magazine. */
function syncReloadWeapon(st: ActiveReloadState, player: PlayerEntity): void {
  if (st.weaponId === player.activeWeapon) return;
  st.weaponId = player.activeWeapon;
  st.active = false;
  st.progress = 0;
  st.jammed = false;
  st.empoweredRounds = 0;
}

/** Damage multiplier of the next shot: rounds armed by a perfect reload hit harder. */
export function getEmpoweredDamageMult(world: World, player: PlayerEntity): number {
  const st = getActiveReloadState(world, player.slot, player.activeWeapon);
  return st.weaponId === player.activeWeapon && st.empoweredRounds > 0 ? AMMO_RULES.empoweredDamageMult : 1;
}

/** Uses up one empowered round after a completed ranged shot. Returns whether there was one. */
export function consumeEmpoweredRound(world: World, player: PlayerEntity): boolean {
  const st = getActiveReloadState(world, player.slot, player.activeWeapon);
  syncReloadWeapon(st, player);
  if (st.empoweredRounds <= 0) return false;
  st.empoweredRounds -= 1;
  return true;
}

/** A magazine reloads when it lacks rounds and the reserve has some; an energy weapon vents heat or low MP. */
function canStartCycle(world: World, player: PlayerEntity): boolean {
  if (getWeaponCalibre(player.activeWeapon)) {
    const ammo = getAmmoReadout(world, player, player.activeWeapon);
    return ammo !== null && ammo.rounds < ammo.magSize && ammo.reserve > 0;
  }
  if (getWeaponImpact(player.activeWeapon).family !== 'energy') return false;
  return (player.triggerHeat ?? 0) > 0.05 || player.mana < player.maxMana * 0.98;
}

export type ActiveReloadActionOutcome = 'ignored' | 'started' | 'perfect' | 'jammed';

/**
 * Handles a `[R]` reload press during combat:
 * - First press starts the active reload / vent cycle.
 * - Second press resolves the timing decision (Perfect shortens & empowers; Miss jams & lengthens).
 */
export function triggerActiveReloadPress(world: World, player: PlayerEntity): ActiveReloadActionOutcome {
  if (player.hp <= 0) return 'ignored';
  const impact = getWeaponImpact(player.activeWeapon);
  if (impact.family === 'melee' || impact.reloadSec <= 0) return 'ignored';

  const st = getActiveReloadState(world, player.slot, player.activeWeapon);
  syncReloadWeapon(st, player);

  // Resolve timing decision on second press
  if (st.active) {
    if (st.jammed) return 'ignored';
    const grace = ACTIVE_RELOAD_CONFIG.sweetSpotGrace;
    const hit = st.progress >= st.sweetStart - grace && st.progress <= st.sweetEnd + grace;
    if (hit) {
      st.active = false;
      st.progress = 0;
      st.jammed = false;
      refillMagazine(world, player, player.activeWeapon);
      const loaded = getAmmoReadout(world, player, player.activeWeapon)?.rounds ?? impact.magSize;
      st.empoweredRounds = Math.min(3, loaded, Math.max(2, Math.ceil(impact.magSize * 0.35)));
      st.feedbackKind = 'perfect';
      st.feedbackTimer = ACTIVE_RELOAD_CONFIG.feedbackHoldSec;
      player.triggerHeat = 0;
      player.manaSpendPauseSec = Math.max(player.manaSpendPauseSec ?? 0, MP_ECONOMY_CONFIG.pauseDelaySec);
      setWeaponCooldown(player, player.activeWeapon, 0);
      return 'perfect';
    }
    st.jammed = true;
    st.durationSec = +(st.durationSec + ACTIVE_RELOAD_CONFIG.jamPenaltySec).toFixed(3);
    st.feedbackKind = 'jammed';
    st.feedbackTimer = ACTIVE_RELOAD_CONFIG.feedbackHoldSec * 0.85;
    return 'jammed';
  }

  if (!canStartCycle(world, player)) return 'ignored';

  const riftSynced = isRiftPresentInRoom(world);
  st.active = true;
  st.jammed = false;
  st.progress = 0;
  st.durationSec = riftSynced ? ACTIVE_RELOAD_CONFIG.riftBeatCycleSec : impact.reloadSec;
  st.riftSynced = riftSynced;
  st.sweetStart = riftSynced ? 0.51 : impact.sweetSpotStart;
  st.sweetEnd = riftSynced ? 0.51 + ACTIVE_RELOAD_CONFIG.riftSweetWidth : impact.sweetSpotEnd;
  st.feedbackKind = 'none';
  st.feedbackTimer = 0;
  // A half-drawn charge does not survive the hands leaving the trigger.
  player.weaponCharging = false;
  player.weaponCharge = 0;
  return 'started';
}

/** Advances active reload progress and cancels cleanly if the player swaps weapons. */
export function tickActiveReload(world: World, player: PlayerEntity, dt: number): ActiveReloadState {
  const st = getActiveReloadState(world, player.slot, player.activeWeapon);
  const safeDt = Math.max(0, dt);

  syncReloadWeapon(st, player);

  if (st.feedbackTimer > 0) {
    st.feedbackTimer = Math.max(0, st.feedbackTimer - safeDt);
    if (st.feedbackTimer <= 0) st.feedbackKind = 'none';
  }

  st.riftPulsePhase = (st.riftPulsePhase + safeDt / ACTIVE_RELOAD_CONFIG.riftBeatCycleSec) % 1;

  if (!st.active) return st;

  st.progress = Math.min(1, st.progress + safeDt / Math.max(0.2, st.durationSec));
  if (st.progress >= 1) {
    st.active = false;
    st.progress = 0;
    st.jammed = false;
    refillMagazine(world, player, player.activeWeapon);
    player.triggerHeat = Math.max(0, +((player.triggerHeat ?? 0) - 0.55).toFixed(4));
  }
  return st;
}
