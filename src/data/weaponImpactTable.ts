/**
 * Single source of truth for weapon impact feel, resource family, ammo caliber,
 * recoil, muzzle flash room lighting, shell casings, wall/cover wear, hitstop gating,
 * and active reload timing across all 32 weapons (plus melee & parry).
 *
 * Pure static data catalog (zero simulation runtime imports).
 */
import type { WeaponId } from '../core/types';
import {
  AMMO_ENERGY_HEX,
  AMMO_EXPLOSIVE_HEX,
  AMMO_HEAVY_HEX,
  AMMO_LIGHT_HEX,
  FRIENDLY_WARM_HEX,
  MUZZLE_WARM_WHITE_HEX,
  PLAYER_ROCKET_HEX,
  PLAYER_SLASH_HEX,
  UI_ROLE_HEX,
} from './visualPalette';

export type WeaponResourceFamily = 'ballistic' | 'energy' | 'melee';
export type AmmoKind = 'light' | 'heavy' | 'explosive';
export type CasingKind = 'brass_light' | 'brass_shell' | 'brass_heavy' | 'cell' | 'none';
export type WallChipKind = 'splinter' | 'dust' | 'glass' | 'scorch' | 'frost';
export type ImpactHitstopKind = 'shotgun' | 'melee' | 'parry' | 'finisher' | 'none';

export interface WeaponImpactProfile {
  readonly family: WeaponResourceFamily;
  readonly ammoKind: AmmoKind | null;
  readonly ammoLabel: string;
  readonly ammoColor: string;
  readonly magSize: number;
  readonly reloadSec: number;
  readonly sweetSpotStart: number;
  readonly sweetSpotEnd: number;
  readonly flashRadius: number;
  readonly flashLifeSec: number;
  readonly flashLightRadius: number;
  readonly flashLightIntensity: number;
  readonly flashColor: string;
  readonly squashX: number;
  readonly squashY: number;
  readonly recoilKick: number;
  readonly bodyPushSpeed: number;
  readonly cameraTrauma: number;
  readonly cameraKickForce: number;
  readonly cameraRecoilPx: number;
  readonly hitstopKind: ImpactHitstopKind;
  readonly hitstopSec: number;
  readonly enemyYieldPx: number;
  readonly bloodBurstCount: number;
  readonly wallChipKind: WallChipKind;
  readonly wallChipCount: number;
  readonly casingKind: CasingKind;
  readonly casingCount: number;
  readonly smokeCount: number;
  readonly reticleRadius: number;
}

type ImpactOverrides = Partial<WeaponImpactProfile>;

const LIGHT_BASE: WeaponImpactProfile = {
  family: 'ballistic', ammoKind: 'light', ammoLabel: 'Ligera', ammoColor: AMMO_LIGHT_HEX,
  magSize: 12, reloadSec: 1.15, sweetSpotStart: 0.52, sweetSpotEnd: 0.70,
  flashRadius: 22, flashLifeSec: 0.07, flashLightRadius: 140, flashLightIntensity: 0.25, flashColor: MUZZLE_WARM_WHITE_HEX,
  squashX: 0.88, squashY: 1.12, recoilKick: 5.0, bodyPushSpeed: 0,
  cameraTrauma: 0.11, cameraKickForce: 1.8, cameraRecoilPx: 5.0,
  hitstopKind: 'none', hitstopSec: 0, enemyYieldPx: 4.8, bloodBurstCount: 3,
  wallChipKind: 'dust', wallChipCount: 4, casingKind: 'brass_light', casingCount: 1, smokeCount: 1, reticleRadius: 12,
};

const HEAVY_BASE: WeaponImpactProfile = {
  family: 'ballistic', ammoKind: 'heavy', ammoLabel: 'Pesada', ammoColor: AMMO_HEAVY_HEX,
  magSize: 5, reloadSec: 1.40, sweetSpotStart: 0.54, sweetSpotEnd: 0.70,
  flashRadius: 36, flashLifeSec: 0.095, flashLightRadius: 245, flashLightIntensity: 0.42, flashColor: MUZZLE_WARM_WHITE_HEX,
  squashX: 0.78, squashY: 1.24, recoilKick: 10.0, bodyPushSpeed: 115,
  cameraTrauma: 0.28, cameraKickForce: 4.2, cameraRecoilPx: 9.8,
  hitstopKind: 'finisher', hitstopSec: 0.035, enemyYieldPx: 8.8, bloodBurstCount: 6,
  wallChipKind: 'splinter', wallChipCount: 7, casingKind: 'brass_heavy', casingCount: 1, smokeCount: 2, reticleRadius: 13,
};

const EXPLOSIVE_BASE: WeaponImpactProfile = {
  family: 'ballistic', ammoKind: 'explosive', ammoLabel: 'Explosiva', ammoColor: AMMO_EXPLOSIVE_HEX,
  magSize: 4, reloadSec: 1.45, sweetSpotStart: 0.56, sweetSpotEnd: 0.72,
  flashRadius: 30, flashLifeSec: 0.09, flashLightRadius: 205, flashLightIntensity: 0.36, flashColor: PLAYER_ROCKET_HEX,
  squashX: 0.81, squashY: 1.20, recoilKick: 8.8, bodyPushSpeed: 85,
  cameraTrauma: 0.22, cameraKickForce: 3.6, cameraRecoilPx: 9.5,
  hitstopKind: 'none', hitstopSec: 0, enemyYieldPx: 8.0, bloodBurstCount: 5,
  wallChipKind: 'scorch', wallChipCount: 7, casingKind: 'brass_heavy', casingCount: 1, smokeCount: 3, reticleRadius: 15,
};

const ENERGY_BASE: WeaponImpactProfile = {
  family: 'energy', ammoKind: null, ammoLabel: 'Energía', ammoColor: AMMO_ENERGY_HEX,
  magSize: 10, reloadSec: 1.15, sweetSpotStart: 0.50, sweetSpotEnd: 0.68,
  flashRadius: 24, flashLifeSec: 0.075, flashLightRadius: 160, flashLightIntensity: 0.28, flashColor: MUZZLE_WARM_WHITE_HEX,
  squashX: 0.87, squashY: 1.13, recoilKick: 5.5, bodyPushSpeed: 0,
  cameraTrauma: 0.12, cameraKickForce: 2.0, cameraRecoilPx: 5.0,
  hitstopKind: 'none', hitstopSec: 0, enemyYieldPx: 5.0, bloodBurstCount: 2,
  wallChipKind: 'glass', wallChipCount: 4, casingKind: 'cell', casingCount: 0, smokeCount: 1, reticleRadius: 12,
};

const MELEE_BASE: WeaponImpactProfile = {
  family: 'melee', ammoKind: null, ammoLabel: 'Filo', ammoColor: PLAYER_SLASH_HEX,
  magSize: 0, reloadSec: 0, sweetSpotStart: 0, sweetSpotEnd: 0,
  flashRadius: 0, flashLifeSec: 0, flashLightRadius: 0, flashLightIntensity: 0, flashColor: PLAYER_SLASH_HEX,
  squashX: 1.20, squashY: 0.84, recoilKick: -3.6, bodyPushSpeed: 0,
  cameraTrauma: 0.22, cameraKickForce: 3.0, cameraRecoilPx: 6.4,
  hitstopKind: 'melee', hitstopSec: 0.035, enemyYieldPx: 7.5, bloodBurstCount: 5,
  wallChipKind: 'splinter', wallChipCount: 4, casingKind: 'none', casingCount: 0, smokeCount: 0, reticleRadius: 11,
};

const row = (base: WeaponImpactProfile, o: ImpactOverrides = {}): WeaponImpactProfile => ({ ...base, ...o });

/** Exhaustive per-weapon impact profiles for all 32 weapons. */
export const WEAPON_IMPACT_TABLE: Readonly<Record<WeaponId, WeaponImpactProfile>> = {
  // Core 6
  flick: row(ENERGY_BASE, { magSize: 12, reloadSec: 1.05, flashRadius: 20, flashLifeSec: 0.065, flashLightRadius: 125, flashLightIntensity: 0.24, squashX: 0.90, squashY: 1.10, recoilKick: 4.5, cameraTrauma: 0.08, cameraKickForce: 1.2, cameraRecoilPx: 4.2, enemyYieldPx: 4.0, wallChipCount: 3, smokeCount: 0 }),
  shotgun: row(HEAVY_BASE, { magSize: 6, reloadSec: 1.35, flashRadius: 38, flashLightRadius: 250, flashLightIntensity: 0.44, bodyPushSpeed: 115, cameraTrauma: 0.28, cameraKickForce: 4.2, cameraRecoilPx: 9.5, hitstopKind: 'shotgun', hitstopSec: 0.038, enemyYieldPx: 8.5, casingKind: 'brass_shell', casingCount: 2, smokeCount: 3, wallChipCount: 8, reticleRadius: 17 }),
  sniper: row(HEAVY_BASE, { magSize: 4, reloadSec: 1.45, flashRadius: 40, flashLifeSec: 0.10, flashLightRadius: 265, flashLightIntensity: 0.46, squashX: 0.75, squashY: 1.27, recoilKick: 11.5, bodyPushSpeed: 140, cameraTrauma: 0.30, cameraKickForce: 4.6, cameraRecoilPx: 11.5, enemyYieldPx: 9.5, bloodBurstCount: 5, reticleRadius: 10 }),
  plasma: row(ENERGY_BASE, { magSize: 8, flashRadius: 26, flashLifeSec: 0.08, flashLightRadius: 165, flashLightIntensity: 0.30, flashColor: '#e9d5ff', squashX: 0.86, squashY: 1.14, recoilKick: 6.0, cameraTrauma: 0.14, cameraKickForce: 2.2, cameraRecoilPx: 5.0, enemyYieldPx: 5.5, bloodBurstCount: 3, casingCount: 1, reticleRadius: 13 }),
  rocket: row(EXPLOSIVE_BASE, { magSize: 3, reloadSec: 1.55, flashRadius: 36, flashLifeSec: 0.10, flashLightRadius: 245, flashLightIntensity: 0.42, squashX: 0.79, squashY: 1.23, recoilKick: 10.5, bodyPushSpeed: 95, cameraTrauma: 0.24, cameraKickForce: 4.4, cameraRecoilPx: 11.5, hitstopKind: 'finisher', hitstopSec: 0.045, enemyYieldPx: 10.0, bloodBurstCount: 7, smokeCount: 4, wallChipCount: 9 }),
  stinger: row(LIGHT_BASE, { magSize: 15, reloadSec: 1.10, flashRadius: 21, flashLifeSec: 0.065, flashLightRadius: 130, flashLightIntensity: 0.24, flashColor: '#f5d0fe', squashX: 0.89, squashY: 1.11, recoilKick: 4.8, cameraTrauma: 0.10, cameraKickForce: 1.6, cameraRecoilPx: 4.5, enemyYieldPx: 4.2, wallChipKind: 'glass', smokeCount: 0 }),

  // Ballistic Arsenal
  sawblade: row(LIGHT_BASE, { magSize: 8, reloadSec: 1.20, flashRadius: 24, flashLifeSec: 0.075, flashLightRadius: 150, flashLightIntensity: 0.26, squashX: 0.86, squashY: 1.14, recoilKick: 6.2, bodyPushSpeed: 55, cameraTrauma: 0.14, cameraKickForce: 2.4, cameraRecoilPx: 6.5, enemyYieldPx: 6.5, bloodBurstCount: 5, wallChipKind: 'splinter', wallChipCount: 6, reticleRadius: 13 }),
  acid_lobber: row(EXPLOSIVE_BASE, { magSize: 5, reloadSec: 1.35, flashRadius: 26, flashLifeSec: 0.085, flashLightRadius: 160, flashLightIntensity: 0.28, flashColor: '#d9f99d', squashX: 0.83, squashY: 1.18, recoilKick: 7.4, cameraTrauma: 0.18, cameraKickForce: 3.1, cameraRecoilPx: 7.5, enemyYieldPx: 6.0, bloodBurstCount: 4, wallChipKind: 'glass', wallChipCount: 6, smokeCount: 2 }),
  chakram: row(LIGHT_BASE, { magSize: 6, reloadSec: 1.10, flashRadius: 20, flashLightRadius: 120, flashLightIntensity: 0.20, recoilKick: 5.5, bodyPushSpeed: 55, cameraTrauma: 0.12, cameraKickForce: 2.1, cameraRecoilPx: 6.0, enemyYieldPx: 6.0, bloodBurstCount: 4, casingKind: 'none', casingCount: 0, smokeCount: 0, wallChipKind: 'splinter', wallChipCount: 5, reticleRadius: 13 }),
  railgun: row(HEAVY_BASE, { magSize: 4, reloadSec: 1.50, flashRadius: 42, flashLifeSec: 0.105, flashLightRadius: 280, flashLightIntensity: 0.48, squashX: 0.74, squashY: 1.28, recoilKick: 12.0, bodyPushSpeed: 130, cameraTrauma: 0.32, cameraKickForce: 4.8, cameraRecoilPx: 11.8, hitstopSec: 0.04, enemyYieldPx: 10.5, smokeCount: 3, wallChipCount: 8, reticleRadius: 10 }),
  gauss_repeater: row(LIGHT_BASE, { magSize: 18, flashLifeSec: 0.06, flashLightRadius: 145, flashLightIntensity: 0.26, squashX: 0.89, squashY: 1.11, recoilKick: 4.8, cameraTrauma: 0.09, cameraKickForce: 1.7, cameraRecoilPx: 4.8, enemyYieldPx: 4.5 }),
  clockwork_bomb: row(EXPLOSIVE_BASE, { flashRadius: 28, flashLifeSec: 0.085, flashLightRadius: 185, flashLightIntensity: 0.32, squashX: 0.82, squashY: 1.18, recoilKick: 7.8, cameraTrauma: 0.20, cameraKickForce: 3.4, cameraRecoilPx: 9.0, enemyYieldPx: 7.5, smokeCount: 2 }),
  hive_launcher: row(EXPLOSIVE_BASE, { magSize: 6, reloadSec: 1.30, flashRadius: 26, flashLifeSec: 0.08, flashLightRadius: 165, flashLightIntensity: 0.26, flashColor: '#d9f99d', squashX: 0.84, squashY: 1.16, recoilKick: 6.8, bodyPushSpeed: 0, cameraTrauma: 0.16, cameraKickForce: 2.8, cameraRecoilPx: 8.5, enemyYieldPx: 5.5, bloodBurstCount: 4, wallChipKind: 'dust', wallChipCount: 5, smokeCount: 2 }),
  turret_pod: row(HEAVY_BASE, { magSize: 4, reloadSec: 1.35, flashRadius: 24, flashLifeSec: 0.075, flashLightRadius: 145, flashLightIntensity: 0.25, squashX: 0.85, squashY: 1.15, recoilKick: 6.5, bodyPushSpeed: 85, cameraTrauma: 0.15, cameraKickForce: 2.5, cameraRecoilPx: 6.5, hitstopKind: 'none', hitstopSec: 0, enemyYieldPx: 5.0, bloodBurstCount: 3, smokeCount: 1, wallChipCount: 4, reticleRadius: 14 }),
  blood_siphon: row(LIGHT_BASE, { magSize: 10, flashRadius: 24, flashLifeSec: 0.075, flashLightRadius: 145, squashX: 0.85, squashY: 1.15, recoilKick: 6.5, bodyPushSpeed: 85, cameraTrauma: 0.15, cameraKickForce: 2.6, cameraRecoilPx: 6.8, enemyYieldPx: 6.0, bloodBurstCount: 5, wallChipKind: 'glass' }),
  sacrificial_chalice: row(HEAVY_BASE, { magSize: 4, reloadSec: 1.35, flashRadius: 32, flashLifeSec: 0.09, flashLightRadius: 215, flashLightIntensity: 0.38, squashX: 0.80, squashY: 1.21, recoilKick: 8.8, bodyPushSpeed: 85, cameraTrauma: 0.24, cameraKickForce: 3.8, cameraRecoilPx: 9.0, hitstopKind: 'shotgun', hitstopSec: 0.035, enemyYieldPx: 8.0, casingKind: 'brass_shell', casingCount: 2, wallChipCount: 6, reticleRadius: 16 }),

  // Energy Arsenal
  flamethrower: row(ENERGY_BASE, { magSize: 20, reloadSec: 1.25, flashLifeSec: 0.07, flashLightRadius: 175, flashLightIntensity: 0.30, flashColor: '#fed7aa', squashX: 0.91, squashY: 1.09, recoilKick: 3.8, cameraTrauma: 0.08, cameraKickForce: 1.3, cameraRecoilPx: 4.0, enemyYieldPx: 3.2, bloodBurstCount: 1, casingKind: 'none', wallChipKind: 'scorch', wallChipCount: 3, reticleRadius: 16 }),
  cryo_bow: row(ENERGY_BASE, { magSize: 6, reloadSec: 1.20, flashRadius: 28, flashLifeSec: 0.085, flashLightRadius: 185, flashLightIntensity: 0.32, flashColor: '#e0f2fe', squashX: 0.84, squashY: 1.16, recoilKick: 7.5, cameraTrauma: 0.16, cameraKickForce: 2.7, cameraRecoilPx: 7.0, enemyYieldPx: 6.5, bloodBurstCount: 3, wallChipKind: 'frost', wallChipCount: 6, reticleRadius: 11 }),
  tesla_staff: row(ENERGY_BASE, { magSize: 8, reloadSec: 1.20, flashRadius: 26, flashLifeSec: 0.08, flashLightRadius: 180, flashLightIntensity: 0.32, flashColor: '#e0f2fe', squashX: 0.86, squashY: 1.14, recoilKick: 6.0, bodyPushSpeed: 55, cameraTrauma: 0.14, cameraKickForce: 2.3, cameraRecoilPx: 6.0, enemyYieldPx: 5.5, casingCount: 1, wallChipCount: 5, reticleRadius: 13 }),
  beam_laser: row(ENERGY_BASE, { magSize: 18, reloadSec: 1.20, flashRadius: 20, flashLifeSec: 0.06, flashLightRadius: 150, flashLightIntensity: 0.25, squashX: 0.92, squashY: 1.08, recoilKick: 3.4, cameraTrauma: 0.07, cameraKickForce: 1.1, cameraRecoilPx: 4.0, enemyYieldPx: 3.0, bloodBurstCount: 1, casingKind: 'none', smokeCount: 0, wallChipKind: 'scorch', wallChipCount: 3, reticleRadius: 10 }),
  singularity: row(ENERGY_BASE, { magSize: 4, reloadSec: 1.50, flashRadius: 34, flashLifeSec: 0.10, flashLightRadius: 230, flashLightIntensity: 0.38, flashColor: '#f3e8ff', squashX: 0.80, squashY: 1.21, recoilKick: 9.2, bodyPushSpeed: 85, cameraTrauma: 0.28, cameraKickForce: 4.4, cameraRecoilPx: 11.2, hitstopKind: 'finisher', hitstopSec: 0.038, enemyYieldPx: 8.5, bloodBurstCount: 4, casingCount: 1, smokeCount: 2, wallChipCount: 6, reticleRadius: 15 }),
  brimstone_eye: row(ENERGY_BASE, { magSize: 5, reloadSec: 1.45, flashRadius: 38, flashLifeSec: 0.10, flashLightRadius: 255, flashLightIntensity: 0.42, flashColor: '#fef3c7', squashX: 0.77, squashY: 1.24, recoilKick: 10.5, bodyPushSpeed: 85, cameraTrauma: 0.30, cameraKickForce: 4.6, cameraRecoilPx: 11.5, hitstopKind: 'finisher', hitstopSec: 0.04, enemyYieldPx: 9.0, bloodBurstCount: 5, casingCount: 1, smokeCount: 3, wallChipKind: 'scorch', wallChipCount: 7 }),
  prism_matrix: row(ENERGY_BASE, { magSize: 16, flashRadius: 22, flashLifeSec: 0.065, flashLightRadius: 155, flashLightIntensity: 0.26, flashColor: '#e0f2fe', squashX: 0.91, squashY: 1.09, recoilKick: 3.6, cameraTrauma: 0.08, cameraKickForce: 1.2, cameraRecoilPx: 4.2, enemyYieldPx: 3.4, casingKind: 'none', smokeCount: 0, reticleRadius: 11 }),
  void_harvester: row(ENERGY_BASE, { magSize: 6, reloadSec: 1.25, flashLightRadius: 165, flashColor: '#f3e8ff', squashX: 0.86, squashY: 1.14, recoilKick: 6.2, bodyPushSpeed: 55, cameraTrauma: 0.14, cameraKickForce: 2.4, cameraRecoilPx: 6.5, enemyYieldPx: 6.5, bloodBurstCount: 4, wallChipCount: 5, reticleRadius: 14 }),

  // Primary Melee Arsenal (8)
  reaper_scythe: row(MELEE_BASE, { squashX: 1.22, squashY: 0.82, recoilKick: -4.0, cameraRecoilPx: 6.5, enemyYieldPx: 8.0, bloodBurstCount: 6 }),
  rust_cleaver: row(MELEE_BASE, { squashX: 1.24, squashY: 0.80, recoilKick: -4.5, cameraTrauma: 0.24, cameraKickForce: 3.4, cameraRecoilPx: 7.0, enemyYieldPx: 8.5, bloodBurstCount: 6 }),
  voltaic_katana: row(MELEE_BASE, { squashX: 1.18, squashY: 0.85, recoilKick: -3.2, cameraTrauma: 0.18, cameraKickForce: 2.5, cameraRecoilPx: 5.8, enemyYieldPx: 6.5, bloodBurstCount: 4 }),
  furnace_hammer: row(MELEE_BASE, { squashX: 1.30, squashY: 0.74, recoilKick: -6.0, cameraTrauma: 0.34, cameraKickForce: 4.5, cameraRecoilPx: 10.2, hitstopSec: 0.05, enemyYieldPx: 11.0, bloodBurstCount: 7, smokeCount: 3, wallChipKind: 'scorch', wallChipCount: 8 }),
  cryo_halberd: row(MELEE_BASE, { squashX: 1.21, squashY: 0.83, recoilKick: -4.0, cameraTrauma: 0.21, cameraRecoilPx: 6.5, wallChipKind: 'frost' }),
  plague_claws: row(MELEE_BASE, { squashX: 1.16, squashY: 0.87, recoilKick: -2.8, cameraTrauma: 0.16, cameraKickForce: 2.2, cameraRecoilPx: 5.5, enemyYieldPx: 5.5 }),
  astral_lance: row(MELEE_BASE, { cameraKickForce: 3.2, cameraRecoilPx: 6.8, enemyYieldPx: 8.0 }),
  abyssal_whip: row(MELEE_BASE, { squashX: 1.19, squashY: 0.85, recoilKick: -3.4, cameraTrauma: 0.20, cameraKickForce: 2.8, cameraRecoilPx: 6.2, enemyYieldPx: 7.0 }),
};

export const MELEE_IMPACT_PROFILE: WeaponImpactProfile = row(MELEE_BASE, {
  recoilKick: -3.5, cameraKickForce: 2.8, cameraRecoilPx: 6.0,
});

export const PARRY_IMPACT_PROFILE: WeaponImpactProfile = row(MELEE_BASE, {
  ammoColor: FRIENDLY_WARM_HEX, flashColor: MUZZLE_WARM_WHITE_HEX,
  squashX: 1.24, squashY: 0.80, recoilKick: -4.5,
  cameraTrauma: 0.30, cameraKickForce: 4.5, cameraRecoilPx: 8.5,
  hitstopKind: 'parry', hitstopSec: 0.075, enemyYieldPx: 9.0, bloodBurstCount: 0,
});

export function getWeaponImpact(weaponId: WeaponId): WeaponImpactProfile {
  return WEAPON_IMPACT_TABLE[weaponId] ?? WEAPON_IMPACT_TABLE.flick;
}

/** Single recoil strength lookup for combat camera choreography (no duplicate weapon switches). */
export function getCombatRecoilPx(source: WeaponId | 'melee' | 'hammer' | 'parry'): number {
  if (source === 'parry') return PARRY_IMPACT_PROFILE.cameraRecoilPx;
  if (source === 'melee') return MELEE_IMPACT_PROFILE.cameraRecoilPx;
  if (source === 'hammer') return WEAPON_IMPACT_TABLE.furnace_hammer.cameraRecoilPx;
  return getWeaponImpact(source).cameraRecoilPx;
}

/**
 * Selective hitstop gate (`docs/design/SENSACION.md`):
 * Hitstop is reserved for shotgun, melee, parry, and finishers (crit-execute, elite/boss kill).
 * Routine rapid shots and non-finisher ranged kills return 0 so heavy moments keep their weight.
 */
export function resolveWeaponImpactHitstopSec(
  weaponId: WeaponId,
  event: 'hit' | 'crit' | 'crit_execute' | 'kill' | 'elite_kill' | 'boss_kill' | 'melee_finisher' | 'parry',
): number {
  if (event === 'parry') return PARRY_IMPACT_PROFILE.hitstopSec;
  if (event === 'boss_kill') return 0.11;
  if (event === 'elite_kill' || event === 'crit_execute') return 0.055;
  const profile = getWeaponImpact(weaponId);
  if (event === 'melee_finisher') return profile.family === 'melee' ? profile.hitstopSec : MELEE_IMPACT_PROFILE.hitstopSec;
  if (profile.hitstopKind === 'shotgun' || profile.hitstopKind === 'melee') {
    if (event === 'crit' || event === 'kill') return profile.hitstopSec;
  }
  if (profile.hitstopKind === 'finisher' && (event === 'crit' || event === 'kill')) {
    return profile.hitstopSec;
  }
  return 0;
}

/** Returns the crisp display badge for a weapon's family/caliber indicator. */
export function getWeaponResourceBadge(weaponId: WeaponId): { readonly label: string; readonly color: string; readonly family: WeaponResourceFamily } {
  const p = getWeaponImpact(weaponId);
  return { label: p.ammoLabel, color: p.ammoColor || UI_ROLE_HEX, family: p.family };
}
