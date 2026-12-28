import test from 'node:test';
import assert from 'node:assert/strict';
import type { EnemyArchetype, GameEvents } from '../../core/types';
import { World } from '../../core/World';
import { ENEMY_CONFIGS } from '../../entities/Enemy';
import { EventBus } from '../../engine/EventBus';
import type { EnemyEncounterVisualSnapshot } from '../../systems/telegraphSystem';
import { createEnemy } from '../../entities/Enemy';
import { SeededRng } from '../../engine/SeededRng';
import { hasPaintedFigure } from '../atlas/enemyBodies';
import { BIOME_CINEMATIC_GRADING } from '../hybrid/cinematicAtmosphereFilter';
import { computeDiegeticGroundFillAlpha, DIEGETIC_TELEGRAPH_LIMITS } from '../layers/diegeticTelegraphPrimitives';
import { BIOME_LIGHTING_PROFILES, computeEffectiveDarknessAlpha } from '../layers/dramaticLightingLayer';
import { drawArticulatedBody } from '../layers/enemyArticulatedLayer';
import { HERO_SHADOW_UMBRA_OPACITY } from '../layers/shadowOcclusion2D';
import { drawUnifiedTelegraphsGround, drawUnifiedTelegraphsGroundUnderlay } from '../layers/unifiedTelegraphLayer';

function makeNoopCtx(): CanvasRenderingContext2D {
  const noop = () => {};
  return new Proxy({} as CanvasRenderingContext2D, {
    get(_target, prop) {
      if (prop === 'measureText') return () => ({ width: 40 });
      return noop;
    },
    set() {
      return true;
    },
  });
}

test('every enemy archetype in ENEMY_CONFIGS has its own body, painted or live', () => {
  const archetypes = Object.keys(ENEMY_CONFIGS) as EnemyArchetype[];
  assert.ok(archetypes.length >= 20);
  for (const archetype of archetypes) {
    if (archetype === 'boss' || hasPaintedFigure(archetype)) continue;
    let fills = 0;
    const ctx = new Proxy({} as CanvasRenderingContext2D, {
      get: (_t, prop) => () => void (prop === 'fill' || prop === 'fillRect' ? fills++ : 0),
      set: () => true,
    });
    const e = createEnemy(1, archetype, { x: 0, y: 0 }, 1, new SeededRng('BODY'));
    drawArticulatedBody(ctx, e, '#5b6fa8', 1, 0, 0);
    assert.ok(fills > 0, `${archetype} has no body`);
  }
});

test('diegetic telegraph ground alpha stays <= 0.14 across progress/overlaps and split passes run safely', () => {
  for (const heavy of [false, true]) {
    for (const overlap of [1, 2, 4, 6]) {
      for (const progress of [0, 0.25, 0.5, 0.85, 1]) {
        const a = computeDiegeticGroundFillAlpha(progress, heavy, overlap);
        assert.ok(a > 0 && a <= DIEGETIC_TELEGRAPH_LIMITS.maxGroundFillAlpha && a <= 0.15, `Unexpected alpha ${a}`);
      }
    }
  }

  const ctx = makeNoopCtx();
  const world = new World(new EventBus<GameEvents>(3), 'TELEGRAPH-SPLIT');
  const emptySnap: EnemyEncounterVisualSnapshot = { telegraphs: [], tethers: [], directionalShields: [], channels: [], eliteAffixes: [] };
  const busySnap: EnemyEncounterVisualSnapshot = {
    telegraphs: [
      { id: 1, enemyId: 1, tier: 'T1', shape: 'line', x: 100, y: 100, targetX: 280, targetY: 140, radius: 180, angle: 0.2, remainingSec: 0.35, durationSec: 0.7, progress: 0.5, lockInActive: false, interruptible: false },
      { id: 2, enemyId: 2, tier: 'T2', shape: 'circle', x: 200, y: 200, radius: 72, angle: 0, remainingSec: 0.08, durationSec: 1.0, progress: 0.92, lockInActive: true, interruptible: false },
      { id: 3, enemyId: 3, tier: 'T3', shape: 'circle', x: 300, y: 200, radius: 54, angle: 0, remainingSec: 0.9, durationSec: 1.5, progress: 0.4, lockInActive: false, interruptible: true },
    ],
    tethers: [],
    directionalShields: [],
    channels: [],
    eliteAffixes: [],
  };
  assert.doesNotThrow(() => {
    drawUnifiedTelegraphsGroundUnderlay(ctx, emptySnap);
    drawUnifiedTelegraphsGround(ctx, world, emptySnap);
    drawUnifiedTelegraphsGroundUnderlay(ctx, busySnap);
    drawUnifiedTelegraphsGround(ctx, world, busySnap);
  });
});

test('tech macro-contrast lighting, shadow occlusion, and GPU grading meet thresholds while easing at <= 2 HP', () => {
  assert.ok(BIOME_LIGHTING_PROFILES.tech.baseDarkness.balanced >= 0.7);
  assert.ok(BIOME_CINEMATIC_GRADING.tech.contrast >= 1.2);
  assert.ok(HERO_SHADOW_UMBRA_OPACITY >= 0.8);
  const fullHp = computeEffectiveDarknessAlpha({ biomeId: 'tech', mood: 'balanced', localPlayerHp: 6 });
  const lowHp = computeEffectiveDarknessAlpha({ biomeId: 'tech', mood: 'balanced', localPlayerHp: 2 });
  assert.ok(lowHp < fullHp, 'Darkness must still ease at <= 2 HP');
});
