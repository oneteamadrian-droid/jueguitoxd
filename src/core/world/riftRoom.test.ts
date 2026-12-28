/** Covers what test 4 of `src/systems/corpseRising.test.ts` does not: every other rule that brings or bans the Rift. */
import assert from 'node:assert/strict';
import test from 'node:test';
import type { StageNodeKind } from '../../data/expeditionStages';
import { EventBus } from '../../engine/EventBus';
import { SeededRng } from '../../engine/SeededRng';
import { createEnemy } from '../../entities/Enemy';
import { configureCrucibleRun } from '../../systems/crucibleRuntime';
import { generateStageGraph } from '../expedition/stageGraphGenerator';
import { createCityHubState, setCityHubState } from '../hub/cityHubState';
import { setWorldHubMode } from '../rpg/campaignAndContracts';
import type { EnemyEntity, GameEvents } from '../types';
import { World } from '../World';
import { isRiftPresentInRoom } from './riftRoom';

function room(roomNumber = 5): World {
  const world = new World(new EventBus<GameEvents>(4), 'RIFT');
  world.resetRun('RIFT', false, 1);
  world.enemies = [];
  world.room.roomNumber = roomNumber;
  world.room.biomeId = 'tech';
  world.room.mutator = 'none';
  world.room.isBossRoom = false;
  world.room.isBonusRoom = false;
  world.runtime.cityHub = null;
  world.runtime.stageGraph = null;
  world.runtime.crucible = null;
  setWorldHubMode(world, false);
  return world;
}

function foe(world: World): EnemyEntity {
  const at = { x: world.player.x + 300, y: world.player.y };
  const enemy = createEnemy(world.allocId(), 'lancer', at, 1, new SeededRng('foe'));
  world.enemies.push(enemy);
  return enemy;
}

function nameEcho(enemy: EnemyEntity): void {
  enemy.echoName = { nameId: 'lia_estevez', waverRemaining: 0, recognizeSec: 0, wavered: false, anchorX: enemy.x, anchorY: enemy.y };
}

function setNode(world: World, kind: StageNodeKind): void {
  const graph = generateStageGraph('RIFT', 'act_1_bastion', 1);
  graph.nodes[graph.currentNodeId].kind = kind;
  world.runtime.stageGraph = graph;
}

function setPressure(world: World, riftPressure: number): void {
  configureCrucibleRun(world, { seedCode: 'CRU-4M8Q-9Z', selectedMutators: [], riftPressure });
}

function enterCityHub(world: World): void {
  setCityHubState(world, createCityHubState(world.rpgProfile));
}

test('1. The city hub never has the Rift, even in a room number that carries it', () => {
  const world = room(4);
  assert.equal(isRiftPresentInRoom(world), true);
  enterCityHub(world);
  assert.notEqual(world.runtime.campaignCtx?.isHubMode, true, 'the hub state alone decides');
  assert.equal(isRiftPresentInRoom(world), false);
});

test('2. Hub mode never has the Rift, even without a city hub state', () => {
  const world = room(4);
  assert.equal(isRiftPresentInRoom(world), true);
  setWorldHubMode(world, true);
  assert.equal(world.runtime.cityHub, null);
  assert.equal(isRiftPresentInRoom(world), false);
  setWorldHubMode(world, false);
  assert.equal(isRiftPresentInRoom(world), true);
});

test('3. Peaceful stage nodes are safe; fighting nodes are not', () => {
  const cases: [StageNodeKind, boolean][] = [
    ['treasure', false], ['shop', false], ['sanctuary', false],
    ['start', true], ['combat', true], ['elite', true],
  ];
  for (const [kind, expected] of cases) {
    const world = room(4);
    setNode(world, kind);
    assert.equal(isRiftPresentInRoom(world), expected, kind);
  }
});

test('4. Crucible pressure brings the Rift to any ordinary room', () => {
  for (const [pressure, expected] of [[0, false], [1, true], [5, true]] as const) {
    const world = room(5);
    setPressure(world, pressure);
    assert.equal(isRiftPresentInRoom(world), expected, `pressure ${pressure}`);
  }
});

test('5. The void biome carries the Rift; the other biomes do not', () => {
  for (const biomeId of ['void', 'tech', 'lava', 'ice', 'toxic'] as const) {
    const world = room(5);
    world.room.biomeId = biomeId;
    assert.equal(isRiftPresentInRoom(world), biomeId === 'void', biomeId);
  }
});

test('6. A named echo or a fallen echo brings the Rift with it; an ordinary enemy does not', () => {
  const plain = room(5);
  foe(plain);
  assert.equal(isRiftPresentInRoom(plain), false);

  const named = room(5);
  nameEcho(foe(named));
  const fallen = room(5);
  foe(fallen).fallenEchoAllyId = 'teo';
  for (const [label, world] of [['named echo', named], ['fallen echo', fallen]] as const) {
    assert.equal(isRiftPresentInRoom(world), true, label);
    world.enemies = [];
    assert.equal(isRiftPresentInRoom(world), false, `${label} gone`);
  }
});

test('7. A safe room wins over every other condition at once', () => {
  const everything = (): World => {
    const world = room(4);
    world.room.biomeId = 'void';
    world.room.mutator = 'cursed_bounty';
    setPressure(world, 5);
    nameEcho(foe(world));
    foe(world).fallenEchoAllyId = 'teo';
    return world;
  };
  assert.equal(isRiftPresentInRoom(everything()), true);

  const safe: [string, (world: World) => void][] = [
    ['boss room', (world) => { world.room.isBossRoom = true; }],
    ['bonus room', (world) => { world.room.isBonusRoom = true; }],
    ['city hub', enterCityHub],
    ['hub mode', (world) => setWorldHubMode(world, true)],
    ['treasure', (world) => setNode(world, 'treasure')],
    ['shop', (world) => setNode(world, 'shop')],
    ['sanctuary', (world) => setNode(world, 'sanctuary')],
  ];
  for (const [label, apply] of safe) {
    const world = everything();
    apply(world);
    assert.equal(isRiftPresentInRoom(world), false, label);
  }
});
