import assert from 'node:assert/strict';
import test from 'node:test';
import type { GameController, MpNotice } from '../GameController';
import { answerRadioComm, radioOnHubEntered, radioOnRunStart } from '../controller/controllerRadioComms';
import {
  sceneOnExpeditionStart,
  sceneOnHubEntered,
  skipCurrentScene,
  tickSceneForPhase,
} from '../controller/controllerScenes';
import type { ControllerState } from '../controller/controllerState';
import { beginWorldCampaignExpedition } from '../rpg/campaignAndContracts';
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
  getSceneSnapshot,
  isBlockingSceneActive,
  isSceneActive,
  isSceneHoldingRadio,
  resetSceneRuntimeForTest,
} from './sceneDirector';
import { hasStoryFact } from './storyFacts';

function createHarness(seed = 'SCENE-TEST') {
  const bus = new EventBus<GameEvents>();
  const world = new World(bus, seed);
  const fsm = new RunStateMachine(bus, 'hub');
  const notices: MpNotice[] = [];
  const audioLog: string[] = [];
  const musicStates: string[] = [];
  const ctrl = {
    world,
    bus,
    fsm,
    input: { clearAll: () => undefined },
    loop: { resetAccumulator: () => undefined },
    getSnapshot: () => world.buildHudSnapshot(fsm.phase, false, 0, false),
    audio: {
      playRadioBreath: (s: string) => audioLog.push(`breath:${s}`),
      playRadioComm: (s: string) => audioLog.push(`voice:${s}`),
      playRadioKnock: (m = 'live') => audioLog.push(`knock:${m}`),
      stopRadioAudio: () => audioLog.push('stop_radio'),
      setMusicState: (mode: string) => musicStates.push(mode),
    },
  } as unknown as GameController;
  const state = {
    subscribers: new Set(),
    fxBuffer: [],
    noticeListeners: new Set([(n: MpNotice) => { notices.push(n); }]),
    radio: { playedThisRun: [], lastCommId: null, echoSignalSent: false, pendingReturn: null },
  } as unknown as ControllerState;
  return { world, fsm, ctrl, state, notices, audioLog, musicStates };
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
  assert.equal(musicStates.at(-1), 'explore');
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
