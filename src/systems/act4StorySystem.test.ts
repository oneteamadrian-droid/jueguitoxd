import assert from 'node:assert/strict';
import test from 'node:test';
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
  ACT4_ECHO_WARNINGS,
  canParleyWithGoranLeal,
  canTriggerLaUltimaOrden,
  collectLosNueveMemory,
  GORAN_LEAL_SCENE,
  hasAllLosNueveMemories,
  KM9_CONFESSION_SCENE,
  LA_ULTIMA_ORDEN_SCENE,
  LOS_NUEVE_OPENING,
  LOS_NUEVE_SOLDIER_IDS,
  LOS_NUEVE_SOLDIERS,
  resolveAct4EchoWarning,
  resolveEchoWarningsVerdict,
  resolveGoranLealEncounter,
  resolveLosNueveDecision,
  startLosNueveEncounter,
  triggerEchoRadioExplanation,
  triggerKaelThirdPostEntry,
  triggerKm9Confession,
  triggerLaUltimaOrden,
  updateAct4StorySystem,
} from './act4StorySystem';

function makeMemoryStorage(): RunSaveStorageLike {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => { m.set(k, v); },
    removeItem: (k) => { m.delete(k); },
  };
}

function makeWorld(seed = 'ACT4-STORY'): World {
  return new World(new EventBus<GameEvents>(), seed);
}

test('Los tres avisos del primer eco are all true, compute believed (>=2) vs ignored (<2), and wire tactical consequences', () => {
  // All 3 warnings are canonical truth
  for (const warning of Object.values(ACT4_ECHO_WARNINGS)) {
    assert.equal(warning.isTrue, true);
    assert.equal(warning.warningLine.breath, 'C');
  }

  // Pure verdict helper: 2 believed -> believed; 1 believed -> ignored
  assert.equal(
    resolveEchoWarningsVerdict({ refinery_valve2: 'believe', marshal_bad_hand: 'believe', fake_kael_voice: 'ignore' }).verdictFactId,
    'act4.echo.believed',
  );
  assert.equal(
    resolveEchoWarningsVerdict({ refinery_valve2: 'believe', marshal_bad_hand: 'ignore', fake_kael_voice: 'ignore' }).verdictFactId,
    'act4.echo.ignored',
  );

  // Path A: Believe 2 of 3 -> act4.echo.believed
  const storeBelieved = makeMemoryStorage();
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(41));
  const wBelieved = makeWorld('ACT4-WARN-BELIEVED');

  const w1 = resolveAct4EchoWarning(wBelieved, 'refinery_valve2', 'believe', storeBelieved);
  assert.equal(w1.ok, true);
  assert.equal(w1.bypassesChoir, true);
  assert.equal(w1.factId, undefined);

  const w2 = resolveAct4EchoWarning(wBelieved, 'marshal_bad_hand', 'believe', storeBelieved);
  assert.equal(w2.ok, true);
  assert.equal(w2.unlocksLealParley, true);
  assert.equal(canParleyWithGoranLeal(wBelieved), true);
  assert.equal(w2.factId, undefined);

  const w3 = resolveAct4EchoWarning(wBelieved, 'fake_kael_voice', 'ignore', storeBelieved);
  assert.equal(w3.ok, true);
  assert.equal(w3.avoidsPortavocesAmbush, false);
  assert.equal(w3.lostLineSoldier, true);
  assert.equal(w3.factId, 'act4.echo.believed');
  assert.equal(hasStoryFact(getNarrativeMemory(storeBelieved), 'act4.echo.believed'), true);
  assert.equal(hasStoryFact(getNarrativeMemory(storeBelieved), 'act4.echo.ignored'), false);

  // Radio explanation & idempotency
  assert.equal(triggerEchoRadioExplanation(wBelieved).ok, true);
  assert.equal(triggerEchoRadioExplanation(wBelieved).ok, false);
  assert.equal(resolveAct4EchoWarning(wBelieved, 'refinery_valve2', 'ignore', storeBelieved).reason, 'already_resolved');

  // Path B: Believe 1 of 3 -> act4.echo.ignored
  const storeIgnored = makeMemoryStorage();
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(42));
  const wIgnored = makeWorld('ACT4-WARN-IGNORED');
  resolveAct4EchoWarning(wIgnored, 'refinery_valve2', 'ignore', storeIgnored);
  resolveAct4EchoWarning(wIgnored, 'marshal_bad_hand', 'ignore', storeIgnored);
  const finalIgnored = resolveAct4EchoWarning(wIgnored, 'fake_kael_voice', 'believe', storeIgnored);
  assert.equal(finalIgnored.avoidsPortavocesAmbush, true);
  assert.equal(finalIgnored.factId, 'act4.echo.ignored');
  assert.equal(hasStoryFact(getNarrativeMemory(storeIgnored), 'act4.echo.ignored'), true);

  resetWorldSaveV2CacheForTest(null);
});

test('Goran Leal (alive, 58, 3 deserted armies) honors warning 2 parley/spare (act4.leal.spared) vs forced fight', () => {
  assert.equal(GORAN_LEAL_SCENE.isLiving, true);
  assert.equal(GORAN_LEAL_SCENE.age, 58);
  assert.deepEqual(GORAN_LEAL_SCENE.desertedArmies, ['Pacto', 'Marea', 'Guardianes']);

  // Believing warning 2 unlocks parley and sparing writes act4.leal.spared
  const store = makeMemoryStorage();
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(43));
  const wParley = makeWorld('ACT4-LEAL-SPARE');
  resolveAct4EchoWarning(wParley, 'marshal_bad_hand', 'believe', store);

  const spared = resolveGoranLealEncounter(wParley, 'parley_spare', store);
  assert.equal(spared.ok, true);
  assert.equal(spared.outcome, 'spared');
  assert.equal(spared.parleyUnlockedByEchoWarning, true);
  assert.equal(spared.filtersSupplyAct5, true);
  assert.equal(spared.factId, 'act4.leal.spared');
  assert.ok(spared.lines.some((l) => l.text.includes('contara a los muertos por lo que rendían')));
  assert.equal(hasStoryFact(getNarrativeMemory(store), 'act4.leal.spared'), true);
  assert.equal(resolveGoranLealEncounter(wParley, 'fight', store).reason, 'already_resolved');

  // Ignoring warning 2 forces fight even if player tries to parley
  const storeFight = makeMemoryStorage();
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(44));
  const wFight = makeWorld('ACT4-LEAL-FIGHT');
  resolveAct4EchoWarning(wFight, 'marshal_bad_hand', 'ignore', storeFight);

  const forced = resolveGoranLealEncounter(wFight, 'parley_spare', storeFight);
  assert.equal(forced.ok, false);
  assert.equal(forced.reason, 'warning_ignored_fight_forced');
  assert.equal(forced.outcome, 'fought');
  assert.equal(forced.filtersSupplyAct5, false);
  assert.equal(hasStoryFact(getNarrativeMemory(storeFight), 'act4.leal.spared'), false);

  resetWorldSaveV2CacheForTest(null);
});

test('Kael third post entry & Kilómetro Nueve confession deliver canonical lines and record act4.kael.confessed', () => {
  const store = makeMemoryStorage();
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(45));
  const world = makeWorld('ACT4-KM9');

  const post = triggerKaelThirdPostEntry(world);
  assert.equal(post.ok, true);
  assert.equal(post.lines[0].text, 'Hasta aquí llegué la última vez.');
  assert.equal(post.lines[0].breath, 'R');

  const km9 = triggerKm9Confession(world, store);
  assert.equal(km9.ok, true);
  assert.equal(km9.factId, 'act4.kael.confessed');
  assert.equal(km9.lines.length, KM9_CONFESSION_SCENE.lines.length);
  assert.equal(km9.lines[0].text, 'En el Bastión llegamos a las cinco y doce. Salimos a las once.');
  assert.ok(km9.lines[3].text.includes('Cuatro años después le dije que volvía al amanecer. Y me creyó.'));
  assert.equal(hasStoryFact(getNarrativeMemory(store), 'act4.kael.confessed'), true);
  assert.equal(triggerKm9Confession(world, store).reason, 'already_resolved');

  // Co-op guest is strictly read-only
  const guest = makeWorld('ACT4-GUEST');
  guest.netRole = 'client';
  assert.equal(triggerKm9Confession(guest, store).reason, 'client_readonly');
  assert.equal(resolveAct4EchoWarning(guest, 'refinery_valve2', 'believe', store).reason, 'client_readonly');
  assert.equal(resolveGoranLealEncounter(guest, 'parley_spare', store).reason, 'client_readonly');

  resetWorldSaveV2CacheForTest(null);
});

test('Los Nueve collects all 8 canonical true memories and resolves relieved / enlisted / deceived with exclusive facts', () => {
  assert.equal(LOS_NUEVE_SOLDIER_IDS.length, 8);
  assert.equal(LOS_NUEVE_SOLDIERS.ciro_vela.trueMemory, 'Llevabas las cartas de los demás para que no se mojaran.');
  assert.equal(LOS_NUEVE_SOLDIERS.ines_abarca.trueMemory, 'Le pusiste nombre a la ametralladora: Paciencia.');
  assert.equal(LOS_NUEVE_SOLDIERS.dov_salcedo.trueMemory, 'Dormías de pie y lo negabas.');
  assert.equal(LOS_NUEVE_SOLDIERS.marta_quiroga.trueMemory, 'Contabas los niños que pasaban. Eran doscientos seis.');
  assert.equal(LOS_NUEVE_SOLDIERS.pavel_rios.trueMemory, 'Pediste perdón a la vaca.');
  assert.equal(LOS_NUEVE_SOLDIERS.lucio_amaya.trueMemory, 'No sabías nadar en un mundo sin mar, y te daba vergüenza.');
  assert.equal(LOS_NUEVE_SOLDIERS.noor_castell.trueMemory, 'Cambiaste tu turno para ver la lluvia.');
  assert.equal(LOS_NUEVE_SOLDIERS.julian_pena.trueMemory, 'Era tu primer día.');

  const store = makeMemoryStorage();
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(46));

  // 1. Relieved requires all 8 memories
  const wRelieve = makeWorld('ACT4-WATCH-RELIEF');
  const open = startLosNueveEncounter(wRelieve);
  assert.equal(open.length, LOS_NUEVE_OPENING.length);
  assert.equal(open[1].speaker, 'ciro_vela');
  assert.equal(open[1].breath, 'S');
  assert.equal(open[1].text, '¿Es usted el relevo?');

  assert.equal(resolveLosNueveDecision(wRelieve, 'relieved', store).reason, 'missing_memories');
  assert.equal(hasAllLosNueveMemories(wRelieve), false);

  for (let i = 0; i < LOS_NUEVE_SOLDIER_IDS.length; i++) {
    const res = collectLosNueveMemory(wRelieve, LOS_NUEVE_SOLDIER_IDS[i]);
    assert.equal(res.collected, true);
    assert.equal(res.totalCollected, i + 1);
    assert.equal(res.allEightCollected, i === 7);
  }
  assert.equal(hasAllLosNueveMemories(wRelieve), true);

  const relRes = resolveLosNueveDecision(wRelieve, 'relieved', store);
  assert.equal(relRes.ok, true);
  assert.equal(relRes.factId, 'act4.watch.relieved');
  assert.equal(relRes.anhelLanternUnlit, true);
  assert.ok(relRes.lines.some((l) => l.speaker === 'anhel' && l.text === 'Podemos recordar sin verlos.'));
  assert.equal(hasStoryFact(getNarrativeMemory(store), 'act4.watch.relieved'), true);

  // 2. Enlisted replaces watch fact exclusively
  const wEnlist = makeWorld('ACT4-WATCH-ENLIST');
  const enlRes = resolveLosNueveDecision(wEnlist, 'enlisted', store);
  assert.equal(enlRes.ok, true);
  assert.equal(enlRes.factId, 'act4.watch.enlisted');
  assert.equal(enlRes.armyAtThrone, true);
  assert.equal(enlRes.kaelRefusesEyeContact, true);
  assert.equal(hasStoryFact(getNarrativeMemory(store), 'act4.watch.enlisted'), true);
  assert.equal(hasStoryFact(getNarrativeMemory(store), 'act4.watch.relieved'), false);

  // 3. Deceived replaces watch fact exclusively
  const wDeceive = makeWorld('ACT4-WATCH-DECEIVE');
  const decRes = resolveLosNueveDecision(wDeceive, 'deceived', store);
  assert.equal(decRes.ok, true);
  assert.equal(decRes.factId, 'act4.watch.deceived');
  assert.ok(decRes.lines.some((l) => l.text === 'El relevo viene de camino.'));
  assert.equal(hasStoryFact(getNarrativeMemory(store), 'act4.watch.deceived'), true);
  assert.equal(hasStoryFact(getNarrativeMemory(store), 'act4.watch.enlisted'), false);

  resetWorldSaveV2CacheForTest(null);
});

test('La última orden (act4.kael.unheard) requires BOTH act4.watch.relieved and act4.ada.rested, else falls back cleanly', () => {
  const store = makeMemoryStorage();
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(47));

  // Only watch.relieved (Ada not rested) -> denied, player carves nine names fallback
  updateNarrativeMemory({ facts: ['act4.watch.relieved'] }, store);
  assert.equal(canTriggerLaUltimaOrden(getNarrativeMemory(store)), false);
  const wFallback = makeWorld('ACT4-FALLBACK');
  const fb = triggerLaUltimaOrden(wFallback, store);
  assert.equal(fb.ok, false);
  assert.equal(fb.reason, 'requires_relieved_and_ada_rested');
  assert.equal(fb.fallbackPlayerCarvesNames, true);
  assert.equal(hasStoryFact(getNarrativeMemory(store), 'act4.kael.unheard'), false);

  // Only ada.rested (watch enlisted) -> denied, no carving fallback
  updateNarrativeMemory({ facts: ['act4.watch.enlisted', 'act4.ada.rested'] }, store);
  assert.equal(canTriggerLaUltimaOrden(getNarrativeMemory(store)), false);
  const wEnlisted = makeWorld('ACT4-ENLISTED-NO-ORDER');
  const noOrd = triggerLaUltimaOrden(wEnlisted, store);
  assert.equal(noOrd.ok, false);
  assert.equal(noOrd.fallbackPlayerCarvesNames, false);
  assert.equal(hasStoryFact(getNarrativeMemory(store), 'act4.kael.unheard'), false);

  // Both act4.watch.relieved AND act4.ada.rested -> triggers La última orden!
  updateNarrativeMemory({ facts: ['act4.watch.relieved', 'act4.ada.rested'] }, store);
  assert.equal(canTriggerLaUltimaOrden(getNarrativeMemory(store)), true);
  const wOrder = makeWorld('ACT4-LAST-ORDER');
  const orderRes = triggerLaUltimaOrden(wOrder, store);
  assert.equal(orderRes.ok, true);
  assert.equal(orderRes.factId, LA_ULTIMA_ORDEN_SCENE.factId);
  assert.equal(orderRes.anhelLanternUnlit, true);
  assert.ok(orderRes.lines.some((l) => l.speaker === 'kael' && l.text === 'Se acabó. Pueden descansar.'));
  assert.ok(orderRes.lines.some((l) => l.speaker === 'anhel' && l.text === 'Podemos recordar sin verlos.'));
  assert.equal(hasStoryFact(getNarrativeMemory(store), 'act4.kael.unheard'), true);

  // Tick and JSON serializability
  updateAct4StorySystem(wOrder, 0.016);
  assert.doesNotThrow(() => JSON.stringify(wOrder.runtime));

  resetWorldSaveV2CacheForTest(null);
});
