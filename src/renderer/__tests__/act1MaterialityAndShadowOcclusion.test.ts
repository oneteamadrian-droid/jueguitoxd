import test from 'node:test';
import assert from 'node:assert/strict';
import type { GameEvents, ObstacleRect } from '../../core/types';
import { World } from '../../core/World';
import { ALL_BIOME_IDS } from '../../data/visualPalette';
import { EventBus } from '../../engine/EventBus';
import { BIOME_CINEMATIC_GRADING, CINEMATIC_ATMOSPHERE_DEFAULTS } from '../hybrid/cinematicAtmosphereFilter';
import { BIOME_LIGHTING_PROFILES, computeEffectiveDarknessAlpha } from '../layers/dramaticLightingLayer';
import {
  collectRoomShadowOccluders,
  computeShadowQuadForRect,
  createShadowOccluderPool,
  MAX_SHADOW_OCCLUDERS,
} from '../layers/shadowOcclusion2D';

test('computeShadowQuadForRect projects finite verts away from light across all 4 quadrants and handles inside rect safely', () => {
  const rect: ObstacleRect = { x: 100, y: 100, w: 60, h: 40 };
  const cx = 130;
  const cy = 120;
  const out = new Float32Array(8);
  const lights: Array<[number, number]> = [
    [20, 20],
    [240, 20],
    [240, 220],
    [20, 220],
    [130, 30],
    [130, 210],
    [30, 120],
    [230, 120],
  ];
  for (const [lx, ly] of lights) {
    assert.equal(computeShadowQuadForRect(lx, ly, rect, 240, out), true);
    for (let i = 0; i < 8; i++) assert.ok(Number.isFinite(out[i]), `Non-finite vert at index ${i}`);
    const farDistA = Math.hypot(out[6] - lx, out[7] - ly);
    const nearDistA = Math.hypot(out[0] - lx, out[1] - ly);
    const farDistB = Math.hypot(out[4] - lx, out[5] - ly);
    const nearDistB = Math.hypot(out[2] - lx, out[3] - ly);
    assert.ok(farDistA > nearDistA && farDistB > nearDistB, 'Projected edge must move away from light');
  }
  assert.equal(computeShadowQuadForRect(cx, cy, rect, 200, out), false);
  assert.equal(computeShadowQuadForRect(100, 120, rect, 200, out), false);
});

test('collectRoomShadowOccluders respects MAX_SHADOW_OCCLUDERS cap and reuses pool without reallocating', () => {
  const world = new World(new EventBus<GameEvents>(3), 'OCCLUDER-CAP');
  world.room.obstacles = [];
  world.room.wallBlocks = [];
  for (let i = 0; i < 65; i++) {
    world.room.obstacles.push({ x: 80 + i * 18, y: 200 + (i % 5) * 40, w: 32, h: 32 });
  }
  const pool = createShadowOccluderPool();
  const firstRef = pool.rects[0];
  const count = collectRoomShadowOccluders(world, pool, 120, 220);
  assert.equal(count, MAX_SHADOW_OCCLUDERS);
  assert.equal(pool.count, MAX_SHADOW_OCCLUDERS);
  assert.equal(pool.rects[0], firstRef);
  assert.equal(pool.rects.length, MAX_SHADOW_OCCLUDERS);
});

test('tech darkness contrast and GPU grading meet Act I bounds while easing at <= 2 HP and in Hub', () => {
  const techLight = BIOME_LIGHTING_PROFILES.tech;
  assert.ok(techLight.baseDarkness.balanced >= 0.58);
  assert.ok(techLight.baseDarkness.dramatic >= 0.7);
  const fullHp = computeEffectiveDarknessAlpha({ biomeId: 'tech', mood: 'balanced', localPlayerHp: 6 });
  const lowHp = computeEffectiveDarknessAlpha({ biomeId: 'tech', mood: 'balanced', localPlayerHp: 2 });
  const hub = computeEffectiveDarknessAlpha({ biomeId: 'tech', mood: 'balanced', localPlayerHp: 6, isHub: true });
  assert.ok(lowHp < fullHp);
  assert.ok(hub < fullHp);

  assert.ok(BIOME_CINEMATIC_GRADING.tech.contrast >= 1.1);
  assert.ok(CINEMATIC_ATMOSPHERE_DEFAULTS.vignetteStrength >= 0.35);
  for (const biomeId of ALL_BIOME_IDS) {
    const g = BIOME_CINEMATIC_GRADING[biomeId];
    assert.ok(Number.isFinite(g.contrast) && Number.isFinite(g.saturation));
    assert.ok(g.shadowTint.every(Number.isFinite) && g.highlightTint.every(Number.isFinite));
  }
});
