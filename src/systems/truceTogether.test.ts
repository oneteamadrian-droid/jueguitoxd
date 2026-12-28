import assert from 'node:assert/strict';
import test, { afterEach, beforeEach } from 'node:test';
import type { RisingCorpse } from '../core/factionTypes';
import { beginStageExpedition, enterStageNode } from '../core/expedition/stageRoomPersistence';
import { recordStoryFact } from '../core/narrative/storyFacts';
import { applyRunSuspendSave, captureRunSuspendSave } from '../core/save/runSaveSerializer';
import type { RunSuspendSaveV1 } from '../core/save/runSaveTypes';
import { createDefaultWorldSaveV2, getNarrativeMemory, resetWorldSaveV2CacheForTest } from '../core/save/worldSaveStore';
import type { EnemyArchetype, EnemyEntity, GameEvents, PickupEntity, Vec2 } from '../core/types';
import { World } from '../core/World';
import { createRunSessionState } from '../core/world/runStateStore';
import { AMMO_TABLE } from '../data/ammoTable';
import { CORPSE_RULES } from '../data/levantados';
import { TRUCE_FACT_IDS, TRUCE_TEXTS, TRUCE_TOGETHER as RULES } from '../data/truce';
import { YHARA_TEXTS } from '../data/yhara';
import { EventBus } from '../engine/EventBus';
import { InputManager } from '../engine/InputManager';
import { SeededRng } from '../engine/SeededRng';
import { createEnemy, ENEMY_CONFIGS } from '../entities/Enemy';
import { getPlayerAmmo } from './ammo';
import { updateCollisionSystem } from './CollisionSystem';
import { cutCorpsesInBlast, isLevantado, isRoomPacified } from './corpseRising';
import { updateEnemyAISystem } from './EnemyAISystem';
import { updateProgressionSystem } from './ProgressionSystem';
import { isTruceFighter, isTruceHeld, isTruceScene, type TruceRunState } from './truceState';

const DT = 1 / 60;
const FACTS: readonly string[] = Object.values(TRUCE_FACT_IDS);
const pointer = new InputManager().pointer;

/** Reyes already fell: she has her own tests (`reyesSystem.test.ts`), also with the minute. */
function freshSave(): void {
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(1));
  recordStoryFact({ netRole: 'solo' }, 'act1.reyes.fallen');
}

beforeEach(freshSave);
afterEach(() => resetWorldSaveV2CacheForTest(null));

function exitRoom(seed: string): World {
  const world = new World(new EventBus<GameEvents>(), seed);
  world.resetRun(seed, false, 1);
  beginStageExpedition(world, 'act_1_bastion', 1);
  assert.ok(enterStageNode(world, world.runtime.stageGraph!.exitNodeId, 'south'));
  return world;
}

const truce = (world: World): TruceRunState => world.runtime.truce!;
const byId = (world: World, id: number | null): EnemyEntity => world.enemies.find((e) => e.id === id)!;
const soldiers = (world: World): EnemyEntity[] => world.enemies.filter((e) => !e.dying && e.faction === 'marea');
const fighters = (world: World): EnemyEntity[] => world.enemies.filter((e) => isTruceFighter(world, e));
const risen = (world: World): EnemyEntity[] => world.enemies.filter((e) => !e.dying && isLevantado(e) && !isTruceHeld(e));
const recorded = (): string[] => getNarrativeMemory().facts.filter((f) => FACTS.includes(f));
const far = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.y - b.y);

/** One step of the room. The player cannot be hurt: these tests are about the minute. */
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

function runUntil(world: World, done: () => boolean, limitSec = 90): void {
  for (let i = 0; i < limitSec / DT; i++) {
    if (done()) return;
    tick(world);
  }
  assert.fail(`never happened; phase ${truce(world).phase}, clock ${truce(world).clock}`);
}

const hurt = (world: World, e: EnemyEntity, damage = 9999) => world.damageEnemy(e, damage, 0, 0, false);

function shoot(world: World, e: EnemyEntity): void {
  world.shotsFired += 1;
  hurt(world, e);
}

type Outcome = keyof typeof TRUCE_FACT_IDS;

/** Plays the room up to its decision, which is the first tick of the minute. */
function decided(seed: string, outcome: Outcome = 'teru_shot', prepare?: (world: World) => void): World {
  const world = exitRoom(seed);
  hurt(world, soldiers(world)[0]);
  runUntil(world, () => truce(world).phase === 'embrace');
  prepare?.(world);
  if (outcome === 'teru_shot') shoot(world, byId(world, truce(world).teruEnemyId));
  if (outcome === 'broken') shoot(world, soldiers(world).find((e) => e.id !== truce(world).itheEnemyId)!);
  runUntil(world, () => truce(world).outcome !== null);
  assert.equal(truce(world).outcome, outcome);
  return world;
}

const toClock = (world: World, clock: number): void => runUntil(world, () => truce(world).phase !== 'together' || truce(world).clock >= clock - 1e-6);

/** Nothing gets up on its own: what stands in the room is what the test puts there. Yhara has her own tests. */
function calm(world: World): void {
  toClock(world, 2.5);
  truce(world).nextWave = RULES.waves.length;
  world.runtime.yhara = null;
  world.room.obstacles = [];
  world.room.wallBlocks = [];
  world.runtime.squadBrain.solidsKey = '';
  layBody(world, { x: 60, y: 60 });
}

/** A body in a corner that never gets up keeps the minute going. */
function layBody(world: World, at: Vec2): RisingCorpse {
  const body: RisingCorpse = {
    id: world.allocId(), archetype: 'lancer', ...at, angle: 0, radius: 19, isElite: false, elapsed: -1000, maxHp: 170, baseSpeed: 228,
  };
  world.runtime.risingCorpses.push(body);
  return body;
}

function foe(world: World, at: Vec2, set: Partial<EnemyEntity> = {}, archetype: Exclude<EnemyArchetype, 'boss'> = 'lancer'): EnemyEntity {
  const e = createEnemy(world.allocId(), archetype, at, 1, new SeededRng('foe'));
  Object.assign(e, { faction: 'levantado', risenFromCorpseId: 900000 + e.id, hp: 9999, maxHp: 9999, shield: 0, speed: 0, baseSpeed: 0 }, set);
  world.enemies.push(e);
  return e;
}

function putDown(world: World): void {
  for (const e of risen(world)) hurt(world, e);
}

function count(world: World, event: 'enemyKilled' | 'truceShot' | 'enemyHit'): () => number {
  let n = 0;
  world.bus.on(event, () => { n += 1; });
  return () => n;
}

test('1. Shooting Teru or doing nothing opens the minute; breaking the truce, or a room with only Ithe left, does not', () => {
  for (const outcome of ['teru_shot', 'watched'] as const) {
    freshSave();
    const world = decided('OPENS', outcome);
    assert.equal(truce(world).phase, 'together');
    assert.ok(fighters(world).length >= 4 && isTruceScene(world));
    assert.ok(fighters(world).every((e) => e.id !== truce(world).itheEnemyId));
    toClock(world, 1.1);
    assert.equal(world.enemies.some((e) => isTruceHeld(e) && isLevantado(e)), false, 'Teru is nobody special by then');
    const { rally } = truce(world);
    assert.ok(rally);
    // Teru would hold somebody back on the way.
    putDown(world);
    toClock(world, 7.9);
    for (const e of fighters(world)) {
      assert.ok(far(e, e.truceHold!.post!) < 1e-6, 'everybody got to his place');
      assert.ok(far(e, rally) < RULES.ringRadiusPx + 200);
      assert.equal(Math.hypot(e.vx, e.vy), 0, 'and stays');
    }
  }
  freshSave();
  const broken = decided('OPENS', 'broken');
  assert.equal(truce(broken).phase, 'done');
  assert.ok(!broken.enemies.some(isTruceHeld));

  freshSave();
  const alone = decided('OPENS', 'teru_shot', (w) => {
    w.enemies = w.enemies.filter((e) => e.id === truce(w).teruEnemyId || e.id === truce(w).itheEnemyId);
  });
  assert.equal(truce(alone).phase, 'aftermath');
  runUntil(alone, () => alone.room.exitGate.unlocked, 10);
});

test('2. The mud gives back four waves at 4, 16, 28 and 40 s, away from everybody, that can be cut and rise at 4.11 s', () => {
  for (const seed of ['MUD-A', 'MUD-B', 'MUD-C']) {
    freshSave();
    const world = decided(seed);
    const starts: number[] = [];
    const kinds: string[][] = [];
    const known = new Set(world.runtime.risingCorpses.map((c) => c.id));
    runUntil(world, () => {
      const fresh = world.runtime.risingCorpses.filter((c) => !known.has(c.id));
      if (fresh.length > 0) {
        starts.push(+truce(world).clock.toFixed(2));
        kinds.push(fresh.map((c) => c.archetype));
        for (const c of fresh) {
          known.add(c.id);
          const cfg = ENEMY_CONFIGS[c.archetype];
          assert.deepEqual([c.radius, c.maxHp, c.baseSpeed, c.isElite, c.risenAs, c.elapsed], [cfg.radius, cfg.baseHp, cfg.baseSpeed, false, undefined, 0]);
          for (const who of [world.player, ...fighters(world)]) assert.ok(far(c, who) >= RULES.bodyClearancePx - 3, `${seed}: ${far(c, who)}`);
        }
        if (starts.length % 2 === 1) {
          // The first and the third are cut; the others get up.
          for (const c of fresh) cutCorpsesInBlast(world, c.x, c.y, 5);
          assert.ok(fresh.every((c) => !world.runtime.risingCorpses.includes(c)));
        } else {
          run(world, 4.08);
          assert.ok(fresh.every((c) => world.runtime.risingCorpses.includes(c)), 'still down at 4.08 s');
          run(world, 0.06);
          assert.ok(fresh.every((c) => world.enemies.some((e) => e.risenFromCorpseId === c.id)));
        }
      }
      putDown(world);
      return truce(world).phase === 'aftermath';
    });
    assert.deepEqual(starts.map(Math.round), [4, 16, 28, 40]);
    assert.ok(starts.every((s, i) => Math.abs(s - RULES.waves[i].atSec) < 0.03));
    assert.deepEqual(kinds, RULES.waves.map((w) => w.bodies));
  }
});

test('3. A body that does not fit is left out: six beating, or eight between bodies and Levantados', () => {
  const beating = decided('LIMITS');
  toClock(beating, 3.9);
  for (let i = 0; i < CORPSE_RULES.maxBeating - 1; i++) layBody(beating, { x: 60 + i * 40, y: 60 });
  toClock(beating, 5);
  assert.equal(truce(beating).nextWave, 1);
  assert.equal(beating.runtime.risingCorpses.length, CORPSE_RULES.maxBeating, 'one of the two');

  freshSave();
  const standing = decided('LIMITS');
  toClock(standing, 3.9);
  for (let i = 0; i < RULES.maxRisenAtOnce - 1; i++) foe(standing, { x: 80 + i * 45, y: 80 });
  toClock(standing, 5);
  assert.equal(standing.runtime.risingCorpses.length, 1);
  toClock(standing, 7);
  assert.equal(standing.runtime.risingCorpses.length, 1, 'and it does not come later');
});

test('4. The soldiers put down ordinary Levantados without giving anything, and leave Reyes, Teru and Ithe to the player', () => {
  const world = decided('RIFLES');
  calm(world);
  toClock(world, 5);
  world.pickups = [];
  const kills = count(world, 'enemyKilled');
  const hits = count(world, 'enemyHit');
  const shots = count(world, 'truceShot');
  const { rally, teruBodyId, itheEnemyId } = truce(world);
  const near = { x: rally!.x + 10, y: rally!.y + 10 };
  // Stunned in the middle of the ring, so nobody embraces anybody.
  const still = { attackState: 'recovery' as const, attackTimer: 9999 };
  const named = [
    foe(world, near, { ...still, risenAs: 'reyes' }),
    foe(world, near, { ...still, risenFromCorpseId: teruBodyId! }),
    foe(world, near, { ...still, risenFromCorpseId: itheEnemyId! }),
  ];
  const { score, combo, shotsFired, shotsHit } = world;
  run(world, 3);
  assert.equal(shots(), 0, 'nobody shoots somebody with a name');
  const target = foe(world, near, { ...still, hp: 60 });
  let last = 60;
  runUntil(world, () => {
    assert.equal((last - target.hp) % RULES.shotDamage, 0);
    last = target.hp;
    return target.dying;
  }, 12);
  assert.equal(shots(), 60 / RULES.shotDamage);
  assert.ok(named.every((e) => e.hp === 9999 && !e.dying));
  run(world, 1);
  assert.deepEqual([kills(), hits(), world.pickups.length], [0, 0, 0]);
  assert.deepEqual([world.score, world.shotsFired, world.shotsHit], [score, shotsFired, shotsHit]);
  assert.ok(world.combo <= combo);

  assert.ok(fighters(world).every((e) => e.truceHold!.shot === undefined), 'the line lasts an instant');
});

test('4b. Nobody shoots through a wall nor from too far away', () => {
  const world = decided('SIGHT');
  calm(world);
  toClock(world, 5);
  const [soldier] = fighters(world);
  world.enemies = world.enemies.filter((e) => e === soldier);
  Object.assign(soldier, { x: 200, y: 480 });
  soldier.truceHold!.post = { x: 200, y: 480 };
  const shots = count(world, 'truceShot');
  const target = foe(world, { x: 500, y: 480 }, { attackState: 'recovery', attackTimer: 9999 });
  const wall = (on: boolean): void => {
    world.room.obstacles = on ? [{ x: 340, y: 300, w: 20, h: 360 }] : [];
    world.runtime.squadBrain.solidsKey = '';
  };
  wall(true);
  run(world, 3);
  assert.equal(shots(), 0);
  wall(false);
  target.x = 200 + RULES.shotRangePx + 5;
  run(world, 3);
  assert.equal(shots(), 0);
  target.x -= 10;
  run(world, 3);
  assert.equal(shots(), 2);
});

test('5. A Levantado goes for the nearest soldier and squeezes him to death; next to the player, it goes for the player', () => {
  for (const cut of [false, true]) {
    freshSave();
    const world = decided('EMBRACE');
    calm(world);
    toClock(world, 5);
    const kills = count(world, 'enemyKilled');
    const [victim] = fighters(world);
    const spot = { x: victim.x, y: victim.y };
    const dead = foe(world, { x: victim.x + 60, y: victim.y }, { speed: 170, baseSpeed: 170 });
    const { score } = world;
    victim.hp = 60;
    runUntil(world, () => dead.truceGrab !== undefined, 3);
    assert.deepEqual([dead.truceGrab!.x, dead.truceGrab!.y], [spot.x, spot.y]);
    assert.ok(far(dead, victim) <= dead.radius + victim.radius + RULES.grabReachPx);
    run(world, 1.1);
    assert.equal(victim.hp, 60, 'the first squeeze takes 1.2 s');
    run(world, 0.1);
    assert.equal(victim.hp, 60 - RULES.grabDamage);
    runUntil(world, () => victim.dying, 3);
    assert.equal(dead.truceGrab, undefined, 'it lets go');
    assert.deepEqual([kills(), world.score], [0, score]);
    assert.ok(world.runtime.risingCorpses.some((c) => c.id === victim.id), 'his body beats');
    if (cut) assert.equal(cutCorpsesInBlast(world, victim.x, victim.y, 5), 1);
    run(world, 4.2);
    assert.equal(world.enemies.some((e) => e.risenFromCorpseId === victim.id), !cut);
  }

  freshSave();
  const world = decided('EMBRACE');
  calm(world);
  toClock(world, 5);
  const [soldier] = fighters(world);
  const between = { x: soldier.x + 100, y: soldier.y };
  Object.assign(world.player, { x: soldier.x + 200, y: soldier.y });
  const dead = foe(world, between);
  tick(world);
  assert.equal(dead.truceGrab, undefined);
  Object.assign(dead, { x: soldier.x + soldier.radius + dead.radius, y: soldier.y, attackState: 'idle' });
  tick(world);
  assert.ok(dead.truceGrab, 'squeezing');
  Object.assign(world.player, { x: dead.x + 30, y: dead.y });
  dead.attackState = 'idle';
  tick(world);
  assert.equal(dead.truceGrab, undefined, 'the player is nearer');
});

test('6. A bullet and a rocket go through a soldier and still hit what is behind', () => {
  for (const kind of ['bolt', 'rocket'] as const) {
    freshSave();
    const world = decided('THROUGH');
    calm(world);
    toClock(world, 5);
    const [soldier] = fighters(world);
    const behind = foe(world, { x: soldier.x + 120, y: soldier.y }, { attackState: 'recovery', attackTimer: 9999 });
    const inTheWay = fighters(world).filter((e) => e.id !== soldier.id);
    world.enemies = world.enemies.filter((e) => !inTheWay.includes(e));
    const { hp } = soldier;
    const { shotsHit } = world;
    let blasts = 0;
    world.bus.on('explosion', () => { blasts += 1; });
    const proj = world.spawnProjectile({
      owner: 'player', kind, x: soldier.x - 50, y: soldier.y, vx: 600, vy: 0, radius: 5, damage: 20, manaRefund: 0, maxLife: 2,
      pierceLeft: 0, bouncesLeft: 0, color: '#ffffff', splashRadius: 60,
    });
    for (let i = 0; i < 9; i++) updateCollisionSystem(world, DT);
    assert.ok(proj.active && proj.x > soldier.x + soldier.radius, `${kind}: it goes on`);
    assert.deepEqual([soldier.hp, world.shotsHit, blasts], [hp, shotsHit, 0]);
    for (let i = 0; i < 12 && proj.active; i++) updateCollisionSystem(world, DT);
    assert.ok(!proj.active && behind.hp < 9999, `${kind}: and hits the Levantado`);
    assert.equal(world.shotsHit, shotsHit + 1);
    assert.equal(blasts, kind === 'rocket' ? 1 : 0);
  }
});

test('7. Stray fire never turns them; four aimed hits in a row bring the war back and the fact stays', () => {
  const world = decided('STRAY');
  calm(world);
  // The end of the burst that decided does not count, whatever it hits.
  truce(world).clock = 0.2;
  shoot(world, fighters(world)[0]);
  tick(world);
  assert.equal(truce(world).strikes, 0);
  toClock(world, 5);
  world.runtime.risingCorpses = [];
  const target = fighters(world)[0];
  const aimAt = (at: Vec2): void => { world.player.aimAngle = Math.atan2(at.y - world.player.y, at.x - world.player.x); };
  aimAt(target);

  const close = foe(world, { x: target.x + 80, y: target.y }, { attackState: 'recovery', attackTimer: 9999 });
  world.player.aimAngle += Math.PI;
  for (let i = 0; i < 20; i++) { shoot(world, target); tick(world); }
  assert.equal(truce(world).strikes, 0, 'a Levantado beside him');
  close.x = target.x + (target.x - world.player.x) * 0.5;
  close.y = target.y + (target.y - world.player.y) * 0.5;
  aimAt(close);
  for (let i = 0; i < 20; i++) { shoot(world, target); tick(world); }
  assert.equal(truce(world).strikes, 0, 'a Levantado in the line of fire');
  world.enemies = world.enemies.filter((e) => e !== close);
  const body = layBody(world, { x: target.x, y: target.y + 40 });
  for (let i = 0; i < 20; i++) { shoot(world, target); tick(world); }
  assert.equal(truce(world).strikes, 0, 'a body at his feet');

  body.x = 60;
  body.y = 60;
  aimAt({ x: 60, y: 60 });
  world.player.aimAngle += Math.PI;
  run(world, 1.6);
  hurt(world, target);
  tick(world);
  assert.equal(truce(world).strikes, 0, 'nobody shot');
  shoot(world, target);
  tick(world);
  assert.equal(truce(world).strikes, 1);
  run(world, 2.1);
  assert.equal(truce(world).strikes, 0, 'one is forgotten in 2 s');
  for (let i = 0; i < 3; i++) { shoot(world, target); tick(world); }
  assert.equal(truce(world).phase, 'together');
  const { nextWave } = truce(world);
  shoot(world, target);
  tick(world);
  assert.equal(truce(world).phase, 'done');
  assert.ok(!world.enemies.some(isTruceHeld));
  assert.deepEqual(recorded(), [TRUCE_FACT_IDS.teru_shot]);
  run(world, 1);
  assert.equal(truce(world).nextWave, nextWave, 'no more bodies come');
  hurt(world, target);
  assert.ok(target.dying, 'an enemy like any other');
});

test('8. The door waits for the minute and always opens after it, with several soldiers left, with none and with only Ithe', () => {
  for (const [outcome, left] of [['teru_shot', 'all'], ['watched', 'all'], ['teru_shot', 'none'], ['watched', 'none']] as const) {
    freshSave();
    const world = decided('DOOR', outcome);
    const kills = count(world, 'enemyKilled');
    toClock(world, 3);
    if (left === 'none') for (const e of fighters(world)) e.hp = 1;
    const lost = new Set<number>();
    let last = 0;
    let ended = 0;
    runUntil(world, () => {
      if (truce(world).phase === 'together') {
        assert.equal(world.room.exitGate.unlocked, false, `${outcome} ${left}`);
        last = truce(world).clock;
        for (const e of world.enemies) if (e.dying && !isLevantado(e)) lost.add(e.id);
        if (left === 'none' && fighters(world).length > 0 && risen(world).length > 0) {
          // The dead have already reached them.
          const [victim] = fighters(world);
          Object.assign(risen(world)[0], { x: victim.x + 30, y: victim.y, attackState: 'idle', hp: 9999 });
        }
        if (left === 'all') putDown(world);
        return false;
      }
      ended ||= fighters(world).length + soldiers(world).length;
      putDown(world);
      return world.room.exitGate.unlocked;
    });
    if (left === 'all') assert.ok(lost.size === 0 && ended >= 4 && last > 40);
    else assert.ok(lost.size >= 4 && last < 59, `${lost.size} lost by ${last}`);
    assert.ok(isRoomPacified(world));
    assert.equal(kills(), 0, 'neither leaving nor dying is a kill');
    tick(world);
    assert.equal(truce(world).phase, 'done');
  }
});

test('9. With somebody still standing the minute lasts exactly sixty seconds, and what is left belongs to the player', () => {
  const world = decided('SIXTY');
  calm(world);
  const slow = foe(world, { x: 80, y: 80 }, { attackState: 'recovery', attackTimer: 9999, truceHold: undefined });
  runUntil(world, () => truce(world).phase !== 'together', 62);
  assert.ok(Math.abs(truce(world).clock) < 1e-9);
  assert.equal(truce(world).phase, 'aftermath');
  assert.ok(!slow.dying);
  world.runtime.risingCorpses = [];
  run(world, 8);
  assert.equal(truce(world).phase, 'done');
  assert.equal(world.room.exitGate.unlocked, false, 'he is still there');
  hurt(world, slow);
  runUntil(world, () => world.room.exitGate.unlocked, 5);
});

test('10. One gift, two voices and one line on the radio, each of them once', () => {
  const play = (prepare: (world: World) => void): { world: World; gifts: PickupEntity[]; voices: string[]; cues: string[] } => {
    freshSave();
    const world = decided('MOMENTS');
    prepare(world);
    world.floatingTexts.clear();
    const cues: string[] = [];
    const voices: string[] = [];
    const gifts: PickupEntity[] = [];
    world.bus.on('act1RoomCue', ({ cue }) => { cues.push(cue); });
    let speaking = '';
    runUntil(world, () => {
      let now = '';
      world.floatingTexts.forEachActive((ft) => { if (ft.category === 'voice') now = ft.text; });
      if (now && now !== speaking) voices.push(now);
      speaking = now;
      for (const p of world.pickups) if (truce(world).tossedAmmo && !gifts.includes(p)) gifts.push(p);
      if (!truce(world).tossedAmmo) world.pickups = [];
      putDown(world);
      return truce(world).phase === 'done';
    });
    return { world, gifts, voices, cues };
  };
  const armed = play((w) => {
    w.player.unlockedWeapons = ['flick', 'sniper'];
    const ammo = getPlayerAmmo(w, w.player);
    ammo.reserve.light = 90;
    ammo.reserve.heavy = 0;
    ammo.rounds.sniper = 0;
    ammo.pityCooldownSec = 0;
  });
  assert.deepEqual(armed.voices, [TRUCE_TEXTS.behind, YHARA_TEXTS.farewell.teru_shot]);
  assert.deepEqual(armed.cues, ['act1_truce_together']);
  assert.deepEqual(armed.gifts.map((p) => [p.kind, p.value]), [['ammo_heavy', AMMO_TABLE.heavy.crateDrop]]);
  assert.equal(getPlayerAmmo(armed.world, armed.world.player).pityCooldownSec, 0);

  const bare = play((w) => { w.player.unlockedWeapons = ['plasma']; });
  assert.deepEqual(bare.gifts.map((p) => [p.kind, p.value]), [['mana', 25]]);
});

test('11. Same seed and same inputs, same minute', () => {
  const play = (): string => {
    freshSave();
    const world = decided('TWICE');
    run(world, 35);
    return JSON.stringify([world.runtime.truce, world.enemies, world.runtime.risingCorpses, world.pickups]);
  };
  assert.equal(play(), play());
});

test('12. Saves: runs from before the minute play it whole or end as they did, and a broken one is over', () => {
  const save = (world: World): RunSuspendSaveV1 => captureRunSuspendSave(world, createRunSessionState(), 'room_entry', 1)!;
  const load = (data: RunSuspendSaveV1): World => {
    const world = new World(new EventBus<GameEvents>(), 'LOADED');
    applyRunSuspendSave(world, structuredClone(data));
    return world;
  };
  const raw = (data: RunSuspendSaveV1): Record<string, unknown> => data.world.runtime.truce as unknown as Record<string, unknown>;
  const asBefore = (data: RunSuspendSaveV1): RunSuspendSaveV1 => {
    const old = structuredClone(data);
    for (const field of ['rally', 'nextWave', 'strikes', 'saidBehind', 'saidTogetherRadio', 'tossedAmmo']) delete raw(old)[field];
    return old;
  };

  const door = load(asBefore(save(exitRoom('SAVED'))));
  assert.equal(truce(door).phase, 'war');
  hurt(door, soldiers(door)[0]);
  runUntil(door, () => truce(door).phase === 'embrace');
  shoot(door, byId(door, truce(door).teruEnemyId));
  tick(door);
  assert.equal(truce(door).phase, 'together');
  runUntil(door, () => { putDown(door); return door.room.exitGate.unlocked; });

  freshSave();
  const parting = decided('SAVED');
  runUntil(parting, () => { putDown(parting); return truce(parting).phase === 'aftermath'; });
  const leaving = load(asBefore(save(parting)));
  assert.equal(truce(leaving).phase, 'aftermath');
  assert.ok(leaving.enemies.some(isTruceHeld));
  runUntil(leaving, () => leaving.room.exitGate.unlocked, 10);
  tick(leaving);
  assert.equal(truce(leaving).phase, 'done');

  freshSave();
  const playing = decided('SAVED');
  toClock(playing, 12);
  const [grabbed] = fighters(playing);
  foe(playing, { x: grabbed.x + grabbed.radius + 19, y: grabbed.y });
  tick(playing);
  assert.ok(playing.enemies.some((e) => e.truceGrab));
  const middle = save(playing);
  const back = load(middle);
  assert.deepEqual(back.runtime.truce, playing.runtime.truce);
  assert.deepEqual(back.enemies.map((e) => e.truceHold), playing.enemies.map((e) => e.truceHold));
  assert.ok(back.enemies.every((e) => e.truceGrab === undefined));
  runUntil(back, () => { putDown(back); return back.room.exitGate.unlocked; });

  const breaks: ((t: Record<string, unknown>) => void)[] = [
    (t) => { t.rally = null; }, (t) => { t.rally = { x: 'left' }; }, (t) => { t.nextWave = 5; }, (t) => { t.nextWave = 1.5; },
    (t) => { t.strikes = 'many'; }, (t) => { t.tossedAmmo = 1; }, (t) => { t.teruEnemyId = 987654; },
  ];
  for (const spoil of breaks) {
    const data = structuredClone(middle);
    spoil(raw(data));
    const world = load(data);
    assert.equal(truce(world).phase, 'done');
    assert.ok(world.enemies.length > 0 && world.enemies.every((e) => e.truceHold === undefined && e.truceGrab === undefined));
  }
});
