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
  collectAct3ListCopy,
  FIRST_ECHO_MIRROR_SCENE,
  MARA_CONFESSION_SCENE,
  NERA_ENCOUNTER_OPENING,
  REHEARSED_CONVERSATION_SCENE,
  resolveFirstEchoMirror,
  resolveNeraDecision,
  resolveSerenVexList,
  resolveVeyraParley,
  resolveWrongMemoryInversion,
  startFirstEchoMirror,
  startNeraEncounter,
  triggerAct3FirstRoomEcho,
  triggerAnhelRecruitment,
  triggerMaraConfession,
  triggerRehearsedConversation,
  triggerWrongMemoryRoom,
  updateAct3StorySystem,
} from './act3StorySystem';

function makeMemoryStorage(): RunSaveStorageLike {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => { m.set(k, v); },
    removeItem: (k) => { m.delete(k); },
  };
}

function makeWorld(seed = 'ACT3-STORY'): World {
  return new World(new EventBus<GameEvents>(), seed);
}

test('Rehearsed conversation contrasts «primero» vs «antes», and Wrong-Memory room inverts Act 1 Compuerta choice', () => {
  const store = makeMemoryStorage();
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(31));

  const world = makeWorld('ACT3-REHEARSED');
  const rehearsal = triggerRehearsedConversation(world, 'rehearsal');
  assert.equal(rehearsal.ok, true);
  assert.equal(rehearsal.lines[0].text, 'No la lleve. Hable con Orin primero.');
  assert.equal(rehearsal.lines[0].breath, 'C');
  assert.equal(triggerRehearsedConversation(world, 'rehearsal').ok, false);

  const live = triggerRehearsedConversation(world, 'live');
  assert.equal(live.ok, true);
  assert.equal(live.lines[0].text, 'No la lleve. Hable antes con Orin.');
  assert.equal(live.lines[0].breath, 'R');
  assert.ok(rehearsal.lines[0].text.includes(REHEARSED_CONVERSATION_SCENE.rehearsalKeyword));
  assert.ok(live.lines[0].text.includes(REHEARSED_CONVERSATION_SCENE.liveKeyword));

  // Wrong-Memory pure inversion for all Act 1 gate facts
  const preservedInv = resolveWrongMemoryInversion({ ...createDefaultNarrativeMemory(), facts: ['act1.gate.preserved'] });
  assert.equal(preservedInv.actualGateFact, 'act1.gate.preserved');
  assert.equal(preservedInv.invertedKind, 'inverted_sacrificed');
  assert.match(preservedInv.lines[1].text, /cerrar la compuerta/i);

  const sacrificedInv = resolveWrongMemoryInversion({ ...createDefaultNarrativeMemory(), facts: ['act1.gate.sacrificed'] });
  assert.equal(sacrificedInv.actualGateFact, 'act1.gate.sacrificed');
  assert.equal(sacrificedInv.invertedKind, 'inverted_preserved');
  assert.match(sacrificedInv.lines[1].text, /aguantar la compuerta/i);

  const batteriesInv = resolveWrongMemoryInversion({ ...createDefaultNarrativeMemory(), facts: ['act1.gate.batteries'] });
  assert.equal(batteriesInv.actualGateFact, 'act1.gate.batteries');
  assert.equal(batteriesInv.invertedKind, 'inverted_batteries');

  updateNarrativeMemory({ facts: ['act1.gate.sacrificed'] }, store);
  const roomRes = triggerWrongMemoryRoom(world, store);
  assert.equal(roomRes.ok, true);
  assert.equal(roomRes.invertedKind, 'inverted_preserved');
  assert.equal(triggerWrongMemoryRoom(world, store).ok, false);

  resetWorldSaveV2CacheForTest(null);
});

test('Anhel recruitment (lantern + hats) and Mara confession (Julio Ferrán 9 min, Levantado origin) record canonical facts', () => {
  const store = makeMemoryStorage();
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(32));
  const world = makeWorld('ACT3-ANHEL-MARA');

  const anhel = triggerAnhelRecruitment(world, store);
  assert.equal(anhel.ok, true);
  assert.equal(anhel.factId, 'act3.anhel.joined');
  assert.ok(anhel.lines.some((l) => l.text.includes('farol') && l.text.includes('sombreros')));
  assert.equal(hasStoryFact(getNarrativeMemory(store), 'act3.anhel.joined'), true);
  assert.equal(triggerAnhelRecruitment(world, store).ok, false);

  const mara = triggerMaraConfession(world, store);
  assert.equal(mara.ok, true);
  assert.equal(mara.factId, 'act3.mara.confessed');
  assert.equal(MARA_CONFESSION_SCENE.julioSurvivalMinutes, 9);
  assert.ok(mara.lines.some((l) => l.text.includes('Julio Ferrán') && l.text.includes('nueve minutos')));
  assert.ok(mara.lines.some((l) => l.text.includes('No hay contagio') && l.text.includes('cadáver cercano')));
  assert.equal(hasStoryFact(getNarrativeMemory(store), 'act3.mara.confessed'), true);

  // Co-op client cannot mutate story facts
  const guest = makeWorld('ACT3-GUEST');
  guest.netRole = 'client';
  assert.equal(triggerAnhelRecruitment(guest, store).reason, 'client_readonly');
  assert.equal(triggerMaraConfession(guest, store).reason, 'client_readonly');
  resetWorldSaveV2CacheForTest(null);
});

test('First Echo Mirror speaks with player voice [C], honors act2.echo.fed from room 1, and handles answer vs silence timeout', () => {
  const store = makeMemoryStorage();
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(33));
  updateNarrativeMemory({ facts: ['act2.echo.fed'] }, store);

  // Path A: Fed in Act 2 -> speaks with player voice from room 1, then player answers at mirror
  const wAnswer = makeWorld('ACT3-ECHO-ANS');
  const room1Line = triggerAct3FirstRoomEcho(wAnswer, store);
  assert.equal(room1Line?.breath, 'C');
  assert.equal(room1Line?.text, FIRST_ECHO_MIRROR_SCENE.firstRoomFedLine.text);

  const openLines = startFirstEchoMirror(wAnswer);
  assert.ok(openLines.some((l) => l.text.includes('a tu lado, no enfrente')));
  assert.ok(openLines.some((l) => l.breath === 'C' && l.text === 'Tú despertaste. Yo no.'));

  const ansRes = resolveFirstEchoMirror(wAnswer, 'answer', store);
  assert.equal(ansRes.ok, true);
  assert.equal(ansRes.factId, 'act3.echo.revealed');
  assert.equal(ansRes.spokeWithPlayerVoiceFromFirstRoom, true);
  assert.equal(ansRes.riftPressure, 1);
  assert.equal(ansRes.lines[0].text, 'Bien. Entonces fue verdad.');
  assert.equal(ansRes.lines[1].text, 'Dije cuatro. Nadie me contó.');
  assert.equal(hasStoryFact(getNarrativeMemory(store), 'act3.echo.revealed'), true);

  // Path B: Not fed in Act 2 -> silent in room 1; silence timeout resolves mirror without increasing Rift Pressure
  const storeSilent = makeMemoryStorage();
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(34));
  const wSilent = makeWorld('ACT3-ECHO-SILENT');
  assert.equal(triggerAct3FirstRoomEcho(wSilent, storeSilent), null);
  startFirstEchoMirror(wSilent);
  updateAct3StorySystem(wSilent, FIRST_ECHO_MIRROR_SCENE.promptTimeoutSec + 0.5, storeSilent);
  assert.equal(wSilent.runtime.act3Story?.echoMirrorOutcome, 'silence');
  assert.equal(hasStoryFact(getNarrativeMemory(storeSilent), 'act3.echo.revealed'), true);
  assert.ok(wSilent.runtime.act3Story?.emittedLines.some((l) => l.text.includes('Mara te dijo que no contestaras')));
  assert.ok(wSilent.runtime.act3Story?.emittedLines.some((l) => l.text === 'Dije cuatro. Nadie me contó.'));
  assert.equal(wSilent.runtime.crucible?.riftPressure ?? 0, 0);

  resetWorldSaveV2CacheForTest(null);
});

test('Seren & Vex list requires both copies and enforces told/shielded exclusivity; Veyra parley checks echo recognition', () => {
  const store = makeMemoryStorage();
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(35));

  const wList = makeWorld('ACT3-LIST');
  assert.equal(resolveSerenVexList(wList, 'tell', store).reason, 'missing_list_copies');
  assert.equal(collectAct3ListCopy(wList, 'seren').bothFound, false);
  assert.equal(collectAct3ListCopy(wList, 'vex').bothFound, true);

  const toldRes = resolveSerenVexList(wList, 'tell', store);
  assert.equal(toldRes.ok, true);
  assert.equal(toldRes.factId, 'act3.seren.told');
  assert.equal(hasStoryFact(getNarrativeMemory(store), 'act3.seren.told'), true);

  // Separate world shielding Seren replaces exclusive fact in save ledger
  const wShield = makeWorld('ACT3-SHIELD');
  collectAct3ListCopy(wShield, 'seren');
  collectAct3ListCopy(wShield, 'vex');
  const shieldRes = resolveSerenVexList(wShield, 'shield', store);
  assert.equal(shieldRes.ok, true);
  assert.equal(shieldRes.factId, 'act3.seren.shielded');
  assert.equal(hasStoryFact(getNarrativeMemory(store), 'act3.seren.shielded'), true);
  assert.equal(hasStoryFact(getNarrativeMemory(store), 'act3.seren.told'), false);

  // Veyra parley denied when no echo has been recognized
  const wVeyraNo = makeWorld('ACT3-VEYRA-NO');
  const denied = resolveVeyraParley(wVeyraNo, store, { facts: [], restedNames: [] });
  assert.equal(denied.ok, false);
  assert.equal(denied.reason, 'no_echo_recognized');
  assert.equal(denied.parleyGranted, false);

  // Veyra parley granted when at least one echo was recognized
  const wVeyraYes = makeWorld('ACT3-VEYRA-YES');
  const granted = resolveVeyraParley(wVeyraYes, store, { facts: ['act1.lia.rested'], restedNames: ['lia_estevez'] });
  assert.equal(granted.ok, true);
  assert.equal(granted.parleyGranted, true);
  assert.equal(granted.factId, 'act3.veyra.parley');
  assert.equal(hasStoryFact(getNarrativeMemory(store), 'act3.veyra.parley'), true);

  resetWorldSaveV2CacheForTest(null);
});

test('La decisión: Nera supports delivered / rested (canonical Orin & Nera exchange) / severed with exclusive facts', () => {
  const store = makeMemoryStorage();
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(36));

  // 1. Delivered
  const wDel = makeWorld('ACT3-NERA-DEL');
  const opening = startNeraEncounter(wDel);
  assert.equal(opening.length, NERA_ENCOUNTER_OPENING.length);
  assert.equal(opening[0].text, '¿Vienes a medir? Ya está medida.');
  const delRes = resolveNeraDecision(wDel, 'delivered', store);
  assert.equal(delRes.ok, true);
  assert.equal(delRes.factId, 'act3.nera.delivered');
  assert.equal(delRes.architectGainsVoice, true);
  assert.equal(hasStoryFact(getNarrativeMemory(store), 'act3.nera.delivered'), true);

  // 2. Rested (exact canonical exchange)
  const wRest = makeWorld('ACT3-NERA-REST');
  const restRes = resolveNeraDecision(wRest, 'rested', store);
  assert.equal(restRes.ok, true);
  assert.equal(restRes.factId, 'act3.nera.rested');
  assert.equal(restRes.orinSleepsLoses3amWarning, true);
  assert.deepEqual(
    restRes.lines.map((l) => l.text),
    [
      'Te pedí una medida más. La primera estaba bien.',
      'Ya lo sabía. Por eso me reía.',
      'El norte lo torciste tú. Estabas estornudando.',
    ],
  );
  assert.equal(hasStoryFact(getNarrativeMemory(store), 'act3.nera.rested'), true);
  assert.equal(hasStoryFact(getNarrativeMemory(store), 'act3.nera.delivered'), false);

  // 3. Severed
  const wSev = makeWorld('ACT3-NERA-SEV');
  const sevRes = resolveNeraDecision(wSev, 'severed', store);
  assert.equal(sevRes.ok, true);
  assert.equal(sevRes.factId, 'act3.nera.severed');
  assert.equal(sevRes.orinSafeAndDry, true);
  assert.equal(hasStoryFact(getNarrativeMemory(store), 'act3.nera.severed'), true);
  assert.equal(hasStoryFact(getNarrativeMemory(store), 'act3.nera.rested'), false);

  resetWorldSaveV2CacheForTest(null);
});
