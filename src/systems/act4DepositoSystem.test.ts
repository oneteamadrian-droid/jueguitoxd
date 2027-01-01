import assert from 'node:assert/strict';
import test from 'node:test';
import { createDefaultNarrativeMemory } from '../core/narrative/narrativeMemory';
import { resolveDepositoAllies } from './act4DepositoSystem';

test('resolveDepositoAllies: only who you brought arrives (empty legacy memory brings only Kael)', () => {
  const res = resolveDepositoAllies(createDefaultNarrativeMemory());
  assert.equal(res.routeId, 'la_linea');
  assert.equal(res.pacto.kaelPresent, true);
  assert.deepEqual(res.pacto.survivingSquadAllies, []);
  assert.equal(res.pacto.brunPresent, false);
  assert.equal(res.marea.present, false);
  assert.equal(res.marea.sharedTrench, false);
  assert.equal(res.marea.trenchRhythm, 'pacto_alone');
  assert.equal(res.vigilia.ceasefire, false);
  assert.equal(res.lealFilters.active, false);
  assert.equal(res.lealFilters.corrosiveRainMitigation, 0);
  assert.equal(res.nadirTower.joined, false);
  assert.equal(res.nadirTower.state, 'absent');
  assert.deepEqual(res.arrivedAllies, ['kael']);
});

test('resolveDepositoAllies: act1.truce.teru_shot yields Yhara+Marea shared trench with single breathing rhythm & Ithe translating', () => {
  const res = resolveDepositoAllies({
    ...createDefaultNarrativeMemory(),
    activeRouteId: 'la_orilla',
    savedAllies: ['ilsa', 'teo'],
    fallenAllies: ['teo'],
    facts: [
      'act1.truce.teru_shot',
      'act1.brun.saved',
      'act2.nadir.joined',
      'act3.veyra.parley',
      'act4.leal.spared',
    ],
  });

  assert.equal(res.routeId, 'la_orilla');
  assert.deepEqual(res.pacto.survivingSquadAllies, ['ilsa']);
  assert.equal(res.pacto.brunPresent, true);

  // Yhara + Marea shared trench at single breathing rhythm, Ithe translates
  assert.equal(res.marea.present, true);
  assert.equal(res.marea.yharaPresent, true);
  assert.equal(res.marea.sharedTrench, true);
  assert.equal(res.marea.singleBreathingRhythm, true);
  assert.equal(res.marea.itheTranslates, true);
  assert.equal(res.marea.flankLost, false);
  assert.equal(res.marea.trenchRhythm, 'single_breath');
  assert.equal(res.marea.commsState, 'ithe_translates');
  assert.equal(res.combatModifiers.sharedTrenchCohesionBonus, true);
  assert.equal(res.combatModifiers.flankBreachExtraWaves, 0);

  // Goran Leal filters & Vigilia ceasefire
  assert.equal(res.lealFilters.active, true);
  assert.equal(res.lealFilters.corrosiveRainMitigation, 0.5);
  assert.equal(res.vigilia.ceasefire, true);

  // Line is holding without flank loss -> Nadir stays on low parapet (doesn't climb tower)
  assert.equal(res.nadirTower.joined, true);
  assert.equal(res.nadirTower.breakingPointTriggered, false);
  assert.equal(res.nadirTower.climbsTower, false);
  assert.equal(res.nadirTower.state, 'holds_low_parapet');

  assert.ok(res.arrivedAllies.includes('ilsa'));
  assert.ok(!res.arrivedAllies.includes('teo'));
  assert.ok(res.arrivedAllies.includes('yhara'));
  assert.ok(res.arrivedAllies.includes('ithe'));
  assert.ok(res.arrivedAllies.includes('goran_leal'));
  assert.ok(res.arrivedAllies.includes('nadir'));
  assert.ok(res.arrivedAllies.includes('veyra'));
});

test('resolveDepositoAllies: act1.truce.watched causes misread order costing a flank, triggering Nadir tower breaking-point climb', () => {
  const withoutNadir = resolveDepositoAllies({
    ...createDefaultNarrativeMemory(),
    activeRouteId: 'la_orilla',
    facts: ['act1.truce.watched'],
  });
  assert.equal(withoutNadir.marea.present, true);
  assert.equal(withoutNadir.marea.itheTranslates, false);
  assert.equal(withoutNadir.marea.singleBreathingRhythm, false);
  assert.equal(withoutNadir.marea.flankLost, true);
  assert.equal(withoutNadir.marea.trenchRhythm, 'fractured_flank');
  assert.equal(withoutNadir.marea.commsState, 'misread_order_flank_lost');
  assert.equal(withoutNadir.combatModifiers.flankBreachExtraWaves, 1);

  const withNadir = resolveDepositoAllies({
    ...createDefaultNarrativeMemory(),
    activeRouteId: 'la_orilla',
    facts: ['act1.truce.watched', 'act2.nadir.joined'],
  });
  assert.equal(withNadir.marea.flankLost, true);
  assert.equal(withNadir.nadirTower.joined, true);
  assert.equal(withNadir.nadirTower.breakingPointTriggered, true);
  assert.equal(withNadir.nadirTower.climbsTower, true);
  assert.equal(withNadir.nadirTower.preventsFlankCollapse, true);
  assert.equal(withNadir.nadirTower.state, 'climbs_under_fire');
  assert.equal(withNadir.combatModifiers.flankBreachExtraWaves, 0);
});

test('resolveDepositoAllies: act1.truce.broken requires weapon surrender on la_orilla and excludes Marea on other routes', () => {
  const onOrilla = resolveDepositoAllies({
    ...createDefaultNarrativeMemory(),
    activeRouteId: 'la_orilla',
    facts: ['act1.truce.broken'],
  });
  assert.equal(onOrilla.marea.present, true);
  assert.equal(onOrilla.marea.weaponSurrenderRequired, true);
  assert.equal(onOrilla.marea.trenchRhythm, 'armed_standoff');
  assert.equal(onOrilla.marea.commsState, 'weapon_surrender_required');
  assert.equal(onOrilla.combatModifiers.weaponSurrenderPenaltyActive, true);

  const onLinea = resolveDepositoAllies({
    ...createDefaultNarrativeMemory(),
    activeRouteId: 'la_linea',
    facts: ['act1.truce.broken', 'act4.watch.enlisted'],
  });
  assert.equal(onLinea.marea.present, false);
  assert.equal(onLinea.marea.weaponSurrenderRequired, false);
  assert.equal(onLinea.pacto.enlistedWatchPresent, true);
  assert.ok(onLinea.arrivedAllies.includes('los_nueve'));
  assert.ok(!onLinea.arrivedAllies.includes('yhara'));
});

test('resolveDepositoAllies: the queue of Act 2 and the debt of Act 3 decide who comes over the truce', () => {
  const trench = (routeId: 'la_linea' | 'la_orilla', ...facts: string[]) =>
    resolveDepositoAllies({ ...createDefaultNarrativeMemory(), activeRouteId: routeId, facts }).marea;
  const KEPT = ['act2.queue.kept', 'act3.debt.paid'];
  const rows: readonly [string, ReturnType<typeof trench>, Partial<ReturnType<typeof trench>>][] = [
    ['Teru and both kept', trench('la_orilla', 'act1.truce.teru_shot', ...KEPT), { present: true, singleBreathingRhythm: true, itheTranslates: true, strained: false }],
    ['looked on and both kept', trench('la_linea', 'act1.truce.watched', ...KEPT), { present: true, flankLost: true, strained: false }],
    ['broken truce, both kept, any route', trench('la_linea', 'act1.truce.broken', ...KEPT), { present: true, weaponSurrenderRequired: true }],
    ['no truce, both kept', trench('la_linea', ...KEPT), { present: true, singleBreathingRhythm: true, weaponSurrenderRequired: false }],
    ['no truce, only one kept', trench('la_linea', 'act2.queue.kept'), { present: false, hostile: false }],
    ['Teru, one broken', trench('la_orilla', 'act1.truce.teru_shot', 'act2.queue.broken', 'act3.debt.paid'), { present: true, singleBreathingRhythm: false, strained: true, itheTranslates: true }],
    ['the other one broken', trench('la_orilla', 'act3.debt.broken'), { present: true, singleBreathingRhythm: false, strained: true }],
    ['broken truce, one broken, La orilla', trench('la_orilla', 'act1.truce.broken', 'act3.debt.broken'), { present: true, strained: true, weaponSurrenderRequired: true }],
    ['both broken, even with Teru', trench('la_orilla', 'act1.truce.teru_shot', 'act2.queue.broken', 'act3.debt.broken'), { present: false, hostile: true, yharaPresent: false }],
  ];
  for (const [name, got, want] of rows) {
    for (const [key, value] of Object.entries(want)) assert.equal(got[key as keyof typeof got], value, `${name}: ${key}`);
  }
});
