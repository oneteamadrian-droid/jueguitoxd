import type { GameController, HudSubscriber } from '../GameController';
import { dailySeed, type Profile } from '../profile';
import type { CharacterAppearance, HudSnapshot, RoomNpcKind, WeaponId } from '../types';
import {
  isNearNarrativeLandmark,
  openNarrativeLandmarkModal,
  transmuteCommonRelicsInSanctuary,
} from '../world/worldEvents';
import { FEEL, type ShakeScale } from '../../data/feel';
import type { RpgClassId } from '../../data/classes';
import type { RpgAbilityModId, RpgAttributeId } from '../../data/rpgCore';
import { generateSeedCode } from '../../engine/SeededRng';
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
import { coopAfterRunStart } from './controllerCoopHost';
import { enterBossIntro, syncSoundtrack } from './controllerFeedback';
import { enterUpgradePhase } from './controllerModals';
import {
  blurActiveElement,
  emitHudNow,
  emitNotice,
  snapCameraToLocal,
  type ControllerState,
} from './controllerState';

export function subscribe(ctrl: GameController, state: ControllerState, listener: HudSubscriber): () => void {
  state.subscribers.add(listener);
  listener(ctrl.getSnapshot());
  return () => {
    state.subscribers.delete(listener);
  };
}

export function getSnapshot(ctrl: GameController, state: ControllerState): HudSnapshot {
  const w = ctrl.world;
  const local = w.getLocalPlayer();
  // The HUD always describes the LOCAL player, even while the host is acting as another squad member.
  const hud = w.withPlayer(local, () =>
    w.buildHudSnapshot(ctrl.fsm.phase, ctrl.audio.isMuted, ctrl.loop.tickCount, ctrl.audio.isMusicMuted),
  );
  hud.modalSecondsLeft = w.players.length > 1 ? Math.max(0, Math.ceil(state.modalSecondsLeft)) : 0;
  if (w.players.length > 1 && w.modalOwnerSlot !== local.slot) {
    // Someone else is choosing: never leak their offers into this player's window.
    hud.upgradeChoices = [];
    hud.bossWeaponOffer = null;
    hud.pendingWeaponOffer = null;
  }
  return hud;
}

export function getProfile(state: ControllerState): Profile {
  return state.profile;
}

export function subscribeProfile(state: ControllerState, listener: (p: Profile) => void): () => void {
  state.profileListeners.add(listener);
  listener(state.profile);
  return () => {
    state.profileListeners.delete(listener);
  };
}

export function getDailySeed(): string {
  return dailySeed();
}

/** Starts today's shared challenge: everybody who plays it today gets the exact same dungeon. */
export function startDailyChallenge(ctrl: GameController): void {
  ctrl.startNewRun(dailySeed());
}

/** True while a squad run is in progress on this machine (host or remote client). */
export function isMultiplayerRun(ctrl: GameController): boolean {
  return ctrl.world.netRole !== 'solo';
}

export function setCharacterAppearance(
  ctrl: GameController,
  state: ControllerState,
  next: CharacterAppearance,
): void {
  ctrl.world.setCharacterAppearance(next);
  emitHudNow(ctrl, state);
}

export function startNewRun(
  ctrl: GameController,
  state: ControllerState,
  seed?: string,
  fromUserGesture = true,
  startingRoom = 1,
  startInBonusRoom = false,
  forcedNpc?: RoomNpcKind,
  startWithTwoWeapons = false,
): void {
  // Only the host can (re)start a squad run; remote clients just follow.
  if (ctrl.world.netRole === 'client') return;
  if (fromUserGesture) {
    ctrl.audio.unlock();
  }
  ctrl.input.clearAll();
  ctrl.loop.resetAccumulator();
  state.draftQueue = [];
  state.draftActive = false;
  state.draftIsMidRun = false;
  state.runKills = 0;
  state.runSeconds = 0;
  ctrl.world.resetRun(
    seed ?? ctrl.world.seed,
    false,
    startingRoom,
    startInBonusRoom,
    forcedNpc,
    startWithTwoWeapons,
  );
  ctrl.world.modalOwnerSlot = ctrl.world.localSlot;
  snapCameraToLocal(ctrl);
  if (ctrl.world.netRole === 'host') coopAfterRunStart(ctrl, state);

  if (ctrl.world.room.isBossRoom && ctrl.world.getLivingBoss()) {
    enterBossIntro(ctrl, state);
  } else {
    ctrl.fsm.forceSet('playing');
    syncSoundtrack(ctrl);
  }
  blurActiveElement();
  emitHudNow(ctrl, state);
}

export function skipBossIntro(ctrl: GameController, state: ControllerState): void {
  if (!ctrl.fsm.is('boss_intro')) return;
  ctrl.world.bossIntroTimer = 0;
  ctrl.input.clearAll();
  ctrl.loop.resetAccumulator();
  ctrl.fsm.transition('playing');
  syncSoundtrack(ctrl);
  blurActiveElement();
  emitHudNow(ctrl, state);
}

export function switchWeapon(ctrl: GameController, state: ControllerState, weapon: WeaponId): void {
  if (!ctrl.fsm.is('playing')) return;
  if (ctrl.world.netRole === 'client') {
    const idx = ctrl.world.getLocalPlayer().unlockedWeapons.indexOf(weapon);
    if (idx === 0 || idx === 1) state.pendingWeaponSwitch = idx;
    return;
  }
  if (ctrl.world.switchWeapon(weapon)) {
    ctrl.audio.playWeaponSwitch();
    emitHudNow(ctrl, state);
  }
}

export function cycleWeapon(ctrl: GameController, state: ControllerState, dir: 1 | -1): void {
  if (!ctrl.fsm.is('playing')) return;
  if (ctrl.world.netRole === 'client') {
    state.pendingWeaponCycle = dir;
    return;
  }
  if (ctrl.world.player.unlockedWeapons.length <= 1) return;
  ctrl.world.cycleWeapon(dir);
  ctrl.audio.playWeaponSwitch();
  emitHudNow(ctrl, state);
}

export function triggerMelee(ctrl: GameController): void {
  if (!ctrl.fsm.is('playing')) return;
  ctrl.audio.unlock();
  ctrl.input.triggerVirtualMelee();
}

export function triggerAbility(ctrl: GameController): void {
  if (!ctrl.fsm.is('playing')) return;
  ctrl.audio.unlock();
  ctrl.input.triggerVirtualAbility();
}

export function triggerClassSkill(ctrl: GameController): void {
  if (!ctrl.fsm.is('playing')) return;
  ctrl.audio.unlock();
  ctrl.input.triggerVirtualClassSkill();
}

function forwardInteractIfClient(ctrl: GameController): boolean {
  if (ctrl.world.netRole !== 'client') return false;
  ctrl.net.sendAction({ type: 'interact' });
  return true;
}

export function spinGashapon(ctrl: GameController, state: ControllerState): void {
  if (!ctrl.fsm.is('playing')) return;
  if (forwardInteractIfClient(ctrl)) return;
  if (!ctrl.world.isNearGashapon()) return;
  ctrl.audio.unlock();
  const res = ctrl.world.spinGashapon();
  if (res.needsWeaponSwap) {
    ctrl.input.clearAll();
    enterUpgradePhase(ctrl, state);
  }
  blurActiveElement();
  emitHudNow(ctrl, state);
}

export function startChallengeWaves(ctrl: GameController, state: ControllerState): void {
  if (!ctrl.fsm.is('playing')) return;
  if (forwardInteractIfClient(ctrl)) return;
  if (!ctrl.world.isNearChallengeObelisk()) return;
  ctrl.audio.unlock();
  if (ctrl.world.startChallengeWaves()) {
    ctrl.audio.playBossIntroStinger();
    ctrl.audio.setMusicState('combat', ctrl.world.room.biomeId, false);
    ctrl.camera.addTrauma(FEEL.shake.trauma.challengeStart);
    blurActiveElement();
    emitHudNow(ctrl, state);
  }
}

export function openBonusAltar(ctrl: GameController, state: ControllerState): void {
  if (!ctrl.fsm.is('playing')) return;
  if (forwardInteractIfClient(ctrl)) return;
  if (!ctrl.world.isNearBonusAltar()) return;
  ctrl.audio.unlock();
  ctrl.audio.playPickup();
  ctrl.world.rollCursedPacts();
  ctrl.input.clearAll();
  enterUpgradePhase(ctrl, state);
  emitHudNow(ctrl, state);
}

export function openRoomNpc(ctrl: GameController, state: ControllerState): void {
  if (!ctrl.fsm.is('playing')) return;
  if (forwardInteractIfClient(ctrl)) return;
  if (!ctrl.world.isNearNpc()) return;
  ctrl.audio.unlock();
  if (ctrl.world.openNpcOffers()) {
    ctrl.audio.playPickup();
    ctrl.input.clearAll();
    enterUpgradePhase(ctrl, state);
    blurActiveElement();
    emitHudNow(ctrl, state);
  }
}

export function interactWeaponDrop(ctrl: GameController, state: ControllerState): void {
  if (!ctrl.fsm.is('playing')) return;
  if (forwardInteractIfClient(ctrl)) return;
  if (!ctrl.world.isNearWeaponDrop()) return;
  ctrl.audio.unlock();
  const res = ctrl.world.interactWithWeaponDrop();
  ctrl.audio.playPickup();
  if (res.needsSwap) {
    ctrl.input.clearAll();
    enterUpgradePhase(ctrl, state);
  }
  blurActiveElement();
  emitHudNow(ctrl, state);
}

export function openNarrativeEvent(ctrl: GameController, state: ControllerState): void {
  if (!ctrl.fsm.is('playing')) return;
  if (forwardInteractIfClient(ctrl)) return;
  if (!isNearNarrativeLandmark(ctrl.world)) return;
  ctrl.audio.unlock();
  if (openNarrativeLandmarkModal(ctrl.world)) {
    ctrl.audio.playPickup();
    ctrl.input.clearAll();
    enterUpgradePhase(ctrl, state);
    blurActiveElement();
    emitHudNow(ctrl, state);
  }
}

export function transmuteCommonRelics(ctrl: GameController, state: ControllerState): void {
  if (!ctrl.fsm.is('playing')) return;
  if (ctrl.world.netRole === 'client') return;
  ctrl.audio.unlock();
  if (transmuteCommonRelicsInSanctuary(ctrl.world)) {
    ctrl.audio.playRelicPickup(true);
    blurActiveElement();
    emitHudNow(ctrl, state);
  }
}

export function rerollSeed(ctrl: GameController): string {
  const next = generateSeedCode();
  ctrl.setSeed(next);
  return next;
}

export function setSeed(ctrl: GameController, state: ControllerState, seed: string): void {
  const clean = seed.trim().toUpperCase().slice(0, 12);
  if (!clean) return;
  ctrl.world.seed = clean;
  if (ctrl.fsm.is('title')) {
    ctrl.world.resetRun(clean, true);
  }
  emitHudNow(ctrl, state);
}

export function pause(ctrl: GameController, state: ControllerState): void {
  // A squad run never freezes for everybody: pause just opens the personal menu (leave / resume).
  if (ctrl.world.netRole !== 'solo' || ctrl.world.players.length > 1) {
    emitNotice(state, { kind: 'menu' });
    return;
  }
  if (ctrl.fsm.is('playing') || ctrl.fsm.is('upgrade') || ctrl.fsm.is('boss_intro')) {
    ctrl.audio.setMusicState('paused', ctrl.world.room.biomeId, false);
    ctrl.input.clearAll();
    ctrl.fsm.transition('paused');
    emitHudNow(ctrl, state);
  }
}

export function resume(ctrl: GameController, state: ControllerState): void {
  if (ctrl.fsm.is('paused')) {
    ctrl.audio.unlock();
    ctrl.input.clearAll();
    ctrl.loop.resetAccumulator();
    ctrl.fsm.transition('playing');
    syncSoundtrack(ctrl);
    blurActiveElement();
    emitHudNow(ctrl, state);
  }
}

export function returnToTitle(ctrl: GameController, state: ControllerState): void {
  ctrl.input.clearAll();
  ctrl.loop.resetAccumulator();
  ctrl.world.resetRun(ctrl.world.seed, true);
  ctrl.camera.snapTo(ctrl.world.room.width * 0.5, ctrl.world.room.height * 0.5);
  ctrl.fsm.forceSet('title');
  ctrl.audio.setMusicState('title', ctrl.world.room.biomeId, false);
  emitHudNow(ctrl, state);
}

export function toggleMute(ctrl: GameController, state: ControllerState): void {
  ctrl.audio.unlock();
  ctrl.audio.toggleMute();
  emitHudNow(ctrl, state);
}

export function toggleMusicMute(ctrl: GameController, state: ControllerState): void {
  ctrl.audio.unlock();
  ctrl.audio.toggleMusicMute();
  emitHudNow(ctrl, state);
}

export function setMusicDucking(ctrl: GameController, ducked: boolean): void {
  ctrl.audio.setMusicDucking(ducked);
}

export function setShakeScale(ctrl: GameController, state: ControllerState, scale: ShakeScale): void {
  ctrl.world.setShakeScale(scale);
  ctrl.camera.setShakeScale(ctrl.world.shakeScale);
  emitHudNow(ctrl, state);
}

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

export function destroy(ctrl: GameController, state: ControllerState): void {
  ctrl.audio.stopAllMusic();
  state.canvas.removeEventListener('pointerdown', state.handleFirstUserGesture);
  ctrl.loop.stop();
  ctrl.input.detach();
  ctrl.renderer.destroy();
  ctrl.bus.clear();
  state.subscribers.clear();
}
