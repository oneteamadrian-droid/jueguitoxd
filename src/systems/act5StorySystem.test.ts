import assert from 'node:assert/strict';
import test from 'node:test';
import { createDefaultNarrativeMemory } from '../core/narrative/narrativeMemory';
import { hasStoryFact } from '../core/narrative/storyFacts';
import type { RunSaveStorageLike } from '../core/save/runSaveTypes';
import {
  createDefaultWorldSaveV2,
  getNarrativeMemory,
  resetWorldSaveV2CacheForTest,
  updateNarrativeMemory,
} from '../core/save/worldSaveStore';
import type { GameEvents } from '../core/types';
import { World } from '../core/World';
import { EventBus } from '../engine/EventBus';
import {
  FIRST_ECHO_TURN_SCENE,
  LA_MESA_NOBODY_LOST_LINE,
  LA_MESA_OPENING_LINES,
  LIVE_VOSS_TAPE_SCENE,
  ORREM_DAL_VOZ_DE_PASO_SCENE,
  buildFirstEchoTurnDialogue,
  buildLaMesaChairRoster,
  discoverLiveVossTape,
  enterLaMesaRoom,
  inspectLaMesaChair,
  resolveIshuneRescue,
  triggerAct5AntesalaBeat,
  triggerFirstEchoTurn,
  triggerMargaDoorwayEncounter,
  triggerOrremDalVozDePaso,
  updateAct5StorySystem,
} from './act5StorySystem';

function makeMemoryStorage(): RunSaveStorageLike {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => { m.set(k, v); },
    removeItem: (k) => { m.delete(k); },
  };
}

function makeWorld(seed = 'ACT5-STORY'): World {
  return new World(new EventBus<GameEvents>(), seed);
}

test('Ishune rescue records act5.ishune.freed and prevents Orrem Dal opening; missing Ishune triggers nine-million-voices beat and Orrem Dal begging to close it', () => {
  // Path A: Ishune rescued
  const storeFreed = makeMemoryStorage();
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(51));
  const wFreed = makeWorld('ACT5-ISHUNE-FREED');
  const freed = resolveIshuneRescue(wFreed, 'freed', storeFreed);
  assert.equal(freed.ok, true);
  assert.equal(freed.factId, 'act5.ishune.freed');
  assert.equal(freed.preventsVozDePasoOpening, true);
  assert.equal(hasStoryFact(getNarrativeMemory(storeFreed), 'act5.ishune.freed'), true);
  assert.ok(freed.lines.some((l) => l.speaker === 'ishune' && l.text.includes('té')));

  // Orrem Dal cannot open the Voz de Paso once Ishune was freed
  const blockedOpen = triggerOrremDalVozDePaso(wFreed);
  assert.equal(blockedOpen.ok, false);
  assert.equal(blockedOpen.reason, 'ishune_freed_prevented_opening');
  assert.equal(blockedOpen.nineMillionAnswered, false);

  // Path B: Ishune missed -> Orrem Dal opens the Voz de Paso -> nine million answer at once -> begs to close
  const storeMissed = makeMemoryStorage();
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(52));
  const wMissed = makeWorld('ACT5-ISHUNE-MISSED');
  const missed = resolveIshuneRescue(wMissed, 'missed', storeMissed);
  assert.equal(missed.ok, true);
  assert.equal(missed.preventsVozDePasoOpening, false);
  assert.equal(hasStoryFact(getNarrativeMemory(storeMissed), 'act5.ishune.freed'), false);

  const orrem = triggerOrremDalVozDePaso(wMissed);
  assert.equal(orrem.ok, true);
  assert.equal(orrem.nineMillionAnswered, true);
  assert.equal(orrem.beggedToClose, true);
  assert.equal(orrem.lines[0].text, ORREM_DAL_VOZ_DE_PASO_SCENE.openingCall.text);
  assert.match(orrem.lines[1].text, /Nueve millones/);
  assert.equal(orrem.lines[2].text, ORREM_DAL_VOZ_DE_PASO_SCENE.begToCloseLine.text);
  assert.equal(triggerOrremDalVozDePaso(wMissed).reason, 'already_resolved');

  resetWorldSaveV2CacheForTest(null);
});

test('Marga Soler doorway beat & live-Voss tape discovery record act5.tape.found and emit canonical lines', () => {
  const store = makeMemoryStorage();
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(53));
  const world = makeWorld('ACT5-MARGA-TAPE');
  const beats: string[] = [];
  world.bus.on('act5StoryBeat', (ev) => beats.push(ev.beat));

  const antesala = triggerAct5AntesalaBeat(world, store, {
    facts: ['act1.brun.saved', 'act2.nadir.joined', 'act4.leal.spared'],
    savedAllies: ['candela'],
  });
  assert.equal(antesala.ok, true);
  assert.deepEqual(world.runtime.act5Story?.antesalaArrivals, ['brun', 'candela', 'leal', 'nadir']);

  const marga = triggerMargaDoorwayEncounter(world);
  assert.equal(marga.ok, true);
  assert.equal(world.runtime.act5Story?.margaDoorwayHeard, true);
  assert.ok(marga.lines.some((l) => l.speaker === 'marga' && l.breath === 'C'));

  const tape = discoverLiveVossTape(world, store);
  assert.equal(tape.ok, true);
  assert.equal(tape.factId, 'act5.tape.found');
  assert.equal(hasStoryFact(getNarrativeMemory(store), 'act5.tape.found'), true);
  assert.ok(tape.lines.some((l) => l.text === LIVE_VOSS_TAPE_SCENE.keyLine.text));
  assert.equal(discoverLiveVossTape(world, store).reason, 'already_resolved');
  assert.ok(beats.includes('marga_doorway'));
  assert.ok(beats.includes('live_voss_tape_found'));

  resetWorldSaveV2CacheForTest(null);
});

test('buildLaMesaChairRoster constructs occupied chairs for EVERY canonical loss/fact with exact Spanish lines', () => {
  const allLossMemory = {
    ...createDefaultNarrativeMemory(),
    fallenAllies: ['ilsa', 'teo'],
    facts: ['act1.gate.preserved', 'act1.lia.finished', 'act3.nera.delivered', 'act4.watch.enlisted'],
  };
  const roster = buildLaMesaChairRoster(allLossMemory);
  assert.equal(roster.isNobodyLostVariant, false);
  assert.deepEqual(roster.openingLines, LA_MESA_OPENING_LINES);
  assert.deepEqual(
    roster.chairs.map((c) => [c.id, c.line]),
    [
      ['ilsa', 'Siéntate, que ya cierro yo.'],
      ['teo', 'Te guardé sitio. Este es de mi hermano. El otro.'],
      ['gate_preserved', 'Somos veintitrés. Caben.'],
      ['lia', 'Estaba abierto.'],
      ['nera', '¿Ves? Nadie se cae.'],
      ['ada', '¿Ahora sí es la hora?'],
    ],
  );
  assert.ok(roster.chairs.every((c) => c.breath === 'C' && !c.isLivingNameplate));

  // Gate sacrifice via act1GateSacrificedAllyId also seats that ally even before fallenAllies lists them
  const gateSacrificeIlsa = buildLaMesaChairRoster({
    ...createDefaultNarrativeMemory(),
    facts: ['act1.gate.sacrificed'],
    act1GateSacrificedAllyId: 'ilsa',
  });
  assert.equal(gateSacrificeIlsa.isNobodyLostVariant, false);
  assert.deepEqual(gateSacrificeIlsa.chairs.map((c) => c.id), ['ilsa']);

  // Entering La Mesa and inspecting a chair records heard chair IDs without combat
  const world = makeWorld('ACT5-LAMESA-LOSS');
  const entered = enterLaMesaRoom(world, null, allLossMemory);
  assert.equal(entered.ok, true);
  assert.equal(entered.roster.isNobodyLostVariant, false);
  const heardNera = inspectLaMesaChair(world, 'nera', null, allLossMemory);
  assert.equal(heardNera.ok, true);
  assert.equal(heardNera.lines[0].text, '¿Ves? Nadie se cae.');
  assert.deepEqual(world.runtime.act5Story?.laMesaHeardChairIds, ['nera']);
  assert.equal(inspectLaMesaChair(world, 'nonexistent', null, allLossMemory).reason, 'chair_not_found');
});

test('buildLaMesaChairRoster returns the nobody-lost variant with Voss offer and living-friend nameplates when nobody was lost', () => {
  const nobodyLostMemory = {
    ...createDefaultNarrativeMemory(),
    savedAllies: ['ilsa', 'teo', 'brun'],
    facts: ['act1.lia.rested', 'act3.nera.rested', 'act4.watch.relieved', 'act4.leal.spared'],
  };
  const roster = buildLaMesaChairRoster(nobodyLostMemory);
  assert.equal(roster.isNobodyLostVariant, true);
  assert.ok(roster.openingLines.some((l) => l.text === LA_MESA_NOBODY_LOST_LINE.text));
  assert.ok(roster.chairs.length >= 4);
  assert.ok(roster.chairs.every((c) => c.isLivingNameplate));
  assert.ok(roster.chairs.some((c) => c.name === 'Ilsa'));
  assert.ok(roster.chairs.some((c) => c.name === 'Teo'));
  assert.ok(roster.chairs.some((c) => c.name === 'Brun'));
  assert.ok(roster.chairs.some((c) => c.name === 'Goran Leal'));

  const world = makeWorld('ACT5-LAMESA-ALIVE');
  const entered = enterLaMesaRoom(world, null, nobodyLostMemory);
  assert.equal(entered.ok, true);
  assert.equal(world.runtime.act5Story?.laMesaIsNobodyLostVariant, true);
});

test('First Echo turn adapts conditionally to act4.echo.believed vs act4.echo.ignored and prepares PR 11 endings', () => {
  const believed = buildFirstEchoTurnDialogue({ facts: ['act4.echo.believed'] });
  assert.equal(believed.verdict, 'believed');
  assert.ok(believed.lines.some((l) => l.text === FIRST_ECHO_TURN_SCENE.coreLines[0].text));
  assert.ok(believed.lines.some((l) => l.text === FIRST_ECHO_TURN_SCENE.coreLines[1].text));
  assert.ok(believed.lines.some((l) => l.text === FIRST_ECHO_TURN_SCENE.believedLine.text));
  assert.equal(believed.lines.some((l) => l.text === FIRST_ECHO_TURN_SCENE.ignoredLine.text), false);

  const ignored = buildFirstEchoTurnDialogue({ facts: ['act4.echo.ignored'] });
  assert.equal(ignored.verdict, 'ignored');
  assert.ok(ignored.lines.some((l) => l.text === FIRST_ECHO_TURN_SCENE.ignoredLine.text));
  assert.equal(ignored.lines.some((l) => l.text === FIRST_ECHO_TURN_SCENE.believedLine.text), false);

  const store = makeMemoryStorage();
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(54));
  updateNarrativeMemory({ facts: ['act4.echo.believed'] }, store);

  const world = makeWorld('ACT5-ECHO-TURN');
  const res = triggerFirstEchoTurn(world, store);
  assert.equal(res.ok, true);
  assert.equal(res.verdict, 'believed');
  assert.equal(res.endingsChoiceReady, true);
  assert.equal(world.runtime.act5Story?.endingsChoiceReady, true);
  assert.equal(triggerFirstEchoTurn(world, store).reason, 'already_resolved');

  // Co-op client stays strictly read-only
  const guest = makeWorld('ACT5-GUEST');
  guest.netRole = 'client';
  assert.equal(resolveIshuneRescue(guest, 'freed', store).reason, 'client_readonly');
  assert.equal(discoverLiveVossTape(guest, store).reason, 'client_readonly');
  assert.equal(triggerFirstEchoTurn(guest, store).reason, 'client_readonly');

  updateAct5StorySystem(world, 0.016);
  assert.doesNotThrow(() => JSON.stringify(world.runtime.act5Story));
  resetWorldSaveV2CacheForTest(null);
});
