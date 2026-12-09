import type { WeaponId } from '../../core/types';
import { fireChargedWeapon, fireContinuousBeamTick } from './weaponChargeAndBeam';
import { CORE_WEAPON_HANDLERS } from './weaponCoreHandlers';
import { EXOTIC_WEAPON_HANDLERS } from './weaponExoticMechanics';
import { firePrimaryMeleeWeapon } from './weaponPrimaryMelee';
import type { WeaponFireContext, WeaponFireHandler } from './weaponStats';

export type { WeaponFireContext, WeaponFireHandler };

const fireMeleeHandler: WeaponFireHandler = ({ world, player, meta, dirX, dirY, bounces, pierce }) => {
  firePrimaryMeleeWeapon(world, player, meta, dirX, dirY, bounces, pierce);
};

const fireChargeHandler: WeaponFireHandler = ({ world, player, meta }) => {
  const chargeLevel = Math.max(0.28, player.weaponCharge);
  player.weaponCharging = false;
  player.weaponCharge = 0;
  fireChargedWeapon(world, player, meta, chargeLevel);
};

const fireBeamHandler: WeaponFireHandler = ({ world, player, meta }) => {
  fireContinuousBeamTick(world, player, meta);
};

/**
 * Exhaustive, compile-time verified dispatch registry for all 32 weapons.
 * Eliminates structural if/else chains between core 6 and exotic/melee weapons.
 */
export const WEAPON_DISPATCH_REGISTRY: Readonly<Record<WeaponId, WeaponFireHandler>> = {
  ...CORE_WEAPON_HANDLERS,
  ...EXOTIC_WEAPON_HANDLERS,
  // Charge weapons (also updated continuously by updateChargeAndBeamWeapons)
  cryo_bow: fireChargeHandler,
  railgun: fireChargeHandler,
  brimstone_eye: fireChargeHandler,
  // Continuous beam weapons (also updated continuously by updateChargeAndBeamWeapons)
  beam_laser: fireBeamHandler,
  prism_matrix: fireBeamHandler,
  // Primary melee weapons (8)
  reaper_scythe: fireMeleeHandler,
  rust_cleaver: fireMeleeHandler,
  voltaic_katana: fireMeleeHandler,
  furnace_hammer: fireMeleeHandler,
  cryo_halberd: fireMeleeHandler,
  plague_claws: fireMeleeHandler,
  astral_lance: fireMeleeHandler,
  abyssal_whip: fireMeleeHandler,
};

export function getWeaponFireHandler(weaponId: WeaponId): WeaponFireHandler {
  return WEAPON_DISPATCH_REGISTRY[weaponId];
}

export function dispatchWeaponFire(ctx: WeaponFireContext): void {
  WEAPON_DISPATCH_REGISTRY[ctx.meta.id](ctx);
}
