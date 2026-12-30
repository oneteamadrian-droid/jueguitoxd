import assert from 'node:assert/strict';
import test from 'node:test';
import type { BossPhase } from '../core/types';
import { ARENA_BOSS_CATALOG } from './arenaBosses';
import { BOSS_CATALOG, BOSS_MAP } from './bosses';
import { BOSS_BODIES, placeBossPart, type BossBodyId } from './bossParts';

const PHASES: readonly BossPhase[] = [1, 2, 3];

test('every boss in BOSS_CATALOG and ARENA_BOSS_CATALOG has 3 valid breakable pieces in BOSS_BODIES', () => {
  const expectedIds: BossBodyId[] = [
    ...BOSS_CATALOG.map((b) => b.id),
    ...ARENA_BOSS_CATALOG.map((b) => b.id),
  ];
  const actualIds = Object.keys(BOSS_BODIES) as BossBodyId[];
  assert.equal(actualIds.length, 16, `expected 16 bosses in BOSS_BODIES, got ${actualIds.length}`);
  assert.deepEqual([...actualIds].sort(), [...expectedIds].sort(), 'BOSS_BODIES keys must match all 13 act bosses + 3 arena bosses');

  for (const id of actualIds) {
    const body = BOSS_BODIES[id];
    assert.ok(Number.isFinite(body.size) && body.size > 0, `${id}: size must be > 0`);
    assert.equal(body.parts.length, 3, `${id}: must define exactly 3 pieces`);
    const names = new Set<string>();
    body.parts.forEach((part, idx) => {
      assert.ok(part.name.trim().length > 0, `${id} part ${idx}: name must be non-empty`);
      assert.ok(!names.has(part.name), `${id} part ${idx}: duplicate piece name "${part.name}"`);
      names.add(part.name);
      assert.ok(Number.isFinite(part.reach) && part.reach > 0, `${id} part ${idx} (${part.name}): reach must be > 0, got ${part.reach}`);
      assert.ok(Number.isFinite(part.x) && Number.isFinite(part.y), `${id} part ${idx} (${part.name}): coordinates must be finite`);
    });
  }
});

test('act boss pieces only stop attacks that belong to that boss and leave >= 1 attack per phase even when all pieces break', () => {
  for (const cfg of BOSS_CATALOG) {
    const body = BOSS_BODIES[cfg.id];
    const allBossAttacks = new Set([
      ...cfg.phasePatterns[1],
      ...cfg.phasePatterns[2],
      ...cfg.phasePatterns[3],
    ]);

    const allStopped = new Set<string>();
    body.parts.forEach((part, idx) => {
      for (const atk of part.stops) {
        assert.ok(
          allBossAttacks.has(atk),
          `${cfg.id} part ${idx} (${part.name}) stops unknown attack "${atk}"`,
        );
        allStopped.add(atk);
      }
    });

    for (const phase of PHASES) {
      const patterns = cfg.phasePatterns[phase];
      assert.ok(patterns.length > 0, `${cfg.id} phase ${phase} must have at least one attack`);
      const remaining = patterns.filter((atk) => !allStopped.has(atk));
      assert.ok(
        remaining.length >= 1,
        `${cfg.id} phase ${phase} has 0 remaining attacks when all 3 pieces are broken (patterns: ${patterns.join(', ')})`,
      );
    }
  }

  for (const arena of ARENA_BOSS_CATALOG) {
    const body = BOSS_BODIES[arena.id];
    assert.equal(BOSS_MAP[arena.id as keyof typeof BOSS_MAP], undefined);
    body.parts.forEach((part, idx) => {
      assert.equal(part.stops.length, 0, `arena boss ${arena.id} part ${idx} should stop tiers via stopsTier, not act attacks`);
      assert.notEqual(part.stopsTier, 'T1', `arena boss ${arena.id} part ${idx} must not stop fallback tier T1`);
    });
  }
});

test('placeBossPart mirrors x when looksLeft while keeping y and reach identical', () => {
  const radii = [42, 56] as const;
  for (const id of Object.keys(BOSS_BODIES) as BossBodyId[]) {
    const body = BOSS_BODIES[id];
    for (const radius of radii) {
      body.parts.forEach((part, idx) => {
        const right = placeBossPart(body, part, radius, false);
        const left = placeBossPart(body, part, radius, true);
        assert.equal(left.y, right.y, `${id} part ${idx} radius ${radius}: y must not change when looksLeft`);
        assert.equal(left.reach, right.reach, `${id} part ${idx} radius ${radius}: reach must not change when looksLeft`);
        assert.ok(right.reach > 0, `${id} part ${idx} radius ${radius}: world reach must be > 0`);
        if (part.x === 0) {
          assert.equal(Math.abs(left.x), 0, `${id} part ${idx}: x=0 stays centered`);
          assert.equal(Math.abs(right.x), 0, `${id} part ${idx}: x=0 stays centered`);
        } else {
          assert.equal(left.x, -right.x, `${id} part ${idx} radius ${radius}: left.x (${left.x}) must equal -right.x (${-right.x})`);
          assert.notEqual(left.x, right.x, `${id} part ${idx} radius ${radius}: non-zero x must mirror`);
        }
      });
    }
  }
});
