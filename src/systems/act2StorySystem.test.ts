import assert from 'node:assert/strict';
import test from 'node:test';
import { EventBus } from '../engine/EventBus';
import { hasStoryFact, recordStoryFact } from '../core/narrative/storyFacts';
import type { RunSaveStorageLike } from '../core/save/runSaveTypes';
import {
  createDefaultWorldSaveV2,
  getNarrativeMemory,
  resetWorldSaveV2CacheForTest,
  updateNarrativeMemory,
} from '../core/save/worldSaveStore';
import type { GameEvents } from '../core/types';
import { World } from '../core/World';
import { getActiveRiftPressure } from './riftPressureRuntime';
import { getWeaponMemoryEntry, recordWeaponLandmark, recordWeaponWitness } from './weaponMemorySystem';
import {
  answerFirstEchoAct2,
  canChooseRekindleForge,
  collectAct2JokePart,
  collectAct2YieldTable,
  collectOlmedoPaper,
  FIRST_ECHO_ACT2_SCENE,
  GALLERY_NINE_CHOIR_SCENE,
  hasCollectedAllOlmedoPapers,
  KORVUS_CONFESSION_SCENE,
  markAct2WeaponUpgraded,
  markBrineWellDefended,
  NADIR_RECRUITMENT_SCENE,
  resolveAct2FireDecision,
  resolveGalleryNineChoir,
  resolveGalleryNineVariant,
  resolveKorvusConfession,
  startKorvusConfession,
  triggerFirstEchoAct2Line,
  triggerNadirRecruitment,
  updateAct2StorySystem,
} from './act2StorySystem';

function makeMemoryStorage(): RunSaveStorageLike {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => { m.set(k, v); },
    removeItem: (k) => { m.delete(k); },
  };
}

function makeWorld(seed = 'ACT2-STORY'): World {
  const world = new World(new EventBus<GameEvents>(), seed);
  world.resetRun(seed, false, 2);
  return world;
}

test('Nadir recruitment records act2.nadir.joined, reacts to act1.lia.rested/finished, and skips co-op clients', () => {
  const store = makeMemoryStorage();
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(1));

  // Co-op client writes nothing
  const client = makeWorld('NADIR-CLIENT');
  client.netRole = 'client';
  assert.equal(triggerNadirRecruitment(client, store).ok, false);
  assert.equal(hasStoryFact(getNarrativeMemory(store), 'act2.nadir.joined'), false);

  // With act1.lia.rested
  updateNarrativeMemory({ facts: ['act1.lia.rested'] }, store);
  const wRested = makeWorld('NADIR-RESTED');
  const resRested = triggerNadirRecruitment(wRested, store);
  assert.equal(resRested.ok, true);
  assert.ok(resRested.lines.some((l) => l.text === NADIR_RECRUITMENT_SCENE.joinLine.text));
  assert.ok(resRested.lines.some((l) => l.text === NADIR_RECRUITMENT_SCENE.liaRestedLine.text));
  assert.equal(hasStoryFact(getNarrativeMemory(store), 'act2.nadir.joined'), true);
  assert.equal(triggerNadirRecruitment(wRested, store).reason, 'already_joined');

  // With act1.lia.finished
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(2));
  const store2 = makeMemoryStorage();
  updateNarrativeMemory({ facts: ['act1.lia.finished'] }, store2);
  const wFin = makeWorld('NADIR-FIN');
  const resFin = triggerNadirRecruitment(wFin, store2);
  assert.equal(resFin.ok, true);
  assert.ok(resFin.lines.some((l) => l.text === NADIR_RECRUITMENT_SCENE.liaFinishedLine.text));

  resetWorldSaveV2CacheForTest(null);
});

test('Korvus weapon-voice confession supports two-tap yes, silence no (including timeout), and integrates with weaponMemorySystem', () => {
  const store = makeMemoryStorage();
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(3));
  const wYes = makeWorld('KORVUS-YES');
  wYes.player.activeWeapon = 'shotgun';
  recordWeaponLandmark(wYes, 'bastion_b1_puerta_dique', store, 'shotgun');
  recordWeaponWitness(wYes, 'centinela', store, 'shotgun');

  const opening = startKorvusConfession(wYes, store);
  assert.ok(opening.some((l) => l.text.includes('Tu arma lleva a tres.')));
  assert.ok(opening.some((l) => l.text === KORVUS_CONFESSION_SCENE.weaponMemoryPrefix.text));

  const resYes = resolveKorvusConfession(wYes, 'two_tap_yes', store);
  assert.equal(resYes.ok, true);
  assert.equal(resYes.lines[0]?.text, KORVUS_CONFESSION_SCENE.twoTapYesLine.text);
  assert.equal(resYes.weaponId, 'shotgun');
  assert.ok(resYes.weaponMemoryLines.length >= 1);
  assert.ok(getWeaponMemoryEntry('shotgun', store).landmarks.includes('crisol_compuerta'));

  // Silence timeout auto-resolves as silence_no («Callar cuenta»)
  const storeSilent = makeMemoryStorage();
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(4));
  const wSilent = makeWorld('KORVUS-SILENT');
  wSilent.player.activeWeapon = 'flick';
  startKorvusConfession(wSilent, storeSilent);
  updateAct2StorySystem(wSilent, KORVUS_CONFESSION_SCENE.promptTimeoutSec + 0.1, storeSilent);
  assert.equal(wSilent.runtime.act2Story?.korvusOutcome, 'silence_no');
  assert.ok(
    wSilent.runtime.act2Story?.emittedLines.some((l) => l.text === KORVUS_CONFESSION_SCENE.silenceNoLine.text),
  );

  resetWorldSaveV2CacheForTest(null);
});

test('Galería Nueve Choir resolves all 3 joke variants (Teo alive / Teo echo / Mara crumpled paper) and Finish fallback', () => {
  const store = makeMemoryStorage();
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(5));

  // Variant selector pure checks
  assert.equal(
    resolveGalleryNineVariant({ facts: [], fallenAllies: [], restedNames: [], act1GateSacrificedAllyId: null }),
    'teo_alive',
  );
  assert.equal(
    resolveGalleryNineVariant({
      facts: ['act1.gate.sacrificed'], fallenAllies: ['teo'], restedNames: [], act1GateSacrificedAllyId: 'teo',
    }),
    'teo_echo',
  );
  assert.equal(
    resolveGalleryNineVariant({
      facts: ['act1.gate.sacrificed'], fallenAllies: ['teo'], restedNames: ['teo'], act1GateSacrificedAllyId: 'teo',
    }),
    'mara_paper',
  );

  // Incomplete joke blocks tell_joke
  const w1 = makeWorld('G9-ALIVE');
  assert.equal(collectAct2JokePart(w1, 'joke_a', store).jokeComplete, false);
  assert.equal(collectAct2JokePart(w1, 'joke_b', store).jokeComplete, false);
  assert.equal(resolveGalleryNineChoir(w1, 'tell_joke', store).reason, 'joke_incomplete');

  // Collecting all 3 parts records act2.joke.found and unlocks tell_joke (Teo alive -> [R])
  assert.equal(collectAct2JokePart(w1, 'joke_c', store).jokeComplete, true);
  assert.equal(hasStoryFact(getNarrativeMemory(store), 'act2.joke.found'), true);
  const resAlive = resolveGalleryNineChoir(w1, 'tell_joke', store);
  assert.equal(resAlive.ok, true);
  assert.equal(resAlive.variant, 'teo_alive');
  assert.equal(resAlive.factId, 'act2.rian.rested');
  assert.ok(resAlive.lines.some((l) => l.speaker === 'teo' && l.breath === 'R' && l.text.includes('¿Qué puerta?')));
  assert.ok(resAlive.lines.some((l) => l.text === GALLERY_NINE_CHOIR_SCENE.maraRecognition.text));
  assert.equal(hasStoryFact(getNarrativeMemory(store), 'act2.rian.rested'), true);

  // Variant 2: Teo died at Act 1 Compuerta -> Teo's echo [S] tells the joke from the dark tunnel
  const store2 = makeMemoryStorage();
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(6));
  updateNarrativeMemory(
    { facts: ['act1.gate.sacrificed', 'act2.joke.found'], fallenAllies: ['teo'], act1GateSacrificedAllyId: 'teo' },
    store2,
  );
  const w2 = makeWorld('G9-ECHO');
  const resEcho = resolveGalleryNineChoir(w2, 'tell_joke', store2);
  assert.equal(resEcho.ok, true);
  assert.equal(resEcho.variant, 'teo_echo');
  assert.ok(resEcho.lines.some((l) => l.speaker === 'teo' && l.breath === 'S' && l.text.includes('¿Qué puerta?')));
  assert.equal(hasStoryFact(getNarrativeMemory(store2), 'act2.rian.rested'), true);

  // Variant 3: Teo died AND Teo's echo already rested -> Mara [R] reads badly from crumpled paper, still works
  const store3 = makeMemoryStorage();
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(7));
  updateNarrativeMemory(
    {
      facts: ['act1.gate.sacrificed', 'act2.joke.found'],
      fallenAllies: ['teo'],
      restedNames: ['teo'],
      act1GateSacrificedAllyId: 'teo',
    },
    store3,
  );
  const w3 = makeWorld('G9-MARA');
  const resMara = resolveGalleryNineChoir(w3, 'tell_joke', store3);
  assert.equal(resMara.ok, true);
  assert.equal(resMara.variant, 'mara_paper');
  assert.ok(resMara.lines.some((l) => l.speaker === 'mara' && l.text === GALLERY_NINE_CHOIR_SCENE.maraBadReadingIntro.text));
  assert.ok(resMara.lines.some((l) => l.text === GALLERY_NINE_CHOIR_SCENE.maraRecognition.text));
  assert.equal(hasStoryFact(getNarrativeMemory(store3), 'act2.rian.rested'), true);

  // Finish option records act2.rian.finished
  const store4 = makeMemoryStorage();
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(8));
  const w4 = makeWorld('G9-FIN');
  const resFinish = resolveGalleryNineChoir(w4, 'finish', store4);
  assert.equal(resFinish.ok, true);
  assert.equal(resFinish.factId, 'act2.rian.finished');
  assert.equal(hasStoryFact(getNarrativeMemory(store4), 'act2.rian.finished'), true);

  resetWorldSaveV2CacheForTest(null);
});

test('La decisión: El fuego enforces 3 Olmedo papers + well defense + zero upgrades for act2.forge.rekindled', () => {
  const store = makeMemoryStorage();
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(9));

  // Missing papers -> blocked
  const wBlocked = makeWorld('FIRE-BLOCKED');
  collectOlmedoPaper(wBlocked, 'paper_1');
  collectOlmedoPaper(wBlocked, 'paper_2');
  assert.equal(hasCollectedAllOlmedoPapers(wBlocked), false);
  assert.equal(resolveAct2FireDecision(wBlocked, 'rekindled', store).reason, 'missing_olmedo_papers');

  // All 3 papers, well not defended -> blocked
  collectOlmedoPaper(wBlocked, 'paper_3');
  assert.equal(hasCollectedAllOlmedoPapers(wBlocked), true);
  assert.equal(resolveAct2FireDecision(wBlocked, 'rekindled', store).reason, 'well_not_defended');

  // Well defended, but weapon upgraded in Act 2 -> blocked!
  markBrineWellDefended(wBlocked);
  assert.equal(canChooseRekindleForge(wBlocked), true);
  markAct2WeaponUpgraded(wBlocked);
  assert.equal(canChooseRekindleForge(wBlocked), false);
  assert.equal(resolveAct2FireDecision(wBlocked, 'rekindled', store).reason, 'weapon_upgraded_in_act');

  // Clean run with 3 papers + well defended + zero upgrades -> rekindled succeeds!
  const wRekindle = makeWorld('FIRE-REKINDLED');
  collectOlmedoPaper(wRekindle, 'paper_1');
  collectOlmedoPaper(wRekindle, 'paper_2');
  collectOlmedoPaper(wRekindle, 'paper_3');
  markBrineWellDefended(wRekindle);
  const resRekindle = resolveAct2FireDecision(wRekindle, 'rekindled', store);
  assert.equal(resRekindle.ok, true);
  assert.equal(resRekindle.factId, 'act2.forge.rekindled');
  assert.equal(resRekindle.opensLastGuardEnding, true);
  assert.equal(hasStoryFact(getNarrativeMemory(store), 'act2.forge.rekindled'), true);

  // Burning & Doused mutually exclude each other and prior forge choice
  const wDouse = makeWorld('FIRE-DOUSE');
  const resDouse = resolveAct2FireDecision(wDouse, 'doused', store);
  assert.equal(resDouse.ok, true);
  assert.equal(resDouse.darkAmarraStreets, 3);
  assert.equal(hasStoryFact(getNarrativeMemory(store), 'act2.forge.doused'), true);
  assert.equal(hasStoryFact(getNarrativeMemory(store), 'act2.forge.rekindled'), false);

  const wBurn = makeWorld('FIRE-BURN');
  const resBurn = resolveAct2FireDecision(wBurn, 'burning', store);
  assert.equal(resBurn.ok, true);
  assert.equal(resBurn.strongerWhisperingWeapons, true);
  assert.equal(hasStoryFact(getNarrativeMemory(store), 'act2.forge.burning'), true);
  assert.equal(hasStoryFact(getNarrativeMemory(store), 'act2.forge.doused'), false);

  resetWorldSaveV2CacheForTest(null);
});

test('First Echo Act 2 pre-boss line & answering twice records act2.echo.fed + raises Rift Pressure, plus Yield Table fact', () => {
  const store = makeMemoryStorage();
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(10));
  const world = makeWorld('ECHO-ACT2');

  const pre = triggerFirstEchoAct2Line(world);
  assert.equal(pre?.text, FIRST_ECHO_ACT2_SCENE.fixedPreBossLine.text);
  assert.equal(pre?.breath, 'S');
  assert.equal(triggerFirstEchoAct2Line(world), null, 'Fixed line emits once');

  const p0 = getActiveRiftPressure(world);
  const r1 = answerFirstEchoAct2(world, store);
  assert.equal(r1.ok, true);
  assert.equal(r1.repliesCount, 1);
  assert.equal(r1.echoFedNow, false);
  assert.equal(r1.riftPressure, p0 + 1);
  assert.equal(hasStoryFact(getNarrativeMemory(store), 'act2.echo.fed'), false);

  const r2 = answerFirstEchoAct2(world, store);
  assert.equal(r2.ok, true);
  assert.equal(r2.repliesCount, 2);
  assert.equal(r2.echoFedNow, true);
  assert.equal(r2.riftPressure, p0 + 2);
  assert.equal(hasStoryFact(getNarrativeMemory(store), 'act2.echo.fed'), true);

  // Yield table records act2.yield.found
  assert.equal(collectAct2YieldTable(world, store).ok, true);
  assert.equal(hasStoryFact(getNarrativeMemory(store), 'act2.yield.found'), true);

  // Runtime state stays cleanly JSON-serializable
  assert.doesNotThrow(() => JSON.stringify(world.runtime));
  recordStoryFact(world, 'act2.olmedo.rested', store);
  resetWorldSaveV2CacheForTest(null);
});
