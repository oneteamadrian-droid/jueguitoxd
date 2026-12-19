import assert from 'node:assert/strict';
import test from 'node:test';
import type { GameEvents } from '../../core/types';
import { World } from '../../core/World';
import { EventBus } from '../../engine/EventBus';
import type { EnemyEncounterVisualSnapshot } from '../../systems/telegraphSystem';
import {
  computeDiegeticGroundFillAlpha,
  DIEGETIC_TELEGRAPH_LIMITS,
  isImpactLockFlashActive,
} from '../layers/diegeticTelegraphPrimitives';
import { drawUnifiedTelegraphsEmissive, drawUnifiedTelegraphsGround } from '../layers/unifiedTelegraphLayer';

test('Diegetic telegraph ground fill alpha stays <= 0.16 and split pass handles empty and overlapping cues safely', () => {
  for (const heavy of [false, true]) {
    for (const p of [-0.2, 0, 0.25, 0.5, 0.85, 1, 1.5]) {
      const alpha = computeDiegeticGroundFillAlpha(p, heavy);
      assert.ok(alpha >= DIEGETIC_TELEGRAPH_LIMITS.minGroundFillAlpha && alpha <= 0.16, `alpha=${alpha}`);
    }
  }
  assert.equal(isImpactLockFlashActive(0.12, false, 0.5), true);
  assert.equal(isImpactLockFlashActive(0.45, false, 0.5), false);

  const recordedAlphas: number[] = [];
  let curAlpha = 1;
  const ctx = {
    get globalAlpha() { return curAlpha; },
    set globalAlpha(v: number) { curAlpha = v; },
    save() {}, restore() { curAlpha = 1; }, translate() {}, rotate() {},
    beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {},
    setLineDash() {}, stroke() {},
    fill() { recordedAlphas.push(curAlpha); },
    fillRect() { recordedAlphas.push(curAlpha); },
  } as unknown as CanvasRenderingContext2D;

  const world = new World(new EventBus<GameEvents>(4), 'DIEGETIC-TEST');
  const emptySnap: EnemyEncounterVisualSnapshot = { telegraphs: [], directionalShields: [], tethers: [], eliteAffixes: [], channels: [] };
  drawUnifiedTelegraphsGround(ctx, world, emptySnap, 0.5);
  drawUnifiedTelegraphsEmissive(ctx, world, emptySnap, 0.5);

  const overlappingSnap: EnemyEncounterVisualSnapshot = {
    ...emptySnap,
    telegraphs: [
      { id: 1, enemyId: 1, tier: 'T2', shape: 'circle', x: 200, y: 200, radius: 64, angle: 0, progress: 0.9, remainingSec: 0.1, durationSec: 1.0, lockInActive: true, interruptible: false },
      { id: 2, enemyId: 2, tier: 'T2', shape: 'line', x: 180, y: 200, targetX: 420, targetY: 200, width: 24, radius: 240, angle: 0, progress: 0.7, remainingSec: 0.3, durationSec: 1.0, lockInActive: false, interruptible: false },
      { id: 3, enemyId: 3, tier: 'T1', shape: 'arc', x: 220, y: 210, radius: 90, angle: 0.5, coneHalfAngle: 0.9, progress: 0.6, remainingSec: 0.4, durationSec: 1.0, lockInActive: false, interruptible: false },
      { id: 4, enemyId: 4, tier: 'T3', shape: 'circle', x: 210, y: 190, radius: 52, angle: 0, progress: 0.4, remainingSec: 0.6, durationSec: 1.0, lockInActive: false, interruptible: true },
    ],
  };
  drawUnifiedTelegraphsGround(ctx, world, overlappingSnap, 1.2);
  assert.ok(recordedAlphas.length >= 4);
  for (const a of recordedAlphas) assert.ok(a <= 0.16, `Ground fill alpha ${a} exceeded 0.16 cap`);
  drawUnifiedTelegraphsEmissive(ctx, world, overlappingSnap, 1.2);
});
