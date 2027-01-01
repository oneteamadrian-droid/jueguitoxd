/**
 * GameController Hub, Amarra Living Stations & Multi-Act Campaign Actions:
 * Handles entering/returning to the City-Hub, grounded Amarra resident hooks & visitor/Bed 7 scenes,
 * physical Hub station interactions, Training Dummy mode switching, Campaign Act/Route selection,
 * Faction Contracts, Crossroads Decisions, and Endgame Modifiers.
 */
import { AMARRA_POST_CENTINELA_VIGNETTES, BED7_CANON_LINES } from '../../data/amarraScenes';
import { DEFAULT_CAMPAIGN_ACT_ID, getCampaignActById, type CampaignActId, type CampaignRouteStyleId } from '../../data/campaignActs';
import type { SceneDef, SceneStep } from '../../data/scenes';
import {
  evaluateAmarraLivingState,
  interactWithAmarraBed7,
  onEnterAmarraAfterExpedition,
  resolveAmarraResidentLine,
} from '../../systems/amarraLivingHub';
import { visitListeningTable } from '../../systems/listeningTable';
import { rollOutingSeed } from '../../systems/regionVariation';
import { persistRunEquipmentProfile } from '../../systems/rpg/equipmentCombatHooks';
import { recordSquadAllyActCleared } from '../../systems/squadAllySystem';
import { settleSquadAllyBandage } from '../../systems/squadAllyWounds';
import type { GameController } from '../GameController';
import {
  AMARRA_ROUTE_LABELS,
  evaluateAmarraLivingSpots,
  getAmarraLivingHooks,
  registerAmarraLivingHooks,
  resolveAmarraStationInteraction,
  type AmarraLivingStationId,
  type AmarraRouteId,
  type AmarraStationInteractionResult,
} from '../hub/amarraLivingStations';
import {
  cycleHubDummyMode,
  enterCityHubInWorld,
  toggleHubPortalReady,
} from '../hub/cityHubSimulation';
import { getCityHubState, type HubStationId, type TrainingDummyMode } from '../hub/cityHubState';
import { isVisitorAbroad, type HubVisitorPhase } from '../hub/hubVisitor';
import { getActiveCampaignRoute, selectCampaignRoute } from '../narrative/campaignRoutes';
import {
  correctReport,
  countLoosePages,
  getOpeningPage,
  readNotebookPage,
} from '../narrative/reyesNotebook';
import {
  abandonContract,
  acceptContract,
  claimCompletedContract,
  commitCrossroadsDecision,
  getWorldCampaignContext,
  recordExpeditionLogEntry,
  rerollContractBoard,
  selectCampaignAct,
  selectCampaignRouteStyle,
  toggleEndgameModifier,
} from '../rpg/campaignAndContracts';
import { updateCachedRpgProfile } from '../rpg/rpgPersistence';
import { refuseGuest } from './guestActions';
import { extractIncursionToWorldSave, getNarrativeMemory } from '../save/worldSaveStore';
import { allocDeterministicLogId, resetRunSessionDraft } from '../world/runStateStore';
import { radioOnActCleared, radioOnHubEntered, radioOnOathTaken, teardownRunRadio } from './controllerRadioComms';
import { clearSoloRunSuspendSave } from './controllerSaveActions';
import { sceneOnHubEntered, startControllerScene } from './controllerScenes';
import {
  blurActiveElement,
  emitHudNow,
  emitNotice,
  notify,
  snapCameraToLocal,
  type ControllerState,
} from './controllerState';
import { launchExpeditionFromHub, retryExpedition } from './controllerWorldRegion';

export { launchExpeditionFromHub, retryExpedition };

// ===============================================================================================
// Amarra living hub hooks, visitor audio/notices & Bed 7 scene
// ===============================================================================================

let amarraHooksRegistered = false;

/** Idempotently binds `amarraLivingHub` and `campaignRoutes` to `amarraLivingStations`. */
export function ensureAmarraLivingHooksRegistered(): void {
  if (amarraHooksRegistered) return;
  amarraHooksRegistered = true;
  registerAmarraLivingHooks({
    evaluateLivingState: (memory) => evaluateAmarraLivingState(memory),
    onEnterAmarra: () => onEnterAmarraAfterExpedition(),
    interactBed7: (world) => {
      const res = interactWithAmarraBed7(undefined, world);
      if (!res.triggered || !res.scene) return null;
      return {
        stationId: 'infirmary',
        title: res.scene.title,
        lines: res.scene.steps.map((s) => (s.speaker === 'mara' ? `Mara: «${s.text}»` : s.text)),
        bed7Triggered: true,
        musicFade: res.musicFadeToSilence,
      };
    },
    interactBrunDesk: () => {
      const line = resolveAmarraResidentLine('brun', getNarrativeMemory());
      return {
        stationId: 'brun_desk',
        title: 'Mesa de Brun',
        lines: [line ?? 'Brun empuja la hoja de suministros sobre la madera.'],
      };
    },
    interactSquareKids: () => {
      const st = evaluateAmarraLivingState(getNarrativeMemory());
      const v = st.ilsaCheats
        ? AMARRA_POST_CENTINELA_VIGNETTES.kids_helmet_ilsa_cheats
        : AMARRA_POST_CENTINELA_VIGNETTES.kids_helmet_ball;
      return {
        stationId: 'square_kids',
        title: v.speaker,
        lines: [v.spokenLine ? `${v.sceneNote} ${v.spokenLine}` : v.sceneNote],
      };
    },
    interactListeningTable: (world) => {
      const act = getCampaignActById(getCityHubState(world)?.selectedActId ?? DEFAULT_CAMPAIGN_ACT_ID).order;
      return { stationId: 'listening_table', ...visitListeningTable(Math.max(1, Math.min(5, act)) as 1 | 2 | 3 | 4 | 5) };
    },
    selectCampaignRoute: (routeId) => {
      const res = selectCampaignRoute(routeId);
      return { ok: res.ok };
    },
    getActiveCampaignRoute: (memory) => getActiveCampaignRoute(memory),
  });
}

/** Called upon entering Amarra: rings the 7-year iron bell strictly once post-Centinela. */
export function onControllerEnterAmarra(ctrl: GameController): boolean {
  ensureAmarraLivingHooksRegistered();
  const entry = onEnterAmarraAfterExpedition();
  if (entry.ringBellNow) {
    ctrl.audio.playAmarraBell?.();
    return true;
  }
  return false;
}

const VISITOR_LINES: Partial<Record<HubVisitorPhase, string>> = {
  pounding: 'Mara: «Todos dentro. Apaguen las luces.»',
  walking: 'Mara: «Es el de la cama seis. Mire por dónde va.»',
  still: 'Mara: «Ya está. No late.»',
  down: 'Mara: «Iba a su cama.»',
};
let heardVisitorPhase: HubVisitorPhase | null = null;

/** Music and words of who comes back to the sixth bed (`hubVisitor.ts`). Called on every step in Amarra. */
export function followAmarraVisitor(ctrl: GameController, state: ControllerState): void {
  const visitor = getCityHubState(ctrl.world)?.visitor ?? null;
  const phase = visitor?.phase ?? null;
  if (phase === heardVisitorPhase) return;
  const wasAbroad = heardVisitorPhase === 'pounding' || heardVisitorPhase === 'walking' || heardVisitorPhase === 'lying';
  heardVisitorPhase = phase;
  const isAbroad = isVisitorAbroad(visitor);
  if (isAbroad && !wasAbroad) {
    ctrl.audio.setMusicState('paused', ctrl.world.room.biomeId, false);
    ctrl.audio.playLampsDie();
  } else if (wasAbroad && phase === 'still') {
    ctrl.audio.setMusicState('explore', ctrl.world.room.biomeId, false);
  }
  const line = phase ? VISITOR_LINES[phase] : undefined;
  if (line) notify(state, line);
}

/** Launches the Bed 7 framing scene (with audio fade and 0 story facts written) when triggered. */
export function launchBed7SceneIfTriggered(
  ctrl: GameController,
  state: ControllerState,
  result: AmarraStationInteractionResult,
): boolean {
  if (!result.bed7Triggered) return false;
  if (result.musicFade) {
    ctrl.audio.setMusicState?.('terror', 'act_1_bastion');
  }
  const maraRaw = result.lines.find((l) => l.startsWith('Mara:')) ?? BED7_CANON_LINES.maraDefaultLine;
  const maraText = maraRaw.replace(/^Mara:\s*«?/, '').replace(/»$/, '');
  const steps: SceneStep[] = [
    {
      kind: 'line',
      id: 'amarra_bed7_examine',
      speaker: 'mara',
      text: BED7_CANON_LINES.examineLine,
      durationMs: 2200,
      lightTarget: 0.45,
      lamps: 'dim',
    },
    {
      kind: 'silence',
      durationMs: 1200,
      lightTarget: 0.25,
      audioState: 'terror',
    },
    {
      kind: 'line',
      id: 'amarra_bed7_echo',
      speaker: 'echo',
      text: BED7_CANON_LINES.radioEchoLine,
      durationMs: 2400,
      stealthEcho: true,
      lightTarget: 0.35,
    },
    {
      kind: 'line',
      id: 'amarra_bed7_mara',
      speaker: 'mara',
      text: maraText,
      durationMs: 3200,
      lightTarget: 0.85,
    },
  ];
  const sceneDef: SceneDef = {
    id: 'amarra_bed7',
    mode: 'fullscreen',
    stageMode: 'framing',
    soloOnly: true,
    blocksGameplay: true,
    holdsRadio: true,
    lamps: 'dim',
    audioState: 'terror',
    // Strictly zero story facts written by Bed 7!
    steps,
  };
  return startControllerScene(ctrl, state, sceneDef);
}

// ===============================================================================================
// City-Hub entry, return & station actions
// ===============================================================================================

/** What the map table of Amarra shows: the next outing, never the one just played. */
export const rollNextOutingSeed = (world: GameController['world']): string =>
  rollOutingSeed(world, (actId) => getCampaignActById(actId as CampaignActId).worldRegionId);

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
  ensureAmarraLivingHooksRegistered();

  enterCityHubInWorld(ctrl.world, seed ?? rollNextOutingSeed(ctrl.world));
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
  enterCityHub(ctrl, state, undefined, true);
}

/**
 * What each place of Amarra does, for the one in front of it. A guest opens all of them on their own screen: their
 * forge and their locker are their own; the map, the board, the wall, the notebook and the people are those of the
 * campaign that is being played (`core/net/hostCampaign.ts`), to look at and not to sign.
 */
const STATION_USE: Readonly<Record<HubStationId, 'panel' | 'visit' | 'dummy' | 'portal'>> = {
  blacksmith_forge: 'panel',
  contract_board: 'panel',
  cartographer_table: 'panel',
  name_wall: 'panel',
  locker: 'panel',
  reyes_notebook: 'panel',
  infirmary: 'visit',
  brun_desk: 'visit',
  square_kids: 'visit',
  listening_table: 'visit',
  training_dummy: 'dummy',
  expedition_portal: 'portal',
};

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

  const isGuest = ctrl.world.netRole === 'client';
  ctrl.audio.unlock();
  switch (STATION_USE[station]) {
    case 'panel':
      if (station === 'name_wall') ctrl.audio.playEchoPlatePickup();
      else if (station === 'reyes_notebook') ctrl.audio.playPageTurn();
      else ctrl.audio.playPickup();
      ctrl.input.clearAll();
      emitNotice(state, { kind: 'hub_station', station });
      return station;
    case 'visit':
      return interactAmarraLivingStationAction(ctrl, state, station as AmarraLivingStationId) ? station : null;
    case 'dummy':
      cycleTrainingDummyModeAction(ctrl, state);
      return station;
    case 'portal': {
      ctrl.audio.playPickup();
      if (isGuest) {
        ctrl.net.sendAction({ type: 'hub_portal_ready' });
        return station;
      }
      if (toggleHubPortalReady(ctrl.world, ctrl.world.localSlot).launched) launchExpeditionFromHub(ctrl, state);
      else emitHudNow(ctrl, state);
      return station;
    }
  }
}

export function readReyesNotebookPageAction(ctrl: GameController, index: number): void {
  readNotebookPage(ctrl.world, index);
}

/** The player corrects the report Kael wrote about Reyes. True only the time it happens. */
export function correctReyesReportAction(ctrl: GameController, state: ControllerState): boolean {
  if (refuseGuest(ctrl, state, 'report')) return false;
  return correctReport(ctrl.world);
}

export function getReyesNotebookOpeningPageAction(): number {
  return getOpeningPage(getNarrativeMemory());
}

export function getReyesNotebookPageCountAction(): number {
  return countLoosePages(getNarrativeMemory());
}

/** Interacts with a grounded living Amarra station (`infirmary`, `brun_desk`, `square_kids`, `listening_table`). */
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
  if (stationId === 'infirmary' && hub.bed7Active && refuseGuest(ctrl, state, 'bed7')) return null;
  const memory = getNarrativeMemory();
  const result = resolveAmarraStationInteraction(stationId, ctrl.world, memory, hub.bed7Active, hub.brunState);
  if (!result) return null;

  const refreshed = evaluateAmarraLivingSpots(getNarrativeMemory());
  hub.livingStations = refreshed.livingStations;
  hub.bed7Active = refreshed.bed7Active;
  hub.brunState = refreshed.brunState;
  hub.activeRouteId = refreshed.activeRouteId;

  if (stationId === 'brun_desk') ctrl.audio.playPageTurn();
  else if (stationId === 'square_kids') ctrl.audio.playPickup();
  else if (stationId === 'listening_table') ctrl.audio.playRadioKnock('live');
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
  const refused = refuseGuest(ctrl, state, 'map');
  if (refused) return refused;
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
  if (ctrl.world.netRole === 'client') {
    ctrl.audio.playWeaponSwitch();
    ctrl.net.sendAction({ type: 'hub_interact' });
    return getCityHubState(ctrl.world)?.dummy.mode ?? 'normal';
  }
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
  const refused = refuseGuest(ctrl, state, 'map');
  if (refused) return refused;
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
  const refused = refuseGuest(ctrl, state, 'map');
  if (refused) return refused;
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
  const refused = refuseGuest(ctrl, state, 'board');
  if (refused) return refused;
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
  if (refuseGuest(ctrl, state, 'board')) return false;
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
  const refused = refuseGuest(ctrl, state, 'board');
  if (refused) return refused;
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
  const refused = refuseGuest(ctrl, state, 'board');
  if (refused) return refused;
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
  const refused = refuseGuest(ctrl, state, 'answer');
  if (refused) return refused;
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
  const refused = refuseGuest(ctrl, state, 'map');
  if (refused) return refused;
  const res = toggleEndgameModifier(ctrl.world.rpgProfile, modifierId);
  if (!res.ok) return { ok: false, reason: res.reason };
  ctrl.world.rpgProfile = updateCachedRpgProfile(res.profile);
  ctrl.audio.playWeaponSwitch();
  emitHudNow(ctrl, state);
  return { ok: true };
}
