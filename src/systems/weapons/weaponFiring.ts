import { WEAPON_META_MAP } from '../../data/weapons';
import type { World } from '../../core/World';
import type { InputSnapshot } from '../../engine/InputManager';
import { getExtraBouncesFromRelics, getExtraPierceFromRelics } from '../RelicSystem';
import {
  getZoneDeployableNetworkPierceBonus,
  grantZoneNetworkPierceSinceId,
} from '../synergyDeployableNetwork';
import { dispatchWeaponFire } from './weaponDispatchRegistry';
import { getMountFireStats } from './weaponMounts';
import { getWeaponCooldown, setWeaponCooldown } from './weaponStats';
import { getDecisionHeatBuildMult, getDecisionWeaponModulatorStats } from '../decisionNodeEffects';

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
  const mounts = getMountFireStats(player);
  const modStats = getDecisionWeaponModulatorStats(world, player.slot);
  const bounces = player.synergies.ricochet + getExtraBouncesFromRelics(player) + modStats.extraBounce;
  const networkPierce = weaponId === 'sniper' ? getZoneDeployableNetworkPierceBonus(world, player) : 0;
  const pierce = player.stats.pierceCount + getExtraPierceFromRelics(player) + networkPierce;
  const nextIdBefore = world.runtime.nextEntityId;
  const heatBefore = player.triggerHeat ?? 0;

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
  const rangeMult = modStats.rangeMult * mounts.shotLifeMult;
  if (rangeMult < 1) {
    world.projectiles.forEachActive((proj) => {
      if (proj.owner === 'player' && proj.id >= nextIdBefore) {
        proj.maxLife = +(proj.maxLife * rangeMult).toFixed(3);
      }
    });
  }
  const cooldownMult = modStats.fireCooldownMult * mounts.cooldownMult;
  if (cooldownMult !== 1) {
    const cdNow = getWeaponCooldown(player, weaponId);
    if (cdNow > 0) setWeaponCooldown(player, weaponId, +(cdNow * cooldownMult).toFixed(3));
  }
  const heatMult = getDecisionHeatBuildMult(world, player.slot) * mounts.heatMult;
  if (heatMult !== 1 && (player.triggerHeat ?? 0) > heatBefore) {
    const delta = (player.triggerHeat ?? 0) - heatBefore;
    player.triggerHeat = Math.min(1, +(heatBefore + delta * heatMult).toFixed(4));
  }
  if (mounts.freesStep) player.commitmentSlowTimer = 0;
}
