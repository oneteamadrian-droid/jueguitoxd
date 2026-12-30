/**
 * Unified Act 1–5 Connected Campaign Region Entry & Expedition Launch Dispatch:
 * - Extracted from `controllerWorldRegion.ts` and `controllerHubActions.ts` to keep both modules
 *   well below the 430-line modularity target.
 * - Routes Acts 1–5 into their connected LDtk regions (`bastionAct1`, `crucible_region_1`,
 *   `voltaic_sanctum_2`, `cenizasAct4`, `tronoAct5`) while preserving dedicated incursion profiles
 *   and legacy stage-grid expeditions intact.
 */
import type { GameController } from '../GameController';
import { getCampaignActById, type CampaignActDef, type CampaignActId, type CampaignRouteStyleId } from '../../data/campaignActs';
import { INCURSION_PROFILE_MAP, type IncursionProfileId } from '../../data/incursionProfiles';
import type { InterludeRegionId } from '../../data/interludes';
import { validateHostAuthority } from '../../engine/net/netSecurityGuard';
import { resolveDepositoAllies } from '../../systems/act4DepositoSystem';
import { launchExpeditionFromCityHub } from '../hub/cityHubSimulation';
import { clearCityHubState, getCityHubState } from '../hub/cityHubState';
import { getActiveCampaignRoute } from '../narrative/campaignRoutes';
import { noteNotebookOuting } from '../narrative/reyesNotebook';
import { beginWorldCampaignExpedition, ensureCampaignProfile, getWorldCampaignContext } from '../rpg/campaignAndContracts';
import { getNarrativeMemory } from '../save/worldSaveStore';
import { resetRunSessionCounters, resetRunSessionDraft } from '../world/runStateStore';
import { BASTION_REGION_ID } from '../worldRegion/bastionAct1Loader';
import { ACT2_CRUCIBLE_REGION_ID, ACT2_CRUCIBLE_WORLD_REGION_ID, isAct2CrucibleRegionId, resolveAct2RouteOpening } from '../worldRegion/act2CrucibleLoader';
import { ACT3_CITADEL_REGION_ID, ACT3_CITADEL_WORLD_REGION_ID, isAct3CitadelRegionId, resolveAct3RouteConfidant } from '../worldRegion/act3CitadelLoader';
import { CENIZAS_REGION_ID, isCenizasRegionId, resolveAct4RouteOpening } from '../worldRegion/act4CenizasLoader';
import { TRONO_ENTRY_SECTOR_ID, TRONO_ENTRY_SPAWN_ID, TRONO_REGION_ID, isTronoRegionId, resolveAntesalaSurvivors } from '../worldRegion/act5TronoLoader';
import { isInterludeRegionId, pendingInterludeBefore } from '../worldRegion/interludeRegions';
import { coopAfterRunStart } from './controllerCoopHost';
import { enterBossIntro, syncSoundtrack } from './controllerFeedback';
import { radioOnRunStart } from './controllerRadioComms';
import { checkpointRoomEntry, clearSoloRunSuspendSave } from './controllerSaveActions';
import { sceneOnExpeditionStart } from './controllerScenes';
import { blurActiveElement, emitHudNow, notify, snapCameraToLocal, type ControllerState } from './controllerState';
import { enterWorldRegionInController } from './controllerWorldRegion';

/** True when `regionId` belongs to one of the five connected campaign act LDtk regions (Acts 1–5). */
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
