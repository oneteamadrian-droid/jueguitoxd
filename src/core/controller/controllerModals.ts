import type { GameController } from '../GameController';
import { shouldSpawnBonusSanctuary } from '../RoomGenerator';
import { shouldOfferBiomeForkAfterBoss } from '../world/runMap';
import { openBiomeForkModal } from '../world/worldEvents';
import { enterBossIntro, syncSoundtrack } from './controllerFeedback';
import { checkpointCalmRoom, checkpointRoomEntry } from './controllerSaveActions';
import {
  blurActiveElement,
  emitHudNow,
  MODAL_TIMEOUT_SECONDS,
  snapCameraToLocal,
  type ControllerState,
} from './controllerState';

// ---------------------------------------------------------------- upgrade windows (one owner at a time)

export function enterUpgradePhase(ctrl: GameController, state: ControllerState): void {
  const w = ctrl.world;
  if (
    (w.upgradeMode === 'weapon_swap' && !w.pendingWeaponOffer) ||
    (w.upgradeMode !== 'weapon_swap' && w.upgradeChoices.length === 0)
  ) {
    abandonModal(ctrl, state);
    return;
  }
  w.modalOwnerSlot = w.player.slot;
  state.session.modalSecondsLeft = MODAL_TIMEOUT_SECONDS;
  ctrl.fsm.transition('upgrade');
}

/** Runs a modal action as the window's owner, ignoring anybody else's clicks. */
export function runAsModalOwner(ctrl: GameController, fromSlot: number, fn: () => void): void {
  const w = ctrl.world;
  const owner = w.getPlayerBySlot(w.modalOwnerSlot) ?? w.player;
  if (w.players.length > 1 && fromSlot !== owner.slot) return;
  w.withPlayer(owner, fn);
}

export function beginDraftFor(ctrl: GameController, state: ControllerState, slot: number): void {
  const w = ctrl.world;
  const p = w.getPlayerBySlot(slot);
  if (!p) {
    afterStageDraftPick(ctrl, state);
    return;
  }
  w.withPlayer(p, () => {
    if (state.session.draftIsMidRun) {
      const graph = w.runtime.stageGraph;
      const isRoom1Draft = Boolean(
        graph &&
          graph.stageIndex === 1 &&
          graph.currentNodeId === graph.startNodeId &&
          !w.room.isBonusRoom &&
          w.room.mutator !== 'ambush_waves',
      );
      const midContext = w.room.isBonusRoom
        ? 'obelisk'
        : w.room.mutator === 'ambush_waves'
          ? 'ambush'
          : isRoom1Draft
            ? 'room1'
            : 'secret';
      w.rollRelicDraft(midContext);
    } else {
      w.rollStagePerks(state.session.draftIsBoss);
    }
  });
  w.modalOwnerSlot = slot;
  state.session.modalSecondsLeft = MODAL_TIMEOUT_SECONDS;
  if (!ctrl.fsm.is('upgrade')) ctrl.fsm.transition('upgrade');
  ctrl.input.clearAll();
  emitHudNow(ctrl, state);
}

function advanceAfterStagePerk(ctrl: GameController, state: ControllerState): void {
  state.session.draftActive = false;
  if (state.session.draftIsMidRun) {
    state.session.draftIsMidRun = false;
    ctrl.input.clearAll();
    ctrl.loop.resetAccumulator();
    ctrl.fsm.transition('playing');
    syncSoundtrack(ctrl);
    checkpointCalmRoom(ctrl, state);
    blurActiveElement();
    emitHudNow(ctrl, state);
    return;
  }

  // After defeating Boss #2 or Boss #4, present a 2-biome route fork (legacy non-stage-graph runs only)
  if (
    !ctrl.world.runtime.stageGraph &&
    state.session.draftIsBoss &&
    shouldOfferBiomeForkAfterBoss(ctrl.world.route.bossesDefeated) &&
    ctrl.world.upgradeMode !== 'biome_choice'
  ) {
    state.session.draftIsBoss = false;
    openBiomeForkModal(ctrl.world);
    ctrl.world.modalOwnerSlot = ctrl.world.localSlot;
    state.session.modalSecondsLeft = MODAL_TIMEOUT_SECONDS;
    if (!ctrl.fsm.is('upgrade')) ctrl.fsm.transition('upgrade');
    ctrl.input.clearAll();
    emitHudNow(ctrl, state);
    return;
  }
  state.session.draftIsBoss = false;

  const spawnSanctuary =
    !ctrl.world.runtime.stageGraph && shouldSpawnBonusSanctuary(ctrl.world.seed, ctrl.world.room.floorNumber);
  if (spawnSanctuary) {
    ctrl.world.loadBonusRoom();
  } else {
    ctrl.world.loadNextCombatRoom();
  }
  checkpointRoomEntry(ctrl, state);
  snapCameraToLocal(ctrl);
  ctrl.input.clearAll();
  ctrl.loop.resetAccumulator();
  if (!spawnSanctuary && ctrl.world.room.isBossRoom && ctrl.world.getLivingBoss()) {
    enterBossIntro(ctrl, state);
  } else {
    ctrl.fsm.transition('playing');
    syncSoundtrack(ctrl);
    blurActiveElement();
    emitHudNow(ctrl, state);
  }
}

export function afterStageDraftPick(ctrl: GameController, state: ControllerState): void {
  if (state.session.draftActive && state.session.draftQueue.length > 0) {
    const next = state.session.draftQueue.shift();
    if (next !== undefined) {
      beginDraftFor(ctrl, state, next);
      return;
    }
  }
  advanceAfterStagePerk(ctrl, state);
}

function finishWeaponSwapTransition(ctrl: GameController, state: ControllerState): void {
  const shouldAdvanceStage = ctrl.world.pendingAdvanceAfterWeaponSwap;
  ctrl.world.pendingAdvanceAfterWeaponSwap = false;
  if (shouldAdvanceStage) {
    afterStageDraftPick(ctrl, state);
    return;
  }
  ctrl.input.clearAll();
  ctrl.loop.resetAccumulator();
  ctrl.fsm.transition('playing');
  checkpointCalmRoom(ctrl, state);
  blurActiveElement();
  emitHudNow(ctrl, state);
}

export function replaceWeaponSlotCore(ctrl: GameController, state: ControllerState, slotIndex: 0 | 1): void {
  if (!ctrl.fsm.is('upgrade') || ctrl.world.upgradeMode !== 'weapon_swap') return;
  ctrl.audio.unlock();
  if (!ctrl.world.replaceWeaponSlot(slotIndex)) return;
  ctrl.audio.playWeaponSwitch();
  finishWeaponSwapTransition(ctrl, state);
}

export function declineWeaponOfferCore(ctrl: GameController, state: ControllerState): void {
  if (!ctrl.fsm.is('upgrade') || ctrl.world.upgradeMode !== 'weapon_swap') return;
  ctrl.audio.unlock();
  if (ctrl.world.declineWeaponOffer()) {
    ctrl.audio.playPickup();
  }
  finishWeaponSwapTransition(ctrl, state);
}

export function rerollUpgradesCore(ctrl: GameController, state: ControllerState): void {
  if (!ctrl.fsm.is('upgrade')) return;
  if (
    ctrl.world.upgradeMode === 'blacksmith' ||
    ctrl.world.upgradeMode === 'healer' ||
    ctrl.world.upgradeMode === 'weapon_swap' ||
    ctrl.world.upgradeMode === 'narrative_event' ||
    ctrl.world.upgradeMode === 'biome_choice'
  ) {
    return;
  }
  ctrl.audio.unlock();
  if (ctrl.world.rerollUpgradeChoices()) {
    ctrl.audio.playReroll();
    emitHudNow(ctrl, state);
  }
}

export function skipUpgradeForGoldCore(ctrl: GameController, state: ControllerState): void {
  if (!ctrl.fsm.is('upgrade')) return;
  const mode = ctrl.world.upgradeMode;
  if (mode !== 'relic_draft' && mode !== 'stage_perk' && mode !== 'boss_reward') return;
  ctrl.audio.unlock();
  ctrl.world.skipUpgradeForGold();
  ctrl.audio.playPickup('shard');

  if (mode === 'boss_reward' && ctrl.world.bossWeaponOffer) {
    const offered = ctrl.world.bossWeaponOffer;
    ctrl.world.bossWeaponOffer = null;
    const res = ctrl.world.offerWeapon(offered);
    if (res.needsSwap) {
      ctrl.world.pendingAdvanceAfterWeaponSwap = true;
      emitHudNow(ctrl, state);
      return;
    }
  } else {
    ctrl.world.bossWeaponOffer = null;
  }

  afterStageDraftPick(ctrl, state);
}

export function skipCursedPactCore(ctrl: GameController, state: ControllerState): void {
  if (!ctrl.fsm.is('upgrade')) return;
  const mode = ctrl.world.upgradeMode;
  if (mode === 'weapon_swap') {
    declineWeaponOfferCore(ctrl, state);
    return;
  }
  if (mode === 'relic_draft' || mode === 'stage_perk' || mode === 'boss_reward') {
    skipUpgradeForGoldCore(ctrl, state);
    return;
  }
  if (mode !== 'cursed_pact' && mode !== 'blacksmith' && mode !== 'healer' && mode !== 'narrative_event') {
    if (ctrl.world.upgradeChoices.length === 0) {
      abandonModal(ctrl, state);
    }
    return;
  }
  ctrl.world.upgradeChoices = [];
  ctrl.world.route.activeEventId = null;
  ctrl.input.clearAll();
  ctrl.loop.resetAccumulator();
  ctrl.fsm.transition('playing');
  checkpointCalmRoom(ctrl, state);
  blurActiveElement();
  emitHudNow(ctrl, state);
}

export function selectUpgradeCore(ctrl: GameController, state: ControllerState, upgradeId: string): void {
  if (!ctrl.fsm.is('upgrade')) return;
  const mode = ctrl.world.upgradeMode;
  if (!ctrl.world.applyUpgradeById(upgradeId)) return;
  ctrl.audio.playPickup();

  if (mode === 'blacksmith' || mode === 'healer') {
    // Purchasing the Paid Sealed Relic immediately transitions into a mid-run Rare/Epic relic draft
    if (ctrl.world.upgradeMode === 'relic_draft' && ctrl.world.upgradeChoices.length > 0) {
      state.session.draftIsMidRun = true;
      emitHudNow(ctrl, state);
      return;
    }
    if (ctrl.world.upgradeChoices.length === 0) {
      ctrl.input.clearAll();
      ctrl.loop.resetAccumulator();
      ctrl.fsm.transition('playing');
      blurActiveElement();
    }
    checkpointCalmRoom(ctrl, state);
    emitHudNow(ctrl, state);
    return;
  }

  if (mode === 'cursed_pact' || mode === 'narrative_event') {
    ctrl.input.clearAll();
    ctrl.loop.resetAccumulator();
    ctrl.fsm.transition('playing');
    syncSoundtrack(ctrl);
    checkpointCalmRoom(ctrl, state);
    blurActiveElement();
    emitHudNow(ctrl, state);
    return;
  }

  if (mode === 'biome_choice') {
    advanceAfterStagePerk(ctrl, state);
    return;
  }

  // If Boss reward offered a weapon while player already carries 2 weapons -> open weapon_swap modal!
  if (ctrl.world.pendingWeaponOffer && ctrl.world.upgradeMode === 'weapon_swap') {
    emitHudNow(ctrl, state);
    return;
  }

  afterStageDraftPick(ctrl, state);
}

export function abandonModal(ctrl: GameController, state: ControllerState): void {
  const w = ctrl.world;
  w.upgradeChoices = [];
  w.pendingWeaponOffer = null;
  w.bossWeaponOffer = null;
  w.route.activeEventId = null;
  if (state.session.draftActive || w.pendingAdvanceAfterWeaponSwap || w.upgradeMode === 'biome_choice') {
    w.pendingAdvanceAfterWeaponSwap = false;
    afterStageDraftPick(ctrl, state);
    return;
  }
  state.session.draftIsMidRun = false;
  ctrl.input.clearAll();
  ctrl.loop.resetAccumulator();
  ctrl.fsm.transition('playing');
  checkpointCalmRoom(ctrl, state);
  emitHudNow(ctrl, state);
}

export function autoResolveModal(ctrl: GameController, state: ControllerState): void {
  const w = ctrl.world;
  const ownerSlot = w.modalOwnerSlot;
  const owner = w.getPlayerBySlot(ownerSlot);
  if (!owner) {
    abandonModal(ctrl, state);
    return;
  }
  w.withPlayer(owner, () => {
    const mode = w.upgradeMode;
    if (mode === 'weapon_swap') {
      declineWeaponOfferCore(ctrl, state);
    } else if (mode === 'cursed_pact' || mode === 'blacksmith' || mode === 'healer' || mode === 'narrative_event') {
      skipCursedPactCore(ctrl, state);
    } else if (w.upgradeChoices[0]) {
      selectUpgradeCore(ctrl, state, w.upgradeChoices[0].id);
    }
  });
  // Safety net: if the window is still open for the same player, force it shut.
  if (ctrl.fsm.is('upgrade') && w.modalOwnerSlot === ownerSlot && state.session.modalSecondsLeft <= 0) {
    abandonModal(ctrl, state);
  }
}

// ---- public modal API (UI + keyboard). Remote clients forward the click to the host.

function isLocalModalOwner(ctrl: GameController): boolean {
  return ctrl.world.modalOwnerSlot === ctrl.world.localSlot;
}

export function selectUpgrade(ctrl: GameController, state: ControllerState, upgradeId: string): void {
  if (ctrl.world.netRole === 'client') {
    if (isLocalModalOwner(ctrl)) ctrl.net.sendAction({ type: 'select_upgrade', upgradeId });
    return;
  }
  runAsModalOwner(ctrl, ctrl.world.localSlot, () => selectUpgradeCore(ctrl, state, upgradeId));
}

export function rerollUpgrades(ctrl: GameController, state: ControllerState): void {
  if (ctrl.world.netRole === 'client') {
    if (isLocalModalOwner(ctrl)) ctrl.net.sendAction({ type: 'reroll_upgrades' });
    return;
  }
  runAsModalOwner(ctrl, ctrl.world.localSlot, () => rerollUpgradesCore(ctrl, state));
}

export function skipCursedPact(ctrl: GameController, state: ControllerState): void {
  if (ctrl.world.netRole === 'client') {
    if (isLocalModalOwner(ctrl)) ctrl.net.sendAction({ type: 'skip_pact' });
    return;
  }
  runAsModalOwner(ctrl, ctrl.world.localSlot, () => skipCursedPactCore(ctrl, state));
}

export function skipUpgradeForGold(ctrl: GameController, state: ControllerState): void {
  if (ctrl.world.netRole === 'client') {
    if (isLocalModalOwner(ctrl)) ctrl.net.sendAction({ type: 'skip_pact' });
    return;
  }
  runAsModalOwner(ctrl, ctrl.world.localSlot, () => skipUpgradeForGoldCore(ctrl, state));
}

export function replaceWeaponSlot(ctrl: GameController, state: ControllerState, slotIndex: 0 | 1): void {
  if (ctrl.world.netRole === 'client') {
    if (isLocalModalOwner(ctrl)) ctrl.net.sendAction({ type: 'replace_weapon', slotIndex });
    return;
  }
  runAsModalOwner(ctrl, ctrl.world.localSlot, () => replaceWeaponSlotCore(ctrl, state, slotIndex));
}

export function declineWeaponOffer(ctrl: GameController, state: ControllerState): void {
  if (ctrl.world.netRole === 'client') {
    if (isLocalModalOwner(ctrl)) ctrl.net.sendAction({ type: 'decline_weapon' });
    return;
  }
  runAsModalOwner(ctrl, ctrl.world.localSlot, () => declineWeaponOfferCore(ctrl, state));
}
