/** The dial in the hand of Tres, with the real input and the real fixed tick. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { launchExpeditionFromHub } from '../core/controller/controllerHubActions';
import { getNarrativeMemory, updateNarrativeMemory } from '../core/save/worldSaveStore';
import { skipActiveScene } from '../core/narrative/sceneDirector';
import type { CampaignActId } from '../data/campaignActs';
import { BREATH_RULES, DIAL_RULES } from '../data/radioVoiceRules';
import { RADIO_TEXTS, RADIO_VOICE_MAP, type LivingVoice, type VoiceId } from '../data/radioVoices';
import { SeededRng } from '../engine/SeededRng';
import { ensureCrucibleState } from './crucibleRuntime';
import { alignment, breathOf, buildDialVoiceHud, getDialView, isRadioUp, knocksIn, readDialSignals, throughNoise, type DialCue } from './radioDial';
import { getVoiceSignals, type VoiceRole, type VoiceSignal } from './radioVoices';
import { listen, makeRig, tick, withFreshSaves, type Rig } from './story/storySceneRig.testkit';

const ACTS: readonly CampaignActId[] = ['act_1_bastion', 'act_2_crucible', 'act_3_veil', 'act_4_ashes', 'act_5_throne'];

function start(act = 1): Rig {
  const rig = makeRig('K7M2QX');
  launchExpeditionFromHub(rig.ctrl, rig.state, ACTS[act - 1]);
  tick(rig, 0.1);
  skipActiveScene(rig.world);
  listen(rig);
  return rig;
}
const signal = (rig: Rig, role: VoiceRole): VoiceSignal => getVoiceSignals(rig.world).find((s) => s.role === role)!;
function aimAt(rig: Rig, id: VoiceId, off = 0): void {
  const { bearing } = readDialSignals(rig.world).find((s) => s.signal.voice.id === id)!;
  rig.ctrl.input.setVirtualAim(Math.cos(bearing + off), Math.sin(bearing + off), false);
}
const hold = (rig: Rig, held: boolean): void => rig.ctrl.input.setVirtualRadio(held);
/** Holds the needle on a voice and gives back everything read on the way. */
function listenTo(rig: Rig, id: VoiceId, seconds: number): Set<string> {
  const read = new Set<string>();
  hold(rig, true);
  for (let t = 0; t < seconds; t += 0.1) {
    aimAt(rig, id);
    tick(rig, 0.1);
    const hud = buildDialVoiceHud(rig.world);
    if (hud) read.add(`${hud.name}|${hud.text}`);
  }
  return read;
}
const LINE = BREATH_RULES.lineSec + BREATH_RULES.gapSec + BREATH_RULES.human[1];

test('holding raises the radio, slows down and lowers the weapon; letting go gives it back at once', () => withFreshSaves(() => {
  const rig = start();
  const { input } = rig.ctrl;
  input.setVirtualMove(1, 0);
  tick(rig, 0.4);
  const fast = Math.hypot(rig.world.player.vx, rig.world.player.vy);
  hold(rig, true);
  tick(rig, DIAL_RULES.holdSec * 0.5);
  assert.equal(isRadioUp(rig.world), false);
  input.setVirtualAim(1, 0, true);
  tick(rig, 0.5);
  assert.ok(isRadioUp(rig.world));
  const slow = Math.hypot(rig.world.player.vx, rig.world.player.vy);
  assert.ok(slow < fast * 0.6, `${slow} of ${fast}`);
  let shots = 0;
  rig.world.bus.on('shotFired', () => { shots += 1; });
  tick(rig, 0.6);
  assert.equal(shots, 0);
  hold(rig, false);
  tick(rig, 0.3);
  assert.equal(isRadioUp(rig.world), false);
  assert.ok(shots > 0, 'the weapon is back');
}));

test('whatever waits for two knocks gets them on the press, however long; otherwise the press raises the radio', () => withFreshSaves(() => {
  const rig = start();
  let knocks = 0;
  let isWaiting = true;
  Object.assign(rig.ctrl, { knockRadio: () => { if (isWaiting) knocks += 1; return isWaiting; } });
  for (const seconds of [0.1, 0.8]) {
    knocks = 0;
    hold(rig, true);
    tick(rig, seconds);
    assert.equal(knocks, 1);
    assert.equal(isRadioUp(rig.world), false);
    hold(rig, false);
    tick(rig, 0.05);
    assert.equal(knocks, 1);
  }
  isWaiting = false;
  hold(rig, true);
  tick(rig, 0.5);
  assert.ok(isRadioUp(rig.world));
  rig.ctrl.input.triggerVirtualDash();
  tick(rig, 0.5);
  assert.equal(isRadioUp(rig.world), false, 'a dash puts it down until the next press');
}));

test('pointing at the door opens the voice, past it there is only noise, and a whole line gives the name', () => withFreshSaves(() => {
  const rig = start();
  const s = signal(rig, 'living');
  assert.equal(alignment(0, DIAL_RULES.alignFullRad * 0.9), 1);
  assert.equal(alignment(0, DIAL_RULES.alignLostRad * 1.1), 0);
  hold(rig, true);
  aimAt(rig, s.voice.id, Math.PI);
  const other = signal(rig, 'dead').voice.id;
  const { bearing } = readDialSignals(rig.world).find((x) => x.signal.voice.id === s.voice.id)!;
  const far = readDialSignals(rig.world).find((x) => x.signal.voice.id === other)!.bearing;
  if (alignment(bearing + Math.PI, far) === 0) { tick(rig, 1); assert.equal(buildDialVoiceHud(rig.world), null); }
  const read = listenTo(rig, s.voice.id, LINE * 2);
  const [name, text] = [...read].find((r) => r.endsWith(RADIO_VOICE_MAP.lorenzo.kind === 'living' ? 'Perdón por ocupar el canal.' : ''))!.split('|');
  assert.equal(name, RADIO_TEXTS.unnamed);
  assert.ok(text.length > 0);
  assert.ok(signal(rig, 'living').heard);
  assert.equal(getNarrativeMemory().voices?.people.lorenzo?.fate, 'heard');
  assert.ok([...read].some((r) => r.startsWith('ABRIL|')));
}));

test('the living say three different things and then only breathe; the dead repeat', () => withFreshSaves(() => {
  const rig = start();
  const alive = listenTo(rig, 'lorenzo', LINE * 5);
  const said = [...alive].map((r) => r.split('|')[1]).filter((t) => !t.includes('·'));
  for (const call of (RADIO_VOICE_MAP.lorenzo as { calls: readonly string[] }).calls) assert.ok(said.includes(call), call);
  assert.ok(said.includes(RADIO_TEXTS.breathing));
  const dead = listenTo(rig, 'luna', LINE * 5);
  const repeated = new Set([...dead].map((r) => r.split('|')[1]).filter((t) => !t.includes('·')));
  assert.deepEqual([...repeated].filter((t) => t !== RADIO_TEXTS.breathing).sort(), [...RADIO_VOICE_MAP.luna.last].sort());
}));

test('nobody alive breathes twice the same; the dead do not, and with Pressure or from Act 3 always the same', () => {
  for (const act of [1, 3, 4]) withFreshSaves(() => {
    if (act === 4) updateNarrativeMemory({ voices: { outings: 0, people: {}, told: [], visits: 0 } });
    const rig = start(act);
    const alive = signal(rig, 'living');
    const dead = signal(rig, 'dead');
    const rng = new SeededRng('x');
    let last = 0;
    for (let i = 0; i < 200; i++) {
      const now = breathOf(rig.world, alive, last, rng);
      const [low, high] = BREATH_RULES[alive.voice.breath];
      assert.ok(Math.abs(now - last) > 0.04 && now >= low && now <= high, `${last} ${now}`);
      last = now;
    }
    assert.equal(breathOf(rig.world, dead, 0, rng), act >= 3 ? BREATH_RULES.copiedSec : 0);
    ensureCrucibleState(rig.world).riftPressure = 3;
    for (let i = 0; i < 5; i++) assert.equal(breathOf(rig.world, dead, 0, rng), BREATH_RULES.copiedSec);
    assert.equal(alive.voice.breath, act === 4 ? 'sahri' : 'human');
  });
});

test('two knocks after letting go: the living take a moment to answer, the dead do not', () => withFreshSaves(() => {
  for (const [id, waits] of [['lorenzo', true], ['luna', false]] as const) {
    const rig = start();
    listenTo(rig, id, LINE * 1.6);
    hold(rig, false);
    tick(rig, 0.2);
    hold(rig, true);
    tick(rig, 0.1);
    hold(rig, false);
    tick(rig, 0.05);
    assert.ok(getVoiceSignals(rig.world).find((s) => s.voice.id === id)!.answered, id);
    assert.equal(buildDialVoiceHud(rig.world) === null, waits);
    tick(rig, DIAL_RULES.replySec);
    assert.equal(buildDialVoiceHud(rig.world)?.text, id === 'lorenzo' ? 'Dos golpes. Eso es que sí, ¿verdad? Pues aguanto.' : RADIO_VOICE_MAP.luna.last[1]);
    tick(rig, BREATH_RULES.lineSec + 0.2);
    assert.equal(buildDialVoiceHud(rig.world), null);
  }
}));

test('in Act 3 whoever is dead answers before being called, once', () => withFreshSaves(() => {
  const rig = start(3);
  const read = listenTo(rig, signal(rig, 'dead').voice.id, LINE * 4);
  assert.ok([...read].some((r) => r.endsWith(RADIO_TEXTS.knocksFirst)));
  const alive = listenTo(rig, signal(rig, 'living').voice.id, LINE * 3);
  assert.ok(![...alive].some((r) => r.endsWith(RADIO_TEXTS.knocksFirst)));
}));

test('a guest turns their own dial and reads the same, without deciding who was heard', () => withFreshSaves(() => {
  const rig = start();
  const marks = [...rig.world.runtime.worldRegion!.marks!];
  rig.world.netRole = 'client';
  const read = listenTo(rig, 'lorenzo', LINE * 2);
  rig.world.netRole = 'solo';
  assert.ok([...read].some((r) => r.includes('Perdón por ocupar el canal.')));
  assert.deepEqual(rig.world.runtime.worldRegion!.marks, marks);
}));

test('noise takes letters and never words that are clear, and the ring fades away', () => withFreshSaves(() => {
  assert.equal(throughNoise('Hace frío.', 0.7), 'Hace frío.');
  const bad = throughNoise('Hace frío. Traigan mantas.', 0.2);
  assert.ok(bad.includes('·') && bad.length === 26 && bad.endsWith('.'));
  assert.equal(bad, throughNoise('Hace frío. Traigan mantas.', 0.2));
  const rig = start();
  hold(rig, true);
  tick(rig, 0.6);
  assert.equal(getDialView(rig.world)?.raised, 1);
  hold(rig, false);
  tick(rig, DIAL_RULES.fadeSec + 0.1);
  assert.equal(getDialView(rig.world), null);
}));

test('in another outing whoever is still alive starts again', () => withFreshSaves(() => {
  const rig = start();
  listenTo(rig, 'lorenzo', LINE * 5);
  hold(rig, false);
  tick(rig, 0.1);
  rig.ctrl.returnToCityHub();
  tick(rig, 0.1);
  launchExpeditionFromHub(rig.ctrl, rig.state, ACTS[0]);
  tick(rig, 0.1);
  skipActiveScene(rig.world);
  listen(rig);
  const read = listenTo(rig, 'lorenzo', LINE * 2);
  assert.ok([...read].some((r) => r.endsWith('Perdón por ocupar el canal.')), [...read].join());
}));

test('who only knocks sounds as it is written: the one who is dying has no second knock', () => {
  const { knockGapSec: gap, strayKnockSec: stray } = DIAL_RULES;
  const olalla = RADIO_VOICE_MAP.olalla as LivingVoice;
  assert.deepEqual(olalla.calls.map(knocksIn), [[0, gap], [0, gap, stray], []]);
  assert.deepEqual(knocksIn(olalla.fading), [0]);
  for (const line of [olalla.answer, ...olalla.last, RADIO_TEXTS.knocksFirst]) assert.deepEqual(knocksIn(line), [0, gap], line);
  assert.deepEqual(knocksIn(RADIO_TEXTS.openCarrier), []);
  withFreshSaves(() => {
    updateNarrativeMemory({ voices: { outings: 0, people: { anselmo: { fate: 'saved' } }, told: [], visits: 0 } });
    const rig = start(5);
    const heard: string[] = [];
    Object.assign(rig.ctrl.audio, { playRadioDial: (cues: readonly DialCue[]) => { heard.push(...cues.map((c) => c.kind)); } });
    listenTo(rig, 'olalla', LINE * 3.2);
    assert.equal(heard.filter((k) => k === 'knock').length, 5);
    assert.ok(heard.filter((k) => k === 'scratch').length >= 4);
  });
});
