/**
 * Manual Slow Medkit System (`medkitSystem.ts`):
 * - Scarce manual medkit charges on player (default Asedio: start 2, max 3; scaled by difficulty mode).
 * - Refillable at Refuges, supply caches, and the Compuerta gift.
 * - Holding the medkit key (`KeyH`) channels a slow, exposed ~1.6 s heal:
 *   reduces move speed while channeling, cancels on dash / attack / heavy hit (without spending charge),
 *   restores meaningful HP on completion, and signals the active squad ally into a protective cover stance.
 * Pure headless TypeScript (zero DOM, zero Math.random).
 */
import type { PlayerEntity } from '../core/types';
import type { World } from '../core/World';
import { getDifficultyModeDef } from '../data/difficultyModes';
import { HEAL_HEX, PLAYER_THREAT_HEX } from '../data/visualPalette';

export const MEDKIT_CONFIG = {
  /** Slow, exposed channel time to apply a field medkit. */
  channelDurationSec: 1.6,
  /** Movement speed multiplier while channeling (vulnerable & committed). */
  channelMoveSpeedMult: 0.42,
  /** Meaningful HP restored upon completing the full channel. */
  healAmount: 2,
  /** Canonical default starting charges (Asedio). */
  defaultStartCharges: 2,
  /** Canonical default maximum carried charges (Asedio). */
  defaultMaxCharges: 3,
} as const;

export type MedkitRefillSource = 'refuge' | 'supply_cache' | 'compuerta_gift';

export type MedkitCancelReason = 'dash' | 'attack' | 'heavy_hit' | 'released' | 'downed';

export interface PlayerMedkitState {
  charges: number;
  maxCharges: number;
  channeling: boolean;
  channelElapsedSec: number;
  channelDurationSec: number;
  interruptedFlashSec: number;
  completedFlashSec: number;
}

export interface MedkitStepResult {
  readonly state: PlayerMedkitState;
  readonly startedNow: boolean;
  readonly completedNow: boolean;
  readonly canceledNow: boolean;
  readonly coverRequested: boolean;
}

const TIMER_EPSILON = 1e-6;

export function createPlayerMedkitState(startCharges: number, maxCharges: number): PlayerMedkitState {
  const safeMax = Math.max(1, Math.floor(maxCharges));
  const safeStart = Math.max(0, Math.min(safeMax, Math.floor(startCharges)));
  return {
    charges: safeStart,
    maxCharges: safeMax,
    channeling: false,
    channelElapsedSec: 0,
    channelDurationSec: MEDKIT_CONFIG.channelDurationSec,
    interruptedFlashSec: 0,
    completedFlashSec: 0,
  };
}

/** Returns (or lazily initializes) the player's medkit state respecting the active difficulty mode. */
export function getPlayerMedkitState(world: World, player: PlayerEntity): PlayerMedkitState {
  if (!world.runtime.medkitBySlot) world.runtime.medkitBySlot = {};
  let st = world.runtime.medkitBySlot[player.slot];
  if (!st) {
    const diff = getDifficultyModeDef(world.difficultyMode);
    st = createPlayerMedkitState(diff.startingMedkits, diff.maxMedkits);
    world.runtime.medkitBySlot[player.slot] = st;
  }
  return st;
}

/** Resets every player's medkits to the active difficulty mode's starting charges at run start. */
export function resetMedkitsForRun(world: World): void {
  const diff = getDifficultyModeDef(world.difficultyMode);
  world.runtime.medkitBySlot = {};
  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    world.runtime.medkitBySlot[p.slot] = createPlayerMedkitState(diff.startingMedkits, diff.maxMedkits);
  }
}

/** Updates max/starting bounds cleanly when difficulty mode changes (clamps current charges to new max). */
export function syncMedkitCapsToDifficulty(world: World, refillToStart = false): void {
  const diff = getDifficultyModeDef(world.difficultyMode);
  if (!world.runtime.medkitBySlot) world.runtime.medkitBySlot = {};
  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    const existing = world.runtime.medkitBySlot[p.slot];
    if (!existing || refillToStart) {
      world.runtime.medkitBySlot[p.slot] = createPlayerMedkitState(diff.startingMedkits, diff.maxMedkits);
    } else {
      existing.maxCharges = diff.maxMedkits;
      existing.charges = Math.min(existing.charges, diff.maxMedkits);
    }
  }
}

/** Refills medkit charges at Refuges, supply caches, or the Compuerta gift. Returns charges added. */
export function refillPlayerMedkits(
  world: World,
  player: PlayerEntity,
  amount: number,
  source: MedkitRefillSource,
): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  const st = getPlayerMedkitState(world, player);
  const before = st.charges;
  st.charges = Math.min(st.maxCharges, st.charges + Math.floor(amount));
  const added = st.charges - before;
  if (added > 0) {
    const label =
      source === 'compuerta_gift'
        ? `+${added} BOTIQUÍN · COMPUERTA`
        : source === 'refuge'
          ? `+${added} BOTIQUÍN · REFUGIO`
          : `+${added} BOTIQUÍN`;
    world.spawnFloatingText(player.x, player.y - 36, label, HEAL_HEX, 'reward', 1.0);
  }
  return added;
}

export function isPlayerChannelingMedkit(world: World, slot: number): boolean {
  return Boolean(world.runtime.medkitBySlot?.[slot]?.channeling);
}

export function getMedkitMoveSpeedMultiplier(world: World, slot: number): number {
  return isPlayerChannelingMedkit(world, slot) ? MEDKIT_CONFIG.channelMoveSpeedMult : 1;
}

/** Cancels an active medkit channel without consuming the charge. */
export function cancelMedkitChannel(
  world: World,
  player: PlayerEntity,
  reason: MedkitCancelReason,
): boolean {
  const st = world.runtime.medkitBySlot?.[player.slot];
  if (!st || !st.channeling) return false;
  st.channeling = false;
  st.channelElapsedSec = 0;
  if (reason === 'heavy_hit' || reason === 'dash' || reason === 'attack') {
    st.interruptedFlashSec = 0.45;
  }
  if (reason === 'heavy_hit') {
    world.spawnFloatingText(player.x, player.y - 34, 'BOTIQUÍN INTERRUMPIDO', PLAYER_THREAT_HEX, 'warning', 0.92);
  }
  world.bus.emit('medkitCanceled', { slot: player.slot, x: player.x, y: player.y, reason });
  return true;
}

/**
 * Advances manual medkit channeling for one simulation tick.
 * Requires holding the medkit key for `MEDKIT_CONFIG.channelDurationSec` (~1.6 s).
 */
export function stepMedkitChannel(
  world: World,
  player: PlayerEntity,
  holdingMedkit: boolean,
  interruptedByAction: boolean,
  dt: number,
): MedkitStepResult {
  const st = getPlayerMedkitState(world, player);
  if (dt > 0) {
    if (st.interruptedFlashSec > 0) st.interruptedFlashSec = Math.max(0, st.interruptedFlashSec - dt);
    if (st.completedFlashSec > 0) st.completedFlashSec = Math.max(0, st.completedFlashSec - dt);
  }

  if (player.hp <= 0) {
    const canceled = cancelMedkitChannel(world, player, 'downed');
    return { state: st, startedNow: false, completedNow: false, canceledNow: canceled, coverRequested: false };
  }

  if (st.channeling) {
    if (interruptedByAction || player.dashTimer > 0) {
      cancelMedkitChannel(world, player, player.dashTimer > 0 ? 'dash' : 'attack');
      return { state: st, startedNow: false, completedNow: false, canceledNow: true, coverRequested: false };
    }
    if (!holdingMedkit) {
      cancelMedkitChannel(world, player, 'released');
      return { state: st, startedNow: false, completedNow: false, canceledNow: true, coverRequested: false };
    }

    st.channelElapsedSec += Math.max(0, dt);
    if (st.channelElapsedSec >= st.channelDurationSec - TIMER_EPSILON) {
      st.channeling = false;
      st.channelElapsedSec = 0;
      st.charges = Math.max(0, st.charges - 1);
      st.completedFlashSec = 0.6;
      const beforeHp = player.hp;
      player.hp = Math.min(player.maxHp, player.hp + MEDKIT_CONFIG.healAmount);
      player.trailHp = Math.max(player.trailHp, player.hp);
      const healed = player.hp - beforeHp;
      world.spawnParticles(player.x, player.y, HEAL_HEX, 14, 165, [2.0, 4.0]);
      world.spawnFloatingText(player.x, player.y - 36, `+${healed} VIDA · BOTIQUÍN`, HEAL_HEX, 'reward', 1.08);
      world.bus.emit('medkitCompleted', {
        slot: player.slot,
        x: player.x,
        y: player.y,
        healed,
        chargesLeft: st.charges,
      });
      return { state: st, startedNow: false, completedNow: true, canceledNow: false, coverRequested: false };
    }

    return { state: st, startedNow: false, completedNow: false, canceledNow: false, coverRequested: true };
  }

  const canStart =
    holdingMedkit &&
    !interruptedByAction &&
    player.dashTimer <= 0 &&
    st.charges > 0 &&
    player.hp < player.maxHp;

  if (canStart) {
    st.channeling = true;
    st.channelElapsedSec = Math.max(0, dt);
    world.bus.emit('medkitStarted', { slot: player.slot, x: player.x, y: player.y });
    return { state: st, startedNow: true, completedNow: false, canceledNow: false, coverRequested: true };
  }

  return { state: st, startedNow: false, completedNow: false, canceledNow: false, coverRequested: false };
}

/** Sanitizes persisted medkit states from a suspend-save (pre-PR saves initialize from difficulty defaults). */
export function sanitizeMedkitBySlot(raw: unknown): Record<number, PlayerMedkitState> {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {};
  const out: Record<number, PlayerMedkitState> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const slot = Number(k);
    if (!Number.isInteger(slot) || slot < 0 || typeof v !== 'object' || v === null) continue;
    const r = v as Partial<PlayerMedkitState>;
    const maxCharges =
      typeof r.maxCharges === 'number' && Number.isFinite(r.maxCharges)
        ? Math.max(1, Math.min(6, Math.floor(r.maxCharges)))
        : MEDKIT_CONFIG.defaultMaxCharges;
    const charges =
      typeof r.charges === 'number' && Number.isFinite(r.charges)
        ? Math.max(0, Math.min(maxCharges, Math.floor(r.charges)))
        : Math.min(maxCharges, MEDKIT_CONFIG.defaultStartCharges);
    out[slot] = createPlayerMedkitState(charges, maxCharges);
  }
  return out;
}
