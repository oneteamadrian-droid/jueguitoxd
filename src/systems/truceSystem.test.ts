import assert from 'node:assert/strict';
import test, { afterEach, beforeEach } from 'node:test';
import { generateStageGraph, validateStageGraph } from '../core/expedition/stageGraphGenerator';
import { beginStageExpedition, enterStageNode } from '../core/expedition/stageRoomPersistence';
import { recordStoryFact, type StoryFactId } from '../core/narrative/storyFacts';
import { applyRunSuspendSave, captureRunSuspendSave } from '../core/save/runSaveSerializer';
import type { RunSuspendSaveV1 } from '../core/save/runSaveTypes';
import { createDefaultWorldSaveV2, getNarrativeMemory, resetWorldSaveV2CacheForTest } from '../core/save/worldSaveStore';
import type { EnemyEntity, GameEvents } from '../core/types';
import { World } from '../core/World';
import { createRunSessionState } from '../core/world/runStateStore';
import { TRUCE_FACT_IDS, TRUCE_RULES, TRUCE_TEXTS } from '../data/truce';
import { YHARA_TEXTS } from '../data/yhara';
import { EventBus } from '../engine/EventBus';
import { InputManager } from '../engine/InputManager';
import { resolveCameraMoodTarget } from './cameraMood';
import { updateCollisionSystem } from './CollisionSystem';
import { cutCorpsesInBlast, cutCorpsesInMeleeArc, isLevantado, isRoomPacified } from './corpseRising';
import { updateEnemyAISystem } from './EnemyAISystem';
import { updateMovementSystem } from './MovementSystem';
import { updateProgressionSystem } from './ProgressionSystem';
import { absorbTruceHit, isTruceHeld, isTruceSilent, type TruceRunState } from './truceState';
import { updateWeaponSystem } from './WeaponSystem';

const DT = 1 / 60;
const FACTS = Object.values(TRUCE_FACT_IDS);

/** A new profile in which Reyes already fell: these tests prove the truce without her (`reyesSystem.test.ts` has both). */
function freshSave(): void {
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(1));
  recordStoryFact({ netRole: 'solo' }, 'act1.reyes.fallen');
}

beforeEach(freshSave);
afterEach(() => resetWorldSaveV2CacheForTest(null));

function begin(seed: string, prepare?: (world: World) => void): World {
  const world = new World(new EventBus<GameEvents>(), seed);
  world.resetRun(seed, false, 1);
  prepare?.(world);
  beginStageExpedition(world, 'act_1_bastion', 1);
  return world;
}

/** The exit room of Stage 1-1, just entered. */
function exitRoom(seed: string, prepare?: (world: World) => void): World {
  const world = begin(seed, prepare);
  assert.ok(enterStageNode(world, world.runtime.stageGraph!.exitNodeId, 'south'));
  return world;
}

const truce = (world: World): TruceRunState => world.runtime.truce!;
const byId = (world: World, id: number | null): EnemyEntity | undefined => world.enemies.find((e) => e.id === id);
const teru = (world: World): EnemyEntity => byId(world, truce(world).teruEnemyId)!;
const ithe = (world: World): EnemyEntity => byId(world, truce(world).itheEnemyId)!;
const soldiers = (world: World): EnemyEntity[] => world.enemies.filter((e) => !e.dying && e.faction === 'marea');
const recorded = (): string[] => getNarrativeMemory().facts.filter((f) => FACTS.some((t) => t === f));
const pointer = new InputManager().pointer;

/** One step of the room. The player cannot be hurt: these tests are about the scene. */
function tick(world: World): void {
  world.player.invulnTimer = 1;
  updateEnemyAISystem(world, pointer, DT);
  updateCollisionSystem(world, DT);
  updateProgressionSystem(world, DT);
}

function run(world: World, seconds: number, each?: () => void): void {
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    tick(world);
    each?.();
  }
}

function runUntil(world: World, done: () => boolean, limitSec = 30): void {
  for (let i = 0; i < limitSec / DT; i++) {
    if (done()) return;
    tick(world);
  }
  assert.fail(`never happened; phase ${world.runtime.truce?.phase}, clock ${world.runtime.truce?.clock}`);
}

const hurt = (world: World, e: EnemyEntity, damage = 9999) => world.damageEnemy(e, damage, 0, 0, false);

/** The player shoots and hits. */
function shoot(world: World, e: EnemyEntity): void {
  world.shotsFired += 1;
  hurt(world, e);
}

/** Kills the first soldier and waits until he stands up. */
function toCeasefire(world: World): void {
  hurt(world, soldiers(world)[0]);
  runUntil(world, () => truce(world).phase !== 'beating');
  assert.equal(truce(world).phase, 'ceasefire');
}

const toClock = (world: World, clock: number): void => runUntil(world, () => truce(world).clock >= clock - 1e-6);
const toEmbrace = (world: World): void => runUntil(world, () => truce(world).phase === 'embrace');

function clearRoom(world: World): void {
  runUntil(world, () => {
    for (const e of [...world.enemies]) if (!e.dying && !isTruceHeld(e)) hurt(world, e);
    return world.room.exitGate.unlocked;
  }, 90);
  assert.ok(isRoomPacified(world));
}

/** The minute both armies fight together, with the player putting down whatever gets up. */
function playMinute(world: World): void {
  assert.equal(truce(world).phase, 'together');
  runUntil(world, () => {
    for (const e of [...world.enemies]) if (!e.dying && !isTruceHeld(e)) hurt(world, e);
    return truce(world).phase === 'aftermath';
  }, 61);
}

test('1. The exit room of Stage 1-1 is booked in a solo run without facts, and nowhere else', () => {
  for (let i = 0; i < 24; i++) {
    const seed = `BOOK-${i}`;
    const plain = generateStageGraph(seed, 'act_1_bastion', 1);
    const world = begin(seed);
    const graph = world.runtime.stageGraph!;
    const exit = graph.nodes[graph.exitNodeId];
    assert.equal(truce(world).phase, 'reserved');
    assert.equal(truce(world).nodeId, graph.exitNodeId);
    assert.equal(exit.mutator, 'none');
    assert.equal(exit.doorReward, plain.nodes[plain.exitNodeId].doorReward);
    assert.deepEqual(validateStageGraph(graph).errors, []);
  }
  const asGenerated = (world: World): void => {
    const plain = generateStageGraph('BOOK-PLAIN', 'act_1_bastion', 1, world.runtime.stageGraph!.biomeIndex);
    assert.equal(world.runtime.truce, null);
    for (const id of plain.nodeOrder) {
      const node = world.runtime.stageGraph!.nodes[id];
      if (node.kind === 'historia') {
        assert.ok(node.storyRoomId);
        assert.equal(node.mutator, undefined);
        continue;
      }
      assert.equal(node.mutator, plain.nodes[id].mutator);
    }
  };
  asGenerated(begin('BOOK-PLAIN', (w) => { w.netRole = 'host'; }));
  asGenerated(begin('BOOK-PLAIN', (w) => { w.players.push({ ...w.player, slot: 1 }); }));
  asGenerated(begin('BOOK-PLAIN', (w) => { w.runtime.activeIncursionProfile = 'incursion_arena_1' as never; }));
  for (const fact of FACTS) {
    recordStoryFact({ netRole: 'solo' }, fact);
    asGenerated(begin('BOOK-PLAIN'));
  }
});

test('2. The room holds the fixed squad, the first to die always rises at 4.11 s and nobody else leaves a body', () => {
  const world = exitRoom('FIRST-BODY');
  assert.equal(world.room.roomNumber, 4);
  assert.deepEqual(world.enemies.map((e) => e.archetype), [...TRUCE_RULES.squad]);
  assert.ok(world.enemies.every((e) => !e.isElite && e.shield === 0 && e.faction === 'marea'));
  assert.ok(world.enemies.every((e) => Math.hypot(e.x - world.player.x, e.y - world.player.y) >= 200), 'nobody next to the door');

  const [first, second] = soldiers(world);
  hurt(world, first);
  hurt(world, second);
  assert.deepEqual(world.runtime.risingCorpses.map((c) => c.id), [first.id]);
  const body = world.runtime.risingCorpses[0];
  let waveBanner = false;
  world.bus.on('combatPresentation', ({ type }) => { waveBanner ||= type === 'reinforcement'; });
  run(world, 2);
  world.player.x = body.x;
  world.player.y = body.y;
  assert.equal(cutCorpsesInMeleeArc(world, world.player, 200, Math.PI, 200), 0);
  assert.equal(cutCorpsesInBlast(world, body.x, body.y, 200), 0);
  run(world, 2.05);
  assert.equal(world.runtime.risingCorpses.length, 1, 'still down at 4.05 s');
  assert.equal(soldiers(world).length, 7, 'three more came before he stood up');
  run(world, 0.1);
  assert.ok(isLevantado(teru(world)));
  assert.equal(teru(world).risenFromCorpseId, first.id);
  assert.equal(waveBanner, false);
});

test('3. Every rifle is quiet from 1.5 s on, whoever stands still is not punished, and the player keeps moving and shooting', () => {
  const world = exitRoom('QUIET');
  toCeasefire(world);
  assert.ok(isTruceSilent(world));
  assert.ok(isTruceHeld(teru(world)) && isTruceHeld(ithe(world)), 'both stop at once');
  const heldAt: number[] = [];
  while (truce(world).clock < 1.5 - 1e-6) {
    tick(world);
    const held = soldiers(world).filter(isTruceHeld).length;
    while (heldAt.length < held - 1) heldAt.push(+truce(world).clock.toFixed(2));
  }
  assert.deepEqual(heldAt.map((c) => +c.toFixed(1)), [0.3, 0.6, 0.9, 1.2, 1.5, 1.5, 1.5]);

  world.mortarTelegraphs = [];
  world.bossBeams = [];
  runUntil(world, () => {
    for (const e of soldiers(world)) assert.ok(e.attackState === 'idle' && !e.hasAttackToken);
    assert.equal(world.mortarTelegraphs.length + world.bossBeams.length, 0);
    return truce(world).phase === 'together';
  });

  freshSave();
  const other = exitRoom('CONTROL');
  toCeasefire(other);
  const input = new InputManager();
  input.setVirtualMove(1, 0);
  const shots = other.shotsFired;
  let moved = 0;
  for (let i = 0; i < 120; i++) {
    if (i === 60) input.setVirtualMove(-1, 0);
    input.setVirtualAim(0, -1, true);
    input.tickBuffers(DT);
    const x = other.player.x;
    updateMovementSystem(other, input, DT);
    updateWeaponSystem(other, input, DT, () => undefined);
    tick(other);
    if (other.player.x !== x) moved += 1;
    input.endFixedStep();
  }
  assert.ok(moved > 100, 'moves all along');
  assert.ok(other.shotsFired > shots, 'and shoots');
});

test('4. Ithe calls him, drops his weapon and gets there by 6.5 s, also with a wall in the way', () => {
  for (const seed of ['WALL-A', 'WALL-B', 'WALL-C', 'WALL-D']) {
    const world = exitRoom(seed);
    toCeasefire(world);
    const from = ithe(world);
    const to = teru(world);
    // As far as the room allows, with a wide block in the middle.
    from.x = 160; from.y = 200;
    to.x = world.room.width - 160; to.y = world.room.height - 200;
    world.room.obstacles.push({ x: world.room.width / 2 - 60, y: 60, w: 120, h: world.room.height - 120 });
    const texts: string[] = [];
    let cues = 0;
    world.bus.on('act1RoomCue', ({ cue }) => { if (cue === 'act1_truce_rise') cues += 1; });
    let lastX = from.x;
    runUntil(world, () => {
      world.floatingTexts.forEachActive((ft) => { if (ft.category === 'voice' && !texts.includes(ft.text)) texts.push(ft.text); });
      assert.ok(Math.abs(from.x - lastX) < 40, 'no teleport');
      lastX = from.x;
      return truce(world).phase === 'embrace';
    });
    assert.ok(truce(world).clock <= 6.5 && truce(world).clock >= TRUCE_RULES.decideFromSec, `${seed}: ${truce(world).clock}`);
    assert.ok(Math.abs(Math.hypot(from.x - to.x, from.y - to.y) - TRUCE_RULES.contactGapPx) < 1e-3);
    assert.ok(from.x < to.x && from.y > to.y);
    assert.ok(from.truceHold!.unarmed && truce(world).weapon !== null);
    assert.deepEqual(texts, [YHARA_TEXTS.halt, TRUCE_TEXTS.name, TRUCE_TEXTS.warning]);
    assert.equal(resolveCameraMoodTarget(world).id, 'breaking_point');
    run(world, 2.5);
    assert.equal(cues, 1);
  }
});

test('5a. Shooting Teru: he falls for good, Ithe kneels and leaves alive', () => {
  const world = exitRoom('SHOT');
  toCeasefire(world);
  toEmbrace(world);
  const friend = ithe(world);
  const dead = teru(world);
  let kills = 0;
  world.bus.on('enemyKilled', () => { kills += 1; });
  // During the embrace they are one shape.
  shoot(world, friend);
  tick(world);
  assert.deepEqual(recorded(), ['act1.truce.teru_shot']);
  assert.ok(dead.dying);
  assert.equal(friend.truceHold?.gesture, 'kneel');
  // The rest of the burst is not a second decision.
  shoot(world, friend);
  tick(world);
  assert.equal(truce(world).phase, 'together');
  assert.equal(isTruceSilent(world), false);
  playMinute(world);
  const pickups = world.pickups.length;

  let last: EnemyEntity[] = [];
  runUntil(world, () => {
    const here = soldiers(world);
    if (here.length > 0) last = here;
    return world.room.exitGate.unlocked;
  }, 10);
  assert.deepEqual(last.map((e) => e.id), [friend.id], 'he is the last to leave');
  assert.equal(friend.dying, false);
  assert.ok(isRoomPacified(world));
  tick(world);
  assert.equal(truce(world).phase, 'done');
  assert.equal(kills, 0, 'nobody who leaves counts as a kill');
  assert.equal(world.pickups.length, pickups);
});

test('5b. Doing nothing: Ithe dies without a sound, his body beats and he stands up unless he is cut', () => {
  for (const cut of [false, true]) {
    freshSave();
    const world = exitRoom('WATCH');
    toCeasefire(world);
    let kills = 0;
    world.bus.on('enemyKilled', () => { kills += 1; });
    toEmbrace(world);
    const start = truce(world).clock;
    const friend = ithe(world);
    const dead = teru(world);
    const { score } = world;
    runUntil(world, () => truce(world).phase === 'together');
    assert.ok(friend.dying);
    assert.deepEqual(recorded(), ['act1.truce.watched']);
    assert.ok(start >= TRUCE_RULES.decideFromSec);
    assert.deepEqual(world.runtime.risingCorpses.map((c) => c.id), [friend.id]);
    run(world, 1.1);
    assert.ok(!isTruceHeld(dead) && !dead.dying, 'Teru is an ordinary Levantado again');
    if (cut) assert.equal(cutCorpsesInBlast(world, friend.x, friend.y, 60), 1);
    run(world, 3.2);
    assert.equal(world.enemies.some((e) => e.risenFromCorpseId === friend.id), !cut);
    assert.equal(kills, 0);
    assert.equal(world.score, score);
    clearRoom(world);
  }
});

test('5c. Shooting the Tide: everybody fights again, and the kills pay as always', () => {
  for (const target of ['soldier', 'ithe'] as const) {
    freshSave();
    const world = exitRoom('BREAK');
    toCeasefire(world);
    toClock(world, 3.25);
    assert.equal(truce(world).phase, 'ceasefire');
    shoot(world, target === 'ithe' ? ithe(world) : soldiers(world).find((e) => e.id !== truce(world).itheEnemyId)!);
    tick(world);
    assert.deepEqual(recorded(), ['act1.truce.broken']);
    assert.equal(truce(world).phase, 'done');
    assert.ok(world.enemies.every((e) => e.truceHold === undefined && (e.dying || e.attackCooldown > 0.7)));
    let kills = 0;
    world.bus.on('enemyKilled', () => { kills += 1; });
    const living = soldiers(world).length;
    clearRoom(world);
    assert.ok(kills >= living);
  }
});

test('6. Only the player decides, and never before 3.2 s', () => {
  const world = exitRoom('INTENT');
  toCeasefire(world);
  toClock(world, 3.0);
  shoot(world, teru(world));
  tick(world);
  assert.equal(truce(world).outcome, null, 'too soon');
  assert.equal(teru(world).hp, teru(world).maxHp);
  run(world, 1.6);
  for (const e of [teru(world), ithe(world), soldiers(world).at(-1)!]) {
    hurt(world, e);
    tick(world);
  }
  toEmbrace(world);
  run(world, 1.6);
  hurt(world, teru(world));
  tick(world);
  assert.equal(truce(world).outcome, null, 'a pet, an orb or a burning floor');
  assert.deepEqual(recorded(), []);

  // One blast that reaches both: Teru wins, in any order.
  world.shotsFired += 1;
  for (const e of [...soldiers(world), teru(world), soldiers(world)[0]]) hurt(world, e, 5);
  tick(world);
  assert.deepEqual(recorded(), ['act1.truce.teru_shot']);
});

test('7. Shooting somebody who is leaving brings the fight back and keeps the fact', () => {
  const world = exitRoom('LEAVING');
  toCeasefire(world);
  toEmbrace(world);
  shoot(world, teru(world));
  tick(world);
  playMinute(world);
  run(world, 1.5);
  const leaving = soldiers(world).find((e) => e.id !== truce(world).itheEnemyId)!;
  assert.ok(Math.hypot(leaving.vx, leaving.vy) > 100);
  shoot(world, leaving);
  tick(world);
  assert.equal(truce(world).phase, 'done');
  assert.ok(!world.enemies.some(isTruceHeld));
  assert.deepEqual(recorded(), ['act1.truce.teru_shot']);
  clearRoom(world);
});

test('8. Early damage still counts for the rest, and fast-clearing all living Marea before Teru rises still triggers ceasefire via scout arrival', () => {
  const world = exitRoom('ALONE');
  toCeasefire(world);
  toClock(world, 1.0);
  const other = soldiers(world).find((e) => e.id !== truce(world).itheEnemyId)!;
  hurt(world, other);
  assert.ok(other.dying);
  assert.equal(world.runtime.risingCorpses.length, 0);
  assert.equal(absorbTruceHit(world, ithe(world)), true);

  // Fast-clear regression: kill every living Marea soldier (including wave-2 reinforcements) before Teru finishes rising.
  freshSave();
  const fastClear = exitRoom('FAST-CLEAR-TRUCE');
  hurt(fastClear, soldiers(fastClear)[0]);
  runUntil(fastClear, () => {
    for (const e of soldiers(fastClear)) hurt(fastClear, e);
    return truce(fastClear).phase !== 'beating';
  });

  // Must NEVER silently abort to 'done'; Teru stays held in neck-gesture wait state while 2 trench-edge scouts telegraph in.
  assert.equal(truce(fastClear).phase, 'ceasefire');
  assert.ok(teru(fastClear));
  assert.equal(teru(fastClear).truceHold?.gesture, 'neck');
  assert.equal(truce(fastClear).itheEnemyId, null);
  assert.equal(fastClear.encounter.pendingWaveTelegraphs?.length, 2);

  // Scouts materialize, Ithe is bound immediately and held, and the full scene plays through to a canonical outcome.
  runUntil(fastClear, () => truce(fastClear).itheEnemyId !== null, 3);
  assert.equal(truce(fastClear).phase, 'ceasefire');
  assert.ok(isTruceHeld(ithe(fastClear)));
  assert.ok(soldiers(fastClear).length >= 2);
  toEmbrace(fastClear);
  shoot(fastClear, teru(fastClear));
  tick(fastClear);
  assert.deepEqual(recorded(), ['act1.truce.teru_shot']);
  playMinute(fastClear);
  clearRoom(fastClear);
});

test('9. Same seed and same inputs, same scene', () => {
  const play = (): string => {
    freshSave();
    const world = exitRoom('TWICE');
    toCeasefire(world);
    toEmbrace(world);
    run(world, 1);
    shoot(world, teru(world));
    run(world, 3);
    return JSON.stringify([world.runtime.truce, world.enemies]);
  };
  assert.equal(play(), play());
});

test('10. Saves: none is ordinary, a broken one is over, and a decided one is not played twice', () => {
  const save = (world: World): RunSuspendSaveV1 => captureRunSuspendSave(world, createRunSessionState(), 'room_entry', 1)!;
  const load = (data: RunSuspendSaveV1): World => {
    const world = new World(new EventBus<GameEvents>(), 'LOADED');
    applyRunSuspendSave(world, data);
    return world;
  };
  const atDoor = save(exitRoom('SAVED'));

  const old = structuredClone(atDoor) as { world: { runtime: Partial<RunSuspendSaveV1['world']['runtime']> } };
  delete old.world.runtime.truce;
  assert.equal(load(old as RunSuspendSaveV1).runtime.truce, null);

  const running = exitRoom('SAVED');
  toCeasefire(running);
  toClock(running, 2);
  const scene = save(running);
  assert.deepEqual(load(scene).runtime.truce, running.runtime.truce);
  const breaks: ((t: Record<string, unknown>) => void)[] = [
    (t) => { t.clock = 'soon'; }, (t) => { t.phase = 'dancing'; }, (t) => { t.weapon = 3; }, (t) => { t.teruEnemyId = 987654; },
    (t) => { t.itheEnemyId = 987654; }, (t) => { delete t.saidName; },
  ];
  for (const spoil of breaks) {
    const data = structuredClone(scene);
    spoil(data.world.runtime.truce as unknown as Record<string, unknown>);
    const world = load(data);
    assert.equal(world.runtime.truce?.phase, 'done');
    assert.ok(world.enemies.length > 0 && world.enemies.every((e) => e.truceHold === undefined));
  }

  const again = load(atDoor);
  assert.equal(truce(again).phase, 'war');
  toCeasefire(again);
  const fact: StoryFactId = 'act1.truce.watched';
  recordStoryFact({ netRole: 'solo' }, fact);
  const decided = load(atDoor);
  tick(decided);
  assert.equal(truce(decided).phase, 'done');
  const [a, b] = soldiers(decided);
  hurt(decided, a);
  hurt(decided, b);
  assert.equal(decided.runtime.risingCorpses.length, 2, 'ordinary bodies again');
  assert.equal(cutCorpsesInBlast(decided, a.x, a.y, 5), 1);
  run(decided, 4.3);
  assert.ok(!decided.enemies.some(isTruceHeld));
  assert.deepEqual(recorded(), [fact]);
});
