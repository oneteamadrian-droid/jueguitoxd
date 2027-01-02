import { pickRegionLayoutIndex } from '../../systems/regionVariation';
import { getBaseWorldRegionById, getWorldRegionById, setActiveRegionOverride } from '../worldRegion/ldtkLoader';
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
import { createDefaultWorldSaveV2, resetWorldSaveV2CacheForTest, updateNarrativeMemory } from '../save/worldSaveStore';
import { captureRunSuspendSave } from '../save/runSaveSerializer';
import { saveRunSuspendSave } from '../save/runSaveStorage';
import type { RunSaveStorageLike } from '../save/runSaveTypes';
import {
  BASTION_ENTRY_SECTOR_ID,
  BASTION_REGION_ID,
} from '../worldRegion/bastionAct1Loader';
import {
  ACT2_CRUCIBLE_ENTRY_SECTOR_ID,
  ACT2_CRUCIBLE_REGION_ID,
} from '../worldRegion/act2CrucibleLoader';
import {
  ACT3_CITADEL_ENTRY_SECTOR_ID,
  ACT3_CITADEL_REGION_ID,
} from '../worldRegion/act3CitadelLoader';
import {
  CENIZAS_ENTRY_SECTOR_ID,
  CENIZAS_REGION_ID,
} from '../worldRegion/act4CenizasLoader';
import {
  TRONO_ENTRY_SECTOR_ID,
  TRONO_REGION_ID,
} from '../worldRegion/act5TronoLoader';
import { selectCampaignRoute } from '../narrative/campaignRoutes';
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
      playHomeMusic: () => undefined,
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

/** The places between acts are already behind (`interludes.test.ts` walks them). */
const walkRoads = (): void => void updateNarrativeMemory({ facts: ['inter.diques.done', 'inter.cal.done', 'inter.pozo.done'] });

test('Acts 1-5 enter connected LDtk regions; dedicated incursions stay on stage-grid flow', () => {
  resetRpgProfileCacheForTest(createEmptyRpgProfile());
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(100));
  walkRoads();
  setActiveRegionOverride(null);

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

    // Act 2 -> connected Crisol Profano territory with active campaign route opening
    world.rpgProfile = recordCampaignActCompletion(world.rpgProfile, 'act_1_bastion', 'iron_warden').profile;
    selectCampaignRoute('la_orilla');
    enterCityHubInWorld(world, 'ACT2_ENTRY');
    launchExpeditionFromHub(ctrl, state, 'act_2_crucible');
    const act2Runtime = world.runtime;
    assert.equal(act2Runtime.worldRegion?.regionId, ACT2_CRUCIBLE_REGION_ID);
    assert.equal(act2Runtime.worldRegion?.activeSectorId, ACT2_CRUCIBLE_ENTRY_SECTOR_ID);
    assert.equal(act2Runtime.worldRegion?.act2RouteId, 'la_orilla');
    assert.equal(act2Runtime.worldRegion?.act2OpeningTitle, 'La cola del horno');
    assert.equal(act2Runtime.stageGraph, null);
    assert.equal(act2Runtime.campaignCtx?.inCampaignExpedition, true);
    assert.equal(act2Runtime.campaignCtx?.actId, 'act_2_crucible');

    // Act 3 -> connected Ciudadela del Velo territory with route confidant framing
    world.rpgProfile = recordCampaignActCompletion(world.rpgProfile, 'act_2_crucible', 'sigil_oracle').profile;
    enterCityHubInWorld(world, 'ACT3_ENTRY');
    launchExpeditionFromHub(ctrl, state, 'act_3_veil');
    const act3Runtime = world.runtime;
    assert.equal(act3Runtime.worldRegion?.regionId, ACT3_CITADEL_REGION_ID);
    assert.equal(act3Runtime.worldRegion?.activeSectorId, ACT3_CITADEL_ENTRY_SECTOR_ID);
    assert.equal(act3Runtime.worldRegion?.act3RouteId, 'la_orilla');
    assert.equal(act3Runtime.worldRegion?.act3ConfidantId, 'yhara');
    assert.equal(act3Runtime.stageGraph, null);
    assert.equal(act3Runtime.campaignCtx?.inCampaignExpedition, true);
    assert.equal(act3Runtime.campaignCtx?.actId, 'act_3_veil');

    // Act 4 -> connected Territorio de las Cenizas with active route chapter
    world.rpgProfile = recordCampaignActCompletion(world.rpgProfile, 'act_3_veil', 'glass_sovereign').profile;
    enterCityHubInWorld(world, 'ACT4_ENTRY');
    launchExpeditionFromHub(ctrl, state, 'act_4_ashes');
    const act4Runtime = world.runtime;
    assert.equal(act4Runtime.worldRegion?.regionId, CENIZAS_REGION_ID);
    assert.equal(act4Runtime.worldRegion?.activeSectorId, CENIZAS_ENTRY_SECTOR_ID);
    assert.equal(act4Runtime.worldRegion?.act4RouteId, 'la_orilla');
    assert.equal(act4Runtime.worldRegion?.act4OpeningTitle, 'La otra orilla');
    assert.equal(act4Runtime.stageGraph, null);
    assert.equal(act4Runtime.campaignCtx?.inCampaignExpedition, true);
    assert.equal(act4Runtime.campaignCtx?.actId, 'act_4_ashes');

    // Act 5 -> connected El Trono del Fin with survivor Antesala (0 enemies on entry)
    world.rpgProfile = recordCampaignActCompletion(world.rpgProfile, 'act_4_ashes', 'cinder_seraph').profile;
    enterCityHubInWorld(world, 'ACT5_ENTRY');
    launchExpeditionFromHub(ctrl, state, 'act_5_throne');
    const act5Runtime = world.runtime;
    assert.equal(act5Runtime.worldRegion?.regionId, TRONO_REGION_ID);
    assert.equal(act5Runtime.worldRegion?.activeSectorId, TRONO_ENTRY_SECTOR_ID);
    assert.equal(act5Runtime.worldRegion?.act5RouteId, 'la_orilla');
    assert.equal(act5Runtime.worldRegion?.act5AntesalaSurvivorCount, 1);
    assert.equal(world.enemies.length, 0);
    assert.equal(act5Runtime.stageGraph, null);
    assert.equal(act5Runtime.campaignCtx?.inCampaignExpedition, true);
    assert.equal(act5Runtime.campaignCtx?.actId, 'act_5_throne');

    // Dedicated incursion profile -> stays on stage-grid incursion flow
    enterCityHubInWorld(world, 'INC_ENTRY');
    launchExpeditionFromHub(ctrl, state, 'act_1_bastion', 'tide_pit');
    const incRuntime = world.runtime;
    assert.equal(incRuntime.worldRegion, null);
    assert.equal(incRuntime.activeIncursionProfile, 'tide_pit');
    assert.ok(incRuntime.stageGraph !== null);
  } finally {
    setActiveRegionOverride(null);
    resetWorldSaveV2CacheForTest(null);
  }
});

test('a resumed run stands on the floor it was saved on; runs saved before rooms changed keep the map', () => {
  resetRpgProfileCacheForTest(createEmptyRpgProfile());
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(200));
  walkRoads();
  const store = createMemStorage();
  const at = 'ruined_courtyard';
  try {
    // A seed whose courtyard is not the one of the map
    const seed = Array.from({ length: 40 }, (_, i) => `PISO${i}`).find((s) => pickRegionLayoutIndex(at, s) > 0)!;
    const world = new World(new EventBus<GameEvents>(2), seed);
    enterCityHubInWorld(world, seed);
    const { ctrl, state } = makeMockController(world, 'hub');
    launchExpeditionFromHub(ctrl, state, 'act_2_crucible');
    const walked = `${seed}@la_linea`;
    assert.equal(world.runtime.worldRegion?.layoutSeed, walked, 'the outing uses the seed on the table, and the route inside it');
    const floor = [...getWorldRegionById(ACT2_CRUCIBLE_REGION_ID)!.sectorById[at].collisionGrid];
    const map = [...getBaseWorldRegionById(ACT2_CRUCIBLE_REGION_ID)!.sectorById[at].collisionGrid];
    assert.notDeepEqual(floor, map);
    const save = captureRunSuspendSave(world, state.session, 'save_and_exit', 9000)!;

    for (const old of [false, true]) {
      const stored = JSON.parse(JSON.stringify(save)) as typeof save;
      if (old) {
        delete stored.layoutSeed;
        delete stored.world.runtime.worldRegion!.layoutSeed;
      }
      assert.equal(saveRunSuspendSave(stored, store), true);
      setActiveRegionOverride(null);
      const resumed = new World(new EventBus<GameEvents>(2), 'OTRA');
      const mock = makeMockController(resumed, 'title');
      assert.equal(resumeSuspendedRun(mock.ctrl, mock.state, store), true);
      assert.equal(resumed.runtime.worldRegion?.layoutSeed, old ? undefined : walked);
      assert.deepEqual([...getWorldRegionById(ACT2_CRUCIBLE_REGION_ID)!.sectorById[at].collisionGrid], old ? map : floor);
    }
  } finally {
    setActiveRegionOverride(null);
    resetWorldSaveV2CacheForTest(null);
  }
});

test('Save safety: legacy stage-grid saves (Acts 1-5) fall back cleanly, and Acts 1-5 connected region saves round-trip', () => {
  resetRpgProfileCacheForTest(createEmptyRpgProfile());
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(200));
  walkRoads();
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

    // 3. Legacy pre-PR7 Act 2 stage-grid suspended save loads losslessly on stage-grid flow
    const legacyAct2World = new World(new EventBus<GameEvents>(2), 'LEGACY_ACT2');
    legacyAct2World.rpgProfile = recordCampaignActCompletion(legacyAct2World.rpgProfile, 'act_1_bastion', 'iron_warden').profile;
    launchExpeditionFromCityHub(legacyAct2World, 'act_2_crucible', 'LEGACY_ACT2');
    assert.ok(legacyAct2World.runtime.stageGraph !== null && legacyAct2World.runtime.worldRegion === null);
    const legacyAct2Save = captureRunSuspendSave(legacyAct2World, createRunSessionState(), 'save_and_exit', 6500)!;
    assert.equal(legacyAct2Save.activeRegionId, undefined);
    assert.equal(saveRunSuspendSave(legacyAct2Save, store), true);

    const resumedLegacyAct2 = new World(new EventBus<GameEvents>(2), 'FRESH_A2');
    const { ctrl: la2Ctrl, state: la2State } = makeMockController(resumedLegacyAct2, 'title');
    assert.equal(resumeSuspendedRun(la2Ctrl, la2State, store), true);
    assert.equal(resumedLegacyAct2.runtime.stageGraph?.actId, 'act_2_crucible');
    assert.equal(resumedLegacyAct2.runtime.worldRegion, null);

    // 4. Connected Act 2 Crisol Profano suspended save round-trips cleanly with route & shortcuts
    const act2World = new World(new EventBus<GameEvents>(2), 'ACT2_RESUME');
    act2World.rpgProfile = recordCampaignActCompletion(act2World.rpgProfile, 'act_1_bastion', 'iron_warden').profile;
    selectCampaignRoute('el_umbral');
    enterCityHubInWorld(act2World, 'ACT2_RESUME');
    const { ctrl: a2Ctrl, state: a2State } = makeMockController(act2World, 'hub');
    launchExpeditionFromHub(a2Ctrl, a2State, 'act_2_crucible');
    act2World.runtime.worldRegion!.unlockedShortcuts.push('west_shortcut');
    const act2Save = captureRunSuspendSave(act2World, a2State.session, 'save_and_exit', 7000)!;
    assert.equal(act2Save.activeRegionId, ACT2_CRUCIBLE_REGION_ID);
    assert.equal(act2Save.preview.actId, 'act_2_crucible');
    assert.equal(saveRunSuspendSave(act2Save, store), true);

    const resumedAct2 = new World(new EventBus<GameEvents>(2), 'OTHER_A2');
    const { ctrl: ra2Ctrl, state: ra2State } = makeMockController(resumedAct2, 'title');
    assert.equal(resumeSuspendedRun(ra2Ctrl, ra2State, store), true);
    assert.equal(resumedAct2.runtime.worldRegion?.regionId, ACT2_CRUCIBLE_REGION_ID);
    assert.equal(resumedAct2.runtime.worldRegion?.activeSectorId, ACT2_CRUCIBLE_ENTRY_SECTOR_ID);
    assert.equal(resumedAct2.runtime.worldRegion?.act2RouteId, 'el_umbral');
    assert.deepEqual(resumedAct2.runtime.worldRegion?.unlockedShortcuts, ['west_shortcut']);

    // 5. Legacy pre-PR8 Act 3 stage-grid suspended save loads losslessly on stage-grid flow
    const legacyAct3World = new World(new EventBus<GameEvents>(2), 'LEGACY_ACT3');
    legacyAct3World.rpgProfile = recordCampaignActCompletion(legacyAct3World.rpgProfile, 'act_1_bastion', 'iron_warden').profile;
    legacyAct3World.rpgProfile = recordCampaignActCompletion(legacyAct3World.rpgProfile, 'act_2_crucible', 'sigil_oracle').profile;
    launchExpeditionFromCityHub(legacyAct3World, 'act_3_veil', 'LEGACY_ACT3');
    assert.ok(legacyAct3World.runtime.stageGraph !== null && legacyAct3World.runtime.worldRegion === null);
    const legacyAct3Save = captureRunSuspendSave(legacyAct3World, createRunSessionState(), 'save_and_exit', 7500)!;
    assert.equal(legacyAct3Save.activeRegionId, undefined);
    assert.equal(saveRunSuspendSave(legacyAct3Save, store), true);

    const resumedLegacyAct3 = new World(new EventBus<GameEvents>(2), 'FRESH_A3');
    const { ctrl: la3Ctrl, state: la3State } = makeMockController(resumedLegacyAct3, 'title');
    assert.equal(resumeSuspendedRun(la3Ctrl, la3State, store), true);
    assert.equal(resumedLegacyAct3.runtime.stageGraph?.actId, 'act_3_veil');
    assert.equal(resumedLegacyAct3.runtime.worldRegion, null);

    // 6. Connected Act 3 Ciudadela del Velo suspended save round-trips cleanly with route confidant & shortcuts
    const act3World = new World(new EventBus<GameEvents>(2), 'ACT3_RESUME');
    act3World.rpgProfile = recordCampaignActCompletion(act3World.rpgProfile, 'act_1_bastion', 'iron_warden').profile;
    act3World.rpgProfile = recordCampaignActCompletion(act3World.rpgProfile, 'act_2_crucible', 'sigil_oracle').profile;
    selectCampaignRoute('el_umbral');
    enterCityHubInWorld(act3World, 'ACT3_RESUME');
    const { ctrl: a3Ctrl, state: a3State } = makeMockController(act3World, 'hub');
    launchExpeditionFromHub(a3Ctrl, a3State, 'act_3_veil');
    act3World.runtime.worldRegion!.unlockedShortcuts.push('conduit_bypass');
    const act3Save = captureRunSuspendSave(act3World, a3State.session, 'save_and_exit', 8000)!;
    assert.equal(act3Save.activeRegionId, ACT3_CITADEL_REGION_ID);
    assert.equal(act3Save.preview.actId, 'act_3_veil');
    assert.equal(saveRunSuspendSave(act3Save, store), true);

    const resumedAct3 = new World(new EventBus<GameEvents>(2), 'OTHER_A3');
    const { ctrl: ra3Ctrl, state: ra3State } = makeMockController(resumedAct3, 'title');
    assert.equal(resumeSuspendedRun(ra3Ctrl, ra3State, store), true);
    assert.equal(resumedAct3.runtime.worldRegion?.regionId, ACT3_CITADEL_REGION_ID);
    assert.equal(resumedAct3.runtime.worldRegion?.activeSectorId, ACT3_CITADEL_ENTRY_SECTOR_ID);
    assert.equal(resumedAct3.runtime.worldRegion?.act3RouteId, 'el_umbral');
    assert.equal(resumedAct3.runtime.worldRegion?.act3ConfidantId, 'mara');
    assert.deepEqual(resumedAct3.runtime.worldRegion?.unlockedShortcuts, ['conduit_bypass']);

    // 7. Legacy pre-PR9 Act 4 stage-grid suspended save loads losslessly on stage-grid flow
    const legacyAct4World = new World(new EventBus<GameEvents>(2), 'LEGACY_ACT4');
    legacyAct4World.rpgProfile = recordCampaignActCompletion(legacyAct4World.rpgProfile, 'act_1_bastion', 'iron_warden').profile;
    legacyAct4World.rpgProfile = recordCampaignActCompletion(legacyAct4World.rpgProfile, 'act_2_crucible', 'sigil_oracle').profile;
    legacyAct4World.rpgProfile = recordCampaignActCompletion(legacyAct4World.rpgProfile, 'act_3_veil', 'glass_sovereign').profile;
    launchExpeditionFromCityHub(legacyAct4World, 'act_4_ashes', 'LEGACY_ACT4');
    assert.ok(legacyAct4World.runtime.stageGraph !== null && legacyAct4World.runtime.worldRegion === null);
    const legacyAct4Save = captureRunSuspendSave(legacyAct4World, createRunSessionState(), 'save_and_exit', 8500)!;
    assert.equal(legacyAct4Save.activeRegionId, undefined);
    assert.equal(saveRunSuspendSave(legacyAct4Save, store), true);

    const resumedLegacyAct4 = new World(new EventBus<GameEvents>(2), 'FRESH_A4');
    const { ctrl: la4Ctrl, state: la4State } = makeMockController(resumedLegacyAct4, 'title');
    assert.equal(resumeSuspendedRun(la4Ctrl, la4State, store), true);
    assert.equal(resumedLegacyAct4.runtime.stageGraph?.actId, 'act_4_ashes');
    assert.equal(resumedLegacyAct4.runtime.worldRegion, null);

    // 8. Connected Act 4 Territorio de las Cenizas suspended save round-trips cleanly with route chapter & shortcuts
    const act4World = new World(new EventBus<GameEvents>(2), 'ACT4_RESUME');
    act4World.rpgProfile = recordCampaignActCompletion(act4World.rpgProfile, 'act_1_bastion', 'iron_warden').profile;
    act4World.rpgProfile = recordCampaignActCompletion(act4World.rpgProfile, 'act_2_crucible', 'sigil_oracle').profile;
    act4World.rpgProfile = recordCampaignActCompletion(act4World.rpgProfile, 'act_3_veil', 'glass_sovereign').profile;
    selectCampaignRoute('el_umbral');
    enterCityHubInWorld(act4World, 'ACT4_RESUME');
    const { ctrl: a4Ctrl, state: a4State } = makeMockController(act4World, 'hub');
    launchExpeditionFromHub(a4Ctrl, a4State, 'act_4_ashes');
    act4World.runtime.worldRegion!.unlockedShortcuts.push('shortcut_r1_bastion');
    const act4Save = captureRunSuspendSave(act4World, a4State.session, 'save_and_exit', 9000)!;
    assert.equal(act4Save.activeRegionId, CENIZAS_REGION_ID);
    assert.equal(act4Save.preview.actId, 'act_4_ashes');
    assert.equal(saveRunSuspendSave(act4Save, store), true);

    const resumedAct4 = new World(new EventBus<GameEvents>(2), 'OTHER_A4');
    const { ctrl: ra4Ctrl, state: ra4State } = makeMockController(resumedAct4, 'title');
    assert.equal(resumeSuspendedRun(ra4Ctrl, ra4State, store), true);
    assert.equal(resumedAct4.runtime.worldRegion?.regionId, CENIZAS_REGION_ID);
    assert.equal(resumedAct4.runtime.worldRegion?.activeSectorId, CENIZAS_ENTRY_SECTOR_ID);
    assert.equal(resumedAct4.runtime.worldRegion?.act4RouteId, 'el_umbral');
    assert.equal(resumedAct4.runtime.worldRegion?.act4OpeningTitle, 'El tercer poste');
    assert.deepEqual(resumedAct4.runtime.worldRegion?.unlockedShortcuts, ['shortcut_r1_bastion']);

    // 9. Legacy pre-PR10 Act 5 stage-grid suspended save loads losslessly on stage-grid flow
    const legacyAct5World = new World(new EventBus<GameEvents>(2), 'LEGACY_ACT5');
    legacyAct5World.rpgProfile = recordCampaignActCompletion(legacyAct5World.rpgProfile, 'act_1_bastion', 'iron_warden').profile;
    legacyAct5World.rpgProfile = recordCampaignActCompletion(legacyAct5World.rpgProfile, 'act_2_crucible', 'sigil_oracle').profile;
    legacyAct5World.rpgProfile = recordCampaignActCompletion(legacyAct5World.rpgProfile, 'act_3_veil', 'glass_sovereign').profile;
    legacyAct5World.rpgProfile = recordCampaignActCompletion(legacyAct5World.rpgProfile, 'act_4_ashes', 'cinder_seraph').profile;
    launchExpeditionFromCityHub(legacyAct5World, 'act_5_throne', 'LEGACY_ACT5');
    assert.ok(legacyAct5World.runtime.stageGraph !== null && legacyAct5World.runtime.worldRegion === null);
    const legacyAct5Save = captureRunSuspendSave(legacyAct5World, createRunSessionState(), 'save_and_exit', 9500)!;
    assert.equal(legacyAct5Save.activeRegionId, undefined);
    assert.equal(saveRunSuspendSave(legacyAct5Save, store), true);

    const resumedLegacyAct5 = new World(new EventBus<GameEvents>(2), 'FRESH_A5');
    const { ctrl: la5Ctrl, state: la5State } = makeMockController(resumedLegacyAct5, 'title');
    assert.equal(resumeSuspendedRun(la5Ctrl, la5State, store), true);
    assert.equal(resumedLegacyAct5.runtime.stageGraph?.actId, 'act_5_throne');
    assert.equal(resumedLegacyAct5.runtime.worldRegion, null);

    // 10. Connected Act 5 El Trono del Fin suspended save round-trips cleanly with Antesala survivor count & shortcuts
    const act5World = new World(new EventBus<GameEvents>(2), 'ACT5_RESUME');
    act5World.rpgProfile = recordCampaignActCompletion(act5World.rpgProfile, 'act_1_bastion', 'iron_warden').profile;
    act5World.rpgProfile = recordCampaignActCompletion(act5World.rpgProfile, 'act_2_crucible', 'sigil_oracle').profile;
    act5World.rpgProfile = recordCampaignActCompletion(act5World.rpgProfile, 'act_3_veil', 'glass_sovereign').profile;
    act5World.rpgProfile = recordCampaignActCompletion(act5World.rpgProfile, 'act_4_ashes', 'cinder_seraph').profile;
    selectCampaignRoute('el_umbral');
    enterCityHubInWorld(act5World, 'ACT5_RESUME');
    const { ctrl: a5Ctrl, state: a5State } = makeMockController(act5World, 'hub');
    launchExpeditionFromHub(a5Ctrl, a5State, 'act_5_throne');
    act5World.runtime.worldRegion!.unlockedShortcuts.push('shortcut_r1_atrio');
    const act5Save = captureRunSuspendSave(act5World, a5State.session, 'save_and_exit', 10000)!;
    assert.equal(act5Save.activeRegionId, TRONO_REGION_ID);
    assert.equal(act5Save.preview.actId, 'act_5_throne');
    assert.equal(saveRunSuspendSave(act5Save, store), true);

    const resumedAct5 = new World(new EventBus<GameEvents>(2), 'OTHER_A5');
    const { ctrl: ra5Ctrl, state: ra5State } = makeMockController(resumedAct5, 'title');
    assert.equal(resumeSuspendedRun(ra5Ctrl, ra5State, store), true);
    assert.equal(resumedAct5.runtime.worldRegion?.regionId, TRONO_REGION_ID);
    assert.equal(resumedAct5.runtime.worldRegion?.activeSectorId, TRONO_ENTRY_SECTOR_ID);
    assert.equal(resumedAct5.runtime.worldRegion?.act5RouteId, 'el_umbral');
    assert.equal(resumedAct5.runtime.worldRegion?.act5AntesalaSurvivorCount, 1);
    assert.deepEqual(resumedAct5.runtime.worldRegion?.unlockedShortcuts, ['shortcut_r1_atrio']);
  } finally {
    setActiveRegionOverride(null);
    resetWorldSaveV2CacheForTest(null);
  }
});
