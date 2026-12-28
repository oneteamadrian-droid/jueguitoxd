import assert from 'node:assert/strict';
import test from 'node:test';
import type { GameController, MpNotice } from '../core/GameController';
import {
  answerRadioComm,
  bindRadioCommEvents,
  presentRadioComm,
  radioOnActCleared,
  radioOnDefeat,
  radioOnHubEntered,
  radioOnOathTaken,
  radioOnRunStart,
} from '../core/controller/controllerRadioComms';
import type { ControllerState } from '../core/controller/controllerState';
import { createDefaultNarrativeMemory, type NarrativeMemory } from '../core/narrative/narrativeMemory';
import { beginWorldCampaignExpedition } from '../core/rpg/campaignAndContracts';
import type { RunSaveStorageLike } from '../core/save/runSaveTypes';
import {
  createDefaultWorldSaveV2,
  getNarrativeMemory,
  loadWorldSaveV2,
  resetWorldSaveV2CacheForTest,
  updateNarrativeMemory,
} from '../core/save/worldSaveStore';
import { WORLD_SAVE_STORAGE_KEY } from '../core/save/worldSaveTypes';
import type { GameEvents } from '../core/types';
import { World } from '../core/World';
import { HUB_NPCS } from '../data/hubNpcs';
import { RADIO_COMMS, RADIO_COMMS_MAP, RADIO_SPEAKER_IDS, RADIO_SPEAKERS, type RadioSpeakerId, type RadioTrigger } from '../data/radioCommsCatalog';
import { AudioEngine } from '../engine/AudioEngine';
import { buildRadioCommSteps, getRadioBreathTiming } from '../engine/audio/sfxRadioComms';
import { EventBus } from '../engine/EventBus';
import { createEnemy } from '../entities/Enemy';
import { advanceRadioQueue, EMPTY_RADIO_QUEUE, enqueueRadioComm, selectRadioComm, type RadioRunLog } from './radioComms';

const memStore = (): RunSaveStorageLike => {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); }, removeItem: (k) => { m.delete(k); } };
};
const freshLog = (): RadioRunLog => ({ playedThisRun: [], lastCommId: null });

function pick(
  trigger: RadioTrigger,
  opts: { act?: number; riftPressure?: number; memory?: Partial<NarrativeMemory>; log?: RadioRunLog; replyTo?: RadioSpeakerId | null } = {},
): string | null {
  return selectRadioComm({
    trigger,
    act: opts.act ?? 1,
    riftPressure: opts.riftPressure ?? 0,
    memory: { ...createDefaultNarrativeMemory(), ...opts.memory },
    log: opts.log ?? freshLog(),
    replyTo: opts.replyTo,
  })?.id ?? null;
}

test('NarrativeMemory: pre-existing saves load with defaults, corrupt fields are repaired, updates persist', () => {
  const store = memStore();
  const legacy: Record<string, unknown> = { ...createDefaultWorldSaveV2(10), securedShards: 77 };
  delete legacy.narrativeMemory;
  store.setItem(WORLD_SAVE_STORAGE_KEY, JSON.stringify(legacy));
  assert.equal(loadWorldSaveV2(store).securedShards, 77);
  assert.deepEqual(loadWorldSaveV2(store).narrativeMemory, createDefaultNarrativeMemory());

  updateNarrativeMemory({ seenCommsIds: ['mara_first_death'], lastDeathCause: 'boss:iron_warden', lastDeathAct: 2 }, store);
  updateNarrativeMemory({ oathsTakenCount: 3, runsCompleted: 1, highestRiftPressureSeen: 4 }, store);
  assert.deepEqual(loadWorldSaveV2(store).narrativeMemory, {
    seenCommsIds: ['mara_first_death'], lastDeathCause: 'boss:iron_warden', lastDeathAct: 2,
    runsCompleted: 1, oathsTakenCount: 3, highestRiftPressureSeen: 4, savedAllies: [], fallenAllies: [], bandagedAllies: [],
    facts: [], knownNames: [], restedNames: [], notebookOutings: 0, notebookPagesRead: 0,
  });
  assert.equal(loadWorldSaveV2(store).securedShards, 77);

  const corrupt = {
    ...legacy,
    narrativeMemory: { seenCommsIds: ['a', 'a', 5, ' '], lastDeathCause: 9, lastDeathAct: -3, runsCompleted: 'x', oathsTakenCount: 2.8 },
  };
  store.setItem(WORLD_SAVE_STORAGE_KEY, JSON.stringify(corrupt));
  assert.deepEqual(loadWorldSaveV2(store).narrativeMemory, { ...createDefaultNarrativeMemory(), seenCommsIds: ['a'], oathsTakenCount: 2 });
});

test('selectRadioComm: priority, act, once, cooldown and Rift Pressure gates', () => {
  assert.equal(pick('act_entry', { act: 1 }), 'kael_act1_entry');
  assert.equal(pick('act_entry', { act: 4 }), 'kael_act4_entry');
  assert.equal(pick('hub_return_death'), 'mara_first_death');

  // once: a line stored in the save never returns, and the next eligible one takes over
  const seen = { seenCommsIds: ['mara_first_death'] };
  assert.equal(pick('hub_return_death', { memory: { ...seen, lastDeathCause: 'boss:iron_warden' } }), 'kael_death_by_boss');
  assert.equal(pick('hub_return_death', { memory: { ...seen, lastDeathCause: 'sniper' } }), 'mara_death_repeat');

  // cooldown: neither the last line heard nor anything already played this run
  assert.equal(pick('hub_return_death', { memory: seen, log: { playedThisRun: [], lastCommId: 'mara_death_repeat' } }), 'orin_death_repeat');
  assert.equal(pick('boss_entry', { log: { playedThisRun: ['kael_boss_entry', 'orin_boss_entry'], lastCommId: null } }), null);

  // each tier announces only its own rule, even when lower tiers were never heard
  assert.equal(pick('rift_pressure', { riftPressure: 0 }), null);
  assert.deepEqual([1, 2, 3, 4, 5].map((p) => pick('rift_pressure', { riftPressure: p })), ['kael_pressure_1', 'orin_pressure_2', 'mara_pressure_3', 'kael_pressure_4', 'kael_pressure_4']);
  assert.equal(pick('rift_pressure', { riftPressure: 4, memory: { seenCommsIds: ['kael_pressure_4'] } }), null);

  for (const p of [0, 1]) assert.equal(pick('echo_signal', { riftPressure: p }), null);
  for (const p of [2, 3, 4]) assert.equal(RADIO_COMMS_MAP[pick('echo_signal', { riftPressure: p }) ?? '']?.speaker, 'echo');
  // Canon: the Echo stops lying after act 2, so its old lies never play later.
  assert.equal(RADIO_COMMS_MAP[pick('echo_signal', { act: 2, riftPressure: 3 }) ?? '']?.speaker, 'echo');
  for (const act of [3, 4, 5]) assert.equal(pick('echo_signal', { act, riftPressure: 4 }), null);
});

test('catalog: at least 20 unique Spanish lines within the word cap, and Hub identities are reused', () => {
  assert.ok(RADIO_COMMS.length >= 20);
  assert.equal(new Set(RADIO_COMMS.map((c) => c.id)).size, RADIO_COMMS.length);
  for (const c of RADIO_COMMS) {
    assert.ok(RADIO_SPEAKER_IDS.includes(c.speaker), c.id);
    const words = c.text.trim().split(/\s+/).length;
    assert.ok(words >= 4 && words <= 18, `${c.id}: ${words} words`);
  }
  for (const s of RADIO_SPEAKER_IDS) assert.ok(RADIO_COMMS.some((c) => c.speaker === s), s);
  for (const act of [1, 2, 3, 4, 5]) assert.ok(RADIO_COMMS.some((c) => c.trigger === 'act_entry' && c.act === act));
  assert.equal(RADIO_SPEAKERS.kael.name, HUB_NPCS.find((n) => n.id === 'npc_kael')?.name);
  assert.equal(RADIO_SPEAKERS.orin.name, HUB_NPCS.find((n) => n.id === 'npc_orin')?.name);
});

test('queue holds two waiting lines and drops the oldest; audio is click + 3-4 blips + tail with music ducked', () => {
  const [a, b, c, d] = RADIO_COMMS;
  let q = advanceRadioQueue(enqueueRadioComm(EMPTY_RADIO_QUEUE, a));
  for (const comm of [a, b, b, c, d]) q = enqueueRadioComm(q, comm);
  assert.equal(q.active, a);
  assert.deepEqual(q.pending, [c, d]);
  assert.equal(advanceRadioQueue(advanceRadioQueue(advanceRadioQueue(q))).active, null);

  for (const s of RADIO_SPEAKER_IDS) {
    const steps = buildRadioCommSteps(s);
    assert.equal(steps[0].atMs, 0);
    assert.ok(steps.length >= 6 && steps.length <= 7, s);
  }
  const audio = new AudioEngine();
  const before = audio.getCurrentMixGains().music;
  audio.playRadioComm('echo');
  assert.ok(audio.getCurrentMixGains().music < before);
});

test('living speakers have a breath step between click and voice while echo does not', () => {
  for (const s of RADIO_SPEAKER_IDS) {
    const steps = buildRadioCommSteps(s);
    const breathSteps = steps.filter((step) => step.kind === 'breath');
    const firstVoice = steps.find((step) => step.kind === 'voice');
    const timing = getRadioBreathTiming(s);
    assert.ok(firstVoice, s);
    assert.ok(timing.durationMs >= 300 && timing.durationMs <= 450, s);
    if (s === 'echo') {
      assert.equal(breathSteps.length, 0, 'echo must never breathe');
      assert.equal(timing.breathes, false);
      assert.equal(firstVoice.atMs, timing.voiceStartMs, 'echo keeps the same silent gap timeline');
    } else {
      assert.equal(breathSteps.length, 1, `${s} must have one breath step`);
      assert.equal(timing.breathes, true);
      assert.ok(breathSteps[0].atMs > steps[0].atMs && breathSteps[0].atMs < firstVoice.atMs, s);
    }
  }
});

test('knock_reply respects replyTo and required story facts', () => {
  assert.equal(pick('knock_reply', { replyTo: 'kael' }), 'kael_knock_reply');
  assert.equal(pick('knock_reply', { replyTo: 'mara' }), 'mara_knock_reply');
  assert.equal(pick('knock_reply', { replyTo: 'orin' }), 'orin_knock_reply');
  assert.equal(pick('knock_reply', { replyTo: 'ilsa' }), null);
  assert.equal(pick('knock_reply', { replyTo: 'teo' }), null);
  assert.equal(pick('knock_reply', { replyTo: 'echo' }), null, 'echo warning requires echo.answered');
  assert.equal(
    pick('knock_reply', { replyTo: 'echo', memory: { facts: ['echo.answered'] } }),
    'mara_echo_knock_warning',
  );
  assert.equal(
    pick('knock_reply', { replyTo: 'kael', memory: { seenCommsIds: ['kael_knock_reply'] } }),
    null,
    'knock_reply lines are once-only',
  );
});

test('the camp speaks of Reyes only once she has fallen, and a line may say how long it lasts', () => {
  const seenCommsIds = ['mara_first_death'];
  assert.notEqual(pick('hub_return_death', { memory: { seenCommsIds } }), 'kael_reyes_fallen');
  assert.equal(pick('hub_return_death', { memory: { seenCommsIds, facts: ['act1.reyes.fallen', 'act1.truce.watched'] } }), 'kael_reyes_fallen');
  assert.notEqual(pick('hub_return_death', { memory: { seenCommsIds: [...seenCommsIds, 'kael_reyes_fallen'], facts: ['act1.reyes.fallen'] } }), 'kael_reyes_fallen');

  assert.equal(RADIO_COMMS_MAP.kael_act1_entry.visibleMs, undefined);
  for (const c of RADIO_COMMS) assert.ok(c.visibleMs === undefined || (c.visibleMs >= 2000 && c.visibleMs < 4500), c.id);
  for (const id of ['teo_truce_rise', 'ilsa_truce_rise', 'kael_truce_rise']) assert.equal(RADIO_COMMS_MAP[id].visibleMs, 2800);
});

test('Kael mentions the corrected report once, after his line about writing it', () => {
  const facts = ['act1.reyes.fallen', 'act1.reyes.report.corrected'];
  const heard = ['mara_first_death', 'kael_reyes_fallen'];
  assert.notEqual(pick('hub_return_death', { memory: { seenCommsIds: heard, facts: ['act1.reyes.fallen'] } }), 'kael_reyes_corrected');
  assert.equal(pick('hub_return_death', { memory: { seenCommsIds: ['mara_first_death'], facts } }), 'kael_reyes_fallen');
  assert.equal(pick('hub_return_death', { memory: { seenCommsIds: heard, facts } }), 'kael_reyes_corrected');
  assert.notEqual(pick('hub_return_death', { memory: { seenCommsIds: [...heard, 'kael_reyes_corrected'], facts } }), 'kael_reyes_corrected');
});

test('the minute both armies fight together has one line for Ilsa, one for Teo and one for whoever is alone', () => {
  const line = (ally: 'ilsa' | 'teo' | null): string | undefined => selectRadioComm({
    trigger: 'act1_truce_together', act: 1, riftPressure: 0, memory: createDefaultNarrativeMemory(), log: freshLog(), ally,
  })?.text;
  assert.equal(line('ilsa'), 'Espalda con espalda. Ya los odiaré mañana.');
  assert.equal(line('teo'), 'Nos cubren. La Marea nos está cubriendo. ¿Quién se lo cuenta a Kael?');
  assert.equal(line(null), 'Cuento más fusiles que soldados nuestros. No voy a preguntar de quién son.');
  for (const id of ['ilsa_truce_together', 'teo_truce_together', 'kael_truce_together']) assert.equal(RADIO_COMMS_MAP[id].visibleMs, 2800);
});

test('answering the same radio line twice does nothing the second time', () => {
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(1));
  const bus = new EventBus<GameEvents>();
  const world = new World(bus, 'RADIO-KNOCK');
  const notices: MpNotice[] = [];
  const knocks: string[] = [];
  const ctrl = {
    world,
    bus,
    audio: {
      playRadioComm: () => undefined,
      playRadioKnock: (mode = 'live') => knocks.push(mode),
    },
  } as unknown as GameController;
  const state = {
    noticeListeners: new Set([(n: MpNotice) => { notices.push(n); }]),
    radio: { playedThisRun: [], lastCommId: null, echoSignalSent: false, pendingReturn: null },
  } as unknown as ControllerState;

  const drain = (): string[] => notices.splice(0).map((n) => (n.kind === 'radio' ? n.comm.id : n.kind));

  // Without a card on screen, knocking does nothing.
  assert.equal(answerRadioComm(ctrl, state), false);
  assert.deepEqual(knocks, []);
  assert.deepEqual(drain(), []);

  presentRadioComm(ctrl, state, 'kael_act1_entry');
  assert.equal(answerRadioComm(ctrl, state), true);
  assert.equal(answerRadioComm(ctrl, state), false, 'second knock on same line is ignored');
  assert.deepEqual(knocks, ['live']);
  assert.deepEqual(drain(), ['radio_knock', 'kael_knock_reply']);

  // Answering echo once triggers live knock, muffled echo return, echo.answered fact and Mara warning; second press does nothing.
  knocks.length = 0;
  presentRadioComm(ctrl, state, 'echo_false_kael');
  assert.equal(answerRadioComm(ctrl, state), true);
  assert.equal(answerRadioComm(ctrl, state), false);
  assert.deepEqual(knocks, ['live', 'echo_return']);
  assert.deepEqual(getNarrativeMemory().facts, ['echo.answered']);
  assert.deepEqual(drain(), ['radio_knock', 'mara_echo_knock_warning']);
  resetWorldSaveV2CacheForTest(null);
});

test('controller flow: launch, Echo, defeat, Hub, oath and act clear drive lines and memory', () => {
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(1));
  const bus = new EventBus<GameEvents>();
  const world = new World(bus, 'RADIO-FLOW');
  const notices: MpNotice[] = [];
  const spoken: string[] = [];
  const ctrl = { world, bus, audio: { playRadioComm: (s: string) => spoken.push(s) } } as unknown as GameController;
  const state = {
    noticeListeners: new Set([(n: MpNotice) => { notices.push(n); }]),
    radio: { playedThisRun: [], lastCommId: null, echoSignalSent: false, pendingReturn: null },
  } as unknown as ControllerState;
  const drain = (): string[] => notices.splice(0).map((n) => (n.kind === 'radio' ? n.comm.id : n.kind));
  bindRadioCommEvents(ctrl, state);

  beginWorldCampaignExpedition(world, 'act_1_bastion', 'balanced_vanguard');
  world.runtime.crucible = null;
  resetWorldSaveV2CacheForTest({ ...createDefaultWorldSaveV2(1), riftPressure: 2 });
  radioOnRunStart(ctrl, state);
  assert.deepEqual(drain(), ['kael_act1_entry', 'orin_pressure_2']);
  assert.equal(getNarrativeMemory().highestRiftPressureSeen, 2);

  // A chosen line only counts as heard once the overlay puts it on air.
  assert.deepEqual(getNarrativeMemory().seenCommsIds, []);
  presentRadioComm(ctrl, state, 'kael_act1_entry');
  assert.deepEqual(getNarrativeMemory().seenCommsIds, ['kael_act1_entry']);
  assert.deepEqual(spoken, ['kael']);

  for (const roomNumber of [1, 2]) bus.emit('roomCleared', { roomNumber, floorNumber: 1, isBossRoom: false });
  assert.deepEqual(drain(), ['echo_false_kael'], 'one Echo signal per run');

  world.enemies = [createEnemy(world.allocId(), 'sniper', { x: world.player.x + 90, y: world.player.y }, 1, world.rngs.ai)];
  radioOnDefeat(ctrl, state);
  assert.equal(getNarrativeMemory().lastDeathCause, 'sniper');
  assert.equal(getNarrativeMemory().lastDeathAct, 1);
  radioOnHubEntered(ctrl, state);
  radioOnHubEntered(ctrl, state);
  assert.deepEqual(drain(), ['radio_flush', 'mara_first_death'], 'a death is commented once');

  radioOnOathTaken(ctrl, state);
  assert.deepEqual(drain(), ['kael_first_oath']);
  assert.equal(getNarrativeMemory().oathsTakenCount, 1);

  radioOnActCleared(ctrl, state);
  radioOnHubEntered(ctrl, state);
  assert.deepEqual(drain(), ['kael_act_cleared']);
  assert.equal(getNarrativeMemory().runsCompleted, 1);

  // Guests never select lines of their own: they only receive the host's.
  world.netRole = 'client';
  radioOnRunStart(ctrl, state);
  assert.deepEqual(drain(), []);
  resetWorldSaveV2CacheForTest(null);
});
