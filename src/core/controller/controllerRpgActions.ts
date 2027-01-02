import { getForgeCostMult } from '../../systems/furnace';
import type { RpgClassId } from '../../data/classes';
import type { EquipmentRarity, EquipmentSlot } from '../../data/equipment';
import type { RpgAbilityModId, RpgAttributeId, RpgProfileV4 } from '../../data/rpgCore';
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
import { readEarning, take } from '../rpg/earnings';
import { extractSquadLoadoutSnapshot, profileOf, sanitizeSquadLoadoutSnapshot } from '../rpg/squadLoadout';
import type { PlayerEntity } from '../types';
import type { World } from '../World';
import { castDoorVote, createDoorVoteState } from '../world/runDoors';
import { emitHudNow, type ControllerRpgHost, type ControllerState } from './controllerState';
import { isOnlineSquad, sharersOf } from '../../systems/localCoop';

/**
 * Writes down a new build and gives it to its own body, never to the rest of the squad. A guest's is also sent to the
 * host, who is the one fighting for them (`receiveGuestBuild`).
 */
function wearBuild(ctrl: ControllerRpgHost, next: RpgProfileV4, recordCodex: boolean | null = null): void {
  const { world } = ctrl;
  world.rpgProfile = updateCachedRpgProfile(next);
  giveOwnBuild(world, false, recordCodex);
  sendOwnBuild(ctrl);
}

function sendOwnBuild(ctrl: ControllerRpgHost): void {
  if (ctrl.world.netRole === 'client') ctrl.net.sendAction({ type: 'loadout', loadout: extractSquadLoadoutSnapshot(ctrl.world.rpgProfile) });
}

/** Two on one machine fight with the one build there is. */
function giveOwnBuild(world: World, rearm: boolean, recordCodex: boolean | null): void {
  const own = world.getLocalPlayer();
  for (const p of sharersOf(world, own)) giveBuild(world, p, world.rpgProfile, rearm, p === own ? recordCodex : recordCodex && false);
}

function giveBuild(world: World, p: PlayerEntity, profile: RpgProfileV4, rearm: boolean, recordCodex: boolean | null): void {
  if (rearm) {
    applyClassStartingLoadout(p, profile);
    applyEquipmentStartingLoadout(p, profile);
    clearSlotProcCooldowns(world.runtime.procContext, p.slot);
  }
  syncRpgBonusesToPlayer(p, profile);
  p.buildSnapshot = computeBuildCombatSnapshot(p, profile);
  if (recordCodex === null) return;
  markPlayerSynergiesDirty(world, p.slot);
  evaluatePlayerSynergies(world, p, { recordCodex });
}

const MAX_EARNED_AT_ONCE = 64;
/** What changes how one fights: the level and the rank with each family. The host has to know it. */
const strengthOf = (p: RpgProfileV4): string => `${p.level}:${Object.values(p.masteries).map((m) => m.rank).join('.')}`;

/** On the guest's machine: what they have earned is written in their own save. */
export function receiveEarnings(ctrl: ControllerRpgHost, state: ControllerState, raw: unknown): void {
  const { world } = ctrl;
  if (world.netRole !== 'client' || !Array.isArray(raw)) return;
  const before = strengthOf(world.rpgProfile);
  for (const one of raw.slice(0, MAX_EARNED_AT_ONCE)) {
    const earning = readEarning(one);
    if (earning) take(world, earning);
  }
  if (strengthOf(world.rpgProfile) !== before) sendOwnBuild(ctrl);
  emitHudNow(ctrl, state);
}

/** Host: what a guest changed in their own build. The trade they came with stays until the squad is done. */
export function receiveGuestBuild(ctrl: ControllerRpgHost, state: ControllerState, slot: number, raw: unknown): void {
  const { world } = ctrl;
  const guest = world.getPlayerBySlot(slot);
  const at = world.squadRoster.findIndex((seat) => seat.slot === slot);
  const clean = sanitizeSquadLoadoutSnapshot(raw);
  if (!guest || at < 0 || !clean) return;
  const before = world.squadRoster[at];
  if (before.loadout && clean.selectedClassId !== before.loadout.selectedClassId) return;
  world.squadRoster[at] = { ...before, loadout: clean };
  giveBuild(world, guest, profileOf(world, guest), ctrl.fsm.is('hub'), false);
  emitHudNow(ctrl, state);
}

export function allocateRpgAttribute(
  ctrl: ControllerRpgHost,
  state: ControllerState,
  attr: RpgAttributeId,
): boolean {
  const res = allocateAttributePoint(ctrl.world.rpgProfile, attr);
  if (!res.ok) return false;
  wearBuild(ctrl, res.profile);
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
  wearBuild(ctrl, setSelectedAbilityMod(ctrl.world.rpgProfile, modId));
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
  wearBuild(ctrl, res.profile, true);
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
  if (ctrl.fsm.is('title') || ctrl.fsm.is('hub')) clearSlotProcCooldowns(ctrl.world.runtime.procContext, ctrl.world.localSlot);
  wearBuild(ctrl, profile, false);
  ctrl.audio.playWeaponSwitch();
  emitHudNow(ctrl, state);
  return true;
}

function wearGear(ctrl: ControllerRpgHost, next: RpgProfileV4): void {
  const { world } = ctrl;
  world.rpgProfile = updateCachedRpgProfile(next);
  giveOwnBuild(world, ctrl.fsm.is('title') || ctrl.fsm.is('hub'), true);
  sendOwnBuild(ctrl);
}

export function equipRpgGearAction(
  ctrl: ControllerRpgHost,
  state: ControllerState,
  uid: string,
  targetSlot?: EquipmentSlot,
): boolean {
  const res = equipGear(ctrl.world.rpgProfile, uid, targetSlot);
  if (!res.ok) return false;
  wearGear(ctrl, res.profile);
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
  wearGear(ctrl, res.profile);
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
  wearGear(ctrl, res.profile);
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
  wearGear(ctrl, res.profile);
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
  wearGear(ctrl, res.profile);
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
  wearGear(ctrl, res.profile);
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
  wearGear(ctrl, res.profile);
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
  if (isOnlineSquad(ctrl.world)) {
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
