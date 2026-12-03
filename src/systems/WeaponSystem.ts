import type { World } from '../core/World';
import { isNearNarrativeLandmark } from '../core/world/worldEvents';
import type { PlayerInputSource } from '../engine/InputManager';
import { updateTrackingBeam } from './weapons/weaponBallistics';
import { handlePrimaryWeaponFire } from './weapons/weaponFiring';
import { executeActiveAbility, executeMeleeSlash } from './weapons/weaponMeleeAndAbility';

export { executeActiveAbility, executeMeleeSlash };

export function updateWeaponSystem(
  world: World,
  input: PlayerInputSource,
  dt: number,
  onTrackTick?: (combo: number) => void,
): void {
  const player = world.player;
  if (player.flickCooldownTimer > 0) player.flickCooldownTimer = Math.max(0, player.flickCooldownTimer - dt);
  if (player.shotgunCooldownTimer > 0) player.shotgunCooldownTimer = Math.max(0, player.shotgunCooldownTimer - dt);
  if (player.sniperCooldownTimer > 0) player.sniperCooldownTimer = Math.max(0, player.sniperCooldownTimer - dt);
  if (player.plasmaCooldownTimer > 0) player.plasmaCooldownTimer = Math.max(0, player.plasmaCooldownTimer - dt);
  if (player.rocketCooldownTimer > 0) player.rocketCooldownTimer = Math.max(0, player.rocketCooldownTimer - dt);
  if (player.stingerCooldownTimer > 0) player.stingerCooldownTimer = Math.max(0, player.stingerCooldownTimer - dt);
  if (player.meleeCooldownTimer > 0) player.meleeCooldownTimer = Math.max(0, player.meleeCooldownTimer - dt);
  if (player.abilityCooldownTimer > 0) player.abilityCooldownTimer = Math.max(0, player.abilityCooldownTimer - dt);
  if (player.hyperReflexTimer > 0) player.hyperReflexTimer = Math.max(0, player.hyperReflexTimer - dt);
  if (player.lowManaFlashTimer > 0) player.lowManaFlashTimer = Math.max(0, player.lowManaFlashTimer - dt);

  if (player.hp <= 0) {
    player.trackingActive = false;
    player.trackingLockedEnemyId = null;
    return;
  }

  if (player.mana < player.maxMana) {
    player.mana = Math.min(player.maxMana, player.mana + player.stats.manaRegen * dt);
  }

  // Active Skill [C]
  if (input.consumeAbilityBuffer()) {
    executeActiveAbility(world);
  }

  // Melee Sword Attack [RMB / E / F]
  if (input.consumeMeleeBuffer()) {
    if (
      !world.isNearBonusAltar() &&
      !world.isNearGashapon() &&
      !world.isNearChallengeObelisk() &&
      !world.isNearNpc() &&
      !world.isNearWeaponDrop() &&
      !isNearNarrativeLandmark(world)
    ) {
      executeMeleeSlash(world);
    }
  }

  const snap = input.getSnapshot();
  const wantsFire = input.consumeFlickBuffer() || snap.primaryHeld;

  if (wantsFire) {
    handlePrimaryWeaponFire(world, snap);
  }

  // Continuous Tracking Beam (Shift / K)
  updateTrackingBeam(world, snap.secondaryHeld, dt, onTrackTick);
}
