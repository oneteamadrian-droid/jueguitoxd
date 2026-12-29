import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_DIFFICULTY_MODE,
  DIFFICULTY_MODE_LIST,
  DIFFICULTY_MODES,
  getDifficultyModeDef,
  sanitizeDifficultyMode,
} from '../data/difficultyModes';
import type { GameEvents } from '../core/types';
import { World } from '../core/World';
import { EventBus } from '../engine/EventBus';
import { SeededRng } from '../engine/SeededRng';
import { createEnemy } from '../entities/Enemy';
import { recordStoryFact } from '../core/narrative/storyFacts';
import { createDefaultWorldSaveV2, getNarrativeMemory, resetWorldSaveV2CacheForTest } from '../core/save/worldSaveStore';
import { getPlayerMedkitState, resetMedkitsForRun } from './medkitSystem';
import { armHeavyEnemyTelegraph, getDynamicAttackTokenCap } from './enemyAI/stageEscalation';
import {
  getSomaticFearSignals,
  tickSomaticFearSystem,
  triggerSomaticFearBeat,
} from './somaticFearSystem';
import {
  evaluateRangedShotCommitment,
  openStrictParryWindow,
} from './weapons/combatCommitmentAndParry';

const DT = 1 / 60;

function makeWorld(seed = 'FEAR_DIFF'): World {
  const world = new World(new EventBus<GameEvents>(8), seed);
  world.resetRun(seed, false, 1);
  world.enemies = [];
  world.room.obstacles = [];
  world.room.wallBlocks = [];
  return world;
}

test('1. Somatic fear transitions cleanly through calm -> fear/alert -> exhausted -> calm and NEVER alters combat aim or control', () => {
  const world = makeWorld('FEAR01');
  const p = world.player;
  p.vx = 0;
  p.vy = 0;
  p.aimAngle = 0.42;
  p.triggerHeat = 0;

  assert.equal(getSomaticFearSignals(world).state, 'calm');
  assert.equal(getSomaticFearSignals(world).idleHandTremor01, 0);
  assert.equal(getSomaticFearSignals(world).shortBreathActive, false);
  assert.equal(getSomaticFearSignals(world).twoTapOffbeatMs, 0);

  // Scripted narrative fear beat (e.g. fake-Ilsa radio / Bed 7 / Reyes rising)
  triggerSomaticFearBeat(world, 'fake_ilsa_radio', 1.5);
  tickSomaticFearSystem(world, DT);
  const duringFear = getSomaticFearSignals(world);
  assert.equal(duringFear.state, 'fear');
  assert.ok(duringFear.idleHandTremor01 > 0, 'idle hands must expose readable tremor during fear');
  assert.equal(duringFear.shortBreathActive, true);
  assert.ok(duringFear.twoTapOffbeatMs > 0);

  // Iron rule: aimAngle and evaluated ranged shot aim are NEVER degraded by somatic fear
  assert.equal(p.aimAngle, 0.42);
  const shot = evaluateRangedShotCommitment(world, p, 'sniper', 12);
  assert.equal(shot.aimAngle, 0.42, 'somatic fear must NEVER reduce combat aim accuracy');

  // While moving, idleHandTremor01 drops to 0 (hands steady in action)
  p.vx = 240;
  tickSomaticFearSystem(world, DT);
  assert.equal(getSomaticFearSignals(world).idleHandTremor01, 0);
  p.vx = 0;

  // Fear expires -> exhausted tail -> calm
  for (let i = 0; i < 100; i++) tickSomaticFearSystem(world, DT);
  assert.equal(getSomaticFearSignals(world).state, 'exhausted');
  for (let i = 0; i < 100; i++) tickSomaticFearSystem(world, DT);
  assert.equal(getSomaticFearSignals(world).state, 'calm');
  assert.equal(getSomaticFearSignals(world).twoTapOffbeatMs, 0);

  // Monolith antechamber enters 'alert' state
  triggerSomaticFearBeat(world, 'monolith_antechamber', 1.0);
  assert.equal(getSomaticFearSignals(world).state, 'alert');
});

test('2. All 3 canonical difficulty modes adjust aggression/telegraphs/resources/parry margins without HP sponges or story changes', () => {
  assert.equal(DEFAULT_DIFFICULTY_MODE, 'asedio');
  assert.deepEqual(
    DIFFICULTY_MODE_LIST.map((d) => [d.id, d.label]),
    [
      ['relevo', 'Relevo'],
      ['asedio', 'Asedio'],
      ['sin_relevo', 'Sin relevo'],
    ],
  );
  assert.equal(sanitizeDifficultyMode('invalid'), 'asedio');

  const relevo = DIFFICULTY_MODES.relevo;
  const asedio = DIFFICULTY_MODES.asedio;
  const sinRelevo = DIFFICULTY_MODES.sin_relevo;

  // Zero HP-sponge scaling and zero story fact alteration across all 3 modes
  for (const mode of DIFFICULTY_MODE_LIST) {
    assert.equal(mode.enemyHpMult, 1);
    assert.equal(mode.altersStoryFacts, false);
  }

  // Ordering invariants: aggression, telegraphs, parry window, medkits, ammo drops
  assert.ok(relevo.enemyCadenceMult > asedio.enemyCadenceMult && asedio.enemyCadenceMult > sinRelevo.enemyCadenceMult);
  assert.ok(relevo.enemyTelegraphMult > asedio.enemyTelegraphMult && asedio.enemyTelegraphMult > sinRelevo.enemyTelegraphMult);
  assert.ok(relevo.parryWindowMult > asedio.parryWindowMult && asedio.parryWindowMult > sinRelevo.parryWindowMult);
  assert.ok(relevo.startingMedkits > asedio.startingMedkits && asedio.startingMedkits > sinRelevo.startingMedkits);
  assert.ok(relevo.ammoDropChanceMult > asedio.ammoDropChanceMult && asedio.ammoDropChanceMult > sinRelevo.ammoDropChanceMult);

  // Live simulation reflects each difficulty mode cleanly
  const world = makeWorld('DIFF_LIVE');
  const foe = createEnemy(world.allocId(), 'lancer', { x: 400, y: 400 }, 1, new SeededRng('df'));

  world.setDifficultyMode('relevo');
  resetMedkitsForRun(world);
  const relTokens = getDynamicAttackTokenCap(world);
  const relTele = armHeavyEnemyTelegraph(world, foe, 'direct', 0.72);
  world.player.parryCooldown = 0;
  openStrictParryWindow(world, world.player, 90, 1.2, 24, 0);
  const relParry = world.player.parryWindowTimer ?? 0;
  const relMeds = getPlayerMedkitState(world, world.player).charges;

  world.setDifficultyMode('sin_relevo');
  resetMedkitsForRun(world);
  const sinTokens = getDynamicAttackTokenCap(world);
  const sinTele = armHeavyEnemyTelegraph(world, foe, 'direct', 0.72);
  world.player.parryCooldown = 0;
  openStrictParryWindow(world, world.player, 90, 1.2, 24, 0);
  const sinParry = world.player.parryWindowTimer ?? 0;
  const sinMeds = getPlayerMedkitState(world, world.player).charges;

  assert.ok(sinTokens > relTokens, 'Sin relevo must increase room attack tokens vs Relevo');
  assert.ok(sinTele < relTele, 'Sin relevo must tighten heavy telegraph duration vs Relevo');
  assert.ok(sinParry < relParry, 'Sin relevo must tighten parry timing margin vs Relevo');
  assert.ok(sinMeds < relMeds, 'Sin relevo must start with fewer medkits vs Relevo');
  assert.equal(getDifficultyModeDef(world.getDifficultyMode()).id, 'sin_relevo');

  // Story facts record identically regardless of active difficulty
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(1));
  recordStoryFact(world, 'act1.gate.preserved');
  assert.ok(getNarrativeMemory().facts.includes('act1.gate.preserved'));
  resetWorldSaveV2CacheForTest(null);
});
