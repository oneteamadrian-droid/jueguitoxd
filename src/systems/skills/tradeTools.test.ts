import assert from 'node:assert/strict';
import test from 'node:test';
import type { GameEvents } from '../../core/types';
import { World } from '../../core/World';
import { decodeClassSkillZonesWire, encodeClassSkillZonesWire } from '../../engine/net/netTacticalCodec';
import { EventBus } from '../../engine/EventBus';
import { createEnemy } from '../../entities/Enemy';
import { updateClassSkillRuntime } from './classSkillRuntime';
import { MAX_CLASS_ZONES } from './classes/classSkillShared';
import { isTradeTool, plantTool, TOOL_RULES, type TradeToolKind } from './tradeTools';

const DT = 1 / 60;
const KINDS: readonly TradeToolKind[] = ['parapet', 'beacon', 'snare', 'lime', 'charge'];

function room(): World {
  const world = new World(new EventBus<GameEvents>(4), 'TOOLS');
  world.resetRun('TOOLS', false, 1);
  world.enemies = [];
  world.hazards = [];
  world.room.obstacles = [];
  world.player.x = 300;
  world.player.y = 300;
  return world;
}

const wait = (world: World, seconds: number): void => {
  for (let t = 0; t < seconds; t += DT) updateClassSkillRuntime(world, DT);
};

function shootAt(world: World, x: number, y: number): void {
  world.spawnProjectile({ owner: 'enemy', kind: 'bolt', x, y, vx: 0, vy: 0, radius: 5, damage: 1, manaRefund: 0, maxLife: 9, pierceLeft: 0, color: '#fff' });
}

const bullets = (world: World): number => {
  let count = 0;
  world.projectiles.forEachActive((p) => { if (p.owner === 'enemy') count += 1; });
  return count;
};

const foe = (world: World, x: number, y: number) => {
  const e = createEnemy(world.allocId(), 'feinter', { x, y }, 1, world.rng);
  e.hp = 500;
  e.maxHp = 500;
  world.enemies.push(e);
  return e;
};

test('One tool of each kind per person, and every tool goes away by itself', () => {
  for (const kind of KINDS) {
    const world = room();
    plantTool(world, world.player, kind, 600, 400);
    plantTool(world, world.player, kind, 640, 400);
    assert.deepEqual(world.classSkillZones.map((z) => [z.kind, z.x]), [[kind, 640]]);
    wait(world, TOOL_RULES[kind].lifeSec + 0.2);
    assert.equal(world.classSkillZones.length, 0, kind);
  }
});

test('The parapet stops what hits its sheets, lets the rest pass, and bursts when it is full', () => {
  const world = room();
  const near = foe(world, 640, 430);
  plantTool(world, world.player, 'parapet', 600, 400, 0);
  shootAt(world, 602, 420);
  shootAt(world, 602, 520);
  shootAt(world, 660, 400);
  wait(world, DT);
  assert.equal(bullets(world), 2);
  for (let i = 0; i < TOOL_RULES.parapet.bulletsHeld; i++) shootAt(world, 600, 390);
  wait(world, DT);
  assert.equal(world.classSkillZones.length, 0);
  assert.ok(near.hp < 500 && (near.fractureTimer ?? 0) > 0);
});

test('The beacon keeps pointing at whoever comes in later', () => {
  const world = room();
  plantTool(world, world.player, 'beacon', 600, 400);
  wait(world, 1);
  const late = foe(world, 650, 400);
  const outside = foe(world, 1000, 400);
  wait(world, 0.7);
  assert.ok((late.markTimer ?? 0) > 0);
  assert.equal(outside.markTimer ?? 0, 0);
});

test('The trap needs a moment, bites once and holds', () => {
  const world = room();
  const e = foe(world, 600, 400);
  plantTool(world, world.player, 'snare', 600, 400);
  wait(world, 0.3);
  assert.equal(e.hp, 500);
  wait(world, 0.4);
  assert.ok(e.hp < 500 && (e.stunTimer ?? 0) > 0 && (e.bleedTimer ?? 0) > 0);
  assert.equal(world.classSkillZones.length, 0);
});

test('The charge does nothing until its clock ends', () => {
  const world = room();
  const e = foe(world, 600, 400);
  plantTool(world, world.player, 'charge', 600, 400);
  wait(world, TOOL_RULES.charge.lifeSec - 0.2);
  assert.equal(e.hp, 500);
  wait(world, 0.4);
  assert.ok(e.hp < 500);
});

test('Nobody rises from the quicklime', () => {
  const world = room();
  const body = { id: 900, x: 600, y: 400, radius: 16, elapsed: 0, duration: 4 };
  world.runtime.risingCorpses = [{ ...body }, { ...body, id: 901, x: 900 }] as unknown as typeof world.runtime.risingCorpses;
  plantTool(world, world.player, 'lime', 600, 400);
  wait(world, 0.4);
  assert.deepEqual(world.runtime.risingCorpses.map((c) => c.id), [901]);
});

test('Four people can have skill and tool out at once, and a guest sees all of it', () => {
  assert.ok(MAX_CLASS_ZONES >= 12);
  const world = room();
  for (const kind of KINDS) plantTool(world, world.player, kind, 600, 400, kind === 'parapet' ? 1.25 : 0);
  const seen = decodeClassSkillZonesWire(JSON.parse(JSON.stringify(encodeClassSkillZonesWire(world.classSkillZones))));
  assert.deepEqual(seen?.map((z) => z.kind), KINDS);
  assert.ok(seen?.every(isTradeTool));
  assert.equal(seen?.[0].angle, 1.25);
});
