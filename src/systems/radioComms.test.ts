import assert from 'node:assert/strict';
import test from 'node:test';
import type { GameController, MpNotice } from '../core/GameController';
import { returnToTitle } from '../core/controller/controllerActions';
import {
  answerRadioComm,
  bindRadioCommEvents,
  presentRadioComm,
  radioOnActCleared,
  radioOnDefeat,
  radioOnHubEntered,
  radioOnOathTaken,
  radioOnRunStart,
  receiveRadioFx,
  teardownRunRadio,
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
import type { AudioBusContext } from '../engine/audio/audioUtils';
import {
  RADIO_BANDPASS_HIGH_HZ,
  RADIO_BANDPASS_LOW_HZ,
  RADIO_VOICE_PROFILES,
} from '../engine/audio/radioVoiceProfiles';
import {
  buildRadioBreathStep,
  buildRadioCommSteps,
  getRadioBreathTiming,
  RADIO_MUSIC_DUCK_MS,
} from '../engine/audio/sfxRadioComms';
import { SCENES_BY_ID } from '../data/scenes';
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
  for (const id of ['kael_act1_stalk_entry', 'kael_act1_duel_entry', 'kael_act1_duel_pair_entry'] as const) {
    const line = RADIO_COMMS_MAP[id];
    assert.ok(line, id);
    const words = line.text.trim().split(/\s+/).length;
    assert.ok(words <= 12, `${id} must be <= 12 words, got ${words}`);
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
  audio.stopRadioAudio();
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

test('Act 1 story room, Marea, truce and Reyes facts select on both hub_return_death and act_cleared', () => {
  const afterFirstDeath = ['mara_first_death'];
  const pairs: ReadonlyArray<readonly [fact: string, expectedId: string]> = [
    ['story.act1.shared_water', 'kael_story_shared_water'],
    ['story.act1.shot_wounded_sahri', 'kael_story_shot_wounded'],
    ['story.act1.closed_eyes', 'kael_story_closed_eyes'],
    ['story.act1.teo_joke_heard', 'kael_story_teo_joke'],
    ['story.act1.teo_note_kept', 'kael_story_teo_note'],
    ['marea.surrender.shot', 'kael_surrender_shot'],
    ['marea.lamps.relit', 'kael_lamps_relit'],
    ['act1.truce.teru_shot', 'kael_truce_teru_shot'],
    ['act1.truce.watched', 'mara_truce_watched'],
    ['act1.truce.broken', 'kael_truce_broken'],
    ['act1.reyes.fallen', 'kael_reyes_fallen'],
    ['act1.reyes.report.corrected', 'kael_reyes_corrected'],
  ];

  for (const [fact, expectedId] of pairs) {
    assert.equal(
      pick('hub_return_death', { memory: { seenCommsIds: afterFirstDeath, facts: [fact] } }),
      expectedId,
      `${fact} must select ${expectedId} on hub_return_death`,
    );
    assert.equal(
      pick('act_cleared', { memory: { facts: [fact] } }),
      expectedId,
      `${fact} must select ${expectedId} on act_cleared`,
    );
    // once: true prevents repeating on either trigger after being heard once
    assert.notEqual(
      pick('act_cleared', { memory: { seenCommsIds: [expectedId], facts: [fact] } }),
      expectedId,
      `${expectedId} must not repeat on act_cleared once heard`,
    );
    assert.notEqual(
      pick('hub_return_death', { memory: { seenCommsIds: [...afterFirstDeath, expectedId], facts: [fact] } }),
      expectedId,
      `${expectedId} must not repeat on hub_return_death once heard`,
    );
  }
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

test('all 8 radio speakers have valid, mutually distinct voice profiles and deterministic step output', () => {
  const formantKeys = new Set<string>();
  const cadenceKeys = new Set<string>();
  for (const s of RADIO_SPEAKER_IDS) {
    const profile = RADIO_VOICE_PROFILES[s];
    assert.ok(profile, s);
    assert.equal(profile.id, s);
    assert.ok(profile.formantQ >= 3.5 && profile.formantQ <= 6, `${s} formantQ=${profile.formantQ}`);
    assert.ok(profile.squelchClickMs >= 12 && profile.squelchClickMs <= 22, `${s} squelchClickMs=${profile.squelchClickMs}`);
    formantKeys.add(`${profile.formantsHz[0]}/${profile.formantsHz[1]}`);
    cadenceKeys.add(profile.syllables.map((sy) => `${sy.offsetMs}:${sy.durationMs}`).join(','));

    const a = buildRadioCommSteps(s);
    const b = buildRadioCommSteps(s);
    assert.deepEqual(
      a.map(({ play: _p, ...rest }) => rest),
      b.map(({ play: _p, ...rest }) => rest),
      `${s} buildRadioCommSteps must be pure & deterministic`,
    );

    const voiceSteps = a.filter((st) => st.kind === 'voice');
    assert.ok(voiceSteps.length >= 3, s);
    const [minF0, maxF0] = profile.f0RangeHz;
    for (const vs of voiceSteps) {
      assert.ok(vs.voice, s);
      assert.ok(vs.voice.f0StartHz >= minF0 && vs.voice.f0StartHz <= maxF0, `${s} f0Start out of range`);
      assert.ok(vs.voice.f0EndHz >= minF0 && vs.voice.f0EndHz <= maxF0, `${s} f0End out of range`);
      if (s === 'echo') {
        assert.ok(vs.voice.flutterHz > 0 && vs.voice.flutterDepthHz > 0, 'echo must have subtle tape flutter');
      } else {
        assert.equal(vs.voice.flutterHz, 0, `${s} living voice must not have echo flutter`);
        assert.equal(vs.voice.flutterDepthHz, 0, `${s} living voice must not have echo flutter`);
      }
    }
    assert.equal(buildRadioBreathStep(s) !== null, s !== 'echo', s);
  }
  assert.equal(formantKeys.size, RADIO_SPEAKER_IDS.length, 'all 8 speakers must have distinct formant pairs');
  assert.equal(cadenceKeys.size, RADIO_SPEAKER_IDS.length, 'all 8 speakers must have distinct cadences');

  // Echo is flat monotone with rigid uniform spacing.
  const echoSyls = RADIO_VOICE_PROFILES.echo.syllables;
  const echoPitches = echoSyls.flatMap((sy) => [sy.f0StartHz, sy.f0EndHz]);
  assert.ok(Math.max(...echoPitches) - Math.min(...echoPitches) <= 1.5, 'echo must stay flat monotone');
  const echoGaps = echoSyls.slice(1).map((sy, i) => sy.offsetMs - echoSyls[i].offsetMs);
  assert.ok(echoGaps.every((g) => g === echoGaps[0]), 'echo must use rigid uniform spacing');
});

test('posesAs / voiceAs uses 100% of target voice profile (zero echo bleed) while keeping real speaker breath rule', () => {
  for (const target of RADIO_SPEAKER_IDS.filter((id) => id !== 'echo')) {
    const mimic = buildRadioCommSteps('echo', target);
    const real = buildRadioCommSteps(target);
    assert.equal(mimic.some((s) => s.kind === 'breath'), false, `echo posing as ${target} must never breathe`);
    assert.equal(real.some((s) => s.kind === 'breath'), true, `${target} must breathe`);

    assert.deepEqual(mimic.find((s) => s.kind === 'click')?.squelch, real.find((s) => s.kind === 'click')?.squelch);
    assert.deepEqual(mimic.find((s) => s.kind === 'tail')?.tail, real.find((s) => s.kind === 'tail')?.tail);

    const mimicVoice = mimic.filter((s) => s.kind === 'voice');
    const realVoice = real.filter((s) => s.kind === 'voice');
    assert.deepEqual(mimicVoice.map((s) => s.voice), realVoice.map((s) => s.voice));
    const mimicStart = getRadioBreathTiming('echo').voiceStartMs;
    const realStart = getRadioBreathTiming(target).voiceStartMs;
    assert.deepEqual(
      mimicVoice.map((s) => s.atMs - mimicStart),
      realVoice.map((s) => s.atMs - realStart),
      `echo posing as ${target} must copy exact relative cadence`,
    );
    for (const step of mimicVoice) {
      assert.equal(step.voice?.flutterHz, 0);
      assert.equal(step.voice?.flutterDepthHz, 0);
    }
  }
});

test('synthesized phrase durations stay inside RADIO_MUSIC_DUCK_MS and all scene line budgets', () => {
  const phraseEndMs = (speaker: RadioSpeakerId, voiceAs?: RadioSpeakerId): number =>
    Math.max(...buildRadioCommSteps(speaker, voiceAs).map((s) => s.atMs + s.durationMs));

  for (const s of RADIO_SPEAKER_IDS) {
    const end = phraseEndMs(s);
    assert.ok(end <= RADIO_MUSIC_DUCK_MS, `${s} phrase ${end}ms exceeds RADIO_MUSIC_DUCK_MS=${RADIO_MUSIC_DUCK_MS}`);
  }
  assert.ok(phraseEndMs('echo', 'brun') <= RADIO_MUSIC_DUCK_MS);

  for (const scene of Object.values(SCENES_BY_ID)) {
    for (const step of scene.steps) {
      if (step.kind === 'line' || step.kind === 'random_line') {
        const end = phraseEndMs(step.speaker);
        assert.ok(
          end <= step.durationMs,
          `scene ${scene.id} step ${step.id} (${step.speaker}) phrase ${end}ms overlaps ${step.durationMs}ms slot`,
        );
      }
    }
  }
});

test('procedural voice graph stays click-free (no 0 exp ramps), band-limited after soft-clip, and stopRadioAudio cleans up', () => {
  interface FakeNode {
    kind: string;
    type?: string;
    value?: number;
    connections: unknown[];
    disconnected: boolean;
    stopped: boolean;
    started: boolean;
    curve?: Float32Array | null;
    oversample?: string;
    expRampValues: number[];
    connect: (dest: unknown) => void;
    disconnect: () => void;
    start?: () => void;
    stop?: () => void;
    onended?: (() => void) | null;
  }

  const created: FakeNode[] = [];
  const makeParam = (owner: FakeNode) => ({
    value: 0,
    setValueAtTime: () => undefined,
    linearRampToValueAtTime: () => undefined,
    exponentialRampToValueAtTime: (v: number) => { owner.expRampValues.push(v); },
    cancelScheduledValues: () => undefined,
  });
  const makeNode = (kind: string): FakeNode => {
    const node: FakeNode = {
      kind,
      connections: [],
      disconnected: false,
      stopped: false,
      started: false,
      expRampValues: [],
      connect(dest) { this.connections.push(dest); },
      disconnect() { this.disconnected = true; },
    };
    created.push(node);
    return node;
  };

  const fakeCtx = {
    state: 'running',
    currentTime: 1.0,
    createOscillator: () => {
      const n = makeNode('osc');
      return Object.assign(n, {
        type: 'sine',
        frequency: makeParam(n),
        start: () => { n.started = true; },
        stop: () => { n.stopped = true; },
      });
    },
    createBiquadFilter: () => {
      const n = makeNode('biquad');
      return Object.assign(n, { type: 'lowpass', frequency: makeParam(n), Q: makeParam(n) });
    },
    createGain: () => {
      const n = makeNode('gain');
      return Object.assign(n, { gain: makeParam(n) });
    },
    createBufferSource: () => {
      const n = makeNode('bufferSource');
      return Object.assign(n, {
        buffer: null,
        start: () => { n.started = true; },
        stop: () => { n.stopped = true; },
      });
    },
    createWaveShaper: () => {
      const n = makeNode('waveShaper');
      return Object.assign(n, { curve: null, oversample: 'none' });
    },
  } as unknown as AudioContext;

  const sfxDest = makeNode('dest') as unknown as AudioNode;
  const fakeBuffer = { duration: 1.2 } as AudioBuffer;
  const registeredStops: Array<() => void> = [];
  const bus: AudioBusContext = {
    ctx: fakeCtx,
    sfxGain: sfxDest,
    musicGain: null,
    delaySend: null,
    noiseBuffer: fakeBuffer,
    muted: false,
    musicMuted: false,
    registerVoice: (_dur, stopFn) => { registeredStops.push(stopFn); },
  };

  // Run all steps for all 8 speakers + echo-as-brun and verify WebAudio graph invariants.
  for (const [speaker, voiceAs] of [...RADIO_SPEAKER_IDS.map((s) => [s, undefined] as const), ['echo', 'brun'] as const]) {
    const startIdx = created.length;
    const steps = buildRadioCommSteps(speaker, voiceAs);
    for (const step of steps) step.play(bus);
    const slice = created.slice(startIdx);
    const expValues = slice.flatMap((n) => n.expRampValues);
    assert.ok(expValues.length > 0 && expValues.every((v) => v > 0), `${speaker}/${voiceAs} must never pass <= 0 to exponentialRampToValueAtTime`);
    const shapers = slice.filter((n) => n.kind === 'waveShaper');
    assert.ok(shapers.length >= 3, `${speaker} must route syllables through WaveShaper soft-clip`);
    for (const shaper of shapers) {
      assert.ok(shaper.curve && shaper.curve.length >= 64);
      const hp = shaper.connections[0] as FakeNode | undefined;
      const lp = hp?.connections[0] as FakeNode | undefined;
      assert.equal(hp?.type, 'highpass', 'highpass must follow WaveShaper');
      assert.equal(lp?.type, 'lowpass', 'lowpass must follow highpass after WaveShaper');
    }
    const oscTypes = slice.filter((n) => n.kind === 'osc').map((n) => n.type);
    assert.ok(oscTypes.includes('sawtooth') && oscTypes.includes('triangle'), 'syllables must blend sawtooth and triangle');
    const hasFlutterLfo = oscTypes.includes('sine');
    assert.equal(hasFlutterLfo, speaker === 'echo' && !voiceAs, `only raw echo gets flutter LFO (${speaker}/${voiceAs})`);
    assert.ok(RADIO_BANDPASS_LOW_HZ === 350 && RADIO_BANDPASS_HIGH_HZ === 2800);
  }

  // Triggering registered stop callbacks stops all sources and disconnects all radio nodes without touching the bus destination.
  assert.ok(registeredStops.length > 0);
  for (const stop of registeredStops) stop();
  for (const node of created) {
    if (node.kind === 'dest') {
      assert.equal(node.disconnected, false);
      continue;
    }
    if (node.kind === 'osc' || node.kind === 'bufferSource') assert.equal(node.stopped, true);
    assert.equal(node.disconnected, true);
  }

  // AudioEngine.stopRadioAudio() cancels pending timers and stops active radio voices; headless calls never throw.
  const engine = new AudioEngine();
  let stoppedVoices = 0;
  const internals = engine as unknown as {
    ctx: AudioContext | null;
    playerGain: AudioNode | null;
    noiseBuffer: AudioBuffer | null;
    radioTimers: Set<ReturnType<typeof setTimeout>>;
    voiceLimiter: { acquire: (g: string, now: number, dur: number, stop: () => void) => void; activeCount: (g: string, now: number) => number };
  };
  internals.ctx = fakeCtx;
  internals.playerGain = sfxDest;
  internals.noiseBuffer = fakeBuffer;
  engine.playRadioComm('echo', 'brun');
  assert.ok(internals.radioTimers.size > 0, 'future steps scheduled as timers');
  assert.ok(internals.voiceLimiter.activeCount('player_radio', fakeCtx.currentTime * 1000) >= 1, 'opening squelch registered in player_radio');
  internals.voiceLimiter.acquire('player_radio', fakeCtx.currentTime * 1000, 500, () => { stoppedVoices += 1; });
  engine.stopRadioAudio();
  assert.equal(internals.radioTimers.size, 0, 'stopRadioAudio cancels all scheduled radio timers');
  assert.equal(internals.voiceLimiter.activeCount('player_radio', fakeCtx.currentTime * 1000), 0, 'stopRadioAudio clears active radio voices');
  assert.equal(stoppedVoices, 1, 'stopRadioAudio invokes stop callback on active radio voices');

  // Rapid back-to-back playRadioComm calls stopRadioAudio() first, canceling prior timers & active voices.
  engine.playRadioComm('kael');
  const firstTimers = new Set(internals.radioTimers);
  assert.ok(firstTimers.size > 0, 'first transmission schedules future syllable timers');
  stoppedVoices = 0;
  internals.voiceLimiter.acquire('player_radio', fakeCtx.currentTime * 1000, 500, () => { stoppedVoices += 1; });
  engine.playRadioComm('echo', 'brun');
  const expectedSecondDelayed = buildRadioCommSteps('echo', 'brun').filter((s) => s.atMs > 0).length;
  assert.equal(stoppedVoices, 1, 'second playRadioComm stops active radio voices from prior line');
  assert.equal(internals.radioTimers.size, expectedSecondDelayed, 'only second transmission timers remain scheduled');
  for (const oldTimer of firstTimers) {
    assert.equal(internals.radioTimers.has(oldTimer), false, 'prior transmission timer was cancelled');
  }
  engine.stopRadioAudio();
  assert.equal(internals.radioTimers.size, 0, 'stopRadioAudio cancels all scheduled radio timers');
  assert.equal(internals.voiceLimiter.activeCount('player_radio', fakeCtx.currentTime * 1000), 0, 'stopRadioAudio clears active radio voices');

  // Headless no-AudioContext safety.
  const headless = new AudioEngine();
  for (const s of RADIO_SPEAKER_IDS) {
    headless.playRadioBreath(s);
    headless.playRadioComm(s);
  }
  headless.playRadioComm('echo', 'brun');
  headless.playRadioKnock('live');
  headless.playRadioKnock('echo_return');
  headless.stopRadioAudio();
});

test('teardownRunRadio, returnToTitle, and guest radio_flush cancel active radio audio cleanly', () => {
  const world = new World(new EventBus<GameEvents>(), 'RADIO-TEARDOWN');
  const notices: string[] = [];
  let radioStops = 0;
  const state = {
    noticeListeners: new Set([(n: MpNotice) => { if (n.kind === 'radio_flush') notices.push(n.kind); }]),
    fxBuffer: [],
    radio: { playedThisRun: [], echoSignalSent: false, pendingReturn: null, activeCommId: 'kael_1', activeCommVisible: true, activeCommAnswered: false },
    pausedFromPhase: 'playing',
    subscribers: new Set(),
  } as unknown as ControllerState;
  const ctrl = {
    world,
    audio: {
      stopRadioAudio: () => { radioStops += 1; },
      setMusicState: () => undefined,
      isMuted: false,
      isMusicMuted: false,
    },
    input: { clearAll: () => undefined, clearTaps: () => undefined },
    loop: { resetAccumulator: () => undefined, tickCount: 0 },
    renderer: { clearRoomCaches: () => undefined, getViewportMetrics: () => ({ width: 1280, height: 720, dpr: 1 }) },
    camera: { snapTo: () => undefined },
    fsm: { phase: 'playing', forceSet: () => undefined, is: () => false },
    getSnapshot: () => world.buildHudSnapshot('title', false, 0, false),
  } as unknown as GameController;

  teardownRunRadio(ctrl, state);
  assert.equal(radioStops, 1, 'teardownRunRadio stops radio audio');
  assert.deepEqual(notices, ['radio_flush']);
  assert.equal(state.radio.activeCommId, null);

  returnToTitle(ctrl, state);
  assert.equal(radioStops, 2, 'returnToTitle stops radio audio when returning to title menu');
  assert.equal(notices.length, 2);

  assert.equal(receiveRadioFx(state, { type: 'radio_flush' }, ctrl.audio), true);
  assert.equal(radioStops, 3, 'co-op guest radio_flush stops local radio audio');
});
