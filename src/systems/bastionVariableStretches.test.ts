import assert from 'node:assert/strict';
import test from 'node:test';
import { ACT1_LAMP_AMBER_HEX, ACT1_LAMP_HOT_HEX } from '../data/visualPalette';
import {
  BASTION_LANDMARK_IDS,
  BASTION_REFUGE_IDS,
  BASTION_STRETCH_IDS,
  getBastionAct1Region,
  validateBastionAct1Region,
} from '../core/worldRegion/bastionAct1Loader';
import {
  applyBastionStretchVariation,
  getBastionStretchVariant,
  resolveBastionRegionForRun,
  verifySectorAnchorsConnected,
} from './bastionVariableStretches';

test('Bastión variable stretches are deterministic for (runSeed, frontStep) and vary across seeds/steps', () => {
  const base = getBastionAct1Region();
  const runA1 = resolveBastionRegionForRun('BASTION-01', 2, base);
  const runA2 = resolveBastionRegionForRun('BASTION-01', 2, base);

  for (const id of BASTION_STRETCH_IDS) {
    assert.deepEqual(runA1.sectorById[id].collisionGrid, runA2.sectorById[id].collisionGrid);
    assert.deepEqual(runA1.sectorById[id].lights, runA2.sectorById[id].lights);
    assert.deepEqual(getBastionStretchVariant(id, 'BASTION-01', 2), getBastionStretchVariant(id, 'BASTION-01', 2));
  }

  // Landmarks and refuges are never mutated
  for (const fixedId of [...BASTION_LANDMARK_IDS, ...BASTION_REFUGE_IDS]) {
    assert.equal(getBastionStretchVariant(fixedId, 'BASTION-01', 2), null);
    assert.equal(applyBastionStretchVariation(base.sectorById[fixedId], 'BASTION-01', 2), base.sectorById[fixedId]);
    assert.equal(runA1.sectorById[fixedId], base.sectorById[fixedId]);
  }

  // Across a sample of seeds & front steps, variants, lighting moods, and cover densities actually diversify
  const seenVariants = new Set<string>();
  const seenMoods = new Set<string>();
  const seenDensities = new Set<string>();
  for (let i = 0; i < 24; i++) {
    const spec = getBastionStretchVariant('bastion_s1_trinchera_norte', `SEED_${i}`, i % 5)!;
    seenVariants.add(spec.variantId);
    seenMoods.add(spec.lightingMood);
    seenDensities.add(spec.coverDensity);
  }
  assert.ok(seenVariants.size >= 3, 'Should exercise multiple stretch layout variants');
  assert.ok(seenMoods.size >= 3, 'Should exercise multiple sodium lighting moods');
  assert.equal(seenDensities.size, 3, 'Should exercise all 3 cover densities');
});

test('Seeded stretch variations NEVER cut off any gate, switch, or Act 1 story slot across 40 runs', () => {
  const base = getBastionAct1Region();
  for (let i = 0; i < 40; i++) {
    const seed = `FRONT_${i * 7 + 13}`;
    const step = i % 7;
    const region = resolveBastionRegionForRun(seed, step, base);
    const report = validateBastionAct1Region(region);
    assert.equal(report.ok, true, `Run (${seed}, step ${step}) failed validation: ${report.errors.join('; ')}`);
    assert.equal(report.reachableBeatIds.length, 14);
    for (const sId of BASTION_STRETCH_IDS) {
      const sec = region.sectorById[sId];
      assert.equal(verifySectorAnchorsConnected(sec), true, `Stretch ${sId} disconnected on ${seed}/${step}`);
      for (const light of sec.lights) {
        assert.ok(light.color === ACT1_LAMP_AMBER_HEX || light.color === ACT1_LAMP_HOT_HEX);
      }
    }
  }
});
