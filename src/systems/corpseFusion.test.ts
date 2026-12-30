import assert from 'node:assert/strict';
import test from 'node:test';
import { applyNetSnapshot, buildNetSnapshot, ClientMirrorState } from '../core/netSnapshot';
import type { EnemyEntity, GameEvents } from '../core/types';
import { World } from '../core/World';
import { finalizeEnemyDeath } from '../core/world/worldEnemyDeath';
import { CORPSE_RULES } from '../data/levantados';
import { REGION_INFECTION } from '../data/infection';
import { EventBus } from '../engine/EventBus';
import { SnapshotDeltaDecoder, SnapshotDeltaEncoder } from '../engine/net/netSnapshotCodec';
import { SeededRng } from '../engine/SeededRng';
import { createEnemy } from '../entities/Enemy';
import { cutCorpsesInBlast, updateCorpseRisingSystem } from './corpseRising';
import { getSectorInfection } from './infectionState';

/** An outing of Act 4 in which the Rift is in this room. */
const ROOM = 'cenizas_l1_trinchera_caidos';
const OUTING = Array.from({ length: 50 }, (_, i) => `F${i}`).find((layoutKey) => getSectorInfection({ id: ROOM, layoutKey }).carriesRift)!;

function ashes(): World {
  const world = new World(new EventBus<GameEvents>(4), 'FUSION');
  world.resetRun('FUSION', false, 1);
  world.enemies = [];
  world.room.obstacles = [];
  world.room.wallBlocks = [];
  Object.assign(world.room, { roomNumber: 4, biomeId: 'toxic', mutator: 'none', isBossRoom: false, isBonusRoom: false });
  world.runtime.worldRegion = { regionId: 'cenizasAct4', activeSectorId: ROOM, layoutSeed: OUTING } as never;
  return world;
}

function fall(world: World, dx: number): EnemyEntity {
  const e = createEnemy(world.allocId(), 'lancer', { x: world.player.x + dx, y: world.player.y }, 1, new SeededRng('foe'), {});
  world.enemies.push(e);
  finalizeEnemyDeath(world, e, e.hp, 0, 0);
  return e;
}

function rise(world: World): void {
  world.enemies = [];
  for (let t = 0; t < CORPSE_RULES.riseSec + 0.1; t += 1 / 60) updateCorpseRisingSystem(world, 1 / 60);
}

test('in Act 4 the bodies left together get up as one, and the guest sees the same', () => {
  assert.equal(REGION_INFECTION.cenizasAct4.phase, 4);
  const world = ashes();
  const dead = [300, 360, 420].map((dx) => fall(world, dx));
  assert.equal(world.runtime.risingCorpses.length, 3);
  rise(world);
  assert.equal(world.enemies.length, 1);
  const [squad] = world.enemies;
  assert.equal(squad.infection?.phase, 4);
  assert.equal(squad.infection?.fused.length, 2);
  assert.ok(squad.maxHp > Math.round(dead[0].maxHp * CORPSE_RULES.risenHpFraction));
  assert.ok(squad.radius > dead[0].radius);

  world.runtime.worldRegion = null;
  const snap = buildNetSnapshot(world, { tick: 1, phase: 'playing', roomSerial: 1, modalSecondsLeft: 0, fx: [] });
  const got = new SnapshotDeltaDecoder().decode(JSON.parse(JSON.stringify(new SnapshotDeltaEncoder().encode(snap))));
  const guest = new World(new EventBus<GameEvents>(4), 'FUSION');
  guest.netRole = 'client';
  applyNetSnapshot(guest, got, new ClientMirrorState(), 1 / 60);
  assert.deepEqual(guest.enemies.find((e) => e.id === squad.id)?.infection, squad.infection);
});

test('a body cut in time is not taken by the others', () => {
  const world = ashes();
  fall(world, 300);
  const cut = fall(world, 420);
  cutCorpsesInBlast(world, cut.x, cut.y, 30);
  rise(world);
  assert.equal(world.enemies.length, 1);
  assert.deepEqual(world.enemies[0].infection, { phase: 3, fused: [] });
});
