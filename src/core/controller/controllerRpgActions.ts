import type { RpgClassId } from '../../data/classes';
import type { RpgAbilityModId, RpgAttributeId } from '../../data/rpgCore';
import type { GameController } from '../GameController';
import { computeBuildCombatSnapshot, isAbilityModUnlocked } from '../rpg/rpgBuilds';
import { allocateAttributePoint, setSelectedAbilityMod, syncRpgBonusesToPlayer } from '../rpg/rpgCharacter';
import {
  allocateSkillNode,
  applyClassStartingLoadout,
  resetClassSkills,
  selectRpgClass,
} from '../rpg/rpgClasses';
import { updateCachedRpgProfile } from '../rpg/rpgPersistence';
import { castDoorVote, createDoorVoteState } from '../world/runDoors';
import { emitHudNow, type ControllerState } from './controllerState';

export function allocateRpgAttribute(
  ctrl: GameController,
  state: ControllerState,
  attr: RpgAttributeId,
): boolean {
  const res = allocateAttributePoint(ctrl.world.rpgProfile, attr);
  if (!res.ok) return false;
  ctrl.world.rpgProfile = updateCachedRpgProfile(res.profile);
  for (const p of ctrl.world.players) {
    syncRpgBonusesToPlayer(p, ctrl.world.rpgProfile);
    p.buildSnapshot = computeBuildCombatSnapshot(p, ctrl.world.rpgProfile);
  }
  ctrl.audio.playWeaponSwitch();
  emitHudNow(ctrl, state);
  return true;
}

export function selectRpgAbilityMod(
  ctrl: GameController,
  state: ControllerState,
  modId: RpgAbilityModId,
): boolean {
  if (!isAbilityModUnlocked(ctrl.world.rpgProfile, modId)) return false;
  ctrl.world.rpgProfile = updateCachedRpgProfile(setSelectedAbilityMod(ctrl.world.rpgProfile, modId));
  for (const p of ctrl.world.players) {
    p.buildSnapshot = computeBuildCombatSnapshot(p, ctrl.world.rpgProfile);
  }
  ctrl.audio.playWeaponSwitch();
  emitHudNow(ctrl, state);
  return true;
}

export function selectRpgClassAction(
  ctrl: GameController,
  state: ControllerState,
  classId: RpgClassId,
): boolean {
  const next = selectRpgClass(ctrl.world.rpgProfile, classId);
  ctrl.world.rpgProfile = updateCachedRpgProfile(next);
  if (ctrl.fsm.is('title')) {
    for (const p of ctrl.world.players) {
      applyClassStartingLoadout(p, next);
      syncRpgBonusesToPlayer(p, next);
      p.buildSnapshot = computeBuildCombatSnapshot(p, next);
    }
  }
  ctrl.audio.playWeaponSwitch();
  emitHudNow(ctrl, state);
  return true;
}

export function allocateRpgSkillAction(
  ctrl: GameController,
  state: ControllerState,
  nodeId: string,
): boolean {
  const res = allocateSkillNode(ctrl.world.rpgProfile, nodeId);
  if (!res.ok) return false;
  ctrl.world.rpgProfile = updateCachedRpgProfile(res.profile);
  for (const p of ctrl.world.players) {
    syncRpgBonusesToPlayer(p, ctrl.world.rpgProfile);
    p.buildSnapshot = computeBuildCombatSnapshot(p, ctrl.world.rpgProfile);
  }
  ctrl.audio.playWeaponSwitch();
  emitHudNow(ctrl, state);
  return true;
}

export function resetRpgClassSkillsAction(
  ctrl: GameController,
  state: ControllerState,
): boolean {
  const { profile, refundedPoints } = resetClassSkills(ctrl.world.rpgProfile);
  if (refundedPoints <= 0) return false;
  ctrl.world.rpgProfile = updateCachedRpgProfile(profile);
  for (const p of ctrl.world.players) {
    syncRpgBonusesToPlayer(p, ctrl.world.rpgProfile);
    p.buildSnapshot = computeBuildCombatSnapshot(p, ctrl.world.rpgProfile);
  }
  ctrl.audio.playWeaponSwitch();
  emitHudNow(ctrl, state);
  return true;
}

export function voteRouteDoor(ctrl: GameController, state: ControllerState, doorId: string): void {
  if (!ctrl.world.room.exitGate.unlocked) return;
  if (ctrl.world.netRole === 'client') {
    ctrl.net.sendAction({ type: 'vote_door', doorId });
    return;
  }
  const doors = ctrl.world.room.routeDoors ?? [];
  if (!doors.some((d) => d.id === doorId)) return;
  if (ctrl.world.players.length > 1) {
    if (!ctrl.world.doorVote || !ctrl.world.doorVote.active) {
      ctrl.world.doorVote = createDoorVoteState(
        doors.map((d) => d.id),
        0,
      );
    }
    const livingSlots = ctrl.world.livingPlayers().map((p) => p.slot);
    const res = castDoorVote(ctrl.world.doorVote, ctrl.world.localSlot, doorId, livingSlots);
    if (res.resolvedDoorId) {
      ctrl.world.selectedRouteDoorId = res.resolvedDoorId;
      ctrl.world.doorVote.timeLeftSec = 0;
    }
    emitHudNow(ctrl, state);
  }
}
