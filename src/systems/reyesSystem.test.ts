import assert from 'node:assert/strict';
import test, { afterEach, beforeEach } from 'node:test';
import type { GameController, MpNotice } from '../core/GameController';
import { bindRadioCommEvents } from '../core/controller/controllerRadioComms';
import type { ControllerState } from '../core/controller/controllerState';
import { beginStageExpedition, enterStageNode } from '../core/expedition/stageRoomPersistence';
import { createDefaultNarrativeMemory } from '../core/narrative/narrativeMemory';
import { recordStoryFact } from '../core/narrative/storyFacts';
import { computeBuildCombatSnapshot } from '../core/rpg/rpgBuilds';
import { applyRunSuspendSave, captureRunSuspendSave } from '../core/save/runSaveSerializer';
import type { RunSuspendSaveV1 } from '../core/save/runSaveTypes';
import { createDefaultWorldSaveV2, getNarrativeMemory, resetWorldSaveV2CacheForTest } from '../core/save/worldSaveStore';
import type { EnemyEntity, GameEvents } from '../core/types';
import { World } from '../core/World';
import { createRunSessionState } from '../core/world/runStateStore';
import { CORPSE_RULES } from '../data/levantados';
import { REYES_FACT_ID, REYES_RULES, REYES_TEXTS } from '../data/reyes';
import type { SquadAllyId } from '../data/squadAllies';
import { TRUCE_FACT_IDS } from '../data/truce';
import { EventBus } from '../engine/EventBus';
import { InputManager } from '../engine/InputManager';
import { SeededRng } from '../engine/SeededRng';
import { createEnemy, ENEMY_CONFIGS } from '../entities/Enemy';
import { updateCollisionSystem } from './CollisionSystem';
import { cutCorpsesInBlast, cutCorpsesInMeleeArc, isRoomPacified } from './corpseRising';
import { updateEnemyAISystem } from './EnemyAISystem';
import { updateProgressionSystem } from './ProgressionSystem';
import { selectRadioComm } from './radioComms';
import { findReyesBody, findRisenReyes, isReyesOnFloor, isSceneSilent, type ReyesRunState } from './reyesState';
import { updateReyesSystem } from './reyesSystem';
import { createSquadAllyEntity, sanitizeSquadAllyRunState } from './squadAllySystem';
import { isTruceHeld, type TruceRunState } from './truceState';

const DT = 1 / 60;
const pointer = new InputManager().pointer;
const freshSave = (): void => resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(1));

beforeEach(freshSave);
afterEach(() => resetWorldSaveV2CacheForTest(null));

function begin(seed: string, prepare?: (world: World) => void, stage: 1 | 2 = 1): World {
  const world = new World(new EventBus<GameEvents>(), seed);
  world.resetRun(seed, false, 1);
  prepare?.(world);
  beginStageExpedition(world, 'act_1_bastion', stage);
  return world;
}

function exitRoom(seed: string): World {
  const world = begin(seed);
  assert.ok(enterStageNode(world, world.runtime.stageGraph!.exitNodeId, 'south'));
  return world;
}

const reyes = (world: World): ReyesRunState => world.runtime.reyes!;
const truce = (world: World): TruceRunState => world.runtime.truce!;
const byId = (world: World, id: number | null): EnemyEntity => world.enemies.find((e) => e.id === id)!;
const soldiers = (world: World): EnemyEntity[] => world.enemies.filter((e) => !e.dying && e.faction === 'marea');
const hasFact = (): boolean => getNarrativeMemory().facts.includes(REYES_FACT_ID);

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

function runUntil(world: World, done: () => boolean, limitSec = 40): void {
  for (let i = 0; i < limitSec / DT; i++) {
    if (done()) return;
    tick(world);
  }
  assert.fail(`never happened; reyes ${world.runtime.reyes?.phase}, truce ${world.runtime.truce?.phase}`);
}

const hurt = (world: World, e: EnemyEntity, damage = 9999) => world.damageEnemy(e, damage, 0, 0, false);
function shoot(world: World, e: EnemyEntity): void {
  world.shotsFired += 1;
  hurt(world, e);
}

function record(world: World): { cues: string[]; voices: string[]; look: () => void } {
  const cues: string[] = [];
  const voices: string[] = [];
  world.bus.on('act1RoomCue', ({ cue }) => { cues.push(cue); });
  const look = (): void => world.floatingTexts.forEachActive((ft) => {
    if (ft.category === 'voice' && !voices.includes(ft.text)) voices.push(ft.text);
  });
  return { cues, voices, look };
}

type Ending = 'teru_shot' | 'watched' | 'broken' | 'nobody';
const ENDINGS: readonly Ending[] = ['teru_shot', 'watched', 'broken', 'nobody'];

/** Plays the exit room until her body begins to beat. */
function toBeating(world: World, ending: Ending): void {
  hurt(world, soldiers(world)[0]);
  const isBeating = (): boolean => reyes(world).phase === 'beating';
  if (ending === 'nobody') {
    runUntil(world, () => {
      if (reyes(world).phase !== 'with_you') for (const e of soldiers(world)) hurt(world, e);
      return isBeating();
    });
    return;
  }
  runUntil(world, () => truce(world).phase === 'ceasefire' && truce(world).clock >= 3.25);
  assert.equal(reyes(world).phase, 'down');
  if (ending === 'teru_shot') shoot(world, byId(world, truce(world).teruEnemyId));
  if (ending === 'broken') shoot(world, soldiers(world).find((e) => e.id !== truce(world).itheEnemyId)!);
  runUntil(world, isBeating);
}

/** Puts down everybody but her, and nobody can be left held. */
function killTheRest(world: World): void {
  for (const e of [...world.enemies]) if (!e.dying && !isTruceHeld(e) && e.risenAs === undefined) hurt(world, e);
}

test('1. She joins only a solo Stage 1-1 with the truce booked and without her fact', () => {
  const world = begin('JOIN');
  assert.equal(reyes(world).phase, 'with_you');
  assert.deepEqual([reyes(world).x - world.player.x, reyes(world).y - world.player.y], [-58, 6]);

  assert.equal(begin('JOIN', (w) => { w.netRole = 'host'; }).runtime.reyes, null);
  assert.equal(begin('JOIN', (w) => { w.players.push({ ...w.player, slot: 1 }); }).runtime.reyes, null);
  assert.equal(begin('JOIN', (w) => { w.runtime.activeIncursionProfile = 'incursion_arena_1' as never; }).runtime.reyes, null);
  assert.equal(begin('JOIN', undefined, 2).runtime.reyes, null);
  beginStageExpedition(world, 'act_1_bastion', 2);
  assert.equal(world.runtime.reyes, null, 'she does not leave the first stage');

  for (const fact of [...Object.values(TRUCE_FACT_IDS), REYES_FACT_ID]) {
    freshSave();
    recordStoryFact({ netRole: 'solo' }, fact);
    assert.equal(begin('JOIN').runtime.reyes, null, fact);
  }
});

test('2. She keeps to the left wherever the player aims, and enters every room beside them', () => {
  const world = begin('WALK');
  world.enemies = [];
  world.room.obstacles = [];
  world.room.wallBlocks = [];
  world.player.x = world.room.width * 0.6;
  world.player.y = world.room.height * 0.5;
  for (const aim of [0, 2, -2]) {
    world.player.aimAngle = aim;
    for (let i = 0; i < 300; i++) updateReyesSystem(world, DT);
    assert.ok(Math.hypot(reyes(world).x - (world.player.x - 58), reyes(world).y - (world.player.y + 6)) <= 12, `aim ${aim}`);
  }
  for (const id of world.runtime.stageGraph!.nodeOrder) {
    enterStageNode(world, id, 'south');
    assert.ok(Math.hypot(reyes(world).x - world.player.x, reyes(world).y - world.player.y) < 60, id);
  }
});

test('3. She only wears down plain soldiers: she never kills, and nothing counts for the player', () => {
  const world = begin('SHOTS');
  world.room.obstacles = [];
  world.room.wallBlocks = [];
  world.enemies = [];
  const at = (dx: number, dy = 0) => ({ x: reyes(world).x + dx, y: reyes(world).y + dy });
  const foe = (dx: number, set: Partial<EnemyEntity>): EnemyEntity => {
    const e = createEnemy(world.allocId(), 'lancer', at(dx, -60), 1, new SeededRng('foe'));
    Object.assign(e, { hp: 100, maxHp: 100, shield: 0 }, set);
    world.enemies.push(e);
    return e;
  };
  const spared = [
    foe(30, { faction: 'levantado', risenFromCorpseId: 99 }),
    foe(40, { shield: 10, maxShield: 10 }),
    foe(50, { hp: REYES_RULES.shotMinTargetHp }),
    foe(60, { truceHold: { faceX: 0, faceY: 0, gesture: 'none', unarmed: false, fade: 1 } }),
    foe(70, { echoName: { nameId: 'lia_estevez', waverRemaining: 0, recognizeSec: 0, wavered: false, anchorX: 0, anchorY: 0 } }),
    foe(80, { isBoss: true }),
    foe(90, { dying: true }),
  ];
  const before = spared.map((e) => e.hp);
  const target = foe(100, {});
  let shots = 0;
  let hooks = 0;
  world.bus.on('reyesShot', () => { shots += 1; });
  world.bus.on('enemyKilled', () => { hooks += 1; });
  world.bus.on('enemyHit', () => { hooks += 1; });
  const { score, combo, shotsFired, shotsHit } = world;
  let hp = target.hp;
  for (let i = 0; i < 60 / DT; i++) {
    updateReyesSystem(world, DT);
    if (target.hp === hp) continue;
    assert.ok(hp > REYES_RULES.shotMinTargetHp, 'nobody who could fall soon');
    assert.equal(hp - target.hp, REYES_RULES.shotDamage);
    hp = target.hp;
  }
  assert.equal(shots, 10, 'from 100 to 20, one shot every 2.2 s, and then she leaves it');
  assert.ok(target.hp > 0 && !target.dying);
  assert.deepEqual(spared.map((e) => e.hp), before);
  assert.deepEqual([world.score, world.combo, world.shotsFired, world.shotsHit, hooks], [score, combo, shotsFired, shotsHit, 0]);

  // Neither through a wall nor from too far away.
  target.hp = 100;
  world.room.obstacles = [{ x: reyes(world).x + 20, y: 0, w: 20, h: world.room.height }];
  world.runtime.squadBrain.solidsKey = '';
  Object.assign(target, at(100));
  Object.assign(reyes(world), { shotTimer: 0 });
  updateReyesSystem(world, DT);
  assert.equal(target.hp, 100);
  world.room.obstacles = [];
  world.runtime.squadBrain.solidsKey = '';
  Object.assign(target, at(REYES_RULES.shotRangePx + 10));
  updateReyesSystem(world, DT);
  assert.equal(target.hp, 100);
});

test('4. Alive she says each line once, and nothing at all in the exit room', () => {
  const world = begin('LINES');
  const { cues } = record(world);
  const only = createEnemy(world.allocId(), 'lancer', { x: 200, y: 200 }, 1, new SeededRng('foe'));
  const live = (seconds: number): void => {
    for (let i = 0; i < Math.round(seconds / DT); i++) updateReyesSystem(world, DT);
  };
  world.enemies = [];
  live(10);
  assert.deepEqual(cues, [], 'an empty room does not count');
  world.enemies = [only];
  live(5.9);
  assert.deepEqual(cues, []);
  live(0.2);
  assert.deepEqual(cues, ['act1_reyes_lesson']);
  for (let i = 0; i < 2; i++) {
    world.player.hp -= 1;
    live(0.1);
  }
  assert.deepEqual(cues, ['act1_reyes_lesson', 'act1_reyes_warning']);
  live(40);
  assert.deepEqual(cues, ['act1_reyes_lesson', 'act1_reyes_warning', 'act1_reyes_intro']);

  const last = exitRoom('LINES');
  const quiet = record(last).cues;
  Object.assign(reyes(last), { hostileSec: 30 });
  last.player.hp -= 1;
  run(last, 1);
  assert.deepEqual(quiet, []);
});

test('5. She falls 0.35 s after the first body, or at 7.0 s when nobody has died', () => {
  const world = exitRoom('FALL');
  let falls = 0;
  world.bus.on('reyesFell', () => { falls += 1; });
  run(world, 1);
  const { hp } = world.player;
  hurt(world, soldiers(world)[0]);
  run(world, 0.33);
  assert.equal(reyes(world).phase, 'with_you');
  run(world, 0.05);
  assert.equal(reyes(world).phase, 'down');
  assert.equal(world.player.hp, hp);
  assert.ok(isReyesOnFloor(world) && !isRoomPacified(world));
  run(world, 2);
  assert.equal(falls, 1);
  assert.equal(world.runtime.risingCorpses.length, 1, 'only Teru beats');
  assert.equal(hasFact(), false);

  const slow = exitRoom('FALL');
  runUntil(slow, () => reyes(slow).phase === 'down');
  assert.ok(Math.abs(slow.roomElapsedTime - 7) < 0.05, `${slow.roomElapsedTime}`);

  // The same room once it is open: there is no fight to fall in.
  const open = exitRoom('FALL');
  open.enemies = [];
  open.room.exitGate.unlocked = true;
  run(open, 8);
  assert.equal(reyes(open).phase, 'with_you');
});

test('6. However the truce ends, her body beats uncut, rises at 4.11 s and only her second death opens the room', () => {
  for (const ending of ENDINGS) {
    freshSave();
    const world = exitRoom('ENDINGS');
    const seen = record(world);
    toBeating(world, ending);
    assert.ok(hasFact(), ending);
    assert.equal(getNarrativeMemory().facts.filter((f) => f === REYES_FACT_ID).length, 1);
    const body = findReyesBody(world.runtime.risingCorpses)!;
    assert.deepEqual([body.id, body.archetype, body.radius, body.isElite, body.elapsed], [reyes(world).bodyId, 'sniper', 14, false, 0]);

    world.player.x = body.x;
    world.player.y = body.y;
    cutCorpsesInMeleeArc(world, world.player, 200, Math.PI, 200);
    cutCorpsesInBlast(world, body.x, body.y, 200);
    assert.ok(findReyesBody(world.runtime.risingCorpses), `${ending}: neither a blade nor a blast`);

    run(world, 4.08, () => { seen.look(); killTheRest(world); });
    assert.equal(reyes(world).phase, 'beating', `${ending}: still down at 4.08 s`);
    assert.equal(world.room.exitGate.unlocked, false);
    run(world, 0.08);
    const risen = findRisenReyes(world.enemies)!;
    assert.equal(reyes(world).phase, 'risen');
    assert.equal(isReyesOnFloor(world), false, 'she is an enemy now');
    assert.deepEqual([risen.hp, risen.maxHp, risen.faction, risen.risenFromCorpseId], [108, 108, 'levantado', body.id]);
    assert.equal(risen.baseSpeed, ENEMY_CONFIGS.sniper.baseSpeed * CORPSE_RULES.risenSpeedFraction);
    assert.ok(risen.attackCooldown > 1.6);

    run(world, 0.8, () => { seen.look(); killTheRest(world); });
    assert.equal(seen.voices.includes(REYES_TEXTS.repeat), false);
    run(world, 0.4, () => { seen.look(); killTheRest(world); });
    assert.equal(seen.voices.filter((v) => v === REYES_TEXTS.repeat).length, 1);
    assert.equal(world.room.exitGate.unlocked, false, `${ending}: she is still standing`);

    let kills = 0;
    world.bus.on('enemyKilled', ({ enemyId }) => { if (enemyId === risen.id) kills += 1; });
    const { score } = world;
    hurt(world, risen);
    assert.equal(world.score, score);
    runUntil(world, () => { killTheRest(world); return world.room.exitGate.unlocked; });
    run(world, 1);
    assert.equal(kills, 0);
    assert.equal(reyes(world).phase, 'cut');
    assert.ok(isReyesOnFloor(world), `${ending}: her body stays`);
    assert.deepEqual(seen.cues.filter((c) => c.startsWith('act1_reyes')).sort(), ['act1_reyes_down', 'act1_reyes_knocks']);

    // Out and back: the body is only in that room.
    const { exitNodeId, startNodeId } = world.runtime.stageGraph!;
    const { x, y } = reyes(world);
    enterStageNode(world, startNodeId, 'south');
    assert.equal(isReyesOnFloor(world), false);
    enterStageNode(world, exitNodeId, 'south');
    assert.ok(isReyesOnFloor(world));
    assert.deepEqual([reyes(world).x, reyes(world).y], [x, y]);
  }
});

test('7. The embrace: she knocks 2.0 s into it, and Ithe still leaves a body that gets up', () => {
  const world = exitRoom('WATCHED');
  hurt(world, soldiers(world)[0]);
  runUntil(world, () => truce(world).phase === 'embrace');
  run(world, 1.9);
  assert.equal(reyes(world).phase, 'down');
  run(world, 0.2);
  assert.equal(reyes(world).phase, 'beating');
  assert.equal(truce(world).phase, 'embrace');
  const friend = truce(world).itheEnemyId;
  runUntil(world, () => truce(world).outcome !== null);
  assert.equal(truce(world).outcome, 'watched');
  assert.ok(world.runtime.risingCorpses.some((c) => c.id === friend));
  runUntil(world, () => world.enemies.some((e) => e.risenFromCorpseId === friend));
  assert.equal(findRisenReyes(world.enemies)?.risenFromCorpseId, reyes(world).bodyId);
});

test('8. Silence lasts until she rises when the truce ended quietly, and ends at once when it was broken', () => {
  const world = exitRoom('SILENCE');
  toBeating(world, 'teru_shot');
  runUntil(world, () => {
    if (reyes(world).phase === 'beating') assert.ok(isSceneSilent(world));
    return reyes(world).phase === 'risen';
  });
  assert.equal(isSceneSilent(world), false);

  freshSave();
  const loud = exitRoom('SILENCE');
  toBeating(loud, 'broken');
  assert.equal(isSceneSilent(loud), false);
});

test('9. Who is beside you decides who shouts and who speaks, and the shout silences the radio', () => {
  const line = (trigger: 'act1_reyes_down' | 'act1_reyes_knocks', ally: SquadAllyId | null): string | undefined => selectRadioComm({
    trigger, act: 1, riftPressure: 0, memory: createDefaultNarrativeMemory(), log: { playedThisRun: [], lastCommId: null }, ally,
  })?.text;
  assert.equal(line('act1_reyes_down', 'ilsa'), 'No hay médico. Mantengan la línea.');
  assert.equal(line('act1_reyes_down', 'teo'), 'No hay médico. Mantengan la línea.');
  assert.equal(line('act1_reyes_down', null), 'Reyes no contesta. Siga disparando.');
  assert.equal(line('act1_reyes_knocks', 'ilsa'), 'No mires. Tres. No mires.');
  assert.equal(line('act1_reyes_knocks', 'teo'), 'Eso ha sonado aquí. En nuestra trinchera.');
  assert.equal(line('act1_reyes_knocks', null), 'Oigo dos golpes en su trinchera. Dígame que es usted.');

  for (const id of ['ilsa', 'teo', null] as const) {
    freshSave();
    const world = exitRoom('BESIDE');
    world.runtime.squadAlly = id === null ? null : sanitizeSquadAllyRunState({
      assignedAllyId: id, activeAlly: createSquadAllyEntity(id, world.player.x + 40, world.player.y),
    });
    const notices: string[] = [];
    const ctrl = { world, bus: world.bus } as unknown as GameController;
    const state = {
      noticeListeners: new Set([(n: MpNotice) => { notices.push(n.kind); }]),
      radio: { playedThisRun: [], lastCommId: null, echoSignalSent: false, pendingReturn: null, activeCommId: 'kael_rift_room_entry', activeCommVisible: true },
    } as unknown as ControllerState;
    bindRadioCommEvents(ctrl, state);
    const seen = record(world);
    hurt(world, soldiers(world)[0]);
    run(world, 0.5, seen.look);
    assert.deepEqual(seen.voices, id === null ? [] : [REYES_TEXTS.medic[id]]);
    assert.ok(notices.includes('radio_flush'));
    assert.equal(state.radio.activeCommId, null);
    run(world, 1.6);
    assert.equal(seen.cues.includes('act1_reyes_down'), false, 'the shout goes first');
    run(world, 0.3);
    assert.ok(seen.cues.includes('act1_reyes_down'));
  }
});

test('10. Saves: none and broken ones play without her, a door after the fact too, and a beating body survives', () => {
  const save = (world: World): RunSuspendSaveV1 => captureRunSuspendSave(world, createRunSessionState(), 'room_entry', 1)!;
  const load = (data: RunSuspendSaveV1): World => {
    const world = new World(new EventBus<GameEvents>(), 'LOADED');
    applyRunSuspendSave(world, structuredClone(data));
    // The build snapshot holds a Set, which a save does not keep: picking up gold before it is recomputed would throw.
    world.player.buildSnapshot = computeBuildCombatSnapshot(world.player, world.rpgProfile);
    return world;
  };
  const atDoor = save(exitRoom('SAVED'));
  const back = load(atDoor);
  assert.equal(reyes(back).phase, 'with_you');
  assert.ok(Math.hypot(reyes(back).x - back.player.x, reyes(back).y - back.player.y) < 60);

  const old = structuredClone(atDoor) as { world: { runtime: Partial<RunSuspendSaveV1['world']['runtime']> } };
  delete old.world.runtime.reyes;
  const before = load(old as RunSuspendSaveV1);
  assert.equal(before.runtime.reyes, null);
  hurt(before, soldiers(before)[0]);
  runUntil(before, () => truce(before).phase === 'embrace');
  runUntil(before, () => truce(before).outcome === 'watched');
  assert.equal(hasFact(), false);

  freshSave();
  const playing = exitRoom('SAVED');
  toBeating(playing, 'teru_shot');
  run(playing, 1);
  const beating = save(playing);
  const resumed = load(beating);
  assert.deepEqual(reyes(resumed), { ...reyes(playing), prevX: reyes(playing).x, prevY: reyes(playing).y });
  assert.deepEqual(findReyesBody(resumed.runtime.risingCorpses), findReyesBody(playing.runtime.risingCorpses));
  runUntil(resumed, () => { killTheRest(resumed); return reyes(resumed).phase === 'risen'; });
  const standing = save(resumed);
  assert.equal(reyes(load(standing)).phase, 'risen');

  // Resumed at the door after the fact was written: the truce is played without her.
  const door = load(atDoor);
  assert.equal(door.runtime.reyes, null);

  const breaks: ((data: RunSuspendSaveV1) => void)[] = [
    (d) => { d.world.runtime.reyes = 'gone' as never; },
    (d) => { (d.world.runtime.reyes as unknown as Record<string, unknown>).phase = 'dancing'; },
    (d) => { (d.world.runtime.reyes as unknown as Record<string, unknown>).x = null; },
    (d) => { delete (d.world.runtime.reyes as Partial<ReyesRunState>).saidDown; },
    (d) => { d.world.runtime.reyes!.phase = 'risen'; },
    (d) => { d.world.runtime.risingCorpses = []; },
    (d) => { d.world.runtime.truce = null; },
  ];
  for (const spoil of breaks) {
    const data = structuredClone(beating);
    spoil(data);
    const world = load(data);
    assert.equal(world.runtime.reyes, null);
    assert.equal(findReyesBody(world.runtime.risingCorpses), undefined, 'no body is hers without her');
    runUntil(world, () => { killTheRest(world); return world.room.exitGate.unlocked; });
  }
  const gone = structuredClone(standing);
  gone.world.enemies = gone.world.enemies.filter((e) => e.risenAs === undefined);
  assert.equal(load(gone).runtime.reyes, null);
});

test('11. Same seed and same inputs, same scene', () => {
  const play = (): string => {
    freshSave();
    const world = exitRoom('TWICE');
    toBeating(world, 'teru_shot');
    run(world, 6);
    return JSON.stringify([world.runtime.reyes, world.runtime.truce, world.enemies, world.runtime.risingCorpses]);
  };
  assert.equal(play(), play());
});
