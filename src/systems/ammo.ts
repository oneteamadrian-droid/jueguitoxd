/**
 * Counted ammunition: rounds left in each magazine and reserve per calibre, per player slot.
 * The state lives in `world.runtime.ammoBySlot`, so it is saved with the run and owned by the co-op host.
 * A ballistic weapon seen for the first time gets a full magazine plus its grant; that also hydrates old saves.
 */
import type { PlayerEntity, WeaponId } from '../core/types';
import type { World } from '../core/World';
import { AMMO_KINDS, AMMO_TABLE, getWeaponCalibre } from '../data/ammoTable';
import { type AmmoKind } from '../data/weaponImpactTable';
import { WEAPON_META_MAP } from '../data/weapons';
import { getLargestMagazine, getMagazineSize, tickMounts } from './weapons/weaponMounts';

export interface PlayerAmmoState {
  /** Rounds in the magazine. A weapon keeps its entry for the whole run, so its grant is given once. */
  rounds: Partial<Record<WeaponId, number>>;
  reserve: Record<AmmoKind, number>;
  dryClickSec: number;
  emptyTextSec: number;
  pityCooldownSec: number;
}

export interface AmmoReadout {
  readonly rounds: number;
  readonly reserve: number;
  readonly magSize: number;
}

export function createPlayerAmmoState(): PlayerAmmoState {
  return { rounds: {}, reserve: { light: 0, heavy: 0, explosive: 0 }, dryClickSec: 0, emptyTextSec: 0, pityCooldownSec: 0 };
}

function grantFirstTime(state: PlayerAmmoState, player: PlayerEntity, weaponId: WeaponId): void {
  if (state.rounds[weaponId] !== undefined) return;
  const calibre = getWeaponCalibre(weaponId);
  if (!calibre) return;
  const spec = AMMO_TABLE[calibre];
  state.rounds[weaponId] = getMagazineSize(player, weaponId);
  state.reserve[calibre] = Math.min(spec.maxReserve, state.reserve[calibre] + spec.weaponGrant);
}

/** Ammo state of a player, granting magazine and reserve to any carried weapon seen for the first time. */
export function getPlayerAmmo(world: World, player: PlayerEntity): PlayerAmmoState {
  const state = (world.runtime.ammoBySlot[player.slot] ??= createPlayerAmmoState());
  for (let i = 0; i < player.unlockedWeapons.length; i++) grantFirstTime(state, player, player.unlockedWeapons[i]);
  grantFirstTime(state, player, player.activeWeapon);
  return state;
}

/** Magazine and reserve of one weapon, or null when it does not use ammunition. */
export function getAmmoReadout(world: World, player: PlayerEntity, weaponId: WeaponId): AmmoReadout | null {
  const calibre = getWeaponCalibre(weaponId);
  if (!calibre) return null;
  const state = getPlayerAmmo(world, player);
  return {
    rounds: state.rounds[weaponId] ?? 0,
    reserve: state.reserve[calibre],
    magSize: getMagazineSize(player, weaponId),
  };
}

export function buildHudWeaponAmmo(world: World, player: PlayerEntity): Partial<Record<WeaponId, AmmoReadout>> {
  const out: Partial<Record<WeaponId, AmmoReadout>> = {};
  for (const id of player.unlockedWeapons) {
    const readout = getAmmoReadout(world, player, id);
    if (readout) out[id] = readout;
  }
  return out;
}

export function spendRound(world: World, player: PlayerEntity, weaponId: WeaponId): void {
  const state = getPlayerAmmo(world, player);
  state.rounds[weaponId] = Math.max(0, (state.rounds[weaponId] ?? 0) - 1);
}

/** Moves rounds from the reserve into the magazine, never more than the reserve holds. */
export function refillMagazine(world: World, player: PlayerEntity, weaponId: WeaponId): number {
  const calibre = getWeaponCalibre(weaponId);
  if (!calibre) return 0;
  const state = getPlayerAmmo(world, player);
  const have = state.rounds[weaponId] ?? 0;
  const moved = Math.max(0, Math.min(getMagazineSize(player, weaponId) - have, state.reserve[calibre]));
  state.rounds[weaponId] = have + moved;
  state.reserve[calibre] -= moved;
  return moved;
}

/** Up to `count` rounds from the reserve straight into the weapon in hand, without a reload. */
export function loadRounds(world: World, player: PlayerEntity, count: number): void {
  const weaponId = player.activeWeapon;
  const calibre = getWeaponCalibre(weaponId);
  if (!calibre) return;
  const state = getPlayerAmmo(world, player);
  const have = state.rounds[weaponId] ?? 0;
  const moved = Math.max(0, Math.min(count, getMagazineSize(player, weaponId) - have, state.reserve[calibre]));
  state.rounds[weaponId] = have + moved;
  state.reserve[calibre] -= moved;
}

export function hasReserveRoom(world: World, player: PlayerEntity, calibre: AmmoKind): boolean {
  return getPlayerAmmo(world, player).reserve[calibre] < AMMO_TABLE[calibre].maxReserve;
}

/** Adds to the reserve up to its cap and returns what was actually kept. */
export function addReserveAmmo(world: World, player: PlayerEntity, calibre: AmmoKind, amount: number): number {
  const reserve = getPlayerAmmo(world, player).reserve;
  const before = reserve[calibre];
  reserve[calibre] = Math.min(AMMO_TABLE[calibre].maxReserve, before + Math.max(0, Math.floor(amount)));
  return reserve[calibre] - before;
}

/** The Hub firing range has no crates or bodies: practice never empties the reserve. */
export function keepHubReserveStocked(world: World, player: PlayerEntity): void {
  for (const calibre of AMMO_KINDS) addReserveAmmo(world, player, calibre, AMMO_TABLE[calibre].maxReserve);
}

export function tickPlayerAmmo(world: World, player: PlayerEntity, dt: number): void {
  tickMounts(player, dt);
  const state = getPlayerAmmo(world, player);
  state.dryClickSec = Math.max(0, state.dryClickSec - dt);
  state.emptyTextSec = Math.max(0, state.emptyTextSec - dt);
  state.pityCooldownSec = Math.max(0, state.pityCooldownSec - dt);
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const whole = (v: unknown, max: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : 0;
const seconds = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, v) : 0);

/** Restores saved ammo. Anything missing is left out, and `getPlayerAmmo` hydrates it on first use. */
export function sanitizeAmmoBySlot(raw: unknown): Record<number, PlayerAmmoState> {
  const out: Record<number, PlayerAmmoState> = {};
  if (!isRecord(raw)) return out;
  for (const [slot, value] of Object.entries(raw)) {
    if (!isRecord(value) || !isRecord(value.rounds) || !isRecord(value.reserve)) continue;
    const state = createPlayerAmmoState();
    for (const id of Object.keys(WEAPON_META_MAP) as WeaponId[]) {
      if (typeof value.rounds[id] !== 'number' || !getWeaponCalibre(id)) continue;
      state.rounds[id] = whole(value.rounds[id], getLargestMagazine(id));
    }
    for (const calibre of AMMO_KINDS) state.reserve[calibre] = whole(value.reserve[calibre], AMMO_TABLE[calibre].maxReserve);
    state.dryClickSec = seconds(value.dryClickSec);
    state.emptyTextSec = seconds(value.emptyTextSec);
    state.pityCooldownSec = seconds(value.pityCooldownSec);
    out[Number(slot)] = state;
  }
  return out;
}
