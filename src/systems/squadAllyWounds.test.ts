import assert from 'node:assert/strict';
import test from 'node:test';
import { PROTOCOL_VERSION } from '../../serverMultiplayer';
import type { GameController, MpNotice } from '../core/GameController';
import { dispatchDecisionAction } from '../core/controller/controllerDecisions';
import { bindRadioCommEvents } from '../core/controller/controllerRadioComms';
import { bindRunSaveEvents, checkpointRoomEntry } from '../core/controller/controllerSaveActions';
import type { ControllerState } from '../core/controller/controllerState';
import { advanceToNextExpeditionStage, beginStageExpedition, onStageRoomCleared } from '../core/expedition/stageRoomPersistence';
import { applyNetSnapshot, buildNetSnapshot, ClientMirrorState } from '../core/netSnapshot';
import { applyRunSuspendSave, captureRunSuspendSave } from '../core/save/runSaveSerializer';
import type { RunSaveStorageLike } from '../core/save/runSaveTypes';
import {
  createDefaultWorldSaveV2,
  getNarrativeMemory,
  loadWorldSaveV2,
  resetWorldSaveV2CacheForTest,
  updateNarrativeMemory,
} from '../core/save/worldSaveStore';
import { WORLD_SAVE_STORAGE_KEY } from '../core/save/worldSaveTypes';
import type { EnemyArchetype, EnemyEntity, GameEvents } from '../core/types';
import { World } from '../core/World';
import { createRunSessionState } from '../core/world/runStateStore';
import type { SquadAllyId } from '../data/squadAllies';
import { EventBus } from '../engine/EventBus';
import { NET_PROTOCOL_VERSION } from '../engine/net/netProtocol';
import { SnapshotDeltaDecoder, SnapshotDeltaEncoder } from '../engine/net/netSnapshotCodec';
import { SeededRng } from '../engine/SeededRng';
import { createEnemy } from '../entities/Enemy';
import { updateCollisionSystem } from './CollisionSystem';
import { ensureDecisionWorldState } from './decisionNodeRuntime';
import { resolveEnemyTarget } from './enemyAI/enemyAITactics';
import {
  createSquadAllyEntity,
  enterRoomWithSquadAlly,
  recruitAct1SquadAlly,
  resolveSquadBreachDecision,
  shouldOpenSquadBreachDecision,
  updateSquadAllySystem,
} from './squadAllySystem';
import { createSquadAllyWound, sanitizeSquadAllyWound, type SquadAllyEvents, type SquadAllyRunState } from './squadAllyTypes';
import {
  hitAlly,
  hittableAllies,
  interruptSquadCover,
  settleSquadAllyBandage,
  squadAllyHitCost,
  type SquadAllyHit,
  updateSquadAllyWounds,
} from './squadAllyWounds';

const DT = 0.05;

function hitFirst(world: World, hit: SquadAllyHit): boolean {
  const [ally] = hittableAllies(world);
  return ally !== undefined && hitAlly(world, ally, hit);
}

interface Arena {
  world: World;
  bus: EventBus<GameEvents>;
  cues: Array<SquadAllyEvents['squadAllyWound']>;
}

/** Act 1, stage 1, with the chosen ally 300 px away from the player and one enemy far from both. */
function arena(id: SquadAllyId = 'ilsa', coop = false): Arena {
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(1));
  const bus = new EventBus<GameEvents>();
  const world = new World(bus, 'WOUNDS');
  if (coop) {
    world.squadRoster = [0, 1].map((slot) => ({ slot, name: `P${slot + 1}`, appearance: world.appearance }));
    world.localSlot = 0;
    world.netRole = 'host';
    world.resetRun('WOUNDS', false);
  }
  beginStageExpedition(world, 'act_1_bastion', 1);
  world.projectiles.clear();
  world.pickups = [];
  world.room.obstacles = [];
  world.room.wallBlocks = [];
  world.room.isBonusRoom = false;
  world.room.exitGate.unlocked = false;
  world.enemies = [];
  world.players.forEach((p) => { p.x = 400; p.y = 400; });
  squad(world).assignedAllyId = id;
  squad(world).activeAlly = createSquadAllyEntity(id, 700, 400);
  squad(world).wound = createSquadAllyWound();
  foe(world, 1200, 900);
  const cues: Arena['cues'] = [];
  bus.on('squadAllyWound', (e) => { cues.push(e); });
  return { world, bus, cues };
}

function squad(world: World): SquadAllyRunState {
  assert.ok(world.runtime.squadAlly);
  return world.runtime.squadAlly;
}

function foe(world: World, x: number, y: number, archetype: EnemyArchetype = 'lancer'): EnemyEntity {
  const e = createEnemy(world.allocId(), archetype, { x, y }, 1, new SeededRng('foe'), {});
  world.enemies.push(e);
  return e;
}

function shoot(world: World, over: { isHeavyTelegraph?: boolean; fromBoss?: boolean } = {}) {
  const { x, y } = squad(world).activeAlly!;
  return world.spawnProjectile({
    owner: 'enemy', kind: 'bolt', x, y, vx: 0, vy: 0, radius: 6, damage: 1, damageAmount: 1,
    manaRefund: 0, maxLife: 2, pierceLeft: 0, color: '#f43f5e', ...over,
  });
}

/** Ticks only the wound, in steps of 0.05 s. */
function run(world: World, seconds: number): void {
  for (let i = 0; i < Math.round(seconds / DT); i++) updateSquadAllyWounds(world, DT);
}

function knockDown(world: World): void {
  for (let i = 0; i < 3; i++) {
    squad(world).wound.invulnTimer = 0;
    assert.equal(hitFirst(world, { source: 'enemy', heavy: true }), true);
  }
  assert.equal(squad(world).wound.state, 'wounded');
}

function leaveAlone(world: World): void {
  world.players.forEach((p) => { p.x = 100; p.y = 100; });
  run(world, 8);
}

function retire(world: World): void {
  knockDown(world);
  leaveAlone(world);
  assert.equal(squad(world).wound.state, 'retired');
}

const memStore = (): RunSaveStorageLike => {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); }, removeItem: (k) => { m.delete(k); } };
};

const near = (a: number, b: number, msg?: string): void => assert.ok(Math.abs(a - b) < 1e-6, msg ?? `${a} != ${b}`);

test('1) An enemy or a Levantado goes for the ally only below 0.7 of its distance to the nearest player; a boss never', () => {
  const { world } = arena();
  const ally = squad(world).activeAlly!;
  const e = foe(world, 0, 400);
  const place = (ratio: number): void => {
    // On the line between player (400) and ally (700).
    e.x = 700 - (300 * ratio) / (1 + ratio);
  };
  const targetsAlly = (): boolean => !world.players.includes(resolveEnemyTarget(world, e));

  place(0.69);
  assert.equal(targetsAlly(), true);
  assert.equal(resolveEnemyTarget(world, e).x, ally.x);
  place(0.71);
  assert.equal(targetsAlly(), false);

  place(0.3);
  e.faction = 'levantado';
  assert.equal(targetsAlly(), true, 'a Levantado follows the same rule');
  e.isBoss = true;
  assert.equal(targetsAlly(), false, 'bosses only want players');
  e.isBoss = false;

  for (const state of ['wounded', 'retired'] as const) {
    squad(world).wound.state = state;
    assert.equal(targetsAlly(), false, state);
    assert.equal(hitFirst(world, { source: 'enemy' }), false, `${state} takes no hits`);
  }
});

test('2) A heavy blow costs 2, any other 1, friends and bosses nothing, and 0.8 s pass before the next one', () => {
  assert.deepEqual(
    [{ source: 'enemy' }, { source: 'enemy', heavy: true }, { source: 'enemy', blast: true }, { source: 'friendly', blast: true }, { source: 'boss', heavy: true }]
      .map((h) => squadAllyHitCost(h as Parameters<typeof squadAllyHitCost>[0])),
    [1, 2, 2, 0, 0],
  );

  const { world } = arena();
  const { wound } = squad(world);
  const step = (): void => updateCollisionSystem(world, DT);
  const standard = shoot(world);
  step();
  assert.equal(wound.aguante, 5);
  assert.equal(standard.active, false, 'the body stops the shot');

  shoot(world, { isHeavyTelegraph: true });
  step();
  assert.equal(wound.aguante, 5, 'still inside the 0.8 s');
  run(world, 0.75);
  assert.equal(hitFirst(world, { source: 'enemy' }), false);
  run(world, 0.1);
  shoot(world, { isHeavyTelegraph: true });
  step();
  assert.equal(wound.aguante, 3);

  run(world, 0.8);
  const bossShot = shoot(world, { isHeavyTelegraph: true, fromBoss: true });
  step();
  assert.equal(wound.aguante, 3);
  assert.equal(bossShot.active, true, 'what a boss throws goes past the ally');
  bossShot.active = false;

  const ally = squad(world).activeAlly!;
  world.spawnMortarTelegraph(ally.x, ally.y, 60, 0.01, 1, '#fff');
  step();
  assert.equal(wound.aguante, 1, 'an enemy blast is heavy');

  wound.invulnTimer = 0;
  foe(world, ally.x, ally.y, 'bulwark');
  step();
  assert.equal(wound.state, 'wounded', 'running into a body costs 1');
});

test('3) A new room gives a standing ally everything back, and only to a standing one', () => {
  const { world } = arena();
  squad(world).wound.aguante = 2;
  enterRoomWithSquadAlly(world);
  assert.equal(squad(world).wound.aguante, 6);
  retire(world);
  enterRoomWithSquadAlly(world);
  assert.deepEqual([squad(world).wound.state, squad(world).wound.aguante, squad(world).activeAlly], ['retired', 0, null]);
});

test('4) Covering stops the 8 s, a hit stops the cover 0.5 s without losing it, and 2.5 s put the ally up with 3', () => {
  const { world, cues } = arena();
  const { wound } = squad(world);
  knockDown(world);
  assert.deepEqual(cues, [{ allyId: 'ilsa', cue: 'wounded' }]);
  const before = { ...squad(world).activeAlly! };
  updateSquadAllySystem(world, DT);
  assert.equal(squad(world).activeAlly!.x, before.x, 'a wounded ally does nothing');

  run(world, 2);
  near(wound.retireTimer, 6);
  world.player.x = 700 - 90;
  run(world, 1);
  near(wound.coverProgress, 1);
  near(wound.retireTimer, 6, 'the timer waits while somebody covers');

  interruptSquadCover(world, world.player.slot);
  run(world, 0.5);
  near(wound.coverProgress, 1, 'nothing gathered is lost');
  near(wound.retireTimer, 5.5);
  run(world, 1.45);
  assert.equal(wound.state, 'wounded');
  run(world, 0.05);
  assert.deepEqual([wound.state, wound.aguante], ['active', 3]);
});

test('5) In co-op two helpers are not faster, and one goes on when the other is hit', () => {
  const { world } = arena('teo', true);
  const { wound } = squad(world);
  assert.equal(world.players.length, 2);
  knockDown(world);
  world.players.forEach((p) => { p.x = 690; p.y = 400; });
  run(world, 1);
  near(wound.coverProgress, 1);
  interruptSquadCover(world, 0);
  run(world, 0.5);
  near(wound.coverProgress, 1.5);
  near(wound.retireTimer, 8);
  world.players[1].hp = 0;
  interruptSquadCover(world, 0);
  run(world, 0.5);
  near(wound.coverProgress, 1.5, 'a downed player covers nobody');
});

test('6) A hit on a real player reaches the cover through damagePlayer', () => {
  const { world } = arena();
  knockDown(world);
  world.player.invulnTimer = 0;
  world.damagePlayer(1, 'Prueba');
  assert.equal(squad(world).wound.coverBlockedBySlot[world.player.slot], 0.5);
});

test('7) Clearing the room puts a wounded ally up before the Breach is asked', () => {
  const { world } = arena();
  const graph = beginStageExpedition(world, 'act_1_bastion', 2);
  world.room.exitGate.unlocked = false;
  foe(world, 1200, 900);
  graph.currentNodeId = graph.exitNodeId;
  knockDown(world);
  onStageRoomCleared(world);
  assert.deepEqual([squad(world).wound.state, squad(world).wound.aguante], ['active', 3]);
  assert.equal(shouldOpenSquadBreachDecision(world), true);
});

test('8) After 8 s the ally leaves for the run: rooms, stages and saves do not bring it back, and nobody dies', () => {
  const { world, cues } = arena();
  retire(world);
  assert.deepEqual(cues.map((c) => c.cue), ['wounded', 'retired']);
  assert.deepEqual(getNarrativeMemory().fallenAllies, []);
  assert.deepEqual(getNarrativeMemory().bandagedAllies, ['ilsa']);

  const save = captureRunSuspendSave(world, createRunSessionState(), 'save_and_exit', 1000);
  const resumed = new World(new EventBus<GameEvents>(), 'OTHER');
  applyRunSuspendSave(resumed, JSON.parse(JSON.stringify(save)), createRunSessionState());
  assert.deepEqual([squad(resumed).wound.state, squad(resumed).activeAlly], ['retired', null]);

  for (const w of [world, resumed]) {
    assert.ok(advanceToNextExpeditionStage(w));
    recruitAct1SquadAlly(w, 'act_1_bastion', 2);
    assert.deepEqual([squad(w).wound.state, squad(w).activeAlly], ['retired', null]);
  }
});

test('9) Leaving mid-fight resumes from the door, but without the ally that had already left', () => {
  const { world, bus } = arena();
  const ctrl = { world, bus } as unknown as GameController;
  const state = { session: createRunSessionState(), roomEntryCheckpoint: null } as unknown as ControllerState;
  bindRunSaveEvents(ctrl, state);
  checkpointRoomEntry(ctrl, state, memStore());
  assert.equal(state.roomEntryCheckpoint?.squadAlly?.wound.state, 'active');
  retire(world);
  const resumed = new World(new EventBus<GameEvents>(), 'OTHER');
  applyRunSuspendSave(resumed, JSON.parse(JSON.stringify(state.roomEntryCheckpoint)), createRunSessionState());
  assert.deepEqual([squad(resumed).wound.state, squad(resumed).activeAlly], ['retired', null]);
});

test('10) The Breach is skipped for a wounded or retired ally: no window, no sacrifice, and the stage goes on', () => {
  for (const state of ['wounded', 'retired'] as const) {
    const { world, bus } = arena();
    const graph = beginStageExpedition(world, 'act_1_bastion', 2);
    graph.currentNodeId = graph.exitNodeId;
    world.room.exitGate.unlocked = false;
    foe(world, 1200, 900);
    if (state === 'retired') {
      retire(world);
      onStageRoomCleared(world);
    } else {
      knockDown(world);
      squad(world).decisionPromptPending = true;
    }
    assert.equal(shouldOpenSquadBreachDecision(world), false, state);

    // A window that was already open closes instead of trapping the squad.
    const ctrl = { world, bus } as unknown as GameController;
    ensureDecisionWorldState(world).activeModal = { kind: 'squad_breach', nodeId: 'breach', vote: null };
    dispatchDecisionAction(ctrl, {} as ControllerState, { kind: 'resolve_squad_breach', choice: 'sacrifice' });
    assert.equal(world.runtime.decisions?.activeModal ?? null, null);
    assert.equal(resolveSquadBreachDecision(world, 'sacrificed').ok, false);
    assert.equal(squad(world).decision, 'pending');
    assert.equal(squad(world).decisionPromptPending, false);
    assert.deepEqual(getNarrativeMemory().fallenAllies, []);
    assert.equal(advanceToNextExpeditionStage(world)?.stageIndex, 3);
  }
});

test('11) The bandage waits for its ally, says its line once and comes off after a run without retiring', () => {
  const { world } = arena('ilsa');
  retire(world);
  settleSquadAllyBandage(world);
  assert.deepEqual(getNarrativeMemory().bandagedAllies, ['ilsa'], 'the run in which it retired does not count');

  const nextRun = (id: SquadAllyId): Arena => {
    const other: SquadAllyId = id === 'ilsa' ? 'teo' : 'ilsa';
    const memory = getNarrativeMemory();
    const bus = new EventBus<GameEvents>();
    const w = new World(bus, 'NEXT');
    const cues: Arena['cues'] = [];
    bus.on('squadAllyWound', (e) => { cues.push(e); });
    // Leaves only one to choose from.
    updateNarrativeMemory({ fallenAllies: [other] });
    recruitAct1SquadAlly(w, 'act_1_bastion', 1);
    updateNarrativeMemory({ fallenAllies: memory.fallenAllies });
    assert.equal(squad(w).activeAlly?.id, id);
    return { world: w, bus, cues };
  };

  const teoRun = nextRun('teo');
  assert.equal(squad(teoRun.world).wound.bandaged, false);
  settleSquadAllyBandage(teoRun.world);
  assert.deepEqual(getNarrativeMemory().bandagedAllies, ['ilsa'], 'another ally does not heal it');

  const back = nextRun('ilsa');
  assert.equal(squad(back.world).wound.bandaged, true);
  back.world.room.isBonusRoom = false;
  back.world.enemies = [];
  back.world.roomElapsedTime = 5;
  run(back.world, 0.2);
  assert.deepEqual(back.cues, [], 'not before the first fight');
  foe(back.world, 1200, 900);
  run(back.world, 0.2);
  assert.deepEqual(back.cues, [{ allyId: 'ilsa', cue: 'return' }]);
  settleSquadAllyBandage(back.world);
  assert.deepEqual(getNarrativeMemory().bandagedAllies, []);

  updateNarrativeMemory({ bandagedAllies: ['ilsa', 'teo'] });
  resolveSquadBreachDecision(nextRun('ilsa').world, 'sacrificed');
  assert.deepEqual(getNarrativeMemory().bandagedAllies, ['teo'], 'a sacrificed ally takes it along');
});

test('12) Saves from before allies could be hurt load standing, whole and without bandages', () => {
  const { world } = arena();
  const old = JSON.parse(JSON.stringify(captureRunSuspendSave(world, createRunSessionState(), 'room_calm', 1000)));
  const strip = (node: unknown): void => {
    if (typeof node !== 'object' || node === null) return;
    delete (node as Record<string, unknown>).wound;
    Object.values(node).forEach(strip);
  };
  strip(old);
  const resumed = new World(new EventBus<GameEvents>(), 'OTHER');
  applyRunSuspendSave(resumed, old, createRunSessionState());
  assert.deepEqual(squad(resumed).wound, createSquadAllyWound());
  assert.equal(squad(resumed).activeAlly?.id, 'ilsa');

  const kept = { ...createSquadAllyWound(true), state: 'wounded' as const, aguante: 0, retireTimer: 3.5, coverProgress: 1.25, coverBlockedBySlot: { 0: 0.3 } };
  assert.deepEqual(sanitizeSquadAllyWound(JSON.parse(JSON.stringify(kept))), kept);

  const store = memStore();
  store.setItem(WORLD_SAVE_STORAGE_KEY, JSON.stringify({
    ...createDefaultWorldSaveV2(10),
    narrativeMemory: { savedAllies: ['teo'], fallenAllies: ['ilsa'] },
  }));
  const memory = loadWorldSaveV2(store).narrativeMemory;
  assert.deepEqual([memory?.savedAllies, memory?.fallenAllies, memory?.bandagedAllies], [['teo'], ['ilsa'], []]);
});

test('13) The guest sees every state of the wound and decides none', () => {
  assert.equal(NET_PROTOCOL_VERSION, '1.18');
  assert.equal(PROTOCOL_VERSION, NET_PROTOCOL_VERSION);
  const { world: host } = arena('teo', true);
  const guest = new World(new EventBus<GameEvents>(), 'WOUNDS');
  guest.squadRoster = host.squadRoster;
  guest.localSlot = 1;
  guest.netRole = 'client';
  guest.resetRun('WOUNDS', false);
  guest.enterClientMirror();
  const encoder = new SnapshotDeltaEncoder();
  const decoder = new SnapshotDeltaDecoder();
  const mirror = new ClientMirrorState();
  let tick = 0;
  const sync = (): SquadAllyRunState => {
    tick += 2;
    const snap = buildNetSnapshot(host, { tick, phase: 'playing', roomSerial: 1, modalSecondsLeft: 0, fx: [] });
    applyNetSnapshot(guest, decoder.decode(JSON.parse(JSON.stringify(encoder.encode(snap)))), mirror, tick / 60);
    return squad(guest);
  };

  assert.deepEqual(sync().wound, createSquadAllyWound());
  squad(host).wound.bandaged = true;
  hitFirst(host, { source: 'enemy' });
  assert.deepEqual([sync().wound.aguante, squad(guest).wound.invulnTimer, squad(guest).wound.bandaged], [5, 0.8, true]);

  host.players[0].x = 690;
  knockDown(host);
  run(host, 1);
  assert.deepEqual([sync().wound.state, squad(guest).wound.coverProgress, squad(guest).wound.retireTimer], ['wounded', 1, 8]);
  updateSquadAllyWounds(guest, 20);
  assert.equal(squad(guest).wound.state, 'wounded', 'a guest never retires anybody');

  leaveAlone(host);
  assert.deepEqual([sync().wound.state, squad(guest).activeAlly], ['retired', null]);
});

test('14) The radio says each line word for word, every time it happens', () => {
  const lines = {
    ilsa: ['Estoy en el suelo. Cúbreme.', 'No llego. Sigue sin mí.', 'Ya cosí la herida. No preguntes.'],
    teo: ['Me han dado. No me dejes aquí.', 'Me aparto antes de estorbar.', 'La venda aprieta. Mejor así.'],
  };
  for (const id of ['ilsa', 'teo'] as const) {
    const { world, bus } = arena(id);
    const notices: MpNotice[] = [];
    const ctrl = { world, bus, audio: { playRadioComm: () => undefined } } as unknown as GameController;
    const state = {
      noticeListeners: new Set([(n: MpNotice) => { notices.push(n); }]),
      radio: { playedThisRun: [], lastCommId: null, echoSignalSent: false, squadJoinSent: false, pendingReturn: null },
    } as unknown as ControllerState;
    bindRadioCommEvents(ctrl, state);
    for (const cue of ['wounded', 'wounded', 'retired', 'return'] as const) bus.emit('squadAllyWound', { allyId: id, cue });
    const said = notices.map((n) => (n.kind === 'radio' ? n.comm.text : n.kind));
    assert.deepEqual(said, [lines[id][0], ...lines[id]]);
  }
  resetWorldSaveV2CacheForTest(null);
});
