import type { GameController, HudSubscriber } from '../GameController';
import { dailySeed, type Profile } from '../profile';
import type { CharacterAppearance, HudSnapshot, RoomNpcKind, WeaponId } from '../types';
import { generateSeedCode } from '../../engine/SeededRng';
import { persistRunEquipmentProfile } from '../../systems/rpg/equipmentCombatHooks';
import { clearCityHubState } from '../hub/cityHubState';
import { resetRunSessionCounters, resetRunSessionDraft } from '../world/runStateStore';
import { getWorldCampaignContext, setWorldHubMode } from '../rpg/campaignAndContracts';
import { BASTION_REGION_ID } from '../worldRegion/bastionAct1Loader';
import {
  isNearNarrativeLandmark,
  openNarrativeLandmarkModal,
  transmuteCommonRelicsInSanctuary,
} from '../world/worldEvents';
import { interactWithStoryRoom } from '../../systems/storyRoomSystem';
import { forSquad, releaseHands } from './actorFeedback';
import type { DifficultyModeId } from '../../data/difficultyModes';
import { FEEL, type HitstopScale, type ShakeScale } from '../../data/feel';
import type { BloomQuality, GraphicsQualitySetting } from '../../data/visualPalette';
import { isLocalCoop, isOnlineCoop, isOnlineSquad } from '../../systems/localCoop';
import { launchExpeditionFromHub } from './controllerHubActions';
import { keepPartnerDistinct, letGo, mayResumeWithPads, releaseLocalPads, removeLocalCoopPartner } from './localCoop';
import { coopAfterRunStart } from './controllerCoopHost';
import { enterBossIntro, syncSoundtrack } from './controllerFeedback';
import { enterUpgradePhase } from './controllerModals';
import { radioOnRunStart, teardownRunRadio } from './controllerRadioComms';
import { getLiveRendererDiagnostics } from './controllerRenderer';
import { checkpointCalmRoom, clearSoloRunSuspendSave } from './controllerSaveActions';
import {
  blurActiveElement,
  emitHudNow,
  emitNotice,
  snapCameraToLocal,
  type ControllerState,
} from './controllerState';

// ===============================================================================================
// Run lifecycle, HUD subscriptions & session control
// ===============================================================================================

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
  hud.padLost = state.padLost;
  hud.modalSecondsLeft = isOnlineSquad(w) ? Math.max(0, Math.ceil(state.session.modalSecondsLeft)) : 0;
  if (isOnlineSquad(w) && w.modalOwnerSlot !== local.slot) {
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
  keepPartnerDistinct(ctrl.world);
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
  // Online nothing freezes for everybody: pause just opens the personal menu (leave / resume).
  if (isOnlineCoop(ctrl.world)) {
    emitNotice(state, { kind: 'menu' });
    return;
  }
  const phase = ctrl.fsm.phase;
  // Alone there is nothing to stop in Amarra. With two, either of them may need the other to stand still.
  if (phase === 'playing' || phase === 'upgrade' || phase === 'boss_intro' || (phase === 'hub' && isLocalCoop(ctrl.world))) {
    state.pausedFromPhase = phase;
    ctrl.audio.setMusicState('paused', ctrl.world.room.biomeId, false);
    ctrl.input.clearAll();
    ctrl.fsm.transition('paused');
    emitHudNow(ctrl, state);
  }
}

export function resume(ctrl: GameController, state: ControllerState): void {
  if (ctrl.fsm.is('paused') && mayResumeWithPads(ctrl, state)) {
    const target = state.pausedFromPhase;
    state.pausedFromPhase = 'playing';
    ctrl.audio.unlock();
    ctrl.input.clearAll();
    letGo(ctrl, state);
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
  removeLocalCoopPartner(ctrl, state);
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

export function destroy(ctrl: GameController, state: ControllerState): void {
  releaseLocalPads(ctrl, state);
  ctrl.audio.stopRadioAudio?.();
  ctrl.audio.stopAllMusic();
  state.canvas.removeEventListener('pointerdown', state.handleFirstUserGesture);
  ctrl.loop.stop();
  ctrl.input.detach();
  ctrl.renderer.dispose();
  ctrl.bus.clear();
  state.subscribers.clear();
}

// ===============================================================================================
// Combat triggers & room interactions
// ===============================================================================================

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
    releaseHands(ctrl, state);
    enterUpgradePhase(ctrl, state);
  } else if (res.needsWeaponSwap) {
    releaseHands(ctrl, state);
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
    forSquad(ctrl, state, () => ctrl.audio.playBossIntroStinger());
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
  releaseHands(ctrl, state);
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
    releaseHands(ctrl, state);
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
    releaseHands(ctrl, state);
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
    releaseHands(ctrl, state);
    enterUpgradePhase(ctrl, state);
    blurActiveElement();
    emitHudNow(ctrl, state);
  }
}

/** The finger on the screen: the same as [E], for whatever a room of the story keeps. */
export function interactStoryRoom(ctrl: GameController, state: ControllerState): void {
  if (!ctrl.fsm.is('playing') || forwardInteractIfClient(ctrl)) return;
  if (interactWithStoryRoom(ctrl.world)) emitHudNow(ctrl, state);
}

export function transmuteCommonRelics(ctrl: GameController, state: ControllerState): void {
  if (!ctrl.fsm.is('playing')) return;
  if (ctrl.world.netRole === 'client') {
    ctrl.net.sendAction({ type: 'transmute' });
    return;
  }
  ctrl.audio.unlock();
  if (transmuteCommonRelicsInSanctuary(ctrl.world)) {
    ctrl.audio.playRelicPickup(true);
    checkpointCalmRoom(ctrl, state);
    blurActiveElement();
    emitHudNow(ctrl, state);
  }
}

// ===============================================================================================
// Audio, feel, graphics & difficulty preferences
// ===============================================================================================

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

export function setShakeScale(ctrl: GameController, state: ControllerState, scale: ShakeScale): void {
  ctrl.world.setShakeScale(scale);
  ctrl.camera.setShakeScale(ctrl.world.shakeScale);
  emitHudNow(ctrl, state);
}

export function setHitstopScale(ctrl: GameController, state: ControllerState, scale: HitstopScale): void {
  ctrl.world.setHitstopScale(scale);
  ctrl.loop.setHitstopScale(ctrl.world.hitstopScale);
  emitHudNow(ctrl, state);
}

export function setLowQualityLighting(ctrl: GameController, state: ControllerState, enabled: boolean): void {
  ctrl.world.setLowQualityLighting(enabled);
  ctrl.renderer.setLowQualityLighting?.(ctrl.world.lowQualityLighting);
  emitHudNow(ctrl, state);
}

export function setBloomQuality(ctrl: GameController, state: ControllerState, quality: BloomQuality): void {
  ctrl.world.setBloomQuality(quality);
  ctrl.renderer.setBloomQuality?.(ctrl.world.bloomQuality);
  emitHudNow(ctrl, state);
}

export function setGraphicsQuality(ctrl: GameController, state: ControllerState, quality: GraphicsQualitySetting): void {
  ctrl.world.setGraphicsQuality(quality);
  ctrl.world.setLowQualityLighting(quality === 'off');
  if (ctrl.renderer.setGraphicsQuality) {
    ctrl.renderer.setGraphicsQuality(ctrl.world.graphicsQuality);
  } else {
    ctrl.renderer.setBloomQuality?.(ctrl.world.bloomQuality);
    ctrl.renderer.setLowQualityLighting?.(ctrl.world.lowQualityLighting);
  }
  emitHudNow(ctrl, state);
}

export function setMasterVolume(ctrl: GameController, state: ControllerState, volume: number): void {
  ctrl.world.setMasterVolume(volume);
  ctrl.audio.setMasterVolume(ctrl.world.masterVolume);
  emitHudNow(ctrl, state);
}

export function setMusicVolume(ctrl: GameController, state: ControllerState, volume: number): void {
  ctrl.world.setMusicVolume(volume);
  ctrl.audio.setMusicVolume(ctrl.world.musicVolume);
  emitHudNow(ctrl, state);
}

export function setSfxVolume(ctrl: GameController, state: ControllerState, volume: number): void {
  ctrl.world.setSfxVolume(volume);
  ctrl.audio.setSfxVolume(ctrl.world.sfxVolume);
  emitHudNow(ctrl, state);
}

export function getDifficultyMode(ctrl: GameController): DifficultyModeId {
  return ctrl.world.getDifficultyMode();
}

export function setDifficultyMode(ctrl: GameController, state: ControllerState, mode: DifficultyModeId): void {
  ctrl.world.setDifficultyMode(mode);
  emitHudNow(ctrl, state);
}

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
