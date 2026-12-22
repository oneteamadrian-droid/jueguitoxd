import assert from 'node:assert/strict';
import test from 'node:test';
import type { GameEvents } from '../../core/types';
import { World } from '../../core/World';
import { ELEMENTAL_LIGHT_HEX } from '../../data/visualPalette';
import { EventBus } from '../../engine/EventBus';
import { createEnemy } from '../../entities/Enemy';
import { collectElementalLights, computeSynergySurge, createElementalLightPool, LOW_HP_SURGE_DAMPING } from '../layers/combatDynamicLights';

test('elemental lights keep the nearest afflicted enemies within 4/2/0 caps and reuse the pool', () => {
  const world = new World(new EventBus<GameEvents>(3), 'ELEMENTAL-LIGHTS');
  const me = world.getLocalPlayer();
  world.enemies.length = 0;
  for (let i = 0; i < 7; i++) {
    world.enemies.push(createEnemy(world.allocId(), 'censor', { x: me.x + 400 - i * 40, y: me.y }, 1, world.rng));
  }
  assert.equal(world.enemies.length, 7);
  const pool = createElementalLightPool();
  const slots = new Set(pool.slots);
  assert.equal(collectElementalLights(world, 'high', pool), 0, 'unafflicted enemies emit nothing');

  const timers = ['burnTimer', 'freezeTimer', 'stunTimer', 'poisonTimer', 'markTimer'] as const;
  world.enemies.forEach((e, i) => { e[timers[i % timers.length]] = 0.2 + i; });
  for (const [quality, cap] of [['high', 4], ['low', 2], ['off', 0]] as const) {
    assert.equal(collectElementalLights(world, quality, pool), cap);
    for (let i = 0; i < cap; i++) {
      const l = pool.slots[i];
      assert.equal(l.x, world.enemies[6 - i].x, 'nearest first');
      assert.equal(l.color, Object.values(ELEMENTAL_LIGHT_HEX)[(6 - i) % 5]);
      assert.ok(l.radius >= 95 && l.radius <= 145 && l.intensity >= 0.45 && l.intensity <= 0.75);
    }
  }
  assert.ok(pool.slots.length === 4 && pool.slots.every((s) => slots.has(s)), 'slot objects are reused');
});

test('synergy surge stays in [0, 1], ends with the peak and is damped at <= 2 HP', () => {
  for (let rem = -0.5; rem <= 5; rem += 0.05) {
    const full = computeSynergySurge(rem, 4.5, 6);
    assert.ok(full >= 0 && full <= 1);
    assert.ok(Math.abs(computeSynergySurge(rem, 4.5, 2) - full * LOW_HP_SURGE_DAMPING) < 1e-9);
  }
  assert.ok(computeSynergySurge(4.35, 4.5, 6) > 0.9, 'ignition peaks');
  for (const [r, d, hp] of [[0, 4.5, 6], [NaN, 4.5, 6], [2, NaN, 6], [2, 4.5, 0]]) assert.equal(computeSynergySurge(r, d, hp), 0);
});
