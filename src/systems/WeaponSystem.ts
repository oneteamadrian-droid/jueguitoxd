import { DEPOSITO_LINES } from '../data/deposito';
import { isWeaponHandedOver } from './lineSoldierTypes';
import { WEAPON_META_MAP } from '../core/config';
import type { PlayerEntity } from '../core/types';
import type { World } from '../core/World';
import { isNearNarrativeLandmark } from '../core/world/worldEvents';
import { isNearInteractableTacticalProp } from '../core/world/tacticalRoomProps';
import { isNearStoryRoomInteractable } from './storyRoomSystem';
import { isBesideWounded } from './woundedSystem';
import type { PlayerInputSource } from '../engine/InputManager';
import { updateTrackingBeam } from './weapons/weaponBallistics';
import { updateChargeAndBeamWeapons } from './weapons/weaponChargeAndBeam';
import { updateExoticSummons } from './weapons/weaponExoticMechanics';
import { handlePrimaryWeaponFire } from './weapons/weaponFiring';
import { executeActiveAbility, executeMeleeSlash } from './weapons/weaponMeleeAndAbility';
import { executeClassActiveSkill } from './skills/classActiveSkills';
import { onEquipmentShotFired } from './rpg/equipmentCombatHooks';
import { tickCombatCommitmentAndParry } from './weapons/combatCommitmentAndParry';
import { tickWeaponCooldowns } from './weapons/weaponStats';
import {
  onSynergyAbilityOrSkillUsed,
  onSynergyShotFired,
  tickSynergyCombatRuntime,
} from './synergyCombatHooks';
import { applyCoopSharedNetworkOnShot } from './coopSynergyAndRescue';
import { stepHeavyCorpseCutHold } from './corpseRising';
import { trackRecognizeInput } from './echoWavering';
import { trackCentinelaReliefInput } from './act1MontesSystem';
import { trackOlmedoRecognizeInput } from './enemyAI/bosses/olmedoNarrativeAI';
import { trackSovereignRecognizeAttempt } from './enemyAI/bosses/sovereignNarrativeAI';
import { trackAdaRecognizeInput } from './enemyAI/bosses/adaNarrativeAI';
import { trackVossChairRecognizeInput } from './enemyAI/bosses/vossNarrativeAI';
import { stepMedkitChannel } from './medkitSystem';
import { consumeEmpoweredRound, tickActiveReload, triggerActiveReloadPress } from './activeReload';
import { tickPlayerAmmo } from './ammo';
import { ACT1_LAMP_AMBER_HEX, MUZZLE_WARM_WHITE_HEX } from '../data/visualPalette';
import { trackEndingInput } from './endings/endingRunner';
import { isEndingUnarmed } from './endings/endingState';
import { trackStoryInteractInput } from './story/storyBeatDriver';

export { executeActiveAbility, executeClassActiveSkill, executeMeleeSlash };

function dropAttackInput(input: PlayerInputSource): void {
  input.consumeFlickBuffer();
  input.consumeAbilityBuffer();
  input.consumeClassSkillBuffer?.();
  input.consumeMeleeBuffer();
  input.consumeReloadBuffer?.();
}

const lentWarnings = new WeakMap<PlayerEntity, number>();
/** Once every couple of seconds: whoever has your weapon is over there. */
function warnLent(world: World, player: PlayerEntity): void {
  const last = lentWarnings.get(player) ?? -Infinity;
  if (world.roomElapsedTime >= last && world.roomElapsedTime - last < 2) return;
  lentWarnings.set(player, world.roomElapsedTime);
  world.spawnFloatingText(player.x, player.y - 40, DEPOSITO_LINES.noWeapon, '#94a3b8', 'callout', 0.95);
}

export function updateWeaponSystem(
  world: World,
  input: PlayerInputSource,
  dt: number,
  onTrackTick?: (combo: number) => void,
): void {
  const player = world.player;
  tickWeaponCooldowns(player, dt);
  tickPlayerAmmo(world, player, dt);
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
  const inEnding = trackEndingInput(world, player, Boolean(snap.interactHeld));
  if (isEndingUnarmed(world)) {
    // Nobody shoots at the table.
    dropAttackInput(input);
    return;
  }
  const interactReserved =
    inEnding ||
    trackRecognizeInput(world, player, Boolean(snap.interactHeld)) ||
    trackCentinelaReliefInput(world, player, Boolean(snap.interactHeld)) ||
    trackOlmedoRecognizeInput(world, player, Boolean(snap.interactHeld)) ||
    trackSovereignRecognizeAttempt(world, player, Boolean(snap.interactHeld)) ||
    trackAdaRecognizeInput(world, player, Boolean(snap.interactHeld)) ||
    trackVossChairRecognizeInput(world, player, Boolean(snap.interactHeld)) ||
    trackStoryInteractInput(world, player, Boolean(snap.interactHeld));
  const heavyCut = stepHeavyCorpseCutHold(world, player, Boolean(snap.interactHeld || snap.secondaryHeld || snap.corpseCutHeld), dt);
  const wantedFire = input.consumeFlickBuffer() || snap.primaryHeld;
  const isLent = isWeaponHandedOver(world, player);
  if (isLent && (input.consumeReloadBuffer?.() || wantedFire)) warnLent(world, player);
  const wantsFire = wantedFire && !isLent;
  const abilityPressed = input.consumeAbilityBuffer();
  const classSkillPressed = Boolean(input.consumeClassSkillBuffer?.());
  const meleePressed = input.consumeMeleeBuffer();
  const medkitStep = stepMedkitChannel(
    world,
    player,
    Boolean(snap.medkitHeld),
    wantsFire || abilityPressed || classSkillPressed || (meleePressed && !interactReserved),
    dt,
  );
  tickCombatCommitmentAndParry(world, player, wantsFire && !medkitStep.state.channeling, dt);
  tickSynergyCombatRuntime(world, player, dt);
  const reloadState = tickActiveReload(world, player, dt);

  // Active Reload / Tactical Vent [R]
  if (input.consumeReloadBuffer?.()) {
    const outcome = triggerActiveReloadPress(world, player);
    if (outcome === 'perfect') {
      world.spawnParticles(player.x, player.y, ACT1_LAMP_AMBER_HEX, 8, 175, [2.0, 3.6]);
      world.spawnShockwave(player.x, player.y, 44, MUZZLE_WARM_WHITE_HEX, 0.16);
    } else if (outcome === 'jammed') {
      world.spawnParticles(player.x, player.y, '#94a3b8', 5, 110, [1.6, 2.8]);
    }
  }

  // Active Skill [C]
  if (abilityPressed) {
    const abBefore = player.abilityCooldownTimer;
    executeActiveAbility(world);
    if (player.abilityCooldownTimer > abBefore) onSynergyAbilityOrSkillUsed(world, player);
  }

  // Class Active Skill [Q]
  if (classSkillPressed) {
    const ptr = input.getSnapshot().pointer;
    const csBefore = player.classSkillCooldownTimer ?? 0;
    executeClassActiveSkill(world, ptr.inside ? ptr.worldX : undefined, ptr.inside ? ptr.worldY : undefined);
    if ((player.classSkillCooldownTimer ?? 0) > csBefore) onSynergyAbilityOrSkillUsed(world, player);
  }

  // Melee Sword Attack [RMB / E / F]
  if (meleePressed && !(interactReserved && snap.meleeFromInteract) && !(heavyCut.targetId !== null && snap.meleeFromInteract)) {
    if (
      !world.isNearBonusAltar() &&
      !world.isNearGashapon() &&
      !world.isNearChallengeObelisk() &&
      !world.isNearNpc() &&
      !world.isNearWeaponDrop() &&
      !isNearNarrativeLandmark(world) &&
      !isNearInteractableTacticalProp(world) &&
      !isNearStoryRoomInteractable(world) &&
      !isBesideWounded(world, player)
    ) {
      executeMeleeSlash(world);
    }
  }

  const activeMeta = WEAPON_META_MAP[player.activeWeapon];

  const shotsBefore = world.shotsFired;
  const minProjId = world.runtime.nextEntityId;
  if (
    !isLent &&
    !medkitStep.state.channeling &&
    !reloadState.active &&
    !updateChargeAndBeamWeapons(world, activeMeta, snap, wantsFire, dt) &&
    wantsFire
  ) {
    handlePrimaryWeaponFire(world, snap);
  }
  if (world.shotsFired > shotsBefore) {
    if (consumeEmpoweredRound(world, player)) {
      const lastFlash = world.muzzleFlashes[world.muzzleFlashes.length - 1];
      if (lastFlash) {
        lastFlash.color = ACT1_LAMP_AMBER_HEX;
        lastFlash.radius = Math.max(lastFlash.radius, 30);
      }
    }
    onEquipmentShotFired(world, player);
    onSynergyShotFired(world, player);
    applyCoopSharedNetworkOnShot(world, player, minProjId);
  }

  // Continuous Tracking Beam (Shift / K)
  updateTrackingBeam(world, snap.secondaryHeld, dt, onTrackTick);
}
