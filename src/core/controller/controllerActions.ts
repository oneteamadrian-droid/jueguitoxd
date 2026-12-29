import type { GameController, HudSubscriber } from '../GameController';
import { dailySeed, type Profile } from '../profile';
import type { CharacterAppearance, HudSnapshot, RoomNpcKind } from '../types';
import { generateSeedCode } from '../../engine/SeededRng';
import { persistRunEquipmentProfile } from '../../systems/rpg/equipmentCombatHooks';
import { clearCityHubState } from '../hub/cityHubState';
import { resetRunSessionCounters, resetRunSessionDraft } from '../world/runStateStore';
import { getWorldCampaignContext, setWorldHubMode } from '../rpg/campaignAndContracts';
import { BASTION_REGION_ID } from '../worldRegion/bastionAct1Loader';
import { launchExpeditionFromHub } from './controllerHubActions';
import { coopAfterRunStart } from './controllerCoopHost';
import { enterBossIntro, syncSoundtrack } from './controllerFeedback';
import { radioOnRunStart, teardownRunRadio } from './controllerRadioComms';
import { getLiveRendererDiagnostics } from './controllerRenderer';
import { clearSoloRunSuspendSave } from './controllerSaveActions';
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
  hud.modalSecondsLeft = w.players.length > 1 ? Math.max(0, Math.ceil(state.session.modalSecondsLeft)) : 0;
  if (w.players.length > 1 && w.modalOwnerSlot !== local.slot) {
    // Someone else is choosing: never leak their offers into this player's window.
    hud.upgradeChoices = [];
    hud.bossWeaponOffer = null;
    hud.pendingWeaponOffer = null;
  }
  if (w.netRole !== 'solo') {
    hud.netTelemetry = ctrl.net.telemetry.toHudSummary();
    const netState = ctrl.net.getState();
    if (netState.status === 'reconnecting' && netState.roomCode) {
      hud.netReconnect = {
        attempt: netState.reconnectAttempt ?? 1,
        remainingSec: Math.max(0, Math.ceil((netState.reconnectRemainingMs ?? 0) / 1000)),
        roomCode: netState.roomCode,
      };
    }
  }
  hud.contextLost = state.contextLost;
  hud.rendererDiagnostics = getLiveRendererDiagnostics(ctrl, state);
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
  const ctx = getWorldCampaignContext(ctrl.world);
  if (
    seed === undefined && startingRoom === 1 && !startInBonusRoom && forcedNpc === undefined && !startWithTwoWeapons &&
    (ctx.inCampaignExpedition || Boolean(ctrl.world.runtime.stageGraph) || ctrl.world.runtime.worldRegion?.regionId === BASTION_REGION_ID)
  ) {
    launchExpeditionFromHub(ctrl, state, ctx.actId, ctrl.world.runtime.activeIncursionProfile ?? null);
    return;
  }
  if (fromUserGesture) {
    ctrl.audio.unlock();
  }
  ctrl.input.clearAll();
  ctrl.loop.resetAccumulator();
  resetRunSessionDraft(state.session);
  state.pausedFromPhase = 'playing';
  resetRunSessionCounters(state.session);
  clearSoloRunSuspendSave(ctrl, state);
  clearCityHubState(ctrl.world);
  setWorldHubMode(ctrl.world, false);
  ctx.inCampaignExpedition = false;
  ctrl.world.runtime.activeIncursionProfile = null;
  ctrl.world.resetRun(
    seed ?? ctrl.world.seed,
    false,
    startingRoom,
    startInBonusRoom,
    forcedNpc,
    startWithTwoWeapons,
  );
  ctrl.renderer.clearRoomCaches();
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
  radioOnRunStart(ctrl, state);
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
  const phase = ctrl.fsm.phase;
  if (phase === 'playing' || phase === 'upgrade' || phase === 'boss_intro') {
    state.pausedFromPhase = phase;
    ctrl.audio.setMusicState('paused', ctrl.world.room.biomeId, false);
    ctrl.input.clearAll();
    ctrl.fsm.transition('paused');
    emitHudNow(ctrl, state);
  }
}

export function resume(ctrl: GameController, state: ControllerState): void {
  if (ctrl.fsm.is('paused')) {
    const target = state.pausedFromPhase;
    state.pausedFromPhase = 'playing';
    ctrl.audio.unlock();
    ctrl.input.clearAll();
    ctrl.loop.resetAccumulator();
    ctrl.fsm.transition(target);
    syncSoundtrack(ctrl);
    if (target === 'playing') {
      blurActiveElement();
    }
    emitHudNow(ctrl, state);
  }
}

export function returnToTitle(ctrl: GameController, state: ControllerState): void {
  state.pausedFromPhase = 'playing';
  teardownRunRadio(ctrl, state);
  ctrl.input.clearAll();
  ctrl.loop.resetAccumulator();
  clearCityHubState(ctrl.world);
  setWorldHubMode(ctrl.world, false);
  persistRunEquipmentProfile(ctrl.world);
  ctrl.world.resetRun(ctrl.world.seed, true);
  ctrl.renderer.clearRoomCaches();
  ctrl.camera.snapTo(ctrl.world.room.width * 0.5, ctrl.world.room.height * 0.5);
  ctrl.fsm.forceSet('title');
  ctrl.audio.setMusicState('title', ctrl.world.room.biomeId, false);
  emitHudNow(ctrl, state);
}

export {
  cycleWeapon,
  interactWeaponDrop,
  openBonusAltar,
  openNarrativeEvent,
  openRoomNpc,
  spinGashapon,
  startChallengeWaves,
  switchWeapon,
  transmuteCommonRelics,
  triggerAbility,
  triggerClassSkill,
  triggerMelee,
} from './controllerRoomInteractions';

export {
  getDifficultyMode,
  setBloomQuality,
  setDifficultyMode,
  setGraphicsQuality,
  setHitstopScale,
  setLowQualityLighting,
  setMasterVolume,
  setMusicVolume,
  setSfxVolume,
  setShakeScale,
  toggleMusicMute,
  toggleMute,
} from './controllerPreferences';

export {
  allocateRpgAttribute,
  allocateRpgSkillAction,
  dismantleRpgGearAction,
  dismantleRpgGearByRarityAction,
  equipRpgGearAction,
  resetRpgClassSkillsAction,
  selectRpgAbilityMod,
  selectRpgClassAction,
  socketRpgRuneAction,
  toggleRpgGearLockAction,
  unequipRpgGearAction,
  unsocketRpgRuneAction,
  upgradeRpgGearAction,
  voteRouteDoor,
} from './controllerRpgActions';

export function destroy(ctrl: GameController, state: ControllerState): void {
  ctrl.audio.stopRadioAudio?.();
  ctrl.audio.stopAllMusic();
  state.canvas.removeEventListener('pointerdown', state.handleFirstUserGesture);
  ctrl.loop.stop();
  ctrl.input.detach();
  ctrl.renderer.dispose();
  ctrl.bus.clear();
  state.subscribers.clear();
}
