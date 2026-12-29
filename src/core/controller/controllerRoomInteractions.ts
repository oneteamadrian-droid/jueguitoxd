import type { GameController } from '../GameController';
import type { WeaponId } from '../types';
import {
  isNearNarrativeLandmark,
  openNarrativeLandmarkModal,
  transmuteCommonRelicsInSanctuary,
} from '../world/worldEvents';
import { FEEL } from '../../data/feel';
import { enterUpgradePhase } from './controllerModals';
import { checkpointCalmRoom } from './controllerSaveActions';
import { blurActiveElement, emitHudNow, type ControllerState } from './controllerState';

export function switchWeapon(ctrl: GameController, state: ControllerState, weapon: WeaponId): void {
  if (!ctrl.fsm.is('playing') && !ctrl.fsm.is('hub')) return;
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
  if (!ctrl.fsm.is('playing') && !ctrl.fsm.is('hub')) return;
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
  if (!ctrl.fsm.is('playing') && !ctrl.fsm.is('hub')) return;
  ctrl.audio.unlock();
  ctrl.input.triggerVirtualMelee();
}

export function triggerAbility(ctrl: GameController): void {
  if (!ctrl.fsm.is('playing') && !ctrl.fsm.is('hub')) return;
  ctrl.audio.unlock();
  ctrl.input.triggerVirtualAbility();
}

export function triggerClassSkill(ctrl: GameController): void {
  if (!ctrl.fsm.is('playing') && !ctrl.fsm.is('hub')) return;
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
  if (res.footlocker && res.ok) {
    ctrl.audio.playPickup();
  }
  if (res.openedDraft) {
    state.session.draftIsMidRun = true;
    ctrl.input.clearAll();
    enterUpgradePhase(ctrl, state);
  } else if (res.needsWeaponSwap) {
    ctrl.input.clearAll();
    enterUpgradePhase(ctrl, state);
  } else if (res.ok) {
    checkpointCalmRoom(ctrl, state);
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
  } else if (res.equippedWeapon) {
    checkpointCalmRoom(ctrl, state);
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
    checkpointCalmRoom(ctrl, state);
    blurActiveElement();
    emitHudNow(ctrl, state);
  }
}
