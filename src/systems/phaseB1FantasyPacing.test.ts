import test from 'node:test';
import assert from 'node:assert/strict';
import type { GameEvents } from '../core/types';
import { World } from '../core/World';
import { RELIC_MAP } from '../data/relics';
import { EXPANDED_RELICS_A } from '../data/relicsExpandedA';
import { EXPANDED_RELICS_B } from '../data/relicsExpandedB';
import { resolveRelicFantasyTags } from '../data/runFantasyMappings';
import { SYNERGY_TIER_THRESHOLDS } from '../data/synergyBalance';
import { EventBus } from '../engine/EventBus';
import { SeededRng } from '../engine/SeededRng';
import { grantRelic } from './RelicSystem';
import { buildRelicDraftOptions, isBuildDefiningRelic, isFlatStatRelic } from './relics/relicDraft';
import { advancePeakMomentCharge } from './synergyCombatHooks';
import {
  buildHudRunSynergySnapshot,
  evaluatePlayerSynergies,
  markPlayerSynergiesDirty,
  resolveTierFromCount,
} from './synergyEvaluator';

test('Phase B1.1 — [2, 3, 5] tier thresholds, HUD nextThreshold progression, and Peak Moment activation at 5', () => {
  assert.deepEqual([...SYNERGY_TIER_THRESHOLDS], [2, 3, 5]);
  assert.equal(resolveTierFromCount(0), 0);
  assert.equal(resolveTierFromCount(1), 0);
  assert.equal(resolveTierFromCount(2), 2);
  assert.equal(resolveTierFromCount(3), 3);
  assert.equal(resolveTierFromCount(4), 3);
  assert.equal(resolveTierFromCount(5), 5);
  assert.equal(resolveTierFromCount(6), 5);

  const world = new World(new EventBus<GameEvents>(8), 'B1-PACING');
  world.resetRun('B1-PACING', false, 1);
  world.player.classId = 'iron_vanguard'; // +1 guard_counter, +1 parry_riposte
  world.player.unlockedWeapons = [];
  world.player.buildSnapshot = undefined;
  markPlayerSynergiesDirty(world, 0);

  let rt = evaluatePlayerSynergies(world, world.player, { recordCodex: false });
  assert.equal(rt.tagCounts.parry_riposte, 1);
  assert.equal(rt.tiers.parry_riposte, 0);
  let hud = buildHudRunSynergySnapshot(world, world.player);
  assert.equal(hud.topFantasies.find((f) => f.id === 'parry_riposte')?.nextThreshold, 2);

  // Reach 2 tags -> Tier 2 (nextThreshold 3)
  grantRelic(world, world.player, 'duelist_cape');
  rt = evaluatePlayerSynergies(world, world.player, { recordCodex: false });
  assert.equal(rt.tagCounts.parry_riposte, 2);
  assert.equal(rt.tiers.parry_riposte, 2);
  hud = buildHudRunSynergySnapshot(world, world.player);
  assert.equal(hud.topFantasies.find((f) => f.id === 'parry_riposte')?.nextThreshold, 3);

  // Reach 3 tags -> Tier 3 mid-spike (nextThreshold 5)
  grantRelic(world, world.player, 'razor_pommel');
  rt = evaluatePlayerSynergies(world, world.player, { recordCodex: false });
  assert.equal(rt.tagCounts.parry_riposte, 3);
  assert.equal(rt.tiers.parry_riposte, 3);
  hud = buildHudRunSynergySnapshot(world, world.player);
  assert.equal(hud.topFantasies.find((f) => f.id === 'parry_riposte')?.nextThreshold, 5);

  // Still cannot ignite Peak Moment at 4 tags
  grantRelic(world, world.player, 'iron_buckler');
  rt = evaluatePlayerSynergies(world, world.player, { recordCodex: false });
  assert.equal(rt.tagCounts.parry_riposte, 4);
  assert.equal(rt.tiers.parry_riposte, 3);
  assert.equal(advancePeakMomentCharge(world, world.player, 'parry_riposte', 3), false);

  // Reach 5 tags -> Tier 5 Peak Moment ignites!
  grantRelic(world, world.player, 'whetstone_oil');
  rt = evaluatePlayerSynergies(world, world.player, { recordCodex: false });
  assert.equal(rt.tagCounts.parry_riposte, 5);
  assert.equal(rt.tiers.parry_riposte, 5);
  hud = buildHudRunSynergySnapshot(world, world.player);
  assert.equal(hud.topFantasies.find((f) => f.id === 'parry_riposte')?.nextThreshold, null);
  assert.equal(advancePeakMomentCharge(world, world.player, 'parry_riposte', 3), true);
  assert.equal(rt.activePeak?.fantasyId, 'parry_riposte');
});

test('Phase B1.2 — parry_riposte and guard_counter each have >= 6 mapped relics across expanded A & B', () => {
  const expanded = [...EXPANDED_RELICS_A, ...EXPANDED_RELICS_B];
  const parryExpanded = expanded.filter((def) => resolveRelicFantasyTags(def.id, def.tags).includes('parry_riposte'));
  const guardExpanded = expanded.filter((def) => resolveRelicFantasyTags(def.id, def.tags).includes('guard_counter'));

  assert.ok(
    parryExpanded.length >= 6,
    `Expected >= 6 expanded relics feeding parry_riposte, got ${parryExpanded.length}`,
  );
  assert.ok(
    guardExpanded.length >= 6,
    `Expected >= 6 expanded relics feeding guard_counter, got ${guardExpanded.length}`,
  );
});

test('Phase B1.3 — standard drafts offer <= 1 flat-stat relic and rare_epic/room1_build_defining offer 0 across seeded rolls', () => {
  const world = new World(new EventBus<GameEvents>(8), 'B1-DRAFT-CAP');
  world.resetRun('B1-DRAFT-CAP', false, 1);

  for (let i = 0; i < 60; i++) {
    const std = buildRelicDraftOptions(world, world.player, 3, new SeededRng(`B1-STD-${i}`), undefined, 'standard');
    assert.equal(std.length, 3);
    const stdFlatCount = std.filter((opt) => opt.relicId && isFlatStatRelic(RELIC_MAP[opt.relicId])).length;
    assert.ok(stdFlatCount <= 1, `Standard draft seed ${i} offered ${stdFlatCount} flat-stat relics`);

    const rareEpic = buildRelicDraftOptions(
      world,
      world.player,
      3,
      new SeededRng(`B1-RE-${i}`),
      undefined,
      'rare_epic',
    );
    assert.equal(rareEpic.length, 3);
    const rareEpicFlatCount = rareEpic.filter((opt) => opt.relicId && isFlatStatRelic(RELIC_MAP[opt.relicId])).length;
    assert.equal(rareEpicFlatCount, 0, `rare_epic draft seed ${i} offered ${rareEpicFlatCount} flat-stat relics`);

    const room1 = buildRelicDraftOptions(
      world,
      world.player,
      3,
      new SeededRng(`B1-R1-${i}`),
      undefined,
      'room1_build_defining',
    );
    assert.equal(room1.length, 3);
    const room1FlatCount = room1.filter((opt) => opt.relicId && isFlatStatRelic(RELIC_MAP[opt.relicId])).length;
    assert.equal(room1FlatCount, 0, `room1_build_defining draft seed ${i} offered ${room1FlatCount} flat-stat relics`);
  }
});

test('Phase B1.4 — 10 upgraded relics (5 in A, 5 in B) classify as isBuildDefiningRelic and not isFlatStatRelic', () => {
  const upgradedA = ['prism_barrel', 'hellfire_crown', 'faraday_ring', 'duelist_cape', 'seraph_halo'] as const;
  const upgradedB = ['iron_buckler', 'razor_pommel', 'voltaic_wings', 'cathedral_bell', 'monolith_heart'] as const;

  const idsA = new Set(EXPANDED_RELICS_A.map((r) => r.id));
  const idsB = new Set(EXPANDED_RELICS_B.map((r) => r.id));

  for (const id of upgradedA) {
    assert.ok(idsA.has(id), `Expected ${id} in relicsExpandedA`);
    const def = RELIC_MAP[id];
    assert.equal(isBuildDefiningRelic(def), true, `${id} should be build-defining`);
    assert.equal(isFlatStatRelic(def), false, `${id} should not be flat-stat`);
  }
  for (const id of upgradedB) {
    assert.ok(idsB.has(id), `Expected ${id} in relicsExpandedB`);
    const def = RELIC_MAP[id];
    assert.equal(isBuildDefiningRelic(def), true, `${id} should be build-defining`);
    assert.equal(isFlatStatRelic(def), false, `${id} should not be flat-stat`);
  }
});
