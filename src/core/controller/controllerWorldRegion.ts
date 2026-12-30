/**
 * GameController orchestration for LDtk Semi-Open WorldRegions:
 * - Clean entry from City-Hub preserving existing 5-stage expeditions intact
 * - Fixed-tick progression (EncounterZones, SectorGates, sector transitions + checkpoints)
 * - [E] interactions (ShortcutSwitch, expedition_portal, shrine, camp_forge, npc_hub).
 */
import type { GameController } from '../GameController';
import type { Vec2 } from '../types';
import type { World } from '../World';
import { getCampaignActById, type CampaignActId, type CampaignRouteStyleId } from '../../data/campaignActs';
import {
  BASTION_REGION_ID,
  isBastionRefugeSector,
  setBastionActiveRegionOverride,
} from '../worldRegion/bastionAct1Loader';
import {
  ACT2_CRUCIBLE_ACT_ID,
  ACT2_CRUCIBLE_REGION_ID,
  isAct2CrucibleRegionId,
  resolveAct2RouteOpening,
} from '../worldRegion/act2CrucibleLoader';
import {
  ACT3_CITADEL_ACT_ID,
  ACT3_CITADEL_REGION_ID,
  isAct3CitadelRegionId,
  resolveAct3RouteConfidant,
} from '../worldRegion/act3CitadelLoader';
import { CENIZAS_REGION_ID, isCenizasRegionId, resolveAct4RouteOpening } from '../worldRegion/act4CenizasLoader';
import { resolveDepositoAllies } from '../../systems/act4DepositoSystem';
import { CRUCIBLE_REGION_1_ID, getWorldRegionById } from '../worldRegion/ldtkLoader';
import { preloadRegion } from '../worldRegion/regionRegistry';
import { clearCityHubState } from '../hub/cityHubState';
import { beginWorldCampaignExpedition, getWorldCampaignContext } from '../rpg/campaignAndContracts';
import {
  standUpFromAct2DescentExit,
  startAct2Descent,
  stepAct2Descent,
} from '../../systems/act2DescentSystem';
import {
  startAct3NineMinutes,
  stepAct3NineMinutes,
  triggerHundredBodiesBeat,
} from '../../systems/act3NineMinutesSystem';
import { setPlatformRichPresence } from '../platform/platformBridge';
import { validateHostAuthority } from '../../engine/net/netSecurityGuard';
import { applyBastionRefugeEntry } from '../../systems/bastionRefugeSystem';
import { resolveBastionRegionForRun } from '../../systems/bastionVariableStretches';
import {
  createDoorListenRuntimeState,
  stepDoorListenSystem,
  type DoorListenRuntimeState,
  type DoorListenSource,
} from '../../systems/doorListenSystem';
import { getBastionSectorFrontDef, getBastionSectorOwner } from '../../systems/frontStateSystem';
import {
  enterWorldRegion,
  interactWorldRegionNearby,
  updateWorldRegionRuntime,
} from '../../systems/worldRegionRuntime';
import { triggerDirectionalSectorWipe } from '../../systems/atmosphereAndCamera';
import { resetRunSessionCounters, resetRunSessionDraft } from '../world/runStateStore';
import { coopAfterRunStart } from './controllerCoopHost';
import { syncSoundtrack } from './controllerFeedback';
import { checkpointCalmRoom, checkpointRoomEntry, clearSoloRunSuspendSave } from './controllerSaveActions';
import {
  dispatchDecisionAction,
  openDecisionCampForge,
  openDecisionReactiveEvent,
  openDecisionRiskPact,
  openDecisionShrine,
  openDecisionWaypoint,
} from './controllerDecisions';
import { activateWorldWaypoint, getNarrativeMemory } from '../save/worldSaveStore';
import { radioOnRunStart } from './controllerRadioComms';
import { sceneOnExpeditionStart } from './controllerScenes';
import {
  blurActiveElement,
  emitHudNow,
  notify,
  snapCameraToLocal,
  type ControllerState,
} from './controllerState';

/**
 * Launches Act 1 ("Bastión Quebrado") directly into the connected LDtk region instead of the
 * legacy 5x5 stage grid, applying deterministic run-seeded corridor stretches.
 */
export function enterBastionCampaignFromHub(
  ctrl: GameController,
  state: ControllerState,
  actId: CampaignActId,
  routeStyle: CampaignRouteStyleId,
): void {
  if (!validateHostAuthority(ctrl.world.netRole, 'sector_gate_transition').allowed) return;
  const act = getCampaignActById(actId);
  clearCityHubState(ctrl.world);
  beginWorldCampaignExpedition(ctrl.world, act.id, routeStyle);
  ctrl.world.route.biomeOverrideIndex = act.biomeIndex;
  ctrl.world.resetRun(ctrl.world.seed, false, 1, false, undefined, false);
  ctrl.world.route.biomeOverrideIndex = act.biomeIndex;
  ctrl.world.runtime.activeIncursionProfile = null;
  const frontStep = getNarrativeMemory().runsCompleted;
  setBastionActiveRegionOverride(resolveBastionRegionForRun(ctrl.world.seed, frontStep));
  enterWorldRegionInController(ctrl, state, BASTION_REGION_ID);
  sceneOnExpeditionStart(ctrl, state);
}

/**
 * Launches Act 2 ("Crisol Profano") directly into the connected 9-sector `crucibleRegion1` territory
 * with the active campaign route opening (`la_linea`, `la_orilla`, or `el_umbral`).
 */
export function enterAct2CrucibleCampaignFromHub(
  ctrl: GameController,
  state: ControllerState,
  actId: CampaignActId,
  routeStyle: CampaignRouteStyleId,
): void {
  if (!validateHostAuthority(ctrl.world.netRole, 'sector_gate_transition').allowed) return;
  const act = getCampaignActById(actId);
  const opening = resolveAct2RouteOpening(getNarrativeMemory());
  clearCityHubState(ctrl.world);
  beginWorldCampaignExpedition(ctrl.world, act.id, routeStyle);
  ctrl.world.route.biomeOverrideIndex = act.biomeIndex;
  ctrl.world.resetRun(ctrl.world.seed, false, act.startingStage, false, undefined, false);
  ctrl.world.route.biomeOverrideIndex = act.biomeIndex;
  ctrl.world.runtime.activeIncursionProfile = null;
  setBastionActiveRegionOverride(null);
  enterWorldRegionInController(ctrl, state, ACT2_CRUCIBLE_REGION_ID, opening.entrySectorId, opening.entrySpawnId);
  if (ctrl.world.runtime.worldRegion) {
    ctrl.world.runtime.worldRegion.act2RouteId = opening.routeId;
    ctrl.world.runtime.worldRegion.act2OpeningTitle = opening.title;
    checkpointRoomEntry(ctrl, state);
  }
  notify(state, `❖ ACTO II · ${opening.title.toUpperCase()} — ${opening.guideName}`);
  emitHudNow(ctrl, state);
  sceneOnExpeditionStart(ctrl, state);
}

/**
 * Launches Act 3 ("Ciudadela del Velo") directly into the connected 8-sector `voltaicSanctum2` territory
 * with route confidant framing (`la_linea` -> Kael, `la_orilla` -> Yhara, `el_umbral` -> Mara).
 */
export function enterAct3CitadelCampaignFromHub(
  ctrl: GameController,
  state: ControllerState,
  actId: CampaignActId,
  routeStyle: CampaignRouteStyleId,
): void {
  if (!validateHostAuthority(ctrl.world.netRole, 'sector_gate_transition').allowed) return;
  const act = getCampaignActById(actId);
  const confidant = resolveAct3RouteConfidant(getNarrativeMemory());
  clearCityHubState(ctrl.world);
  beginWorldCampaignExpedition(ctrl.world, act.id, routeStyle);
  ctrl.world.route.biomeOverrideIndex = act.biomeIndex;
  ctrl.world.resetRun(ctrl.world.seed, false, act.startingStage, false, undefined, false);
  ctrl.world.route.biomeOverrideIndex = act.biomeIndex;
  ctrl.world.runtime.activeIncursionProfile = null;
  setBastionActiveRegionOverride(null);
  enterWorldRegionInController(ctrl, state, ACT3_CITADEL_REGION_ID, confidant.entrySectorId, confidant.entrySpawnId);
  if (ctrl.world.runtime.worldRegion) {
    ctrl.world.runtime.worldRegion.act3RouteId = confidant.routeId;
    ctrl.world.runtime.worldRegion.act3ConfidantId = confidant.confidantId;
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
  const act = getCampaignActById(actId);
  const memory = getNarrativeMemory();
  const opening = resolveAct4RouteOpening(memory);
  const deposito = resolveDepositoAllies(memory, opening.routeId);
  clearCityHubState(ctrl.world);
  beginWorldCampaignExpedition(ctrl.world, act.id, routeStyle);
  ctrl.world.route.biomeOverrideIndex = act.biomeIndex;
  ctrl.world.resetRun(ctrl.world.seed, false, act.startingStage, false, undefined, false);
  ctrl.world.route.biomeOverrideIndex = act.biomeIndex;
  ctrl.world.runtime.activeIncursionProfile = null;
  setBastionActiveRegionOverride(null);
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

  const wrState = enterWorldRegion(ctrl.world, regionId, sectorId, spawnId);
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
  if (wrState.regionId !== BASTION_REGION_ID && !isCenizasRegionId(wrState.regionId)) preloadRegion(wrState.regionId);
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
  if (isNewRun) radioOnRunStart(ctrl, state);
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
  const descent = stepAct2Descent(ctrl.world, dt);
  stepAct3NineMinutes(ctrl.world, dt);
  if (descent && descent.musicMuted && !descent.radioAvailable) {
    ctrl.audio.stopRadioAudio?.();
  }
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
    ctrl.input.clearAll();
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
    ctrl.audio.setMusicState('combat', ctrl.world.room.biomeId, false);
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
  if (ctrl.world.runtime.act2Descent?.phase === 'exit_room' && standUpFromAct2DescentExit(ctrl.world)) {
    emitHudNow(ctrl, state);
    return true;
  }
  const actor =
    actorSlot !== undefined
      ? (ctrl.world.getPlayerBySlot(actorSlot) ?? ctrl.world.getLocalPlayer())
      : ctrl.world.getLocalPlayer();
  const res = interactWorldRegionNearby(ctrl.world, actor);
  if (res.kind === 'none') return false;

  if (res.kind === 'shortcut_unlocked') {
    ctrl.audio.playSynergyActivated();
    checkpointCalmRoom(ctrl, state);
    const wr = ctrl.world.runtime.worldRegion;
    const swDef = wr ? getWorldRegionById(wr.regionId)?.sectorById[wr.activeSectorId]?.switches.find((s) => s.shortcutId === res.shortcutId) : null;
    notify(state, swDef ? `✦ Atajo permanente abierto · ${swDef.label}` : '✦ Atajo permanente abierto · Portón Oeste desbloqueado');
    emitHudNow(ctrl, state);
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
      res.nodeId === 'cr1_s6_tide_pit_portal' &&
      isAct2CrucibleRegionId(wr?.regionId) &&
      getWorldCampaignContext(ctrl.world).actId === ACT2_CRUCIBLE_ACT_ID
    ) {
      startAct2Descent(ctrl.world);
      notify(state, '⬇ EL DESCENSO · PISO UNO');
      emitHudNow(ctrl, state);
      return true;
    }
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
