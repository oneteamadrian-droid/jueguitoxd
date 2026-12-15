import { WEAPON_META_MAP } from '../../data/weapons';
import type { World } from '../../core/World';
import type { InputSnapshot } from '../../engine/InputManager';
import { getExtraBouncesFromRelics, getExtraPierceFromRelics } from '../RelicSystem';
import {
  getZoneDeployableNetworkPierceBonus,
  grantZoneNetworkPierceSinceId,
} from '../synergyDeployableNetwork';
import { dispatchWeaponFire } from './weaponDispatchRegistry';
import { getWeaponCooldown } from './weaponStats';

/**
 * Dispatches primary weapon firing through the unified cooldown map and typed weapon registry.
 */
export function handlePrimaryWeaponFire(world: World, snap: InputSnapshot): void {
  const player = world.player;
  const weaponId = player.activeWeapon;
  if (getWeaponCooldown(player, weaponId) > 0) return;

  const meta = WEAPON_META_MAP[weaponId];
  const dirX = Math.cos(player.aimAngle);
  const dirY = Math.sin(player.aimAngle);
  const muzzleX = player.x + dirX * (player.radius + 9);
  const muzzleY = player.y + dirY * (player.radius + 9);
  const bounces = player.synergies.ricochet + getExtraBouncesFromRelics(player);
  const networkPierce = weaponId === 'sniper' ? getZoneDeployableNetworkPierceBonus(world, player) : 0;
  const pierce = player.stats.pierceCount + getExtraPierceFromRelics(player) + networkPierce;
  const nextIdBefore = world.runtime.nextEntityId;

  dispatchWeaponFire({
    world,
    player,
    meta,
    snap,
    dirX,
    dirY,
    muzzleX,
    muzzleY,
    bounces,
    pierce,
  });

  if (weaponId !== 'sniper') {
    grantZoneNetworkPierceSinceId(world, player, nextIdBefore);
  }
}
