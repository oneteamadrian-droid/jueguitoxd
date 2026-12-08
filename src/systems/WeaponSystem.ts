import { WEAPON_META_MAP } from '../core/config';
import type { World } from '../core/World';
import { isNearNarrativeLandmark } from '../core/world/worldEvents';
import { isNearInteractableTacticalProp } from '../core/world/tacticalRoomProps';
import type { PlayerInputSource } from '../engine/InputManager';
import { updateTrackingBeam } from './weapons/weaponBallistics';
import { updateChargeAndBeamWeapons } from './weapons/weaponChargeAndBeam';
import { updateExoticSummons } from './weapons/weaponExoticMechanics';
import { handlePrimaryWeaponFire } from './weapons/weaponFiring';
import { executeActiveAbility, executeMeleeSlash } from './weapons/weaponMeleeAndAbility';
import { executeClassActiveSkill } from './skills/classActiveSkills';
import { onEquipmentShotFired } from './rpg/equipmentCombatHooks';
import { tickCombatCommitmentAndParry } from './weapons/combatCommitmentAndParry';

export { executeActiveAbility, executeClassActiveSkill, executeMeleeSlash };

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
  if (player.weaponCooldownTimer > 0) player.weaponCooldownTimer = Math.max(0, player.weaponCooldownTimer - dt);
  if (player.meleeComboResetTimer > 0) {
    player.meleeComboResetTimer = Math.max(0, player.meleeComboResetTimer - dt);
    if (player.meleeComboResetTimer <= 0) player.meleeComboStep = 0;
  }
  if (player.meleeCooldownTimer > 0) player.meleeCooldownTimer = Math.max(0, player.meleeCooldownTimer - dt);
  if (player.abilityCooldownTimer > 0) player.abilityCooldownTimer = Math.max(0, player.abilityCooldownTimer - dt);
  if (player.hyperReflexTimer > 0) player.hyperReflexTimer = Math.max(0, player.hyperReflexTimer - dt);
  if (player.lowManaFlashTimer > 0) player.lowManaFlashTimer = Math.max(0, player.lowManaFlashTimer - dt);

  updateExoticSummons(world, dt);

  if (player.hp <= 0) {
    player.trackingActive = false;
    player.trackingLockedEnemyId = null;
    player.weaponCharging = false;
    player.weaponCharge = 0;
    return;
  }

  const snap = input.getSnapshot();
  const wantsFire = input.consumeFlickBuffer() || snap.primaryHeld;
  tickCombatCommitmentAndParry(world, player, wantsFire, dt);

  // Active Skill [C]
  if (input.consumeAbilityBuffer()) {
    executeActiveAbility(world);
  }

  // Class Active Skill [Q]
  if (input.consumeClassSkillBuffer?.()) {
    const ptr = input.getSnapshot().pointer;
    executeClassActiveSkill(world, ptr.inside ? ptr.worldX : undefined, ptr.inside ? ptr.worldY : undefined);
  }

  // Melee Sword Attack [RMB / E / F]
  if (input.consumeMeleeBuffer()) {
    if (
      !world.isNearBonusAltar() &&
      !world.isNearGashapon() &&
      !world.isNearChallengeObelisk() &&
      !world.isNearNpc() &&
      !world.isNearWeaponDrop() &&
      !isNearNarrativeLandmark(world) &&
      !isNearInteractableTacticalProp(world)
    ) {
      executeMeleeSlash(world);
    }
  }

  const activeMeta = WEAPON_META_MAP[player.activeWeapon];

  const shotsBefore = world.shotsFired;
  if (!updateChargeAndBeamWeapons(world, activeMeta, snap, wantsFire, dt) && wantsFire) {
    handlePrimaryWeaponFire(world, snap);
  }
  if (world.shotsFired > shotsBefore) {
    onEquipmentShotFired(world, player);
  }

  // Continuous Tracking Beam (Shift / K)
  updateTrackingBeam(world, snap.secondaryHeld, dt, onTrackTick);
}
