/**
 * GameController orchestration for LDtk Semi-Open WorldRegions & Connected Act 1–5 Campaign Entry:
 * - Unified expedition launch & Act 1–5 connected campaign dispatch (`bastionAct1`, `crucible_region_1`,
 *   `voltaic_sanctum_2`, `cenizasAct4`, `tronoAct5`, plus interludes)
 * - Fixed-tick progression (EncounterZones, SectorGates, sector transitions + checkpoints)
 * - [E] interactions (ShortcutSwitch, expedition_portal, shrine, camp_forge, npc_hub) & Door Listen.
 */
import type { GameController } from '../GameController';
import type { Vec2 } from '../types';
import type { World } from '../World';
import { getCampaignActById, type CampaignActDef, type CampaignActId, type CampaignRouteStyleId } from '../../data/campaignActs';
import { INCURSION_PROFILE_MAP, type IncursionProfileId } from '../../data/incursionProfiles';
import type { InterludeRegionId } from '../../data/interludes';
import { validateHostAuthority } from '../../engine/net/netSecurityGuard';
import { examineOrder9Plaque } from '../../systems/act1MontesSystem';
import {
  startAct3NineMinutes,
  stepAct3NineMinutes,
  triggerHundredBodiesBeat,
} from '../../systems/act3NineMinutesSystem';
import { resolveDepositoAllies } from '../../systems/act4DepositoSystem';
import { triggerDirectionalSectorWipe } from '../../systems/atmosphereAndCamera';
import { applyBastionRefugeEntry } from '../../systems/bastionRefugeSystem';
import {
  createDoorListenRuntimeState,
  stepDoorListenSystem,
  type DoorListenRuntimeState,
  type DoorListenSource,
} from '../../systems/doorListenSystem';
import { getBastionSectorFrontDef, getBastionSectorOwner } from '../../systems/frontStateSystem';
import { carryVoiceMarks, openTheAir } from '../../systems/radioVoices';
import { takeInterludeExit } from '../../systems/story/interludeExit';
import { isStoryOwnedNode } from '../../systems/story/storyBeatDriver';
import { takeStoryHubReturn } from '../../systems/story/storyHubReturn';
import {
  enterWorldRegion,
  interactWorldRegionNearby,
  updateWorldRegionRuntime,
} from '../../systems/worldRegionRuntime';
import { launchExpeditionFromCityHub } from '../hub/cityHubSimulation';
import { clearCityHubState, getCityHubState } from '../hub/cityHubState';
import { getActiveCampaignRoute } from '../narrative/campaignRoutes';
import { noteNotebookOuting } from '../narrative/reyesNotebook';
import { setPlatformRichPresence } from '../platform/platformBridge';
import { beginWorldCampaignExpedition, ensureCampaignProfile, getWorldCampaignContext } from '../rpg/campaignAndContracts';
import { activateWorldWaypoint, getNarrativeMemory } from '../save/worldSaveStore';
import { resetRunSessionCounters, resetRunSessionDraft } from '../world/runStateStore';
import { ACT2_CRUCIBLE_REGION_ID, ACT2_CRUCIBLE_WORLD_REGION_ID, isAct2CrucibleRegionId, resolveAct2RouteOpening } from '../worldRegion/act2CrucibleLoader';
import { ACT3_CITADEL_ACT_ID, ACT3_CITADEL_REGION_ID, ACT3_CITADEL_WORLD_REGION_ID, isAct3CitadelRegionId, resolveAct3RouteConfidant } from '../worldRegion/act3CitadelLoader';
import { CENIZAS_REGION_ID, isCenizasRegionId, resolveAct4RouteOpening } from '../worldRegion/act4CenizasLoader';
import { isTronoRegionId, TRONO_ENTRY_SECTOR_ID, TRONO_ENTRY_SPAWN_ID, TRONO_REGION_ID, resolveAntesalaSurvivors } from '../worldRegion/act5TronoLoader';
import { BASTION_REGION_ID, isBastionRefugeSector } from '../worldRegion/bastionAct1Loader';
import { isInterludeRegionId, pendingInterludeBefore } from '../worldRegion/interludeRegions';
import { CRUCIBLE_REGION_1_ID, getWorldRegionById } from '../worldRegion/ldtkLoader';
import { preloadRegion } from '../worldRegion/regionRegistry';
import { seedForRegion } from '../worldRegion/routeSeed';
import { coopAfterRunStart } from './controllerCoopHost';
import {
  dispatchDecisionAction,
  openDecisionCampForge,
  openDecisionReactiveEvent,
  openDecisionRiskPact,
  openDecisionShrine,
  openDecisionWaypoint,
} from './controllerDecisions';
import { enterBossIntro, syncSoundtrack } from './controllerFeedback';
import { radioOnRunStart } from './controllerRadioComms';
import { checkpointCalmRoom, checkpointRoomEntry, clearSoloRunSuspendSave } from './controllerSaveActions';
import { sceneOnExpeditionStart } from './controllerScenes';
import {
  blurActiveElement,
  emitHudNow,
  notify,
  snapCameraToLocal,
  type ControllerState,
} from './controllerState';

// ===============================================================================================
// Connected Act 1–5 Campaign Entry & Expedition Launch Dispatch
// ===============================================================================================

/** True when `regionId` belongs to one of the five connected campaign act LDtk regions (Acts 1–5) or interludes. */
export function isConnectedActCampaignRegionId(regionId: string | null | undefined): boolean {
  return (
    regionId === BASTION_REGION_ID ||
    isAct2CrucibleRegionId(regionId) ||
    isAct3CitadelRegionId(regionId) ||
    isCenizasRegionId(regionId) ||
    isTronoRegionId(regionId) ||
    isInterludeRegionId(regionId)
  );
}

function prepareConnectedActCampaignRun(
  ctrl: GameController,
  actId: CampaignActId,
  routeStyle: CampaignRouteStyleId,
): CampaignActDef {
  const act = getCampaignActById(actId);
  // Out of an interlude the outing goes on: same body, same weapons, same relics.
  if (isInterludeRegionId(ctrl.world.runtime.worldRegion?.regionId)) {
    ctrl.world.runtime.worldRegion = null;
    return act;
  }
  clearCityHubState(ctrl.world);
  beginWorldCampaignExpedition(ctrl.world, act.id, routeStyle);
  ctrl.world.route.biomeOverrideIndex = act.biomeIndex;
  ctrl.world.resetRun(ctrl.world.seed, false, act.startingStage, false, undefined, false);
  ctrl.world.route.biomeOverrideIndex = act.biomeIndex;
  ctrl.world.runtime.activeIncursionProfile = null;
  ctrl.world.runtime.worldRegion = null;
  return act;
}

/** Launches Act 1 ("Bastión Quebrado") directly into the connected LDtk region with seeded stretches. */
export function enterBastionCampaignFromHub(
  ctrl: GameController,
  state: ControllerState,
  actId: CampaignActId,
  routeStyle: CampaignRouteStyleId,
): void {
  if (!validateHostAuthority(ctrl.world.netRole, 'sector_gate_transition').allowed) return;
  prepareConnectedActCampaignRun(ctrl, actId, routeStyle);
  enterWorldRegionInController(ctrl, state, BASTION_REGION_ID);
  sceneOnExpeditionStart(ctrl, state);
}

/** Launches Act 2 ("Crisol Profano") into the connected 9-sector `crucibleRegion1` territory. */
export function enterAct2CrucibleCampaignFromHub(
  ctrl: GameController,
  state: ControllerState,
  actId: CampaignActId,
  routeStyle: CampaignRouteStyleId,
): void {
  if (!validateHostAuthority(ctrl.world.netRole, 'sector_gate_transition').allowed) return;
  const opening = resolveAct2RouteOpening(getNarrativeMemory());
  prepareConnectedActCampaignRun(ctrl, actId, routeStyle);
  enterWorldRegionInController(ctrl, state, ACT2_CRUCIBLE_REGION_ID, opening.entrySectorId, opening.entrySpawnId);
  const wr = ctrl.world.runtime.worldRegion;
  if (wr) {
    wr.act2RouteId = opening.routeId;
    wr.act2OpeningTitle = opening.title;
    checkpointRoomEntry(ctrl, state);
  }
  notify(state, `❖ ACTO II · ${opening.title.toUpperCase()} — ${opening.guideName}`);
  emitHudNow(ctrl, state);
  sceneOnExpeditionStart(ctrl, state);
}

/** Launches Act 3 ("Ciudadela del Velo") into the connected 8-sector `voltaicSanctum2` territory. */
export function enterAct3CitadelCampaignFromHub(
  ctrl: GameController,
  state: ControllerState,
  actId: CampaignActId,
  routeStyle: CampaignRouteStyleId,
): void {
  if (!validateHostAuthority(ctrl.world.netRole, 'sector_gate_transition').allowed) return;
  const confidant = resolveAct3RouteConfidant(getNarrativeMemory());
  const act = prepareConnectedActCampaignRun(ctrl, actId, routeStyle);
  enterWorldRegionInController(ctrl, state, ACT3_CITADEL_REGION_ID, confidant.entrySectorId, confidant.entrySpawnId);
  const wr = ctrl.world.runtime.worldRegion;
  if (wr) {
    wr.act3RouteId = confidant.routeId;
    wr.act3ConfidantId = confidant.confidantId;
    checkpointRoomEntry(ctrl, state);
  }
  notify(state, `❖ ACTO III · ${act.name.toUpperCase()} — ${confidant.confidantName}`);
  emitHudNow(ctrl, state);
  sceneOnExpeditionStart(ctrl, state);
}

/** Launches Act 4 ("Territorio de las Cenizas") into `cenizasAct4` with the active route chapter. */
export function enterAct4CenizasCampaignFromHub(
  ctrl: GameController,
  state: ControllerState,
  actId: CampaignActId,
  routeStyle: CampaignRouteStyleId,
): void {
  if (!validateHostAuthority(ctrl.world.netRole, 'sector_gate_transition').allowed) return;
  const memory = getNarrativeMemory();
  const opening = resolveAct4RouteOpening(memory);
  const deposito = resolveDepositoAllies(memory, opening.routeId);
  prepareConnectedActCampaignRun(ctrl, actId, routeStyle);
  enterWorldRegionInController(ctrl, state, CENIZAS_REGION_ID, opening.entrySectorId, opening.entrySpawnId);
  const wr = ctrl.world.runtime.worldRegion;
  if (wr) {
    wr.act4RouteId = opening.routeId;
    wr.act4OpeningTitle = opening.title;
    wr.act4DepositoAlliesCount = deposito.arrivedAllies.length;
    checkpointRoomEntry(ctrl, state);
  }
  notify(state, `❖ ACTO IV · ${opening.title.toUpperCase()} — ${opening.guideName}`);
  emitHudNow(ctrl, state);
  sceneOnExpeditionStart(ctrl, state);
}

/** Launches Act 5 ("El Trono del Fin") into `tronoAct5`, populating the Antesala strictly with saved survivors. */
export function enterAct5TronoCampaignFromHub(
  ctrl: GameController,
  state: ControllerState,
  actId: CampaignActId,
  routeStyle: CampaignRouteStyleId,
): void {
  if (!validateHostAuthority(ctrl.world.netRole, 'sector_gate_transition').allowed) return;
  const memory = getNarrativeMemory();
  const routeId = getActiveCampaignRoute(memory) ?? 'la_linea';
  const antesala = resolveAntesalaSurvivors(memory);
  prepareConnectedActCampaignRun(ctrl, actId, routeStyle);
  enterWorldRegionInController(ctrl, state, TRONO_REGION_ID, TRONO_ENTRY_SECTOR_ID, TRONO_ENTRY_SPAWN_ID);
  const wr = ctrl.world.runtime.worldRegion;
  if (wr) {
    wr.act5RouteId = routeId;
    wr.act5AntesalaSurvivorCount = antesala.survivors.length;
    checkpointRoomEntry(ctrl, state);
  }
  notify(
    state,
    antesala.isQuietEmptyAntesala
      ? '❖ ACTO V · EL TRONO DEL FIN — La Antesala aguarda en silencio'
      : `❖ ACTO V · EL TRONO DEL FIN — ${antesala.survivors.length} grupos en la Antesala`,
  );
  emitHudNow(ctrl, state);
  sceneOnExpeditionStart(ctrl, state);
}

/** The road to the act, walked the first time. */
function enterInterludeFromHub(
  ctrl: GameController,
  state: ControllerState,
  actId: CampaignActId,
  routeStyle: CampaignRouteStyleId,
  regionId: InterludeRegionId,
): void {
  if (!validateHostAuthority(ctrl.world.netRole, 'sector_gate_transition').allowed) return;
  ctrl.world.runtime.worldRegion = null;
  prepareConnectedActCampaignRun(ctrl, actId, routeStyle);
  enterWorldRegionInController(ctrl, state, regionId);
}

/** From the end of an interlude to the first room of its act. */
export function continueToActAfterInterlude(ctrl: GameController, state: ControllerState): void {
  const { actId, routeStyle } = getWorldCampaignContext(ctrl.world);
  if (tryLaunchConnectedActCampaignFromHub(ctrl, state, actId, routeStyle)) radioOnRunStart(ctrl, state);
}

/** Dispatches a campaign act into its connected LDtk region (Acts 1–5); returns `false` for non-region acts. */
export function tryLaunchConnectedActCampaignFromHub(
  ctrl: GameController,
  state: ControllerState,
  actId: CampaignActId,
  routeStyle: CampaignRouteStyleId,
): boolean {
  const act = getCampaignActById(actId);
  const interlude = pendingInterludeBefore(act.id, getNarrativeMemory());
  if (interlude) { enterInterludeFromHub(ctrl, state, act.id, routeStyle, interlude); return true; }
  if (act.worldRegionId === BASTION_REGION_ID) { enterBastionCampaignFromHub(ctrl, state, act.id, routeStyle); return true; }
  if (act.worldRegionId === ACT2_CRUCIBLE_WORLD_REGION_ID) { enterAct2CrucibleCampaignFromHub(ctrl, state, act.id, routeStyle); return true; }
  if (act.worldRegionId === ACT3_CITADEL_WORLD_REGION_ID) { enterAct3CitadelCampaignFromHub(ctrl, state, act.id, routeStyle); return true; }
  if (act.worldRegionId === CENIZAS_REGION_ID) { enterAct4CenizasCampaignFromHub(ctrl, state, act.id, routeStyle); return true; }
  if (act.worldRegionId === TRONO_REGION_ID) { enterAct5TronoCampaignFromHub(ctrl, state, act.id, routeStyle); return true; }
  return false;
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
    actIdOverride ?? hub?.selectedActId ?? (prevCtx.inCampaignExpedition ? prevCtx.actId : profile.campaignState!.selectedActId);
  const resolvedRouteStyle =
    hub?.selectedRouteStyle ??
    (prevCtx.inCampaignExpedition ? prevCtx.routeStyle : (profile.campaignState!.selectedRouteStyle as CampaignRouteStyleId));

  if (!incursionProfile && tryLaunchConnectedActCampaignFromHub(ctrl, state, resolvedActId, resolvedRouteStyle)) return;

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

  if (ctrl.world.room.isBossRoom && ctrl.world.getLivingBoss()) enterBossIntro(ctrl, state);
  else { ctrl.fsm.forceSet('playing'); syncSoundtrack(ctrl); }

  const act = getCampaignActById(launched.actId);
  const incDef = launched.incursionProfile ? INCURSION_PROFILE_MAP[launched.incursionProfile] : null;
  notify(state, incDef ? `❖ INCURSIÓN: ${incDef.name.toUpperCase()}` : `❖ ACTO ${act.roman}: ${act.name.toUpperCase()}`);
  blurActiveElement();
  emitHudNow(ctrl, state);
  sceneOnExpeditionStart(ctrl, state);
  radioOnRunStart(ctrl, state);
}

/** Relaunches the active Campaign / Incursion expedition cleanly; falls back to `startNewRun` for standalone runs. */
export function retryExpedition(ctrl: GameController, state: ControllerState): void {
  if (ctrl.world.netRole === 'client') return;
  const ctx = getWorldCampaignContext(ctrl.world);
  const wrId = ctrl.world.runtime.worldRegion?.regionId;
  if (ctx.inCampaignExpedition || Boolean(ctrl.world.runtime.stageGraph) || isConnectedActCampaignRegionId(wrId)) {
    launchExpeditionFromHub(ctrl, state, ctx.actId, ctrl.world.runtime.activeIncursionProfile ?? null);
    return;
  }
  ctrl.startNewRun(undefined, true);
}

// ===============================================================================================
// WorldRegion runtime entry, fixed-tick progression, interactions & door listen
// ===============================================================================================

/** Enters a semi-open LDtk region directly from the City-Hub (Solo or Co-op Host). */
export function enterWorldRegionInController(
  ctrl: GameController,
  state: ControllerState,
  regionId: string = CRUCIBLE_REGION_1_ID,
  sectorId?: string,
  spawnId?: string,
): void {
  if (!validateHostAuthority(ctrl.world.netRole, 'sector_gate_transition').allowed) return;
  // Waypoint respawns and fast travel re-enter while already playing: they are not a new run.
  const isNewRun = !ctrl.fsm.is('playing');
  ctrl.audio.unlock();
  ctrl.input.clearAll();
  ctrl.loop.resetAccumulator();
  resetRunSessionDraft(state.session);
  resetRunSessionCounters(state.session);
  state.pausedFromPhase = 'playing';
  clearSoloRunSuspendSave(ctrl, state);

  // Walking back in during the same outing finds the same rooms; a new outing or a death does not.
  const before = ctrl.world.runtime.worldRegion;
  const layoutSeed = before?.layoutSeed && before.regionId === getWorldRegionById(regionId)?.regionId ? before.layoutSeed : seedForRegion(getWorldRegionById(regionId)?.regionId, ctrl.world.seed, getNarrativeMemory());
  const wrState = enterWorldRegion(ctrl.world, regionId, sectorId, spawnId, layoutSeed);
  carryVoiceMarks(before, wrState);
  openTheAir(ctrl.world);
  const region = getWorldRegionById(wrState.regionId);
  const sector = region?.sectorById[wrState.activeSectorId];
  if (wrState.regionId === BASTION_REGION_ID && isBastionRefugeSector(wrState.activeSectorId)) {
    const refuge = applyBastionRefugeEntry(ctrl.world, wrState.activeSectorId, { session: state.session });
    if (refuge.autosavedRun) state.roomEntryCheckpoint = null;
  }
  checkpointRoomEntry(ctrl, state);
  ctrl.world.modalOwnerSlot = ctrl.world.localSlot;
  ctrl.renderer.clearRoomCaches();
  snapCameraToLocal(ctrl);
  if (ctrl.world.netRole === 'host') coopAfterRunStart(ctrl, state);

  ctrl.fsm.forceSet('playing');
  if (wrState.regionId !== BASTION_REGION_ID && !isCenizasRegionId(wrState.regionId) && !isTronoRegionId(wrState.regionId) && !isInterludeRegionId(wrState.regionId)) {
    preloadRegion(wrState.regionId);
  }
  setPlatformRichPresence({
    regionId: wrState.regionId,
    sectorId: wrState.activeSectorId,
    crucibleLevel: ctrl.world.runtime.crucible?.activeMutators.length ?? 0,
    partySize: Math.max(1, ctrl.world.players.length),
  });
  syncSoundtrack(ctrl);
  notify(state, `⛰ ${(region?.title ?? 'REGIÓN').toUpperCase()} · ${(sector?.name ?? wrState.activeSectorId).toUpperCase()}`);
  blurActiveElement();
  emitHudNow(ctrl, state);
  // The radio opens the act, not the road to it.
  if (isNewRun && !isInterludeRegionId(wrState.regionId)) radioOnRunStart(ctrl, state);
}

/**
 * Steps active WorldRegion runtime on fixed tick.
 * Returns `true` when a WorldRegion is active (caller skips standard roguelike room-exit doors).
 */
export function stepWorldRegionInController(
  ctrl: GameController,
  state: ControllerState,
  dt: number,
): boolean {
  if (!ctrl.world.runtime.worldRegion) return false;
  if (takeStoryHubReturn(ctrl.world)) {
    ctrl.returnToCityHub();
    return true;
  }
  if (takeInterludeExit(ctrl.world)) {
    continueToActAfterInterlude(ctrl, state);
    return true;
  }
  stepAct3NineMinutes(ctrl.world, dt);
  const res = updateWorldRegionRuntime(ctrl.world, dt);
  if (res.transitionedToSectorId) {
    if (!validateHostAuthority(ctrl.world.netRole, 'sector_gate_transition').allowed) return true;
    const region = ctrl.world.runtime.worldRegion ? getWorldRegionById(ctrl.world.runtime.worldRegion.regionId) : null;
    const nextSector = region?.sectorById[res.transitionedToSectorId];
    setPlatformRichPresence({
      regionId: ctrl.world.runtime.worldRegion?.regionId ?? CRUCIBLE_REGION_1_ID,
      sectorId: res.transitionedToSectorId,
      crucibleLevel: ctrl.world.runtime.crucible?.activeMutators.length ?? 0,
      partySize: Math.max(1, ctrl.world.players.length),
    });
    triggerDirectionalSectorWipe(ctrl.world, res.transitionedGateEdge ?? 'E', nextSector?.name ?? res.transitionedToSectorId);
    ctrl.renderer.clearRoomCaches();
    snapCameraToLocal(ctrl);
    ctrl.input.clearTaps();
    ctrl.loop.resetAccumulator();
    const activeRegionId = ctrl.world.runtime.worldRegion?.regionId;
    if (activeRegionId === BASTION_REGION_ID && isBastionRefugeSector(res.transitionedToSectorId)) {
      const refuge = applyBastionRefugeEntry(ctrl.world, res.transitionedToSectorId, { session: state.session });
      notify(
        state,
        refuge.ammoHint
          ? `✦ ${nextSector?.name ?? 'Refugio'} · Guardado automático · ${refuge.ammoHint}`
          : `✦ ${nextSector?.name ?? 'Refugio'} · Guardado automático`,
      );
    } else if (isCenizasRegionId(activeRegionId) && res.transitionedToSectorId === 'cenizas_l6_deposito') {
      const deposito = resolveDepositoAllies(getNarrativeMemory(), ctrl.world.runtime.worldRegion?.act4RouteId);
      if (ctrl.world.runtime.worldRegion) ctrl.world.runtime.worldRegion.act4DepositoAlliesCount = deposito.arrivedAllies.length;
      notify(state, `❖ EL DEPÓSITO · ${deposito.summary}`);
    }
    checkpointRoomEntry(ctrl, state);
    syncSoundtrack(ctrl);
    emitHudNow(ctrl, state);
  } else if (res.checkpointNeeded) {
    checkpointCalmRoom(ctrl, state);
    emitHudNow(ctrl, state);
  } else if (res.encounterTriggeredZoneId) {
    if (ctrl.world.getLivingBoss()) syncSoundtrack(ctrl);
    else ctrl.audio.setMusicState('combat', ctrl.world.room.biomeId, false);
    emitHudNow(ctrl, state);
  }
  return true;
}

/** Handles [E] interactions with ShortcutSwitch and InteractableNode in an active WorldRegion. */
export function interactWorldRegionInController(
  ctrl: GameController,
  state: ControllerState,
  actorSlot?: number,
): boolean {
  if (!ctrl.world.runtime.worldRegion || !ctrl.fsm.is('playing')) return false;
  const actor =
    actorSlot !== undefined
      ? (ctrl.world.getPlayerBySlot(actorSlot) ?? ctrl.world.getLocalPlayer())
      : ctrl.world.getLocalPlayer();
  const res = interactWorldRegionNearby(ctrl.world, actor);
  if (res.kind === 'none' || ('nodeId' in res && isStoryOwnedNode(ctrl.world, res.nodeId))) return false;

  if (res.kind === 'shortcut_unlocked') {
    ctrl.audio.playSynergyActivated();
    checkpointCalmRoom(ctrl, state);
    const wr = ctrl.world.runtime.worldRegion;
    const swDef = wr ? getWorldRegionById(wr.regionId)?.sectorById[wr.activeSectorId]?.switches.find((s) => s.shortcutId === res.shortcutId) : null;
    notify(state, swDef ? `✦ Atajo permanente abierto · ${swDef.label}` : '✦ Atajo permanente abierto · Portón Oeste desbloqueado');
    emitHudNow(ctrl, state);
    return true;
  }
  // Its own cue says it: the same one a guest hears.
  if (res.kind === 'room_machine') return true;
  if (res.kind === 'wagon_lever') {
    ctrl.audio.playLampLever(res.x);
    return true;
  }
  if (res.kind === 'enter_region') {
    ctrl.audio.playSynergyActivated();
    enterWorldRegionInController(ctrl, state, res.regionId);
    return true;
  }
  if (res.kind === 'launch_expedition') {
    const wr = ctrl.world.runtime.worldRegion;
    if (
      res.nodeId === 'vs2_v6_clockwork_portal' &&
      isAct3CitadelRegionId(wr?.regionId) &&
      getWorldCampaignContext(ctrl.world).actId === ACT3_CITADEL_ACT_ID
    ) {
      triggerHundredBodiesBeat(ctrl.world);
      notify(state, '◈ EL GESTO · CIEN CUERPOS AL UNÍSONO');
      emitHudNow(ctrl, state);
      return true;
    }
    ctrl.audio.playPickup();
    openDecisionRiskPact(ctrl, state, res.nodeId, res.incursionProfile);
    return true;
  }
  if (res.kind === 'order9_plaque') {
    examineOrder9Plaque(ctrl.world);
    emitHudNow(ctrl, state);
    return true;
  }
  if (res.kind === 'reactive_event') {
    const wr = ctrl.world.runtime.worldRegion;
    if (
      res.nodeId === 'vs2_v3_event' &&
      isAct3CitadelRegionId(wr?.regionId) &&
      getWorldCampaignContext(ctrl.world).actId === ACT3_CITADEL_ACT_ID &&
      (!ctrl.world.runtime.act3NineMinutes || ctrl.world.runtime.act3NineMinutes.phase === 'inactive')
    ) {
      startAct3NineMinutes(ctrl.world);
      notify(state, '❖ LOS NUEVE MINUTOS · CLAUSTRO DEL SILENCIO');
      emitHudNow(ctrl, state);
      return true;
    }
    ctrl.audio.playPickup();
    openDecisionReactiveEvent(ctrl, state, res.nodeId);
    return true;
  }
  if (res.kind === 'return_hub') {
    ctrl.audio.playPickup();
    ctrl.returnToCityHub();
    return true;
  }
  if (res.kind === 'faction_field_npc') {
    dispatchDecisionAction(ctrl, state, { kind: 'claim_sector_a_supply' });
    return true;
  }
  if (res.kind === 'decision_shrine') {
    ctrl.audio.playPickup();
    openDecisionShrine(ctrl, state, res.nodeId);
    return true;
  }
  if (res.kind === 'shrine_claimed') {
    ctrl.audio.playRelicPickup(true);
    checkpointCalmRoom(ctrl, state);
    emitHudNow(ctrl, state);
    return true;
  }
  if (res.kind === 'camp_forge') {
    ctrl.audio.playPickup();
    openDecisionCampForge(ctrl, state, res.nodeId, actor.slot);
    return true;
  }
  if (res.kind === 'waypoint') {
    const wpRes = activateWorldWaypoint(ctrl.world, res.waypointId);
    ctrl.audio.playSynergyActivated();
    if (wpRes.waypoint) {
      notify(state, wpRes.securedNow > 0
        ? `✦ ${wpRes.waypoint.label} · +${wpRes.securedNow} AU asegurados`
        : `✦ Punto de Viaje activo: ${wpRes.waypoint.label}`);
    }
    openDecisionWaypoint(ctrl, state, res.nodeId);
    return true;
  }
  return false;
}

const doorListenByWorld = new WeakMap<World, DoorListenRuntimeState>();

function ensureDoorListenState(world: World): DoorListenRuntimeState {
  let state = doorListenByWorld.get(world);
  if (!state) {
    state = createDoorListenRuntimeState();
    doorListenByWorld.set(world, state);
  }
  return state;
}

/**
 * Steps "Oído en la Puerta" for the active Bastión sector: emits subtle diegetic audio cues
 * and returns the gentle camera lean toward the nearest sealed bulkhead (zero minimap spoilers).
 */
export function stepBastionDoorListen(ctrl: GameController, dt: number): Readonly<Vec2> {
  const listen = ensureDoorListenState(ctrl.world);
  const wr = ctrl.world.runtime.worldRegion;
  if (!ctrl.fsm.is('playing') || !wr || wr.regionId !== BASTION_REGION_ID) {
    stepDoorListenSystem(listen, { x: 0, y: 0 }, [], dt, null);
    return listen.cameraLean;
  }
  const sector = getWorldRegionById(wr.regionId)?.sectorById[wr.activeSectorId];
  if (!sector || sector.gates.length === 0) {
    stepDoorListenSystem(listen, { x: 0, y: 0 }, [], dt, null);
    return listen.cameraLean;
  }
  const doors: DoorListenSource[] = sector.gates.map((gate) => {
    const targetDef = getBastionSectorFrontDef(gate.targetSectorId);
    const targetOwner = getBastionSectorOwner(wr.bastionFront, gate.targetSectorId);
    const sectorKind =
      targetDef?.role === 'refuge'
        ? 'refuge'
        : targetDef?.isBossSector
          ? 'boss'
          : targetDef?.isQuietSlot
            ? 'historia'
            : 'combat';
    return {
      id: `${sector.id}->${gate.targetSectorId}:${gate.id}`,
      sectorKind,
      owner: targetOwner,
      x: gate.x + gate.width * 0.5,
      y: gate.y + gate.height * 0.5,
      sealed: true,
    };
  });
  const me = ctrl.world.getLocalPlayer();
  stepDoorListenSystem(listen, { x: me.x, y: me.y }, doors, dt, ctrl.audio);
  return listen.cameraLean;
}
