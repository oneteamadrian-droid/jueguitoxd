/**
 * GameController Hub & Multi-Act Campaign Actions:
 * Handles entering/returning to the City-Hub, launching Act expeditions from the Portal,
 * interacting with the physical Hub stations, Training Dummy mode switching,
 * Campaign Act/Route selection, Faction Contracts, Crossroads Decisions, and Endgame Modifiers.
 */
import { getCampaignActById, type CampaignActId, type CampaignRouteStyleId } from '../../data/campaignActs';
import { INCURSION_PROFILE_MAP, type IncursionProfileId } from '../../data/incursionProfiles';
import { persistRunEquipmentProfile } from '../../systems/rpg/equipmentCombatHooks';
import type { GameController } from '../GameController';
import {
  cycleHubDummyMode,
  enterCityHubInWorld,
  launchExpeditionFromCityHub,
  toggleHubPortalReady,
} from '../hub/cityHubSimulation';
import {
  AMARRA_ROUTE_LABELS,
  evaluateAmarraLivingSpots,
  getAmarraLivingHooks,
  resolveAmarraStationInteraction,
  type AmarraLivingStationId,
  type AmarraRouteId,
  type AmarraStationInteractionResult,
} from '../hub/amarraLivingStations';
import { getCityHubState, type HubStationId, type TrainingDummyMode } from '../hub/cityHubState';
import {
  correctReport,
  countLoosePages,
  getOpeningPage,
  noteNotebookOuting,
  readNotebookPage,
} from '../narrative/reyesNotebook';
import { getNarrativeMemory } from '../save/worldSaveStore';
import {
  abandonContract,
  acceptContract,
  claimCompletedContract,
  commitCrossroadsDecision,
  ensureCampaignProfile,
  getWorldCampaignContext,
  recordExpeditionLogEntry,
  rerollContractBoard,
  selectCampaignAct,
  selectCampaignRouteStyle,
  toggleEndgameModifier,
} from '../rpg/campaignAndContracts';
import { BASTION_REGION_ID, setBastionActiveRegionOverride } from '../worldRegion/bastionAct1Loader';
import { ACT2_CRUCIBLE_WORLD_REGION_ID, isAct2CrucibleRegionId } from '../worldRegion/act2CrucibleLoader';
import { ACT3_CITADEL_WORLD_REGION_ID, isAct3CitadelRegionId } from '../worldRegion/act3CitadelLoader';
import { CENIZAS_REGION_ID, isCenizasRegionId } from '../worldRegion/act4CenizasLoader';
import { enterAct2CrucibleCampaignFromHub, enterAct3CitadelCampaignFromHub, enterAct4CenizasCampaignFromHub, enterBastionCampaignFromHub } from './controllerWorldRegion';
import { updateCachedRpgProfile } from '../rpg/rpgPersistence';
import { allocDeterministicLogId, resetRunSessionCounters, resetRunSessionDraft } from '../world/runStateStore';
import { coopAfterRunStart } from './controllerCoopHost';
import { enterBossIntro, syncSoundtrack } from './controllerFeedback';
import { checkpointRoomEntry, clearSoloRunSuspendSave } from './controllerSaveActions';
import { extractIncursionToWorldSave } from '../save/worldSaveStore';
import { recordSquadAllyActCleared } from '../../systems/squadAllySystem';
import { settleSquadAllyBandage } from '../../systems/squadAllyWounds';
import { radioOnActCleared, radioOnHubEntered, radioOnOathTaken, radioOnRunStart, teardownRunRadio } from './controllerRadioComms';
import { ensureAmarraLivingHooksRegistered, launchBed7SceneIfTriggered, onControllerEnterAmarra } from './controllerAmarraBridge';
import { sceneOnExpeditionStart, sceneOnHubEntered } from './controllerScenes';
import {
  blurActiveElement,
  emitHudNow,
  emitNotice,
  notify,
  snapCameraToLocal,
  type ControllerState,
} from './controllerState';

/** Enters the playable 2.5D City-Hub (Solo or Co-op Host). */
export function enterCityHub(
  ctrl: GameController,
  state: ControllerState,
  seed?: string,
  fromUserGesture = true,
): void {
  if (ctrl.world.netRole === 'client') return;
  if (fromUserGesture) ctrl.audio.unlock();
  teardownRunRadio(ctrl, state);
  ctrl.input.clearAll();
  ctrl.loop.resetAccumulator();
  resetRunSessionDraft(state.session);
  state.pausedFromPhase = 'hub';
  setBastionActiveRegionOverride(null);
  ensureAmarraLivingHooksRegistered();

  enterCityHubInWorld(ctrl.world, seed);
  ctrl.world.modalOwnerSlot = ctrl.world.localSlot;
  snapCameraToLocal(ctrl);
  ctrl.fsm.forceSet('hub');
  ctrl.audio.setMusicState('explore', ctrl.world.room.biomeId, false);
  onControllerEnterAmarra(ctrl);

  if (ctrl.world.netRole === 'host' && !state.suppressAnnounce) {
    state.netRoomRef = null;
    state.lastSentPhase = '';
    state.lastPrivateSent.clear();
    ctrl.net.sendRoomEvent({ kind: 'hub_enter', seed: ctrl.world.seed });
  }
  blurActiveElement();
  emitHudNow(ctrl, state);
  sceneOnHubEntered(ctrl, state);
  radioOnHubEntered(ctrl, state);
}

/** Returns cleanly to the City-Hub after death, victory, or tactical retreat while persisting all RPG progress. */
export function returnToCityHub(ctrl: GameController, state: ControllerState): void {
  if (ctrl.world.netRole === 'client') return;
  const ctx = getWorldCampaignContext(ctrl.world);
  if (ctx.inCampaignExpedition && ctrl.fsm.phase !== 'hub') {
    const act = getCampaignActById(ctx.actId);
    const updated = recordExpeditionLogEntry(ctrl.world.rpgProfile, {
      id: allocDeterministicLogId(ctrl.world.runtime, 'exp', ctrl.world.seed),
      actId: act.id,
      actName: act.name,
      seed: ctrl.world.seed,
      outcome: ctx.actClearedBannerSent ? 'victory' : 'defeat',
      roomsCleared: Math.max(ctx.roomsClearedInRun, ctrl.world.room.roomNumber),
      kills: state.session.runKills,
      score: Math.round(ctrl.world.score),
      ...(ctx.bossDefeatedInRun ? { bossDefeated: ctx.bossDefeatedInRun } : {}),
      routeStyle: ctx.routeStyle,
    });
    ctrl.world.rpgProfile = updateCachedRpgProfile(updated);
    if (ctx.actClearedBannerSent) {
      extractIncursionToWorldSave(ctrl.world);
      recordSquadAllyActCleared(ctrl.world, act.order);
      settleSquadAllyBandage(ctrl.world);
      radioOnActCleared(ctrl, state);
    }
  }
  persistRunEquipmentProfile(ctrl.world);
  clearSoloRunSuspendSave(ctrl, state);
  enterCityHub(ctrl, state, ctrl.world.seed, true);
}

/** Launches a Campaign Expedition directly from the City-Hub Expedition Portal. */
export function launchExpeditionFromHub(
  ctrl: GameController,
  state: ControllerState,
  actIdOverride?: CampaignActId,
  incursionProfile?: IncursionProfileId | null,
): void {
  if (ctrl.world.netRole === 'client') return;
  noteNotebookOuting(ctrl.world);
  const hub = getCityHubState(ctrl.world);
  const profile = ensureCampaignProfile(ctrl.world.rpgProfile);
  const prevCtx = getWorldCampaignContext(ctrl.world);
  const resolvedActId =
    actIdOverride ??
    hub?.selectedActId ??
    (prevCtx.inCampaignExpedition ? prevCtx.actId : profile.campaignState!.selectedActId);
  const resolvedRouteStyle =
    hub?.selectedRouteStyle ??
    (prevCtx.inCampaignExpedition
      ? prevCtx.routeStyle
      : (profile.campaignState!.selectedRouteStyle as CampaignRouteStyleId));
  const resolvedAct = getCampaignActById(resolvedActId);

  if (!incursionProfile) {
    if (resolvedAct.worldRegionId === BASTION_REGION_ID) { enterBastionCampaignFromHub(ctrl, state, resolvedAct.id, resolvedRouteStyle); return; }
    if (resolvedAct.worldRegionId === ACT2_CRUCIBLE_WORLD_REGION_ID) { enterAct2CrucibleCampaignFromHub(ctrl, state, resolvedAct.id, resolvedRouteStyle); return; }
    if (resolvedAct.worldRegionId === ACT3_CITADEL_WORLD_REGION_ID) { enterAct3CitadelCampaignFromHub(ctrl, state, resolvedAct.id, resolvedRouteStyle); return; }
    if (resolvedAct.worldRegionId === CENIZAS_REGION_ID) { enterAct4CenizasCampaignFromHub(ctrl, state, resolvedAct.id, resolvedRouteStyle); return; }
  }

  setBastionActiveRegionOverride(null);
  ctrl.audio.unlock();
  ctrl.input.clearAll();
  ctrl.loop.resetAccumulator();
  resetRunSessionDraft(state.session);
  state.pausedFromPhase = 'playing';
  resetRunSessionCounters(state.session);
  clearSoloRunSuspendSave(ctrl, state);

  const launched = launchExpeditionFromCityHub(ctrl.world, actIdOverride, undefined, incursionProfile);
  ctrl.renderer.clearRoomCaches();
  checkpointRoomEntry(ctrl, state);
  ctrl.world.modalOwnerSlot = ctrl.world.localSlot;
  snapCameraToLocal(ctrl);
  if (ctrl.world.netRole === 'host') coopAfterRunStart(ctrl, state);

  if (ctrl.world.room.isBossRoom && ctrl.world.getLivingBoss()) {
    enterBossIntro(ctrl, state);
  } else {
    ctrl.fsm.forceSet('playing');
    syncSoundtrack(ctrl);
  }
  const act = getCampaignActById(launched.actId);
  const incDef = launched.incursionProfile ? INCURSION_PROFILE_MAP[launched.incursionProfile] : null;
  notify(state, incDef ? `❖ INCURSIÓN: ${incDef.name.toUpperCase()}` : `❖ ACTO ${act.roman}: ${act.name.toUpperCase()}`);
  blurActiveElement();
  emitHudNow(ctrl, state);
  sceneOnExpeditionStart(ctrl, state);
  radioOnRunStart(ctrl, state);
}

/**
 * Relaunches the active Campaign / Incursion expedition cleanly through the expedition launcher,
 * preserving act, route style, and incursion profile. Falls back to `startNewRun` only for
 * standalone non-expedition runs (e.g. Daily Challenge).
 */
export function retryExpedition(ctrl: GameController, state: ControllerState): void {
  if (ctrl.world.netRole === 'client') return;
  const ctx = getWorldCampaignContext(ctrl.world);
  const wrId = ctrl.world.runtime.worldRegion?.regionId;
  if (ctx.inCampaignExpedition || Boolean(ctrl.world.runtime.stageGraph) || wrId === BASTION_REGION_ID || isAct2CrucibleRegionId(wrId) || isAct3CitadelRegionId(wrId) || isCenizasRegionId(wrId)) {
    const incursionProfile = ctrl.world.runtime.activeIncursionProfile ?? null;
    launchExpeditionFromHub(ctrl, state, ctx.actId, incursionProfile);
    return;
  }
  ctrl.startNewRun(undefined, true);
}

/** Interacts with the nearest physical City-Hub station (or explicit station ID). */
export function interactHubStation(
  ctrl: GameController,
  state: ControllerState,
  explicitStation?: HubStationId,
): HubStationId | null {
  if (!ctrl.fsm.is('hub')) return null;
  const hub = getCityHubState(ctrl.world);
  const station = explicitStation ?? hub?.nearStationBySlot[ctrl.world.localSlot] ?? null;
  if (!station || (station === 'reyes_notebook' && !hub?.notebook)) return null;

  ctrl.audio.unlock();
  if (
    station === 'blacksmith_forge' ||
    station === 'contract_board' ||
    station === 'cartographer_table' ||
    station === 'name_wall' ||
    station === 'locker' ||
    station === 'reyes_notebook'
  ) {
    if (station === 'name_wall') ctrl.audio.playEchoPlatePickup();
    else if (station === 'reyes_notebook') ctrl.audio.playPageTurn();
    else ctrl.audio.playPickup();
    ctrl.input.clearAll();
    emitNotice(state, { kind: 'hub_station', station });
    return station;
  }
  if (station === 'infirmary' || station === 'brun_desk' || station === 'square_kids') {
    const res = interactAmarraLivingStationAction(ctrl, state, station);
    return res ? station : null;
  }
  if (station === 'training_dummy') {
    if (ctrl.world.netRole === 'client') {
      ctrl.net.sendAction({ type: 'hub_interact' });
      return station;
    }
    cycleHubDummyMode(ctrl.world);
    ctrl.audio.playWeaponSwitch();
    emitHudNow(ctrl, state);
    return station;
  }
  if (station === 'expedition_portal') {
    if (ctrl.world.netRole === 'client') {
      ctrl.net.sendAction({ type: 'hub_portal_ready' });
      return station;
    }
    const res = toggleHubPortalReady(ctrl.world, ctrl.world.localSlot);
    ctrl.audio.playPickup();
    if (res.launched) {
      launchExpeditionFromHub(ctrl, state);
    } else {
      emitHudNow(ctrl, state);
    }
    return station;
  }
  return null;
}

export function readReyesNotebookPageAction(ctrl: GameController, index: number): void {
  readNotebookPage(ctrl.world, index);
}

/** The player corrects the report Kael wrote about Reyes. True only the time it happens. */
export function correctReyesReportAction(ctrl: GameController): boolean {
  return correctReport(ctrl.world);
}

export function getReyesNotebookOpeningPageAction(): number {
  return getOpeningPage(getNarrativeMemory());
}

export function getReyesNotebookPageCountAction(): number {
  return countLoosePages(getNarrativeMemory());
}

/** Interacts with a grounded living Amarra station (`infirmary`, `brun_desk`, `square_kids`). */
export function interactAmarraLivingStationAction(
  ctrl: GameController,
  state: ControllerState,
  stationId: AmarraLivingStationId,
): AmarraStationInteractionResult | null {
  if (!ctrl.fsm.is('hub')) return null;
  const hub = getCityHubState(ctrl.world);
  if (!hub || !hub.livingStations.some((s) => s.id === stationId)) return null;

  ctrl.audio.unlock();
  ensureAmarraLivingHooksRegistered();
  const memory = getNarrativeMemory();
  const result = resolveAmarraStationInteraction(stationId, ctrl.world, memory, hub.bed7Active, hub.brunState);
  if (!result) return null;

  const refreshed = evaluateAmarraLivingSpots(getNarrativeMemory(), ctrl.world.netRole !== 'client');
  hub.livingStations = refreshed.livingStations;
  hub.bed7Active = refreshed.bed7Active;
  hub.brunState = refreshed.brunState;
  hub.activeRouteId = refreshed.activeRouteId;

  if (stationId === 'brun_desk') ctrl.audio.playPageTurn();
  else if (stationId === 'square_kids') ctrl.audio.playPickup();
  else if (result.bed7Triggered) {
    ctrl.audio.playEchoPlatePickup();
    launchBed7SceneIfTriggered(ctrl, state, result);
  } else ctrl.audio.playPickup();

  ctrl.input.clearAll();
  emitNotice(state, { kind: 'hub_station', station: stationId });
  emitNotice(state, { kind: 'amarra_beat', beat: result });
  if (result.toast) notify(state, result.toast);
  emitHudNow(ctrl, state);
  return result;
}

/** Selects one of the three campaign routes (`la_linea`, `la_orilla`, `el_umbral`) via the Amarra route hook. */
export function selectAmarraCampaignRouteAction(
  ctrl: GameController,
  state: ControllerState,
  routeId: AmarraRouteId,
): { ok: boolean; label?: string; reason?: string } {
  ensureAmarraLivingHooksRegistered();
  const hook = getAmarraLivingHooks().selectCampaignRoute;
  const hookRes = hook ? hook(routeId) : { ok: true };
  if (!hookRes.ok) return hookRes;

  const hub = getCityHubState(ctrl.world);
  if (hub) hub.activeRouteId = routeId;
  ctrl.audio.playWeaponSwitch();
  emitHudNow(ctrl, state);
  return { ok: true, label: AMARRA_ROUTE_LABELS[routeId] };
}

export function cycleTrainingDummyModeAction(
  ctrl: GameController,
  state: ControllerState,
  mode?: TrainingDummyMode,
): TrainingDummyMode {
  const next = cycleHubDummyMode(ctrl.world, mode);
  ctrl.audio.playWeaponSwitch();
  emitHudNow(ctrl, state);
  return next;
}

export function selectCampaignActAction(
  ctrl: GameController,
  state: ControllerState,
  actId: CampaignActId,
): { ok: boolean; reason?: string } {
  const res = selectCampaignAct(ctrl.world.rpgProfile, actId);
  if (!res.ok) return { ok: false, reason: res.reason };
  ctrl.world.rpgProfile = updateCachedRpgProfile(res.profile);
  const hub = getCityHubState(ctrl.world);
  if (hub) hub.selectedActId = actId;
  ctrl.audio.playWeaponSwitch();
  emitHudNow(ctrl, state);
  return { ok: true };
}

export function selectCampaignRouteStyleAction(
  ctrl: GameController,
  state: ControllerState,
  routeStyle: CampaignRouteStyleId,
): { ok: boolean; reason?: string } {
  const res = selectCampaignRouteStyle(ctrl.world.rpgProfile, routeStyle);
  if (!res.ok) return { ok: false, reason: res.reason };
  ctrl.world.rpgProfile = updateCachedRpgProfile(res.profile);
  const hub = getCityHubState(ctrl.world);
  if (hub) hub.selectedRouteStyle = routeStyle;
  ctrl.audio.playWeaponSwitch();
  emitHudNow(ctrl, state);
  return { ok: true };
}

export function acceptHubContractAction(
  ctrl: GameController,
  state: ControllerState,
  contractId: string,
): { ok: boolean; reason?: string } {
  const res = acceptContract(ctrl.world.rpgProfile, contractId);
  if (!res.ok) return { ok: false, reason: res.reason };
  ctrl.world.rpgProfile = updateCachedRpgProfile(res.profile);
  ctrl.audio.playPickup();
  emitHudNow(ctrl, state);
  return { ok: true };
}

export function abandonHubContractAction(
  ctrl: GameController,
  state: ControllerState,
  contractId: string,
): boolean {
  const res = abandonContract(ctrl.world.rpgProfile, contractId);
  if (!res.ok) return false;
  ctrl.world.rpgProfile = updateCachedRpgProfile(res.profile);
  ctrl.audio.playWeaponSwitch();
  emitHudNow(ctrl, state);
  return true;
}

export function claimHubContractAction(
  ctrl: GameController,
  state: ControllerState,
  contractId: string,
): { ok: boolean; reason?: string } {
  const res = claimCompletedContract(ctrl.world.rpgProfile, contractId);
  if (!res.ok) return { ok: false, reason: res.reason };
  ctrl.world.rpgProfile = updateCachedRpgProfile(res.profile);
  ctrl.audio.playRelicPickup(true);
  notify(state, '✓ Contrato cobrado · Reputación y materiales añadidos.');
  emitHudNow(ctrl, state);
  return { ok: true };
}

export function rerollHubContractsAction(
  ctrl: GameController,
  state: ControllerState,
): { ok: boolean; reason?: string } {
  const res = rerollContractBoard(ctrl.world.rpgProfile);
  if (!res.ok) return { ok: false, reason: res.reason };
  ctrl.world.rpgProfile = updateCachedRpgProfile(res.profile);
  ctrl.audio.playReroll();
  emitHudNow(ctrl, state);
  return { ok: true };
}

export function commitCrossroadsDecisionAction(
  ctrl: GameController,
  state: ControllerState,
  crossroadsId: string,
  optionId: string,
): { ok: boolean; reason?: string } {
  const res = commitCrossroadsDecision(ctrl.world.rpgProfile, crossroadsId, optionId);
  if (!res.ok) return { ok: false, reason: res.reason };
  ctrl.world.rpgProfile = updateCachedRpgProfile(res.profile);
  ctrl.audio.playSynergyActivated();
  notify(state, '✦ Juramento sellado · El mundo y el mapa han cambiado.');
  emitHudNow(ctrl, state);
  radioOnOathTaken(ctrl, state);
  return { ok: true };
}

export function toggleEndgameModifierAction(
  ctrl: GameController,
  state: ControllerState,
  modifierId: string,
): { ok: boolean; reason?: string } {
  const res = toggleEndgameModifier(ctrl.world.rpgProfile, modifierId);
  if (!res.ok) return { ok: false, reason: res.reason };
  ctrl.world.rpgProfile = updateCachedRpgProfile(res.profile);
  ctrl.audio.playWeaponSwitch();
  emitHudNow(ctrl, state);
  return { ok: true };
}
