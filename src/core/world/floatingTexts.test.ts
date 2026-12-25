import assert from 'node:assert/strict';
import test from 'node:test';
import { isDangerHue, PLAYER_THREAT_HEX } from '../../data/visualPalette';
import { EventBus } from '../../engine/EventBus';
import { createEnemy } from '../../entities/Enemy';
import { applyNetFx, bindHostFxCollector, capFxEvents } from '../netSnapshot';
import type { FloatingTextEntity, GameEvents, NetFxEvent } from '../types';
import { World } from '../World';

function createWorld(): World {
  const world = new World(new EventBus<GameEvents>(), 'READABLE');
  world.floatingTexts.clear();
  return world;
}

function active(world: World): FloatingTextEntity[] {
  const out: FloatingTextEntity[] = [];
  world.floatingTexts.forEachActive((ft) => out.push(ft));
  return out;
}

const visibleCallouts = (world: World): string[] =>
  active(world).filter((ft) => ft.category === 'callout' && !ft.queued).map((ft) => ft.text);
const waitingCallouts = (world: World): string[] =>
  active(world).filter((ft) => ft.queued).sort((a, b) => a.order - b.order).map((ft) => ft.text);

function hit(world: World, amount: number, x = 300): void {
  world.spawnFloatingText(x, 200, String(amount), '#ffffff', 'damage', 0.96, amount);
}

test('normal hits on one spot within 0.15s become one rising total', () => {
  const world = createWorld();
  hit(world, 20);
  world.updateVisualPools(0.1);
  hit(world, 16, 306);
  world.updateVisualPools(0.15);
  hit(world, 4);
  assert.deepEqual(active(world).map((ft) => ft.text), ['40']);

  world.updateVisualPools(0.16);
  hit(world, 9);
  hit(world, 7, 420);
  assert.deepEqual(active(world).map((ft) => ft.text).sort(), ['40', '7', '9'], 'late or distant hits start their own number');
});

test('a crit stays separate from the normal ticks around it', () => {
  const world = createWorld();
  const enemy = createEnemy(world.allocId(), 'lancer', { x: 400, y: 300 }, 1, world.rngs.ai);
  enemy.hp = enemy.maxHp = 1e6;
  world.enemies = [enemy];
  world.damageEnemy(enemy, 20, 0, 0, false);
  world.spawnFloatingText(enemy.x, enemy.y - enemy.radius - 10, 'CRÍT 90!', '#f59e0b', 'damage', 1.34);
  world.damageEnemy(enemy, 20, 0, 0, false);
  const texts = active(world).filter((ft) => ft.category === 'damage');
  assert.equal(texts.length, 2);
  assert.ok(texts.some((ft) => ft.text === 'CRÍT 90!' && ft.mergeAmount === 0));
  assert.ok(texts.some((ft) => ft.mergeAmount > 20), 'the two normal hits merged with each other');
});

test('one callout at a time; two wait and a flood drops the oldest waiting one', () => {
  const world = createWorld();
  for (const name of ['A', 'B', 'C', 'D', 'E']) world.spawnFloatingText(0, 0, name, '#ffffff', 'callout');
  assert.deepEqual(visibleCallouts(world), ['A']);
  assert.deepEqual(waitingCallouts(world), ['D', 'E']);

  const seen: string[] = [];
  for (let i = 0; i < 300; i++) {
    world.updateVisualPools(1 / 60);
    const now = visibleCallouts(world);
    assert.ok(now.length <= 1);
    if (now[0] && seen.at(-1) !== now[0]) seen.push(now[0]);
  }
  assert.deepEqual(seen, ['A', 'D', 'E']);
  assert.equal(active(world).length, 0);
});

test('warnings show at once behind a full callout queue and survive a saturated pool', () => {
  const world = createWorld();
  for (const name of ['A', 'B', 'C']) world.spawnFloatingText(0, 0, name, '#ffffff', 'callout');
  world.spawnFloatingText(0, 0, 'REFUERZOS', '#fbbf24', 'warning');
  for (let i = 0; i < 200; i++) world.spawnFloatingText(i * 40, 0, '+1 Oro', '#fbbf24', 'reward');
  const warning = active(world).find((ft) => ft.category === 'warning');
  assert.equal(warning?.text, 'REFUERZOS');
  assert.equal(warning?.queued, false);
  assert.deepEqual(visibleCallouts(world), ['A']);
  assert.deepEqual(waitingCallouts(world), ['B', 'C']);
});

test('rewards are smaller and shorter than damage, and only threats keep the danger colour', () => {
  const world = createWorld();
  hit(world, 12);
  world.spawnFloatingText(0, 0, '+1 HP', PLAYER_THREAT_HEX, 'reward', 1.3);
  world.spawnFloatingText(0, 0, 'PACTO', '#e11d48', 'callout', 1.3);
  world.spawnFloatingText(0, 0, 'DETONACIÓN', PLAYER_THREAT_HEX, 'warning');
  const by = (c: string) => active(world).find((ft) => ft.category === c)!;
  assert.ok(by('reward').scale < by('damage').scale);
  assert.ok(by('reward').maxLife < by('damage').maxLife);
  assert.equal(isDangerHue(by('reward').color), false);
  assert.equal(isDangerHue(by('callout').color), false);
  assert.equal(by('warning').color, PLAYER_THREAT_HEX);
});

test('co-op guests receive every host text once, with the same category, and no host-only progress', () => {
  const host = createWorld();
  const guest = createWorld();
  const fx: NetFxEvent[] = [];
  bindHostFxCollector(host, fx, () => true);
  const enemy = createEnemy(host.allocId(), 'lancer', { x: 400, y: 300 }, 1, host.rngs.ai);
  enemy.hp = enemy.maxHp = 1e6;
  host.enemies = [enemy];

  host.damageEnemy(enemy, 20, 0, 0, false);
  host.damageEnemy(enemy, 20, 0, 0, false);
  for (let i = 0; i < 12; i++) host.spawnFloatingText(i * 50, 0, `+${i} Oro`, '#fbbf24', 'reward');
  host.spawnFloatingText(0, 0, 'SINERGIA', '#38bdf8', 'callout', 1.1);
  host.spawnFloatingText(90, 40, '✸ DETONACIÓN', '#e879f9', 'warning');
  host.spawnLocalFloatingText(0, 0, '¡NIVEL 3!', '#fde047', 'callout');

  const wire = JSON.parse(JSON.stringify(capFxEvents(fx))) as NetFxEvent[];
  for (const ev of wire) applyNetFx(guest, ev);

  const summary = (w: World, c: string) =>
    active(w).filter((ft) => ft.category === c).map((ft) => [ft.text, ft.color, ft.scale, ft.x, ft.y]);
  assert.deepEqual(summary(guest, 'warning'), summary(host, 'warning'));
  assert.deepEqual(summary(guest, 'callout'), summary(host, 'callout').filter(([text]) => text === 'SINERGIA'));
  assert.ok(summary(guest, 'reward').length > 0);
  const damage = (w: World) => active(w).filter((ft) => ft.category === 'damage').map((ft) => ft.text);
  assert.deepEqual(damage(guest), damage(host), 'one merged total on both sides');

  applyNetFx(guest, { type: 'text', x: 0, y: 0, text: 'x', category: 'bogus' as never });
  assert.ok(!active(guest).some((ft) => ft.text === 'x'), 'unknown categories from the wire are ignored');
});
