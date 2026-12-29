import assert from 'node:assert/strict';
import test from 'node:test';
import { EventBus } from '../../engine/EventBus';
import { InputManager } from '../../engine/InputManager';
import type { GameEvents } from '../types';
import type { GameController } from '../GameController';
import { RunStateMachine } from '../RunStateMachine';
import { World } from '../World';
import { createRunSessionState } from '../world/runStateStore';
import { enterCityHubInWorld, launchExpeditionFromCityHub } from '../hub/cityHubSimulation';
import { createEmptyRpgProfile } from '../rpg/rpgCharacter';
import { recordCampaignActCompletion } from '../rpg/campaignAndContracts';
import { resetRpgProfileCacheForTest } from '../rpg/rpgPersistence';
import { createDefaultWorldSaveV2, resetWorldSaveV2CacheForTest } from '../save/worldSaveStore';
import { captureRunSuspendSave } from '../save/runSaveSerializer';
import { saveRunSuspendSave } from '../save/runSaveStorage';
import type { RunSaveStorageLike } from '../save/runSaveTypes';
import {
  BASTION_ENTRY_SECTOR_ID,
  BASTION_REGION_ID,
  setBastionActiveRegionOverride,
} from '../worldRegion/bastionAct1Loader';
import { launchExpeditionFromHub } from './controllerHubActions';
import { resumeSuspendedRun } from './controllerSaveActions';
import type { ControllerState } from './controllerState';

function createMemStorage(): RunSaveStorageLike {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => { m.set(k, v); },
    removeItem: (k) => { m.delete(k); },
  };
}

function makeMockController(world: World, initialPhase: 'hub' | 'title' | 'playing' = 'hub'): {
  ctrl: GameController;
  state: ControllerState;
} {
  const fsm = new RunStateMachine(world.bus, initialPhase);
  const ctrl = {
    world,
    fsm,
    bus: world.bus,
    input: new InputManager(),
    loop: { resetAccumulator: () => undefined },
    camera: {
      snapTo: () => undefined,
      computeTargetZoom: () => 1.32,
      setZoom: () => undefined,
      snapToClamped: () => undefined,
    },
    renderer: {
      clearRoomCaches: () => undefined,
      getViewportMetrics: () => ({ width: 1280, height: 720, dpr: 1 }),
    },
    audio: {
      unlock: () => undefined,
      setMusicState: () => undefined,
      playPickup: () => undefined,
      playSynergyActivated: () => undefined,
      stopRadioAudio: () => undefined,
    },
    getSnapshot: () => world.buildHudSnapshot(fsm.phase, false, 0),
  } as unknown as GameController;

  const state = {
    session: createRunSessionState(),
    pausedFromPhase: 'playing',
    roomEntryCheckpoint: null,
    fxBuffer: [],
    subscribers: new Set(),
    noticeListeners: new Set(),
    profileListeners: new Set(),
    radio: { pendingReturn: null, activeCommId: null, seenQueue: [] },
    scene: { active: null },
  } as unknown as ControllerState;

  return { ctrl, state };
}

test('Act 1 enters connected Bastión region; Acts 2-5 and incursions stay on the stage-grid flow', () => {
  resetRpgProfileCacheForTest(createEmptyRpgProfile());
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(100));
  setBastionActiveRegionOverride(null);

  try {
    const world = new World(new EventBus<GameEvents>(2), 'ACT1_ENTRY');
    enterCityHubInWorld(world, 'ACT1_ENTRY');
    const { ctrl, state } = makeMockController(world, 'hub');

    // Act 1 -> Bastión connected LDtk region (with lightweight Bastión story-bridge projection, not legacy 5x5 stage grid)
    launchExpeditionFromHub(ctrl, state, 'act_1_bastion');
    assert.equal(world.runtime.worldRegion?.regionId, BASTION_REGION_ID);
    assert.equal(world.runtime.worldRegion?.activeSectorId, BASTION_ENTRY_SECTOR_ID);
    assert.equal(world.runtime.stageGraph?.currentNodeId, BASTION_ENTRY_SECTOR_ID);
    assert.equal(world.enemies.length, 0);
    assert.equal(world.runtime.campaignCtx?.inCampaignExpedition, true);
    assert.equal(world.runtime.campaignCtx?.actId, 'act_1_bastion');

    // Act 2 -> legacy stage-grid flow
    world.rpgProfile = recordCampaignActCompletion(world.rpgProfile, 'act_1_bastion', 'iron_warden').profile;
    enterCityHubInWorld(world, 'ACT2_ENTRY');
    launchExpeditionFromHub(ctrl, state, 'act_2_crucible');
    const act2Runtime = world.runtime;
    assert.equal(act2Runtime.worldRegion, null);
    assert.equal(act2Runtime.stageGraph?.actId, 'act_2_crucible');

    // Dedicated incursion profile -> stays on stage-grid incursion flow
    enterCityHubInWorld(world, 'INC_ENTRY');
    launchExpeditionFromHub(ctrl, state, 'act_1_bastion', 'tide_pit');
    const incRuntime = world.runtime;
    assert.equal(incRuntime.worldRegion, null);
    assert.equal(incRuntime.activeIncursionProfile, 'tide_pit');
    assert.ok(incRuntime.stageGraph !== null);
  } finally {
    setBastionActiveRegionOverride(null);
    resetWorldSaveV2CacheForTest(null);
  }
});

test('Save safety: legacy pre-Bastión stage-grid save falls back cleanly, and Bastión save round-trips', () => {
  resetRpgProfileCacheForTest(createEmptyRpgProfile());
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(200));
  const store = createMemStorage();

  try {
    // 1. Legacy Act 1 stage-grid suspended save predating Bastión
    const legacyWorld = new World(new EventBus<GameEvents>(2), 'LEGACY_ACT1');
    launchExpeditionFromCityHub(legacyWorld, 'act_1_bastion', 'LEGACY_ACT1');
    assert.ok(legacyWorld.runtime.stageGraph !== null && legacyWorld.runtime.worldRegion === null);
    const legacySave = captureRunSuspendSave(legacyWorld, createRunSessionState(), 'save_and_exit', 5000)!;
    assert.equal(legacySave.activeRegionId, undefined);
    assert.equal(saveRunSuspendSave(legacySave, store), true);

    const resumedLegacyWorld = new World(new EventBus<GameEvents>(2), 'FRESH');
    const { ctrl: legacyCtrl, state: legacyState } = makeMockController(resumedLegacyWorld, 'title');
    assert.equal(resumeSuspendedRun(legacyCtrl, legacyState, store), true);
    assert.ok(resumedLegacyWorld.runtime.stageGraph !== null);
    assert.equal(resumedLegacyWorld.runtime.stageGraph?.actId, 'act_1_bastion');
    assert.equal(resumedLegacyWorld.runtime.worldRegion, null);

    // 2. Bastión suspended save restores Bastión region + active sector + unlocked shortcuts
    const bastionWorld = new World(new EventBus<GameEvents>(2), 'BASTION_RESUME');
    enterCityHubInWorld(bastionWorld, 'BASTION_RESUME');
    const { ctrl: bCtrl, state: bState } = makeMockController(bastionWorld, 'hub');
    launchExpeditionFromHub(bCtrl, bState, 'act_1_bastion');
    bastionWorld.runtime.worldRegion!.unlockedShortcuts.push('shortcut_r1_patio');
    const bastionSave = captureRunSuspendSave(bastionWorld, bState.session, 'save_and_exit', 6000)!;
    assert.equal(bastionSave.activeRegionId, BASTION_REGION_ID);
    assert.equal(saveRunSuspendSave(bastionSave, store), true);

    const resumedBastionWorld = new World(new EventBus<GameEvents>(2), 'OTHER');
    const { ctrl: rbCtrl, state: rbState } = makeMockController(resumedBastionWorld, 'title');
    assert.equal(resumeSuspendedRun(rbCtrl, rbState, store), true);
    assert.equal(resumedBastionWorld.runtime.worldRegion?.regionId, BASTION_REGION_ID);
    assert.equal(resumedBastionWorld.runtime.worldRegion?.activeSectorId, BASTION_ENTRY_SECTOR_ID);
    assert.deepEqual(resumedBastionWorld.runtime.worldRegion?.unlockedShortcuts, ['shortcut_r1_patio']);
  } finally {
    setBastionActiveRegionOverride(null);
    resetWorldSaveV2CacheForTest(null);
  }
});
