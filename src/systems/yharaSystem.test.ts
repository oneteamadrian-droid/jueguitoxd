import assert from 'node:assert/strict';
import test, { afterEach, beforeEach } from 'node:test';
import { ARENA_CONFIG } from '../core/config';
import { beginStageExpedition, enterStageNode } from '../core/expedition/stageRoomPersistence';
import { recordStoryFact } from '../core/narrative/storyFacts';
import { applyRunSuspendSave, captureRunSuspendSave } from '../core/save/runSaveSerializer';
import type { RunSuspendSaveV1 } from '../core/save/runSaveTypes';
import { createDefaultWorldSaveV2, getNarrativeMemory, resetWorldSaveV2CacheForTest } from '../core/save/worldSaveStore';
import type { EnemyEntity, GameEvents, Vec2 } from '../core/types';
import { World } from '../core/World';
import { createRunSessionState } from '../core/world/runStateStore';
import { TRUCE_FACT_IDS, TRUCE_TEXTS, TRUCE_TOGETHER } from '../data/truce';
import { YHARA_RULES as RULES, YHARA_TEXTS } from '../data/yhara';
import { EventBus } from '../engine/EventBus';
import { InputManager } from '../engine/InputManager';
import { SeededRng } from '../engine/SeededRng';
import { createEnemy } from '../entities/Enemy';
import { updateCollisionSystem } from './CollisionSystem';
import { updateEnemyAISystem } from './EnemyAISystem';
import { updateProgressionSystem } from './ProgressionSystem';
import { farthestWall, isTruceHeld, type TruceRunState } from './truceState';
import type { YharaRunState } from './yharaState';

const DT = 1 / 60;
const FACTS: readonly string[] = Object.values(TRUCE_FACT_IDS);
const pointer = new InputManager().pointer;

function freshSave(withReyes = false): void {
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(1));
  if (!withReyes) recordStoryFact({ netRole: 'solo' }, 'act1.reyes.fallen');
}

beforeEach(() => freshSave());
afterEach(() => resetWorldSaveV2CacheForTest(null));

const truce = (world: World): TruceRunState => world.runtime.truce!;
const yhara = (world: World): YharaRunState => world.runtime.yhara!;
const byId = (world: World, id: number | null): EnemyEntity => world.enemies.find((e) => e.id === id)!;
const teru = (world: World): EnemyEntity => byId(world, truce(world).teruEnemyId);
const soldiers = (world: World): EnemyEntity[] => world.enemies.filter((e) => !e.dying && e.faction === 'marea');
const recorded = (): string[] => getNarrativeMemory().facts.filter((f) => FACTS.includes(f));
const far = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.y - b.y);
const angle = (a: Vec2, b: Vec2): number => Math.atan2(b.y - a.y, b.x - a.x);

interface Voice { readonly text: string; readonly from: number; readonly to: number }
const heard = new WeakMap<World, Voice[]>();
const elapsed = new WeakMap<World, number>();
const voices = (world: World): string[] => heard.get(world)!.map((v) => v.text);

/** Every voice of the room, with the second it starts and the one it ends. */
function listen(world: World): World {
  const lines: Voice[] = [];
  heard.set(world, lines);
  elapsed.set(world, 0);
  const speak = world.spawnFloatingText.bind(world);
  world.spawnFloatingText = (x, y, text, color, category, scale, merge, lifeSec) => {
    const now = elapsed.get(world)!;
    if (category === 'voice') lines.push({ text, from: now, to: now + (lifeSec ?? 0) });
    speak(x, y, text, color, category, scale, merge, lifeSec);
  };
  return world;
}

function exitRoom(seed: string): World {
  const world = new World(new EventBus<GameEvents>(), seed);
  world.resetRun(seed, false, 1);
  beginStageExpedition(world, 'act_1_bastion', 1);
  assert.ok(enterStageNode(world, world.runtime.stageGraph!.exitNodeId, 'south'));
  return listen(world);
}

/** One step of the room. The player cannot be hurt: these tests are about her. */
function tick(world: World): void {
  world.player.invulnTimer = 1;
  elapsed.set(world, elapsed.get(world)! + DT);
  updateEnemyAISystem(world, pointer, DT);
  updateCollisionSystem(world, DT);
  updateProgressionSystem(world, DT);
}

function run(world: World, seconds: number): void {
  for (let i = 0; i < Math.round(seconds / DT); i++) tick(world);
}

function runUntil(world: World, done: () => boolean, limitSec = 90): void {
  for (let i = 0; i < limitSec / DT; i++) {
    if (done()) return;
    tick(world);
  }
  assert.fail(`never happened; phase ${truce(world).phase}, clock ${truce(world).clock}`);
}

const hurt = (world: World, e: EnemyEntity): unknown => world.damageEnemy(e, 9999, 0, 0, false);
const toClock = (world: World, clock: number): void => runUntil(world, () => truce(world).clock >= clock - 1e-6);

function clearSolids(world: World): void {
  world.room.obstacles = [];
  world.room.wallBlocks = [];
  world.runtime.squadBrain.solidsKey = '';
}

/** The first soldier dies and this is the tick on which he stands up. */
function toBirth(world: World): World {
  hurt(world, soldiers(world)[0]);
  runUntil(world, () => {
    if (truce(world).phase !== 'ceasefire') assert.equal(world.runtime.yhara, null);
    return truce(world).phase === 'ceasefire';
  });
  assert.equal(truce(world).clock, 0);
  elapsed.set(world, 0);
  return world;
}

type Outcome = keyof typeof TRUCE_FACT_IDS;

function decided(seed: string, outcome: Outcome): World {
  const world = toBirth(exitRoom(seed));
  runUntil(world, () => truce(world).phase === 'embrace');
  if (outcome !== 'watched') {
    world.shotsFired += 1;
    hurt(world, outcome === 'teru_shot' ? teru(world) : soldiers(world).find((e) => e.id !== truce(world).itheEnemyId)!);
  }
  runUntil(world, () => truce(world).outcome !== null);
  assert.equal(truce(world).outcome, outcome);
  return world;
}

function putDown(world: World): void {
  for (const e of [...world.enemies]) if (!e.dying && !isTruceHeld(e)) hurt(world, e);
}

/** Second 5 of the minute, in an empty room that no wave will fill, with a body that keeps it going. */
function calmMinute(seed: string): World {
  const world = decided(seed, 'teru_shot');
  toClock(world, 2.5);
  truce(world).nextWave = TRUCE_TOGETHER.waves.length;
  clearSolids(world);
  world.runtime.risingCorpses = [{
    id: world.allocId(), archetype: 'lancer', x: 60, y: 60, angle: 0, radius: 19, isElite: false, elapsed: -1000, maxHp: 170, baseSpeed: 228,
  }];
  toClock(world, 5);
  return world;
}

function foe(world: World, at: Vec2, set: Partial<EnemyEntity> = {}): EnemyEntity {
  const e = createEnemy(world.allocId(), 'lancer', at, 1, new SeededRng('foe'));
  Object.assign(e, {
    faction: 'levantado', risenFromCorpseId: 900000 + e.id, hp: 9999, maxHp: 9999, shield: 0, speed: 0, baseSpeed: 0,
    attackState: 'recovery', attackTimer: 9999,
  }, set);
  world.enemies.push(e);
  return e;
}

test('1. She appears when Teru stands up, at the far wall, says one word and is on her knees by 5.0 s', () => {
  for (const [seed, wall] of [['BIRTH-A', false], ['BIRTH-B', false], ['BIRTH-C', false], ['BIRTH-D', false], ['BIRTH-A', true], ['BIRTH-B', true]] as const) {
    const world = exitRoom(seed);
    if (wall) {
      world.room.obstacles.push({ x: world.room.width / 2 - 260, y: world.room.height / 2 - 40, w: 520, h: 80 });
      world.runtime.squadBrain.solidsKey = '';
    }
    toBirth(world);
    const y = yhara(world);
    const from = teru(world);
    assert.equal(y.phase, 'arriving');
    // The point is on the outer edge of the wall, which has its own thickness.
    assert.ok(far(y, farthestWall(world)) - ARENA_CONFIG.wallThickness < 60, seed);
    const side = (y.post!.x - from.x) * (world.player.x - from.x) + (y.post!.y - from.y) * (world.player.y - from.y);
    assert.ok(side < 0, `${seed}: behind him`);
    let last = { x: y.x, y: y.y };
    while (y.phase === 'arriving') {
      tick(world);
      assert.ok(far(last, y) < 12, 'no teleport');
      last = { x: y.x, y: y.y };
    }
    assert.equal(y.phase, 'kneeling');
    assert.ok(y.clock <= RULES.kneelBySec + 1e-6, `${seed}: ${y.clock}`);
    run(world, 0.5);
    assert.deepEqual([y.vx, y.vy, y.fade], [0, 0, 1]);
    assert.ok(Math.abs(y.facing - angle(y, teru(world))) < 1e-9);
    assert.equal(voices(world).filter((v) => v === YHARA_TEXTS.halt).length, 1);
  }
});

test('2. Her word and the name do not step on each other', () => {
  const world = toBirth(exitRoom('VOICES'));
  toClock(world, 2.45);
  const [halt, name, ...more] = heard.get(world)!;
  assert.deepEqual([halt.text, name.text, more.length], [YHARA_TEXTS.halt, TRUCE_TEXTS.name, 0]);
  assert.ok(Math.abs(halt.from - RULES.haltAtSec) < 0.02);
  assert.ok(halt.to <= name.from + 1e-6 && name.to <= 2.5 + 1e-6);
});

/** The far side of an empty room at 3.3 s, with her alone in front of the player and everybody else out of the line. */
function facingHer(seed: string, clock = 3.3): World {
  const world = toBirth(exitRoom(seed));
  toClock(world, clock);
  clearSolids(world);
  Object.assign(world.player, { x: 500, y: 700, activeWeapon: 'flick' });
  Object.assign(yhara(world), { x: 500, y: 400, phase: 'kneeling' });
  for (const e of world.enemies) Object.assign(e, { x: 200, y: 700 });
  world.player.aimAngle = angle(world.player, yhara(world));
  return world;
}

/** One shot of the player that touches nobody by itself. */
function pull(world: World): void {
  world.shotsFired += 1;
  tick(world);
  tick(world);
}

test('3. Shooting at her breaks the truce from 3.2 s on; Teru, a wall and a blade that does not reach do not', () => {
  const plain = facingHer('AIM');
  pull(plain);
  assert.deepEqual(recorded(), [TRUCE_FACT_IDS.broken]);
  assert.equal(yhara(plain).manner, 'fire');

  const nothing = (prepare: (world: World) => void, clock?: number, attack = pull): World => {
    freshSave();
    const world = facingHer('AIM', clock);
    prepare(world);
    attack(world);
    assert.equal(truce(world).outcome, null);
    assert.deepEqual(recorded(), []);
    return world;
  };
  nothing(() => undefined, 2.9);
  nothing((w) => { w.player.aimAngle += 0.3; });
  nothing((w) => {
    w.room.obstacles = [{ x: 400, y: 540, w: 200, h: 30 }];
    w.runtime.squadBrain.solidsKey = '';
  });
  const blade = (w: World): void => { w.player.meleeCooldownTimer += 1; tick(w); tick(w); };
  nothing(() => undefined, undefined, blade);
  nothing((w) => { w.player.activeWeapon = 'voltaic_katana'; });

  const shielded = nothing((w) => { Object.assign(teru(w), { x: 500, y: 520 }); });
  shielded.shotsFired += 1;
  hurt(shielded, teru(shielded));
  tick(shielded);
  assert.deepEqual(recorded(), [TRUCE_FACT_IDS.teru_shot]);

  freshSave();
  const close = facingHer('AIM');
  Object.assign(close.player, { x: 500, y: 480 });
  blade(close);
  assert.deepEqual(recorded(), [TRUCE_FACT_IDS.broken], 'a blade that reaches');

  freshSave();
  const embrace = toBirth(exitRoom('AIM'));
  runUntil(embrace, () => truce(embrace).phase === 'embrace');
  clearSolids(embrace);
  const y = yhara(embrace);
  // From her other side, so nobody is in the way.
  const away = angle(teru(embrace), y);
  Object.assign(embrace.player, { x: y.x + Math.cos(away) * 60, y: y.y + Math.sin(away) * 60, activeWeapon: 'flick' });
  embrace.player.aimAngle = angle(embrace.player, y);
  pull(embrace);
  assert.deepEqual(recorded(), [TRUCE_FACT_IDS.broken], 'also during the embrace');
});

test('4. In the minute she stands, takes her place and shoots what a soldier may shoot, without giving anything', () => {
  const world = decided('RIFLE', 'teru_shot');
  tick(world);
  assert.equal(yhara(world).phase, 'beside');
  runUntil(world, () => { putDown(world); return yhara(world).joinedRing && yhara(world).post === null; }, 12);
  assert.ok(far(yhara(world), truce(world).rally!) < 200);
  assert.deepEqual([yhara(world).vx, yhara(world).vy], [0, 0]);

  freshSave();
  const calm = calmMinute('RIFLE');
  const y = yhara(calm);
  // Only her: the soldiers would shoot the same dead.
  calm.enemies = calm.enemies.filter((e) => e.id === truce(calm).itheEnemyId || soldiers(calm)[0] === e);
  Object.assign(soldiers(calm).find((e) => e.id !== truce(calm).itheEnemyId)!, { x: 60, y: 900 });
  y.post = null;
  Object.assign(y, { x: 700, y: 300, shotTimer: RULES.firstShotSec });
  const guard = calm.enemies.find((e) => e.truceHold?.post)!;
  guard.truceHold!.post = { x: guard.x, y: guard.y };
  let events = 0;
  let shots = 0;
  calm.bus.on('enemyKilled', () => { events += 1; });
  calm.bus.on('enemyHit', () => { events += 1; });
  calm.bus.on('truceShot', () => { shots += 1; });
  calm.pickups = [];
  const { score } = calm;
  const near = { x: 760, y: 240 };
  const named = [
    foe(calm, near, { risenAs: 'reyes' }),
    foe(calm, near, { risenFromCorpseId: truce(calm).teruBodyId! }),
    foe(calm, near, { risenFromCorpseId: truce(calm).itheEnemyId! }),
  ];
  run(calm, 4);
  assert.equal(shots, 0, 'nobody with a name');
  const target = foe(calm, near, { hp: 36 });
  const falls: number[] = [];
  let last = 36;
  for (let i = 1; i <= 10 / DT; i++) {
    tick(calm);
    if (target.hp === last) continue;
    assert.equal(last - target.hp, RULES.shotDamage);
    assert.ok(y.tracer && Math.abs(y.facing - angle(y, target)) < 1e-9);
    last = target.hp;
    falls.push(+(i * DT).toFixed(1));
  }
  assert.deepEqual(falls, [1.8, 5.4, 9]);
  assert.ok(target.dying && named.every((e) => e.hp === 9999));
  assert.deepEqual([events, calm.score, calm.pickups.length], [0, score, 0]);
  assert.equal(y.tracer, null);

  Object.assign(calm.player, { x: 700, y: 500, activeWeapon: 'flick' });
  calm.player.aimAngle = angle(calm.player, y);
  for (let i = 0; i < 6; i++) pull(calm);
  assert.deepEqual([truce(calm).strikes, truce(calm).phase, y.phase], [0, 'together', 'beside']);
});

test('5. She says the farewell of what the player did, nobody else does, and 4.0 s later she is gone', () => {
  const goodbyes: readonly string[] = [YHARA_TEXTS.farewell.teru_shot, YHARA_TEXTS.farewell.watched, TRUCE_TEXTS.farewell];
  for (const [outcome, there] of [['teru_shot', true], ['watched', true], ['teru_shot', false]] as const) {
    freshSave();
    const world = decided('GOODBYE', outcome);
    if (!there) world.runtime.yhara = null;
    runUntil(world, () => { putDown(world); return truce(world).phase === 'aftermath'; });
    const said = (): string[] => voices(world).filter((v) => goodbyes.includes(v));
    assert.deepEqual(said(), [there ? YHARA_TEXTS.farewell[outcome] : TRUCE_TEXTS.farewell]);
    if (!there) {
      run(world, 1);
      assert.equal(world.runtime.yhara, null, 'she never comes late');
      continue;
    }
    const y = yhara(world);
    const from = { x: y.x, y: y.y };
    run(world, 0.95);
    assert.deepEqual([y.x, y.y, y.fade], [from.x, from.y, 1]);
    run(world, 2.95);
    assert.ok(far(from, y) > 50 && y.fade < 0.2);
    run(world, 0.15);
    assert.equal(world.runtime.yhara, null);
    assert.equal(said().length, 1);
  }
});

test('6. When the truce is broken she orders fire once and leaves in 1.4 s; when it just ends she says nothing', () => {
  const leaves = (world: World): void => {
    assert.equal(yhara(world).manner, 'fire');
    run(world, 1.35);
    assert.ok(world.runtime.yhara);
    run(world, 0.1);
    assert.equal(world.runtime.yhara, null);
    assert.equal(voices(world).filter((v) => v === YHARA_TEXTS.fire).length, 1);
  };
  leaves(decided('FIRE', 'broken'));

  freshSave();
  const struck = calmMinute('FIRE');
  struck.runtime.risingCorpses = [];
  const target = soldiers(struck).find((e) => e.id !== truce(struck).itheEnemyId)!;
  struck.player.aimAngle = angle(struck.player, target);
  truce(struck).nextWave = 0;
  for (let i = 0; i < TRUCE_TOGETHER.strikeLimit; i++) {
    struck.shotsFired += 1;
    hurt(struck, target);
    tick(struck);
  }
  assert.equal(truce(struck).phase, 'done');
  leaves(struck);

  freshSave();
  const quiet = toBirth(exitRoom('FIRE'));
  toClock(quiet, 2);
  quiet.enemies = quiet.enemies.filter((e) => e.id !== truce(quiet).teruEnemyId);
  tick(quiet);
  assert.deepEqual([truce(quiet).phase, truce(quiet).outcome, yhara(quiet).manner], ['done', null, 'quiet']);
  run(quiet, 4.1);
  assert.equal(quiet.runtime.yhara, null);
  assert.deepEqual(voices(quiet), [YHARA_TEXTS.halt, TRUCE_TEXTS.name]);
});

test('7. Saves: runs from before her play without her, she stays where she was and a broken one is nobody', () => {
  const save = (world: World): RunSuspendSaveV1 => captureRunSuspendSave(world, createRunSessionState(), 'room_entry', 1)!;
  const load = (data: RunSuspendSaveV1): World => {
    const world = new World(new EventBus<GameEvents>(), 'LOADED');
    applyRunSuspendSave(world, structuredClone(data));
    return listen(world);
  };
  const raw = (data: RunSuspendSaveV1): Record<string, unknown> => data.world.runtime.yhara as unknown as Record<string, unknown>;

  const kneeling = toBirth(exitRoom('SAVED'));
  runUntil(kneeling, () => yhara(kneeling).phase === 'kneeling');
  const atHisSide = save(kneeling);
  const same = (world: World, back: World): void => {
    assert.deepEqual(yhara(back), { ...yhara(world), prevX: yhara(world).x, prevY: yhara(world).y, vx: 0, vy: 0, tracer: null });
  };
  same(kneeling, load(atHisSide));

  const before = structuredClone(atHisSide) as { world: { runtime: Partial<RunSuspendSaveV1['world']['runtime']> } };
  delete before.world.runtime.yhara;
  const old = load(before as RunSuspendSaveV1);
  assert.equal(old.runtime.yhara, null);
  runUntil(old, () => { if (truce(old).phase === 'together') putDown(old); return old.room.exitGate.unlocked; });
  assert.equal(old.runtime.yhara, null);
  assert.ok(voices(old).includes(TRUCE_TEXTS.farewell));

  freshSave();
  const minute = decided('SAVED', 'teru_shot');
  toClock(minute, 3);
  same(minute, load(save(minute)));

  const breaks: ((y: Record<string, unknown>) => void)[] = [
    (y) => { y.phase = 'dancing'; }, (y) => { y.manner = 'late'; }, (y) => { y.phase = 'leaving'; }, (y) => { y.x = null; },
    (y) => { y.clock = 'soon'; }, (y) => { y.post = { x: 'left' }; }, (y) => { delete y.post; }, (y) => { y.saidHalt = 1; },
    (y) => { delete y.joinedRing; }, (y) => { y.fade = null; },
  ];
  for (const spoil of breaks) {
    const data = structuredClone(atHisSide);
    spoil(raw(data));
    assert.equal(load(data).runtime.yhara, null, spoil.toString());
  }
  const bright = structuredClone(atHisSide);
  raw(bright).fade = 7;
  assert.equal(yhara(load(bright)).fade, 1);
  for (const wrong of ['her', 3, []]) {
    const data = structuredClone(atHisSide);
    data.world.runtime.yhara = wrong as never;
    assert.equal(load(data).runtime.yhara, null);
  }

  freshSave();
  const war = save(exitRoom('SAVED'));
  war.world.runtime.yhara = structuredClone(atHisSide.world.runtime.yhara);
  const early = load(war);
  assert.deepEqual([truce(early).phase, early.runtime.yhara], ['war', null]);
});

test('8. With Reyes alive the scene reaches the open door both ways, and the same inputs give the same Yhara', () => {
  const play = (outcome: 'teru_shot' | 'watched'): string => {
    freshSave(true);
    const world = decided('WHOLE', outcome);
    assert.ok(world.runtime.reyes);
    const trace: string[] = [];
    runUntil(world, () => {
      putDown(world);
      trace.push(JSON.stringify(world.runtime.yhara));
      return world.room.exitGate.unlocked && world.runtime.yhara === null;
    });
    assert.ok(voices(world).includes(YHARA_TEXTS.farewell[outcome]));
    return trace.join();
  };
  for (const outcome of ['teru_shot', 'watched'] as const) assert.equal(play(outcome), play(outcome));
});
