/** The voices on the air, played from Amarra with the real fixed tick (`docs/design/ENTREGA_RADIO.md`). */
import assert from 'node:assert/strict';
import test from 'node:test';
import { launchExpeditionFromHub } from '../core/controller/controllerHubActions';
import { sanitizeNarrativeMemory } from '../core/narrative/narrativeMemory';
import { sanitizeVoiceLedger, type VoiceLedger } from '../core/narrative/voiceLedger';
import { applyRunSuspendSave, captureRunSuspendSave } from '../core/save/runSaveSerializer';
import { getNarrativeMemory, updateNarrativeMemory } from '../core/save/worldSaveStore';
import { hasRegionMark } from '../core/worldRegion/regionMarks';
import type { CampaignActId } from '../data/campaignActs';
import { DEAD_VOICES, LISTENING_TABLE_TEXTS, LIVING_VOICES, RADIO_TEXTS, RADIO_VOICES, RADIO_VOICE_MAP, type VoiceId } from '../data/radioVoices';
import { VOICE_FREE_ROOMS, VOICE_REGIONS, VOICE_RULES } from '../data/radioVoiceRules';
import { ensureCrucibleState } from './crucibleRuntime';
import { getRoomInfection, restedRoomMark } from './infectionState';
import { getListeners, visitListeningTable } from './listeningTable';
import { getPlayerMedkitState } from './medkitSystem';
import {
  answerVoice, fightsLeft, getSignalHere, getVoiceLedger, getVoiceSignals, hearVoice, isLate, isOnAir, planVoiceSpot,
  readVoiceSignals, wayTo, type VoiceRole, type VoiceSignal,
} from './radioVoices';
import { getStoryMarkers } from './story/storyBeatDriver';
import { clearZones, listen, makeRig, place, region, tick, useMarker, withFreshSaves, type Rig } from './story/storySceneRig.testkit';

const ACTS: readonly CampaignActId[] = ['act_1_bastion', 'act_2_crucible', 'act_3_veil', 'act_4_ashes', 'act_5_throne'];

function start(act = 1, seed = 'K7M2QX'): Rig {
  const rig = makeRig(seed);
  launchExpeditionFromHub(rig.ctrl, rig.state, ACTS[act - 1]);
  tick(rig, 0.1);
  return rig;
}
function withLedger(ledger: Partial<VoiceLedger>): void {
  updateNarrativeMemory({ voices: { outings: 0, people: {}, told: [], visits: 0, ...ledger } });
}
const signal = (rig: Rig, role: VoiceRole): VoiceSignal => getVoiceSignals(rig.world).find((s) => s.role === role) ?? assert.fail(`nobody ${role} on the air`);
const again = (rig: Rig, id: VoiceId): VoiceSignal => getVoiceSignals(rig.world).find((s) => s.voice.id === id)!;
const cures = (rig: Rig) => getPlayerMedkitState(rig.world, rig.world.player);
const pressure = (rig: Rig): number => ensureCrucibleState(rig.world).riftPressure;
const marker = (rig: Rig, key: string) => getStoryMarkers(rig.world).find((m) => m.beatId === key || m.choiceId === key);
/** Into the room of a voice, with everybody there already beaten. */
function reach(rig: Rig, s: VoiceSignal): void {
  rig.ctrl.enterWorldRegion(region(rig).region.regionId, s.sectorId);
  assert.equal(getSignalHere(rig.world)?.voice.id, s.voice.id);
  clearZones(rig);
}
function use(rig: Rig, key: string): void {
  listen(rig);
  tick(rig, 0.1);
  useMarker(rig, marker(rig, key) ?? assert.fail(`${key} · ${getStoryMarkers(rig.world).map((m) => `${m.beatId}:${m.choiceId}`).join()}`));
}

test('in every act somebody alive and somebody who is not call from rooms that can be reached, and never from a refuge', () => {
  for (const act of [1, 2, 3, 4, 5]) for (const seed of ['A1', 'B2', 'C3']) withFreshSaves(() => {
    const rig = start(act, seed);
    const { region: map, state } = region(rig);
    assert.equal(VOICE_REGIONS[map.regionId], act);
    const signals = getVoiceSignals(rig.world);
    assert.deepEqual(signals.map((s) => s.role), ['living', 'dead']);
    assert.notEqual(signals[0].sectorId, signals[1].sectorId);
    for (const s of signals) {
      assert.equal(s.voice.act, act);
      assert.ok(!VOICE_FREE_ROOMS.has(s.sectorId) && s.sectorId !== map.entrySectorId, s.sectorId);
      assert.ok(wayTo(map, state, state.activeSectorId, s.sectorId)?.gate);
      assert.ok(planVoiceSpot(map.sectorById[s.sectorId]));
    }
  });
});

test('nobody is on the air in Amarra nor out of the campaign, and the same outing always calls from the same rooms', () => withFreshSaves(() => {
  const hub = makeRig('K7M2QX');
  tick(hub, 0.1);
  assert.equal(getVoiceSignals(hub.world).length, 0);
  const first = getVoiceSignals(start().world).map((s) => s.sectorId);
  withLedger({});
  assert.deepEqual(getVoiceSignals(start().world).map((s) => s.sectorId), first);
}));

test('nobody waits until they are heard; then they last the fights on the way and one more, and two knocks add another', () => withFreshSaves(() => {
  const rig = start();
  const { voice: { id } } = signal(rig, 'living');
  assert.equal(fightsLeft(rig.world, again(rig, id)), null);
  assert.equal(answerVoice(rig.world, id), false, 'nobody answers what was not heard');
  assert.ok(hearVoice(rig.world, id));
  assert.equal(hearVoice(rig.world, id), false);
  const lasts = fightsLeft(rig.world, again(rig, id))!;
  assert.ok(lasts >= VOICE_RULES.spareFights);
  assert.ok(answerVoice(rig.world, id));
  assert.equal(answerVoice(rig.world, id), false);
  assert.equal(fightsLeft(rig.world, again(rig, id)), lasts + 1);
  assert.equal(getVoiceLedger().people[id]?.fate, 'heard');
  const { region: map, state } = region(rig);
  const elsewhere = map.sectors.filter((s) => s.id !== again(rig, id).sectorId).flatMap((s) => s.encounterZones.map((z) => z.zoneId));
  state.clearedZoneIds.push(...elsewhere.slice(0, lasts + 1));
  tick(rig, 0.1);
  assert.equal(again(rig, id).end, null, 'with no fights to spare they still hold on');
  state.clearedZoneIds.push(elsewhere[lasts + 1]);
  tick(rig, 0.1);
  assert.equal(again(rig, id).end, 'late');
  assert.ok(isOnAir(again(rig, id)), 'the set stays on');
  assert.equal(getVoiceLedger().people[id]?.fate, 'lost');
}));

test('whoever is trapped gets up with you, once, and is in the ledger', () => withFreshSaves(() => {
  const rig = start();
  const s = signal(rig, 'living');
  assert.equal(s.voice.id, 'lorenzo');
  reach(rig, s);
  use(rig, 'lorenzo:sacar');
  assert.equal(again(rig, 'lorenzo').end, 'saved');
  assert.equal(getVoiceLedger().people.lorenzo?.fate, 'saved');
  assert.equal(marker(rig, 'lorenzo:sacar'), undefined);
  listen(rig);
  assert.ok([...rig.said].some((t) => t.includes('¿Tengo la corbata bien?')));
}));

test('whoever is hurt costs a cure; without it you can stay, and they do not come back on the air', () => {
  for (const has of [1, 0]) withFreshSaves(() => {
    withLedger({ people: { lorenzo: { fate: 'saved' } } });
    const rig = start();
    const s = signal(rig, 'living');
    assert.equal(s.voice.id, 'sabina');
    reach(rig, s);
    cures(rig).charges = has;
    listen(rig);
    tick(rig, 0.1);
    assert.equal(marker(rig, 'sabina:sacar')?.locked, has === 0);
    assert.equal(marker(rig, 'sabina:sacar')?.label.includes(RADIO_TEXTS.noCure), has === 0);
    assert.equal(marker(rig, 'sabina:quedarse') === undefined, has === 1);
    use(rig, has ? 'sabina:sacar' : 'sabina:quedarse');
    assert.equal(cures(rig).charges, 0);
    assert.equal(getVoiceLedger().people.sabina?.fate, has ? 'saved' : 'rested');
  });
});

test('two outings without getting there and they are dead; two later, their own voice calls among the dead', () => withFreshSaves(() => {
  hearVoice(start().world, 'lorenzo');
  const second = start();
  assert.equal(signal(second, 'living').voice.id, 'lorenzo');
  assert.equal(getVoiceLedger().people.lorenzo?.missed, 1);
  const third = start();
  const late = signal(third, 'late');
  assert.equal(late.voice.id, 'lorenzo');
  assert.ok(isLate(late) && isOnAir(late));
  assert.equal(getVoiceLedger().people.lorenzo?.fate, 'lost');
  reach(third, late);
  use(third, 'voz:lorenzo:tarde');
  listen(third);
  assert.ok(third.said.has(LIVING_VOICES[0].late.lines[1]));
  assert.equal(marker(third, 'voz:lorenzo:tarde'), undefined);
  assert.equal(signal(start(), 'dead').voice.id, 'luna');
  const back = signal(start(), 'dead');
  assert.equal(back.voice.id, 'lorenzo');
  assert.equal(signal(start(2), 'dead').voice.id, 'lorenzo', 'also from another act');
}));

test('close to a dead radio the floor gets up, one more if you had answered, and answering raised the Pressure', () => {
  for (const answered of [false, true]) withFreshSaves(() => {
    const rig = start();
    const s = signal(rig, 'dead');
    const before = pressure(rig);
    if (answered) {
      hearVoice(rig.world, s.voice.id);
      assert.ok(answerVoice(rig.world, s.voice.id));
      assert.equal(pressure(rig), before + 1);
    }
    reach(rig, s);
    const at = planVoiceSpot(region(rig).sector)!;
    place(rig, at.x, at.y);
    tick(rig, 0.05);
    assert.equal(again(rig, s.voice.id).end, 'sprung');
    assert.equal(isOnAir(again(rig, s.voice.id)), false);
    assert.equal(rig.world.enemies.filter((e) => !e.dying).length, VOICE_RULES.trapCount[0] + (answered ? 1 : 0));
    assert.equal(marker(rig, 'luna:m2'), undefined, 'nothing to say with them on you');
  });
});

/** The trap of the room goes off and is beaten. */
function beatTrap(rig: Rig): void {
  const at = planVoiceSpot(region(rig).sector)!;
  place(rig, at.x, at.y);
  tick(rig, 0.1);
  for (let i = 0; i < 100 && rig.world.enemies.some((e) => !e.dying); i++) {
    for (const e of [...rig.world.enemies]) if (!e.dying) { e.shield = 0; rig.world.damageEnemy(e, 99999, 1, 0, false); }
    tick(rig, 0.1);
  }
}

test('walking out of the trap does not beat it: whoever comes back finds the floor up again, and nothing to say until then', () => withFreshSaves(() => {
  withLedger({ told: ['luna'] });
  const rig = start();
  const s = signal(rig, 'dead');
  reach(rig, s);
  const at = planVoiceSpot(region(rig).sector)!;
  place(rig, at.x, at.y);
  tick(rig, 0.05);
  const { state } = region(rig);
  state.activeSectorId = region(rig).region.entrySectorId;
  rig.world.enemies = [];
  tick(rig, 0.1);
  state.activeSectorId = s.sectorId;
  place(rig, at.x + VOICE_RULES.trapPx * 2, at.y);
  tick(rig, 0.3);
  assert.equal(marker(rig, 'luna:m2'), undefined);
  place(rig, at.x, at.y);
  tick(rig, 0.05);
  assert.equal(rig.world.enemies.filter((e) => !e.dying).length, VOICE_RULES.trapCount[0]);
  beatTrap(rig);
  assert.equal(again(rig, 'luna').end, 'beaten');
  use(rig, 'luna:m2');
  assert.equal(again(rig, 'luna').end, 'rested');
  // Going somewhere else by the map keeps the rooms around at rest.
  rig.ctrl.enterWorldRegion(region(rig).region.regionId);
  assert.ok(hasRegionMark(region(rig).state, restedRoomMark(s.sectorId)));
}));

test('a dead one rests with the memory that somebody told, a wrong one raises the Pressure, and untold there is nothing to say', () => {
  for (const pick of ['luna:m2', 'luna:m0', null]) withFreshSaves(() => {
    withLedger({ told: pick ? ['luna'] : [] });
    const rig = start();
    reach(rig, signal(rig, 'dead'));
    beatTrap(rig);
    listen(rig);
    tick(rig, 0.1);
    if (!pick) {
      assert.ok(marker(rig, 'luna:m2')?.label.includes(RADIO_TEXTS.neverMet));
      assert.ok(marker(rig, 'luna:m2')?.locked);
      return;
    }
    const before = pressure(rig);
    use(rig, pick);
    const { sector, state } = region(rig);
    const rested = pick === 'luna:m2';
    assert.equal(again(rig, 'luna').end, rested ? 'rested' : 'wrong');
    assert.equal(pressure(rig), before + (rested ? 0 : 1));
    assert.equal(hasRegionMark(state, restedRoomMark(sector.id)), rested);
    assert.equal(getVoiceLedger().people.luna?.fate, rested ? 'rested' : undefined);
    if (rested) assert.equal(getRoomInfection(rig.world).carriesRift, false);
  });
});

test('one of yours who was lost needs no telling: the memory is what they said on the air', () => withFreshSaves(() => {
  withLedger({ outings: 5, people: { lorenzo: { fate: 'lost', lostAt: 1 } } });
  const rig = start();
  reach(rig, signal(rig, 'dead'));
  beatTrap(rig);
  use(rig, 'lorenzo:m1');
  assert.equal(getVoiceLedger().people.lorenzo?.fate, 'rested');
  assert.equal(signal(start(), 'dead').voice.id, 'luna');
}));

test('a shot at the set from afar shuts it up with nobody getting up, and with no rest', () => withFreshSaves(() => {
  const rig = start();
  rig.ctrl.enterWorldRegion(region(rig).region.regionId, signal(rig, 'dead').sectorId);
  const zones = region(rig).sector.encounterZones.map((z) => z.zoneId);
  region(rig).state.clearedZoneIds.push(...zones);
  region(rig).state.triggeredZoneIds.push(...zones);
  const at = planVoiceSpot(region(rig).sector)!;
  const from = { x: at.x + (at.x > region(rig).sector.widthPx / 2 ? -1 : 1) * (VOICE_RULES.trapPx + 60), y: at.y };
  place(rig, from.x, from.y);
  const shot = rig.world.projectiles.acquire()!;
  Object.assign(shot, { owner: 'player', x: at.x + 4, y: at.y, vx: 0, vy: 0, life: 1, radius: 3, damage: 1 });
  tick(rig, 1 / 60);
  assert.equal(again(rig, 'luna').end, 'silenced');
  assert.equal(rig.world.enemies.filter((e) => !e.dying).length, 0);
  assert.equal(getVoiceLedger().people.luna, undefined);
}));

test('the outing keeps its voices when it is saved and when a room is entered again', () => withFreshSaves(() => {
  const rig = start();
  hearVoice(rig.world, 'lorenzo');
  const marks = [...(region(rig).state.marks ?? [])].filter((m) => m.startsWith('voz:'));
  const other = makeRig('OTRA');
  applyRunSuspendSave(other.world, JSON.parse(JSON.stringify(captureRunSuspendSave(rig.world, rig.state.session, 'room_entry'))), other.state.session);
  assert.deepEqual((other.world.runtime.worldRegion?.marks ?? []).filter((m) => m.startsWith('voz:')), marks);
  rig.ctrl.enterWorldRegion(region(rig).region.regionId, signal(rig, 'dead').sectorId);
  assert.deepEqual((region(rig).state.marks ?? []).filter((m) => m.startsWith('voz:')), marks);
}));

test('coming back to a saved outing is not another one, and moving by the map does not give fights back', () => withFreshSaves(() => {
  const rig = start();
  const saved = rig.state.roomEntryCheckpoint ?? assert.fail('no checkpoint');
  assert.ok(JSON.stringify(saved).includes('voz:plan:1'), 'planned before it is saved');
  hearVoice(rig.world, 'lorenzo');
  const lasts = fightsLeft(rig.world, again(rig, 'lorenzo'))!;
  const { region: map, state } = region(rig);
  state.clearedZoneIds.push(map.sectors.filter((x) => x.id !== again(rig, 'lorenzo').sectorId).flatMap((x) => x.encounterZones)[0].zoneId);
  assert.equal(fightsLeft(rig.world, again(rig, 'lorenzo')), lasts - 1);
  rig.ctrl.enterWorldRegion(map.regionId);
  assert.equal(region(rig).state.clearedZoneIds.length, 0);
  assert.equal(fightsLeft(rig.world, again(rig, 'lorenzo')), lasts - 1);
  assert.equal(getVoiceLedger().outings, 1);
}));

test('a guest reads the same people from the marks and decides nothing', () => withFreshSaves(() => {
  const rig = start();
  hearVoice(rig.world, 'lorenzo');
  const marks = [...region(rig).state.marks!];
  rig.world.netRole = 'client';
  assert.equal(readVoiceSignals([...marks])[0].voice.id, 'lorenzo');
  assert.equal(hearVoice(rig.world, 'luna'), false);
  assert.equal(answerVoice(rig.world, 'lorenzo'), false);
  assert.deepEqual(region(rig).state.marks, marks);
}));

test('a save from before the radio loads, and one with nonsense keeps only what makes sense', () => {
  const old = sanitizeNarrativeMemory({ facts: ['inter.diques.done'], runsStarted: 4 });
  assert.equal(old.voices, undefined);
  assert.ok(old.facts?.includes('inter.diques.done'));
  const ledger = sanitizeVoiceLedger({ outings: -3, people: { lorenzo: { fate: 'saved' }, nadie: { fate: 'saved' }, sabina: { fate: 'volando' } }, told: ['luna', 7, 'nadie'], visits: 'x' });
  assert.deepEqual(ledger, { outings: 0, people: { lorenzo: { fate: 'saved' } }, told: ['luna'], visits: 0 });
  withFreshSaves(() => { updateNarrativeMemory({ voices: undefined }); assert.equal(getNarrativeMemory().voices, undefined); assert.equal(getVoiceSignals(start().world).length, 2); });
});

test('the texts: what the living say is never the same twice, the dead only repeat, and one memory in three is theirs', () => {
  assert.equal(RADIO_VOICES.length, 15);
  const all = LIVING_VOICES.flatMap((v) => [...v.calls, v.fading, v.answer, v.near, ...v.save.lines, ...v.late.lines, ...v.kept, ...v.home]);
  assert.equal(new Set(all).size, all.length);
  for (const v of RADIO_VOICES) assert.equal(new Set(v.memory.options).size, 3);
  for (const v of DEAD_VOICES) assert.equal((RADIO_VOICE_MAP[v.toldBy] as { act: number }).act, v.act);
  assert.equal(RADIO_VOICE_MAP.adela.pitchHz, RADIO_VOICE_MAP.elisa.pitchHz);
});

test('at the listening table each one tells once what they remember, and then says who is on the air', () => withFreshSaves(() => {
  withLedger({});
  assert.deepEqual(visitListeningTable(1).lines, LISTENING_TABLE_TEXTS.empty);
  withLedger({ people: { lorenzo: { fate: 'saved' }, adela: { fate: 'saved' } } });
  assert.deepEqual(getListeners().map((v) => v.id), ['lorenzo', 'adela']);
  assert.deepEqual(visitListeningTable(1), { title: 'Lorenzo Abril', lines: [RADIO_VOICE_MAP.luna.kind === 'dead' ? RADIO_VOICE_MAP.luna.told : ''] });
  assert.equal(visitListeningTable(1).title, 'Adela Roca');
  assert.deepEqual(getVoiceLedger().told, ['luna', 'elisa']);
  const seen = new Set<string>();
  for (let i = 0; i < 8; i++) {
    const { lines } = visitListeningTable(1);
    assert.equal(lines.length, 2);
    assert.ok(lines[1].includes('el Bastión') && lines[1].includes('coge aire'), lines[1]);
    seen.add(lines[0]);
  }
  assert.equal(seen.size, 8, 'three things about home and one about whoever they knew, for two people');
  withLedger({ ...getVoiceLedger(), people: { ...getVoiceLedger().people, sabina: { fate: 'heard', missed: 1 }, luna: { fate: 'rested' } } });
  assert.ok(!visitListeningTable(1).lines[1].includes('coge aire'), 'they would not get there in time');
  withLedger({ people: { ...getVoiceLedger().people, sabina: { fate: 'rested' }, luna: { fate: 'rested' } } });
  assert.ok(!visitListeningTable(1).lines.some((l) => l.includes('coge aire')));
}));
