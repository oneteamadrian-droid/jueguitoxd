import assert from 'node:assert/strict';
import test from 'node:test';
import type { GameController, MpNotice } from '../GameController';
import { answerRadioComm, radioOnHubEntered, radioOnRunStart } from '../controller/controllerRadioComms';
import {
  sceneOnExpeditionStart,
  sceneOnHubEntered,
  skipCurrentScene,
  startControllerScene,
  tickSceneForPhase,
} from '../controller/controllerScenes';
import type { ControllerState } from '../controller/controllerState';
import { createLampPanel } from '../../data/roomLight';
import {
  ACT1_COMPUERTA_ORDER_SCENE,
  MARAS_TABLE_OPENING_SCENE,
  type SceneDef,
} from '../../data/scenes';
import { beginWorldCampaignExpedition } from '../rpg/campaignAndContracts';
import { createSquadAllyEntity } from '../../systems/squadAllySystem';
import { createSquadAllyWound } from '../../systems/squadAllyTypes';
import {
  createDefaultWorldSaveV2,
  getNarrativeMemory,
  resetWorldSaveV2CacheForTest,
  updateNarrativeMemory,
} from '../save/worldSaveStore';
import type { GameEvents } from '../types';
import { World } from '../World';
import { EventBus } from '../../engine/EventBus';
import { RunStateMachine } from '../RunStateMachine';
import {
  getActiveSceneCameraFrame,
  getSceneSnapshot,
  isBlockingSceneActive,
  isSceneActive,
  isSceneHoldingRadio,
  resetSceneRuntimeForTest,
  skipActiveScene,
  startCustomScene,
  stepActiveScene,
} from './sceneDirector';
import {
  SCENE_MODE_LIMITS_MS,
  validateSceneDurationBudget,
} from './sceneStageCues';
import { hasStoryFact } from './storyFacts';

function createHarness(seed = 'SCENE-TEST') {
  const bus = new EventBus<GameEvents>();
  const world = new World(bus, seed);
  const fsm = new RunStateMachine(bus, 'hub');
  const notices: MpNotice[] = [];
  const audioLog: string[] = [];
  const musicStates: string[] = [];
  const silenceCalls: Array<{ actId: string; reason: string }> = [];
  const ctrl = {
    world,
    bus,
    fsm,
    camera: { zoom: 1.32, setZoom: (z: number) => audioLog.push(`cam_zoom:${z}`) },
    input: { clearAll: () => undefined, clearTaps: () => undefined },
    loop: { resetAccumulator: () => undefined },
    getSnapshot: () => world.buildHudSnapshot(fsm.phase, false, 0, false),
    audio: {
      playRadioBreath: (s: string) => audioLog.push(`breath:${s}`),
      playRadioComm: (s: string) => audioLog.push(`voice:${s}`),
      playRadioKnock: (m = 'live') => audioLog.push(`knock:${m}`),
      stopRadioAudio: () => audioLog.push('stop_radio'),
      playLampsDie: () => audioLog.push('lamps_die'),
      setMusicState: (mode: string) => musicStates.push(mode), playHomeMusic: () => musicStates.push('home'),
      triggerActSilence: (actId: string, reason: string) => {
        silenceCalls.push({ actId, reason });
        return true;
      },
    },
  } as unknown as GameController;
  const state = {
    subscribers: new Set(),
    fxBuffer: [],
    noticeListeners: new Set([(n: MpNotice) => { notices.push(n); }]),
    radio: { playedThisRun: [], lastCommId: null, echoSignalSent: false, pendingReturn: null },
  } as unknown as ControllerState;
  return { world, fsm, ctrl, state, notices, audioLog, musicStates, silenceCalls };
}

test('1) Opening (Mara table) does not repeat once intro.seen is saved or on saves with completed runs', () => {
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(1));
  const { world, ctrl, state, audioLog } = createHarness('SCENE-OPEN');

  // Fresh solo save: Mara's Table opening triggers, plays breath before light, persists intro.seen on completion.
  assert.equal(sceneOnHubEntered(ctrl, state), true);
  assert.equal(getSceneSnapshot(world).sceneId, 'maras_table_opening');
  assert.equal(getSceneSnapshot(world).lightLevel, 0);
  tickSceneForPhase(ctrl, 0.4);
  assert.ok(audioLog.includes('breath:mara'), 'Mara breathes in darkness before light fades in');

  // Step through light fade + knock + remaining lines to completion.
  tickSceneForPhase(ctrl, 1.0);
  tickSceneForPhase(ctrl, 1.5);
  assert.equal(getSceneSnapshot(world).awaitingKnock, true);
  assert.equal(answerRadioComm(ctrl, state), true);
  for (let i = 0; i < 40; i++) tickSceneForPhase(ctrl, 0.5);
  assert.equal(isSceneActive(world), false);
  assert.equal(hasStoryFact(getNarrativeMemory(), 'intro.seen'), true);

  // Second Hub entry must NOT repeat once intro.seen is saved.
  assert.equal(sceneOnHubEntered(ctrl, state), false);
  assert.equal(isSceneActive(world), false);

  // Existing save with completed runs (even without intro.seen) also skips Opening automatically.
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(2));
  updateNarrativeMemory({ runsCompleted: 1 });
  assert.equal(sceneOnHubEntered(ctrl, state), false);
  assert.equal(isSceneActive(world), false);

  resetSceneRuntimeForTest(world);
  resetWorldSaveV2CacheForTest(null);
});

test('2) Act 1 Roll Call is skipped if Ilsa or Teo is in fallenAllies', () => {
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(1));
  const { world, fsm, ctrl, state } = createHarness('SCENE-ROLLCALL-FALL');
  beginWorldCampaignExpedition(world, 'act_1_bastion', 'balanced_vanguard');
  fsm.forceSet('playing');

  updateNarrativeMemory({ fallenAllies: ['ilsa'] });
  assert.equal(sceneOnExpeditionStart(ctrl, state), false);
  assert.equal(isSceneActive(world), false);

  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(2));
  updateNarrativeMemory({ fallenAllies: ['teo'] });
  assert.equal(sceneOnExpeditionStart(ctrl, state), false);
  assert.equal(isSceneActive(world), false);

  // With neither fallen and act1.rollcall.heard unset, Roll Call starts live in-combat without pausing.
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(3));
  assert.equal(sceneOnExpeditionStart(ctrl, state), true);
  assert.equal(getSceneSnapshot(world).sceneId, 'act1_roll_call');
  assert.equal(isBlockingSceneActive(world), false);
  assert.equal(fsm.phase, 'playing');

  // Knocking during Roll Call never sets echo.answered.
  for (let i = 0; i < 10; i++) tickSceneForPhase(ctrl, 0.5);
  answerRadioComm(ctrl, state);
  assert.equal(hasStoryFact(getNarrativeMemory(), 'echo.answered'), false);

  resetSceneRuntimeForTest(world);
  resetWorldSaveV2CacheForTest(null);
});

test('3) Skipping an active scene cleanly restores playable state, persists fact, and unblocks radio', () => {
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(1));
  const { world, fsm, ctrl, state, notices, audioLog, musicStates } = createHarness('SCENE-SKIP');

  // Skip Mara's Table opening: clears blocking state, restores Hub music, persists intro.seen, unblocks radio.
  assert.equal(sceneOnHubEntered(ctrl, state), true);
  assert.equal(isBlockingSceneActive(world), true);
  assert.equal(isSceneHoldingRadio(world), true);
  assert.equal(skipCurrentScene(ctrl), true);
  assert.ok(audioLog.includes('stop_radio'), 'skipping a scene stops active/scheduled radio audio');
  assert.equal(isSceneActive(world), false);
  assert.equal(isBlockingSceneActive(world), false);
  assert.equal(isSceneHoldingRadio(world), false);
  assert.equal(fsm.phase, 'hub');
  assert.equal(musicStates.at(-1), 'home');
  assert.equal(hasStoryFact(getNarrativeMemory(), 'intro.seen'), true);

  // Skip Post-Death Wake-Up: restores Hub and unblocks queued hub_return_death radio line.
  state.radio.pendingReturn = { trigger: 'hub_return_death', act: 1 };
  assert.equal(sceneOnHubEntered(ctrl, state), true);
  assert.equal(getSceneSnapshot(world).sceneId, 'post_death_wakeup');
  radioOnHubEntered(ctrl, state);
  assert.equal(notices.some((n) => n.kind === 'radio'), true, 'radio line queued while wake-up holds radio');
  assert.equal(isSceneHoldingRadio(world), true);
  assert.equal(skipCurrentScene(ctrl), true);
  assert.equal(isSceneHoldingRadio(world), false);
  assert.equal(isBlockingSceneActive(world), false);
  assert.equal(fsm.phase, 'hub');

  // Skip Act 1 Roll Call: persists act1.rollcall.heard, unblocks queued act_entry radio, stays playing.
  notices.length = 0;
  beginWorldCampaignExpedition(world, 'act_1_bastion', 'balanced_vanguard');
  fsm.forceSet('playing');
  assert.equal(sceneOnExpeditionStart(ctrl, state), true);
  radioOnRunStart(ctrl, state);
  assert.equal(notices.some((n) => n.kind === 'radio'), true);
  assert.equal(isSceneHoldingRadio(world), true);
  assert.equal(skipCurrentScene(ctrl), true);
  assert.equal(isSceneActive(world), false);
  assert.equal(isSceneHoldingRadio(world), false);
  assert.equal(fsm.phase, 'playing');
  assert.equal(hasStoryFact(getNarrativeMemory(), 'act1.rollcall.heard'), true);

  resetSceneRuntimeForTest(world);
  resetWorldSaveV2CacheForTest(null);
});

test('4) Upgraded stage cues emit camera, actors, lamps, and audioState/silence cleanly and honor duration budgets', () => {
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(1));
  const { world, fsm, ctrl, state, audioLog, musicStates, silenceCalls } = createHarness('SCENE-STAGE');
  beginWorldCampaignExpedition(world, 'act_1_bastion', 'balanced_vanguard');
  fsm.forceSet('playing');
  world.room.lightKind = 'cambia';
  world.room.lampPanel = createLampPanel(400, 200);
  world.runtime.squadAlly = {
    assignedAllyId: 'ilsa',
    activeAlly: createSquadAllyEntity('ilsa', 180, 180),
    wound: createSquadAllyWound(),
    pendingCharges: [],
    decision: 'pending',
    decisionPromptPending: false,
    sacrificeDamageBonusPct: 0,
    preserveCooldownMult: 1,
  };

  // Validate VISION.md mode duration budgets on catalog scenes.
  const openBudget = validateSceneDurationBudget(MARAS_TABLE_OPENING_SCENE);
  assert.equal(openBudget.stageMode, 'cinematic');
  assert.equal(openBudget.ok, true);
  assert.ok(openBudget.durationMs <= SCENE_MODE_LIMITS_MS.cinematic);

  const gateBudget = validateSceneDurationBudget(ACT1_COMPUERTA_ORDER_SCENE);
  assert.equal(gateBudget.stageMode, 'framing');
  assert.equal(gateBudget.ok, true);
  assert.ok(gateBudget.durationMs <= SCENE_MODE_LIMITS_MS.framing);

  const stagedDef: SceneDef = {
    id: 'act1_compuerta_order',
    mode: 'framing',
    stageMode: 'framing',
    soloOnly: false,
    blocksGameplay: false,
    holdsRadio: true,
    factOnComplete: 'act1.rollcall.heard',
    camera: { targetX: 520, targetY: 310, zoom: 1.16, lerpSec: 0.5 },
    actors: [{ id: 'ilsa', x: 540, y: 310, facing: Math.PI, gesture: 'hold_bulkhead' }],
    lamps: 'dim',
    audioState: 'terror',
    steps: [
      { kind: 'line', id: 'stage_1', speaker: 'kael', text: 'Cierre la compuerta. Es una orden.', durationMs: 1200 },
      { kind: 'silence', durationMs: 1000, lamps: 'extinguish_wave', audioState: 'silence' },
      { kind: 'line', id: 'stage_2', speaker: 'kael', text: 'Es una orden mía.', durationMs: 1200, lamps: 'out', audioState: 'loss' },
    ],
  };

  assert.equal(startControllerScene(ctrl, state, stagedDef), true);
  const snap0 = getSceneSnapshot(world);
  assert.equal(snap0.stageMode, 'framing');
  assert.equal(snap0.skippable, true);
  assert.equal(snap0.cameraCue?.targetX, 520);
  assert.equal(snap0.lampCue, 'dim');
  assert.equal(snap0.audioState, 'terror');
  assert.equal(musicStates.at(-1), 'terror');
  assert.equal(world.runtime.squadAlly.activeAlly?.x, 540);
  assert.equal(world.room.lightKind, 'penumbra');

  // Camera framing smoothly lerps from 0 -> 1 over lerpSec (0.5 s).
  tickSceneForPhase(ctrl, 0.25);
  const midCam = getActiveSceneCameraFrame(world, 100, 100, 1.32);
  assert.ok(midCam && Math.abs(midCam.weight - 0.5) < 0.05);

  // Advance into step 2 (`extinguish_wave` + `silence` -> calls triggerActSilence & playLampsDie).
  tickSceneForPhase(ctrl, 1.0);
  const snap1 = getSceneSnapshot(world);
  assert.equal(snap1.lampCue, 'extinguish_wave');
  assert.equal(snap1.audioState, 'silence');
  assert.equal(world.room.lampPanel.state, 'failing');
  assert.equal(silenceCalls.length, 1);
  assert.equal(silenceCalls[0]?.actId, 'act_1_bastion');
  assert.ok(audioLog.includes('lamps_die'));

  // Advance into step 3 (`out` + `loss`).
  tickSceneForPhase(ctrl, 1.1);
  assert.equal(world.room.lampPanel.state, 'off');
  assert.equal(musicStates.at(-1), 'loss');

  resetSceneRuntimeForTest(world);
  resetWorldSaveV2CacheForTest(null);
});

test('5) CRITICAL INVARIANT: skipping ANY scene ALWAYS persists factOnComplete / storyFact', () => {
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(1));
  const { world } = createHarness('SCENE-SKIP-INVARIANT');
  const noopEffects = {
    playBreath: () => undefined,
    playVoice: () => undefined,
    playKnock: () => undefined,
  };

  // Scene using `factOnComplete` + `storyFact` (mode: cinematic).
  const cinematicWithFacts: SceneDef = {
    id: 'maras_table_opening',
    mode: 'cinematic',
    soloOnly: false,
    blocksGameplay: true,
    holdsRadio: true,
    factOnComplete: 'intro.seen',
    storyFact: 'act1.rollcall.heard',
    steps: [
      { kind: 'line', id: 'skip_inv_1', speaker: 'mara', text: 'Despierta.', durationMs: 5000 },
    ],
  };

  assert.equal(startCustomScene(world, cinematicWithFacts, noopEffects), true);
  assert.equal(getSceneSnapshot(world).skippable, true);
  assert.equal(hasStoryFact(getNarrativeMemory(), 'intro.seen'), false);
  assert.equal(hasStoryFact(getNarrativeMemory(), 'act1.rollcall.heard'), false);

  // Skip immediately before step finishes -> BOTH facts MUST be written.
  assert.equal(skipActiveScene(world), true);
  assert.equal(isSceneActive(world), false);
  assert.equal(hasStoryFact(getNarrativeMemory(), 'intro.seen'), true);
  assert.equal(hasStoryFact(getNarrativeMemory(), 'act1.rollcall.heard'), true);

  // Also verify normal completion writes `storyFact` identically.
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(2));
  assert.equal(startCustomScene(world, cinematicWithFacts, noopEffects), true);
  stepActiveScene(world, 6.0);
  assert.equal(isSceneActive(world), false);
  assert.equal(hasStoryFact(getNarrativeMemory(), 'intro.seen'), true);
  assert.equal(hasStoryFact(getNarrativeMemory(), 'act1.rollcall.heard'), true);

  resetSceneRuntimeForTest(world);
  resetWorldSaveV2CacheForTest(null);
});
