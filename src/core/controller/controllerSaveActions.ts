/**
 * Solo Expedition Suspend-Save Orchestration for GameController:
 * - Automatic room-entry, room-clear, draft-close, and stage-advance checkpoints.
 * - Explicit "Guardar y Salir" and "Reanudar Expedición" controller flows.
 * - Automatic save cleanup on gameover, act victory / hub return, or starting a new run.
 * Never writes or loads saves while in co-op (host, guest, or multi-seat squad).
 */
import type { GameController } from '../GameController';
import { DEFAULT_CAMPAIGN_ACT_ID } from '../../data/campaignActs';
import { persistRunEquipmentProfile } from '../../systems/rpg/equipmentCombatHooks';
import { saveCurrentStageRoomState } from '../expedition/stageRoomPersistence';
import { clearCityHubState, getCityHubState } from '../hub/cityHubState';
import {
  getCachedRpgProfile,
  invalidateRpgProfileCache,
  loadRpgProfile,
  updateCachedRpgProfile,
} from '../rpg/rpgPersistence';
import {
  getActiveCampaignSlotId,
  listCampaignSlotSummaries,
  setActiveCampaignSlotId,
  startNewCampaignInSlot,
  type CampaignSlotId,
  type CampaignSlotSummary,
} from '../save/campaignSlots';
import {
  getCachedWorldSaveV2,
  getNarrativeMemory,
  invalidateWorldSaveV2Cache,
} from '../save/worldSaveStore';
import { BASTION_REGION_ID } from '../worldRegion/bastionAct1Loader';
import { setActiveRegionOverride } from '../worldRegion/ldtkLoader';
import { resolveBastionRegionForRun } from '../../systems/bastionVariableStretches';
import { activateRegionLayout } from '../../systems/regionVariation';
import {
  applyRunSuspendSave,
  bindRunSaveAutoClear,
  captureRunSuspendSave,
  isRunSaveEligible,
  isSoloRunSaveContext,
} from '../save/runSaveSerializer';
import {
  clearRunSuspendSave,
  loadRunSuspendPreview,
  loadRunSuspendSave,
  saveRunSuspendSave,
} from '../save/runSaveStorage';
import type { RunSavePreview, RunSaveStorageLike } from '../save/runSaveTypes';
import { isRoomPacified } from '../../systems/corpseRising';
import { isDescentFloorUnderway } from '../../systems/descentState';
import { enterBossIntro, syncSoundtrack } from './controllerFeedback';
import {
  blurActiveElement,
  emitHudNow,
  notify,
  snapCameraToLocal,
  type ControllerState,
} from './controllerState';

function isRoomHostile(ctrl: GameController): boolean {
  return isDescentFloorUnderway(ctrl.world) || (!ctrl.world.room.exitGate.unlocked && !isRoomPacified(ctrl.world));
}

/** Subscribes EventBus hooks for automatic room-clear checkpointing and gameover cleanup. */
export function bindRunSaveEvents(ctrl: GameController, state: ControllerState): void {
  bindRunSaveAutoClear(ctrl.world);
  ctrl.bus.on('roomCleared', () => {
    checkpointCalmRoom(ctrl, state);
  });
  ctrl.bus.on('squadAllyWound', ({ cue }) => {
    if (cue !== 'wounded') keepSquadAllyInCheckpoint(ctrl, state);
  });
  ctrl.bus.on('companionWound', ({ cue }) => {
    if (cue !== 'wounded') keepSquadAllyInCheckpoint(ctrl, state);
  });
}

/**
 * Leaving in the middle of a fight resumes it from the door, but an ally that already left does not come back with
 * it, nor repeats its line: the checkpoint of the door takes the ally as it is now.
 */
function keepSquadAllyInCheckpoint(ctrl: GameController, state: ControllerState): void {
  const checkpoint = state.roomEntryCheckpoint;
  if (!checkpoint || !isRunSaveEligible(ctrl.world)) return;
  const { squadAlly, companions } = structuredClone({ squadAlly: ctrl.world.runtime.squadAlly, companions: ctrl.world.runtime.companions });
  state.roomEntryCheckpoint = { ...checkpoint, squadAlly, world: { ...checkpoint.world, runtime: { ...checkpoint.world.runtime, companions } } };
  saveRunSuspendSave(state.roomEntryCheckpoint);
}

/** Captures and persists the exact room-entry checkpoint (used for anti-cheat resume if closed mid-combat). */
export function checkpointRoomEntry(
  ctrl: GameController,
  state: ControllerState,
  storage?: RunSaveStorageLike | null,
): boolean {
  if (!isRunSaveEligible(ctrl.world)) return false;
  const save = captureRunSuspendSave(ctrl.world, state.session, 'room_entry');
  if (!save) return false;
  state.roomEntryCheckpoint = save;
  return saveRunSuspendSave(save, storage);
}

/** Captures and persists a calm-room checkpoint (room cleared, draft/NPC closed, sanctuary interaction). */
export function checkpointCalmRoom(
  ctrl: GameController,
  state: ControllerState,
  storage?: RunSaveStorageLike | null,
): boolean {
  if (!isRunSaveEligible(ctrl.world) || isRoomHostile(ctrl)) return false;
  saveCurrentStageRoomState(ctrl.world);
  const save = captureRunSuspendSave(ctrl.world, state.session, 'room_calm');
  if (!save) return false;
  state.roomEntryCheckpoint = save;
  return saveRunSuspendSave(save, storage);
}

/** Clears solo suspend-save on run end (gameover / act completion / new run). Never touches saves in co-op. */
export function clearSoloRunSuspendSave(
  ctrl: GameController,
  state: ControllerState,
  storage?: RunSaveStorageLike | null,
): void {
  state.roomEntryCheckpoint = null;
  if (!isSoloRunSaveContext(ctrl.world)) return;
  clearRunSuspendSave(storage);
}

/** Returns preview metadata for Title/Hub resume UI (always `null` in co-op). */
export function getSuspendSavePreview(
  ctrl: GameController,
  storage?: RunSaveStorageLike | null,
): RunSavePreview | null {
  if (!isSoloRunSaveContext(ctrl.world)) return null;
  return loadRunSuspendPreview(storage);
}

/**
 * Persists the active checkpoint (keeping the room-entry checkpoint when hostiles are alive)
 * and exits cleanly to Title or City-Hub without logging a defeat or clearing the suspend-save.
 */
export function saveAndExitRun(
  ctrl: GameController,
  state: ControllerState,
  destination: 'title' | 'hub' = 'title',
  storage?: RunSaveStorageLike | null,
): boolean {
  if (!isRunSaveEligible(ctrl.world)) return false;
  const hostile = isRoomHostile(ctrl);
  let saved = false;

  if (hostile) {
    const curNodeId = ctrl.world.runtime.stageGraph?.currentNodeId ?? ctrl.world.runtime.worldRegion?.activeSectorId ?? '';
    const existing = state.roomEntryCheckpoint;
    const toPersist =
      existing && existing.preview.roomNodeId === curNodeId
        ? { ...existing, savedAt: Math.floor(Date.now()), reason: 'save_and_exit' as const }
        : captureRunSuspendSave(ctrl.world, state.session, 'save_and_exit');
    if (toPersist) saved = saveRunSuspendSave(toPersist, storage);
  } else {
    saveCurrentStageRoomState(ctrl.world);
    const calm = captureRunSuspendSave(ctrl.world, state.session, 'save_and_exit');
    if (calm) {
      state.roomEntryCheckpoint = calm;
      saved = saveRunSuspendSave(calm, storage);
    }
  }

  persistRunEquipmentProfile(ctrl.world);
  state.roomEntryCheckpoint = null;

  if (destination === 'hub') {
    ctrl.enterCityHub(undefined, true);
  } else {
    ctrl.returnToTitle();
  }

  notify(
    state,
    saved
      ? hostile
        ? '💾 Guardado · Se reanudará al inicio de esta sala'
        : '💾 Expedición guardada · Lista para reanudar'
      : '⚠ No se pudo escribir el guardado en este navegador',
  );
  return saved;
}

/** Restores a validated solo suspend-save into the live World and resumes gameplay deterministically. */
export function resumeSuspendedRun(
  ctrl: GameController,
  state: ControllerState,
  storage?: RunSaveStorageLike | null,
): boolean {
  if (!isSoloRunSaveContext(ctrl.world)) return false;
  const save = loadRunSuspendSave(storage);
  if (!save) {
    notify(state, '⚠ No hay una expedición guardada válida para reanudar');
    return false;
  }

  ctrl.audio.unlock();
  ctrl.input.clearAll();
  ctrl.loop.resetAccumulator();
  state.pausedFromPhase = 'playing';
  clearCityHubState(ctrl.world);
  if (save.activeRegionId && save.layoutSeed) {
    activateRegionLayout(save.activeRegionId, save.layoutSeed);
  } else if (save.activeRegionId === BASTION_REGION_ID) {
    const frontStep = getNarrativeMemory(storage).runsCompleted;
    setActiveRegionOverride(resolveBastionRegionForRun(save.seed, frontStep));
  } else {
    setActiveRegionOverride(null);
  }

  applyRunSuspendSave(ctrl.world, save, state.session);
  ctrl.world.rpgProfile = updateCachedRpgProfile(ctrl.world.rpgProfile);
  state.roomEntryCheckpoint = save;

  ctrl.renderer.clearRoomCaches();
  snapCameraToLocal(ctrl);

  if (ctrl.world.room.isBossRoom && ctrl.world.getLivingBoss()) {
    enterBossIntro(ctrl, state);
  } else {
    ctrl.fsm.forceSet('playing');
    syncSoundtrack(ctrl);
  }

  notify(state, '▶ Expedición reanudada');
  blurActiveElement();
  emitHudNow(ctrl, state);
  return true;
}

/** Syncs legacy v1 telemetry view (`state.profile`) from the active slot's `RpgProfileV4`. */
export function syncControllerProfileFromRpg(ctrl: GameController, state: ControllerState): void {
  const rpg = ctrl.world.rpgProfile;
  state.profile = {
    runs: rpg.runs,
    coopRuns: rpg.coopRuns,
    bestStage: rpg.bestStage,
    bestRoom: rpg.bestRoom,
    kills: rpg.kills,
    playSeconds: rpg.playSeconds,
    daily: { ...rpg.daily },
  };
  for (const listener of state.profileListeners) {
    listener(state.profile);
  }
}

export function listCampaignSlots(storage?: RunSaveStorageLike | null): CampaignSlotSummary[] {
  return listCampaignSlotSummaries(storage);
}

export function getActiveCampaignSlot(storage?: RunSaveStorageLike | null): CampaignSlotId {
  return getActiveCampaignSlotId(storage);
}

/**
 * Switches the active campaign slot, invalidates module save caches, reloads the slot's
 * RPG profile / WorldSaveV2 / suspend state, and emits a fresh HUD snapshot.
 */
export function selectCampaignSlot(
  ctrl: GameController,
  state: ControllerState,
  slotId: CampaignSlotId,
  storage?: RunSaveStorageLike | null,
): CampaignSlotId {
  if (ctrl.world.netRole === 'client') return getActiveCampaignSlotId(storage);
  const active = setActiveCampaignSlotId(slotId, storage);
  invalidateRpgProfileCache();
  invalidateWorldSaveV2Cache();

  ctrl.world.rpgProfile = storage === undefined ? getCachedRpgProfile() : loadRpgProfile(storage);
  getCachedWorldSaveV2(storage);
  state.roomEntryCheckpoint = null;
  state.radio.pendingReturn = null;

  const hub = getCityHubState(ctrl.world);
  if (hub) {
    hub.selectedActId = ctrl.world.rpgProfile.campaignState?.selectedActId ?? DEFAULT_CAMPAIGN_ACT_ID;
  }

  syncControllerProfileFromRpg(ctrl, state);
  emitHudNow(ctrl, state);
  return active;
}

/**
 * Resets all 3 persistent stores for the target campaign slot (fresh `RpgProfileV4`,
 * fresh `WorldSaveV2` + empty `NarrativeMemory`, cleared `RunSuspendSaveV1`), invalidates caches,
 * updates controller/world state, selects Act 1, rerolls seed if none given, and enters Amarra cleanly.
 */
export function startNewCampaign(
  ctrl: GameController,
  state: ControllerState,
  slotId?: CampaignSlotId,
  seed?: string,
  storage?: RunSaveStorageLike | null,
): CampaignSlotId {
  if (ctrl.world.netRole === 'client') return getActiveCampaignSlotId(storage);
  const summaries = listCampaignSlotSummaries(storage);
  const targetSlot =
    slotId ??
    summaries.find((entry) => !entry.occupied)?.slotId ??
    getActiveCampaignSlotId(storage);

  const started = startNewCampaignInSlot(targetSlot, storage);
  invalidateRpgProfileCache();
  invalidateWorldSaveV2Cache();

  ctrl.world.rpgProfile = storage === undefined ? getCachedRpgProfile() : started.rpgProfile;
  getCachedWorldSaveV2(storage);
  state.roomEntryCheckpoint = null;
  state.radio.pendingReturn = null;

  syncControllerProfileFromRpg(ctrl, state);
  ctrl.selectCampaignAct(DEFAULT_CAMPAIGN_ACT_ID);
  const nextSeed = seed && seed.trim().length > 0 ? seed.trim().toUpperCase().slice(0, 12) : ctrl.rerollSeed();
  ctrl.enterCityHub(nextSeed, true);
  return started.slotId;
}
