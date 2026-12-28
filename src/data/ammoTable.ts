/**
 * Counted-ammo balance catalog: reserves, grants, drops and pickup ids for the three calibres.
 * Magazine sizes and reload times stay in `weaponImpactTable.ts`. Pure static data.
 */
import type { PickupKind, WeaponId } from '../core/types';
import { AMMO_EXPLOSIVE_HEX, AMMO_HEAVY_HEX, AMMO_LIGHT_HEX } from './visualPalette';
import { getWeaponImpact, type AmmoKind } from './weaponImpactTable';
import { WEAPON_META_MAP } from './weapons';

export interface AmmoCalibreSpec {
  readonly maxReserve: number;
  /** Reserve granted once, the first time a weapon of this calibre is carried. */
  readonly weaponGrant: number;
  readonly enemyDrop: number;
  readonly crateDrop: number;
  readonly pickupKind: PickupKind;
  readonly label: string;
  readonly color: string;
}

export const AMMO_KINDS: readonly AmmoKind[] = ['light', 'heavy', 'explosive'];

export const AMMO_TABLE: Readonly<Record<AmmoKind, AmmoCalibreSpec>> = {
  light: { maxReserve: 90, weaponGrant: 30, enemyDrop: 10, crateDrop: 12, pickupKind: 'ammo_light', label: 'Ligera', color: AMMO_LIGHT_HEX },
  heavy: { maxReserve: 24, weaponGrant: 8, enemyDrop: 3, crateDrop: 4, pickupKind: 'ammo_heavy', label: 'Pesada', color: AMMO_HEAVY_HEX },
  explosive: { maxReserve: 10, weaponGrant: 3, enemyDrop: 1, crateDrop: 2, pickupKind: 'ammo_explosive', label: 'Explosiva', color: AMMO_EXPLOSIVE_HEX },
};

export const AMMO_RULES = {
  enemyDropChance: 0.22,
  eliteDropChance: 1,
  crateDropChance: 0.4,
  /** A player with less than one magazine left gets a guaranteed drop, at most this often. */
  pityCooldownSec: 12,
  dryClickEverySec: 0.4,
  emptyTextEverySec: 0.9,
  /** Damage of the rounds armed by a perfect reload. */
  empoweredDamageMult: 1.2,
} as const;

/** Calibre a weapon feeds on, or null for energy, melee and the two weapons paid in blood. */
export function getWeaponCalibre(weaponId: WeaponId): AmmoKind | null {
  const impact = getWeaponImpact(weaponId);
  if (impact.family !== 'ballistic' || impact.magSize <= 0) return null;
  return WEAPON_META_MAP[weaponId].manaCost > 0 ? impact.ammoKind : null;
}

export function getPickupCalibre(kind: PickupKind): AmmoKind | null {
  switch (kind) {
    case 'ammo_light': return 'light';
    case 'ammo_heavy': return 'heavy';
    case 'ammo_explosive': return 'explosive';
    default: return null;
  }
}

/** What one shot costs, as shown in menus. */
export function describeShotCost(weaponId: WeaponId): string {
  const calibre = getWeaponCalibre(weaponId);
  return calibre ? `1 ${AMMO_TABLE[calibre].label}` : `${WEAPON_META_MAP[weaponId].manaCost} MP`;
}
