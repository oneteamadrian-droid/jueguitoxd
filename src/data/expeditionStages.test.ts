import assert from 'node:assert/strict';
import test from 'node:test';
import { generateStageGraph, validateStageGraph } from '../core/expedition/stageGraphGenerator';
import type { BossArchetypeId } from '../core/types';
import { BOSS_PATTERN_REGISTRY } from '../systems/enemyAI/bosses/bossPatternRegistry';
import { BOSS_MAP } from './bosses';
import { CAMPAIGN_ACTS } from './campaignActs';
import { selectStageMinibossId } from './expeditionStages';

const STORY_BOSS_IDS: ReadonlySet<BossArchetypeId> = new Set([
  'iron_warden',
  'sigil_oracle',
  'glass_sovereign',
  'cinder_seraph',
  'abyss_architect',
]);

test('Act 1 Stage 1-3 always selects canonical Capataz de Brecha and never leaks Act 2-5 story bosses across 100 seeds', () => {
  const act1 = CAMPAIGN_ACTS.find((a) => a.id === 'act_1_bastion')!;
  assert.equal(act1.guardianName, 'CAPATAZ DE BRECHA');
  assert.equal(BOSS_MAP.breach_foreman.name, act1.guardianName);
  assert.ok('breach_foreman' in BOSS_PATTERN_REGISTRY);

  for (let i = 0; i < 100; i++) {
    const seed = `ACT1_MINIBOSS_SEED_${i}`;
    const picked = selectStageMinibossId(seed, act1.id, act1.bossId);
    assert.equal(picked, 'breach_foreman', `Seed ${seed} must pick breach_foreman`);
    assert.equal(STORY_BOSS_IDS.has(picked), false, `Seed ${seed} must never leak a story boss (${picked})`);

    const graph = generateStageGraph(seed, act1.id, 3);
    const validation = validateStageGraph(graph);
    assert.equal(validation.ok, true, `Seed ${seed}: ${validation.errors.join('; ')}`);
    const exit = graph.nodes[graph.exitNodeId];
    assert.equal(exit.kind, 'miniboss');
    assert.equal(exit.bossArchetypeId, 'breach_foreman');
  }
});

test('Acts 2-5 Stage X-3 miniboss selection never spawns any Act closing story boss across 100 seeds', () => {
  const laterActs = CAMPAIGN_ACTS.filter((a) => a.id !== 'act_1_bastion');
  for (const act of laterActs) {
    for (let i = 0; i < 100; i++) {
      const seed = `LATER_ACT_${act.id}_${i}`;
      const picked = selectStageMinibossId(seed, act.id, act.bossId);
      assert.notEqual(picked, act.bossId);
      assert.equal(
        STORY_BOSS_IDS.has(picked),
        false,
        `${act.id} seed ${seed} leaked story boss ${picked}`,
      );
      assert.ok(picked in BOSS_PATTERN_REGISTRY, `${picked} missing from BOSS_PATTERN_REGISTRY`);
    }
  }
});
