import { getForgeCostMult } from '../../systems/furnace';
import type { RpgClassId } from '../../data/classes';
import type { EquipmentRarity, EquipmentSlot } from '../../data/equipment';
import type { RpgAbilityModId, RpgAttributeId } from '../../data/rpgCore';
import type { RuneId } from '../../data/runes';
import { clearSlotProcCooldowns } from '../combat/procExecutionContext';
import { getHubServiceCostMultiplier } from '../../systems/factionWorldState';
import { applyEquipmentStartingLoadout } from '../../systems/rpg/equipmentCombatHooks';
import { evaluatePlayerSynergies, markPlayerSynergiesDirty } from '../../systems/synergyEvaluator';
import {
  dismantleGearByRarity,
  dismantleGearItem,
  socketRuneIntoGear,
  toggleGearLock,
  unsocketRuneFromGear,
  upgradeGearItem,
} from '../rpg/blacksmithCrafting';
import { computeBuildCombatSnapshot, isAbilityModUnlocked } from '../rpg/rpgBuilds';
import {
  allocateAttributePoint,
  computeRpgDerivedBonuses,
  setSelectedAbilityMod,
  syncRpgBonusesToPlayer,
} from '../rpg/rpgCharacter';
import {
  allocateSkillNode,
  applyClassStartingLoadout,
  resetClassSkills,
  selectRpgClass,
} from '../rpg/rpgClasses';
import { equipGear, unequipGear } from '../rpg/rpgEquipment';
import { updateCachedRpgProfile } from '../rpg/rpgPersistence';
import { castDoorVote, createDoorVoteState } from '../world/runDoors';
import { emitHudNow, type ControllerRpgHost, type ControllerState } from './controllerState';

export function allocateRpgAttribute(
  ctrl: ControllerRpgHost,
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
  ctrl: ControllerRpgHost,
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
  ctrl: ControllerRpgHost,
  state: ControllerState,
  classId: RpgClassId,
): boolean {
  // In a squad the host already knows the class each player came with.
  if (ctrl.fsm.is('hub') && ctrl.world.netRole !== 'solo') return false;
  const next = selectRpgClass(ctrl.world.rpgProfile, classId);
  ctrl.world.rpgProfile = updateCachedRpgProfile(next);
  if (ctrl.fsm.is('title') || ctrl.fsm.is('hub')) {
    for (const p of ctrl.world.players) {
      applyClassStartingLoadout(p, next);
      applyEquipmentStartingLoadout(p, next);
      syncRpgBonusesToPlayer(p, next);
      p.buildSnapshot = computeBuildCombatSnapshot(p, next);
      p.hp = p.trailHp = p.maxHp;
      p.mana = p.maxMana;
      clearSlotProcCooldowns(ctrl.world.runtime.procContext, p.slot);
    }
  }
  ctrl.audio.playWeaponSwitch();
  emitHudNow(ctrl, state);
  return true;
}

export function allocateRpgSkillAction(
  ctrl: ControllerRpgHost,
  state: ControllerState,
  nodeId: string,
): boolean {
  const res = allocateSkillNode(ctrl.world.rpgProfile, nodeId);
  if (!res.ok) return false;
  ctrl.world.rpgProfile = updateCachedRpgProfile(res.profile);
  for (const p of ctrl.world.players) {
    syncRpgBonusesToPlayer(p, ctrl.world.rpgProfile);
    p.buildSnapshot = computeBuildCombatSnapshot(p, ctrl.world.rpgProfile);
    markPlayerSynergiesDirty(ctrl.world, p.slot);
    evaluatePlayerSynergies(ctrl.world, p, { recordCodex: true });
  }
  ctrl.audio.playWeaponSwitch();
  emitHudNow(ctrl, state);
  return true;
}

export function resetRpgClassSkillsAction(
  ctrl: ControllerRpgHost,
  state: ControllerState,
): boolean {
  const { profile, refundedPoints } = resetClassSkills(ctrl.world.rpgProfile);
  if (refundedPoints <= 0) return false;
  ctrl.world.rpgProfile = updateCachedRpgProfile(profile);
  const canResetProcIcds = ctrl.fsm.is('title') || ctrl.fsm.is('hub');
  for (const p of ctrl.world.players) {
    syncRpgBonusesToPlayer(p, ctrl.world.rpgProfile);
    p.buildSnapshot = computeBuildCombatSnapshot(p, ctrl.world.rpgProfile);
    if (canResetProcIcds) clearSlotProcCooldowns(ctrl.world.runtime.procContext, p.slot);
    markPlayerSynergiesDirty(ctrl.world, p.slot);
    evaluatePlayerSynergies(ctrl.world, p, { recordCodex: false });
  }
  ctrl.audio.playWeaponSwitch();
  emitHudNow(ctrl, state);
  return true;
}

function syncUpdatedEquipmentToPlayers(ctrl: ControllerRpgHost): void {
  const canSwapLoadout = ctrl.fsm.is('title') || ctrl.fsm.is('hub');
  for (const p of ctrl.world.players) {
    if (canSwapLoadout) {
      applyClassStartingLoadout(p, ctrl.world.rpgProfile);
      applyEquipmentStartingLoadout(p, ctrl.world.rpgProfile);
      clearSlotProcCooldowns(ctrl.world.runtime.procContext, p.slot);
    }
    syncRpgBonusesToPlayer(p, ctrl.world.rpgProfile);
    p.buildSnapshot = computeBuildCombatSnapshot(p, ctrl.world.rpgProfile);
    markPlayerSynergiesDirty(ctrl.world, p.slot);
    evaluatePlayerSynergies(ctrl.world, p, { recordCodex: true });
  }
}

export function equipRpgGearAction(
  ctrl: ControllerRpgHost,
  state: ControllerState,
  uid: string,
  targetSlot?: EquipmentSlot,
): boolean {
  const res = equipGear(ctrl.world.rpgProfile, uid, targetSlot);
  if (!res.ok) return false;
  ctrl.world.rpgProfile = updateCachedRpgProfile(res.profile);
  syncUpdatedEquipmentToPlayers(ctrl);
  ctrl.audio.playWeaponSwitch();
  emitHudNow(ctrl, state);
  return true;
}

export function unequipRpgGearAction(
  ctrl: ControllerRpgHost,
  state: ControllerState,
  slot: EquipmentSlot,
): boolean {
  const res = unequipGear(ctrl.world.rpgProfile, slot);
  if (!res.ok) return false;
  ctrl.world.rpgProfile = updateCachedRpgProfile(res.profile);
  syncUpdatedEquipmentToPlayers(ctrl);
  ctrl.audio.playWeaponSwitch();
  emitHudNow(ctrl, state);
  return true;
}

export function dismantleRpgGearAction(
  ctrl: ControllerRpgHost,
  state: ControllerState,
  uid: string,
): { ok: boolean; reason?: string } {
  const res = dismantleGearItem(ctrl.world.rpgProfile, uid);
  if (!res.ok) return { ok: false, reason: res.reason };
  ctrl.world.rpgProfile = updateCachedRpgProfile(res.profile);
  syncUpdatedEquipmentToPlayers(ctrl);
  ctrl.audio.playWeaponSwitch();
  emitHudNow(ctrl, state);
  return { ok: true };
}

export function dismantleRpgGearByRarityAction(
  ctrl: ControllerRpgHost,
  state: ControllerState,
  maxRarity: EquipmentRarity,
): { ok: boolean; dismantledCount: number; reason?: string } {
  const res = dismantleGearByRarity(ctrl.world.rpgProfile, maxRarity);
  if (!res.ok) return { ok: false, dismantledCount: 0, reason: res.reason };
  ctrl.world.rpgProfile = updateCachedRpgProfile(res.profile);
  syncUpdatedEquipmentToPlayers(ctrl);
  ctrl.audio.playWeaponSwitch();
  emitHudNow(ctrl, state);
  return { ok: true, dismantledCount: res.dismantledCount };
}

function resolveHubBlacksmithDiscount(ctrl: ControllerRpgHost): number {
  const base = computeRpgDerivedBonuses(ctrl.world.rpgProfile).blacksmithDiscountPct;
  const allyDiscount = +(1 - getHubServiceCostMultiplier(ctrl.world.rpgProfile, 'iron_forge')).toFixed(2);
  return allyDiscount > 0 ? Math.max(base, allyDiscount) : base;
}

export function upgradeRpgGearAction(
  ctrl: ControllerRpgHost,
  state: ControllerState,
  uid: string,
): { ok: boolean; reason?: string } {
  const discount = resolveHubBlacksmithDiscount(ctrl);
  const res = upgradeGearItem(ctrl.world.rpgProfile, uid, discount, getForgeCostMult());
  if (!res.ok) return { ok: false, reason: res.reason };
  ctrl.world.rpgProfile = updateCachedRpgProfile(res.profile);
  syncUpdatedEquipmentToPlayers(ctrl);
  ctrl.audio.playPickup();
  emitHudNow(ctrl, state);
  return { ok: true };
}

export function socketRpgRuneAction(
  ctrl: ControllerRpgHost,
  state: ControllerState,
  uid: string,
  runeId: RuneId,
  socketIndex?: number,
): { ok: boolean; reason?: string } {
  const res = socketRuneIntoGear(ctrl.world.rpgProfile, uid, runeId, socketIndex);
  if (!res.ok) return { ok: false, reason: res.reason };
  ctrl.world.rpgProfile = updateCachedRpgProfile(res.profile);
  syncUpdatedEquipmentToPlayers(ctrl);
  ctrl.audio.playPickup();
  emitHudNow(ctrl, state);
  return { ok: true };
}

export function unsocketRpgRuneAction(
  ctrl: ControllerRpgHost,
  state: ControllerState,
  uid: string,
  socketIndex: number,
): { ok: boolean; reason?: string } {
  const discount = resolveHubBlacksmithDiscount(ctrl);
  const res = unsocketRuneFromGear(ctrl.world.rpgProfile, uid, socketIndex, discount);
  if (!res.ok) return { ok: false, reason: res.reason };
  ctrl.world.rpgProfile = updateCachedRpgProfile(res.profile);
  syncUpdatedEquipmentToPlayers(ctrl);
  ctrl.audio.playWeaponSwitch();
  emitHudNow(ctrl, state);
  return { ok: true };
}

export function toggleRpgGearLockAction(
  ctrl: ControllerRpgHost,
  state: ControllerState,
  uid: string,
): boolean {
  const res = toggleGearLock(ctrl.world.rpgProfile, uid);
  if (!res.ok) return false;
  ctrl.world.rpgProfile = updateCachedRpgProfile(res.profile);
  emitHudNow(ctrl, state);
  return true;
}

export function voteRouteDoor(ctrl: ControllerRpgHost, state: ControllerState, doorId: string): void {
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
