import assert from 'node:assert/strict';
import test from 'node:test';
import { PROTOCOL_VERSION } from '../../serverMultiplayer';
import { launchExpeditionFromCityHub } from '../core/hub/cityHubSimulation';
import { applyNetSnapshot, bindHostFxCollector, buildNetSnapshot, ClientMirrorState } from '../core/netSnapshot';
import { createEmptyRpgProfile } from '../core/rpg/rpgCharacter';
import { resetRpgProfileCacheForTest } from '../core/rpg/rpgPersistence';
import { applyRunSuspendSave, captureRunSuspendSave } from '../core/save/runSaveSerializer';
import type { EnemyArchetype, EnemyEntity, GameEvents, NetFxEvent } from '../core/types';
import { World } from '../core/World';
import { isRiftPresentInRoom } from '../core/world/riftRoom';
import { createRunSessionState } from '../core/world/runStateStore';
import { finalizeEnemyDeath } from '../core/world/worldEnemyDeath';
import { CORPSE_RULES, getTacticFlags } from '../data/levantados';
import { EventBus } from '../engine/EventBus';
import { InputManager } from '../engine/InputManager';
import { NET_PROTOCOL_VERSION } from '../engine/net/netProtocol';
import { SnapshotDeltaDecoder, SnapshotDeltaEncoder } from '../engine/net/netSnapshotCodec';
import { SeededRng } from '../engine/SeededRng';
import { createEnemy } from '../entities/Enemy';
import { createCombatRemainsState, stampFallenEnemyRemains, syncBeatingBodies } from '../renderer/layers/combatRemainsLayer';
import { updateCollisionSystem } from './CollisionSystem';
import { isLevantado, isRoomPacified, sanitizeRisingCorpses, updateCorpseRisingSystem } from './corpseRising';
import { updateEnemyAISystem } from './EnemyAISystem';
import { updateProgressionSystem } from './ProgressionSystem';
import { executeMeleeSlash } from './weapons/weaponMeleeAndAbility';
import { setWeaponCooldown } from './weapons/weaponStats';
import { updateWeaponSystem } from './WeaponSystem';

const DT = 1 / 60;

function arena(seed: string, roomNumber = 4): World {
  const world = new World(new EventBus<GameEvents>(4), seed);
  world.resetRun(seed, false, 1);
  clearRoom(world);
  world.room.roomNumber = roomNumber;
  world.room.biomeId = 'tech';
  world.room.mutator = 'none';
  world.room.isBossRoom = false;
  world.room.isBonusRoom = false;
  world.encounter.totalWaves = 1;
  world.encounter.pendingWaveTelegraphs = [];
  return world;
}

function clearRoom(world: World): void {
  world.enemies = [];
  world.pickups = [];
  world.projectiles.clear();
  world.room.obstacles = [];
  world.room.wallBlocks = [];
}

function foe(world: World, archetype: EnemyArchetype = 'lancer', dx = 300, isElite = false): EnemyEntity {
  const at = { x: world.player.x + dx, y: world.player.y };
  const e = createEnemy(world.allocId(), archetype, at, 1, new SeededRng('foe'), { isElite });
  world.enemies.push(e);
  return e;
}

function kill(world: World, e: EnemyEntity): void {
  finalizeEnemyDeath(world, e, e.hp, 0, 0);
}

const corpses = (world: World) => world.runtime.risingCorpses;

function runCorpses(world: World, seconds: number): void {
  for (let i = 0; i < Math.round(seconds / DT); i++) updateCorpseRisingSystem(world, DT);
}

test('1. An uncut body gets up at 4.11 s with 60% health, 75% speed and no tactics, and its second death pays nothing', () => {
  const world = arena('RISE');
  const dead = foe(world, 'lancer', 300, true);
  assert.equal(dead.faction, 'marea');
  assert.equal(world.player.faction, 'pacto');
  kill(world, dead);
  assert.equal(corpses(world).length, 1);
  world.enemies = [];

  runCorpses(world, 4.09);
  assert.equal(world.enemies.length, 0, 'still on the floor at 4.09 s');
  runCorpses(world, 0.05);
  assert.equal(corpses(world).length, 0);
  const [risen] = world.enemies;
  assert.ok(isLevantado(risen));
  assert.equal(risen.faction, 'levantado');
  assert.equal(risen.archetype, dead.archetype);
  assert.deepEqual([risen.x, risen.y], [dead.x, dead.y]);
  assert.equal(risen.hp, Math.round(dead.maxHp * 0.6));
  assert.equal(risen.baseSpeed, dead.baseSpeed * 0.75);
  assert.deepEqual(getTacticFlags(risen), { cover: false, flank: false, dodge: false });
  assert.deepEqual(getTacticFlags(dead), { cover: true, flank: true, dodge: true });

  let kills = 0;
  world.bus.on('enemyKilled', () => { kills += 1; });
  world.pickups = [];
  const before = [world.score, world.player.mana, world.player.hp];
  world.damageEnemy(risen, risen.hp + 50, 0, 0, false);
  assert.equal(risen.dying, true);
  assert.equal(kills, 0);
  assert.deepEqual([world.score, world.player.mana, world.player.hp], before);
  assert.equal(world.pickups.length, 0);
  assert.equal(corpses(world).length, 0, 'it never beats again');
});

test('2. Only living humanoid soldiers beat, and never more than six at once', () => {
  const world = arena('CAP');
  for (const archetype of ['bulwark', 'mortar', 'null_sentinel', 'swarmer', 'resonante_portavoz'] as const) kill(world, foe(world, archetype));
  const boss = foe(world);
  boss.isBoss = true;
  kill(world, boss);
  const echo = foe(world);
  echo.fallenEchoAllyId = 'teo';
  kill(world, echo);
  const risen = foe(world);
  risen.risenFromCorpseId = 999;
  risen.faction = 'levantado';
  kill(world, risen);
  assert.equal(corpses(world).length, 0);

  for (let i = 0; i < CORPSE_RULES.maxBeating + 2; i++) kill(world, foe(world, 'sniper', 200 + i * 40));
  assert.equal(corpses(world).length, 6);
});

test('3. A blade or a blast cuts the body; bullets do not', () => {
  const world = arena('CUT');
  const near = foe(world, 'lancer', 50);
  kill(world, near);
  world.enemies = [];
  world.player.aimAngle = Math.PI;
  world.player.meleeCooldownTimer = 0;
  corpses(world)[0].x = world.player.x + 90;
  executeMeleeSlash(world);
  assert.equal(corpses(world).length, 1, 'a swing to the other side leaves it');
  world.player.aimAngle = 0;
  world.player.meleeCooldownTimer = 0;
  corpses(world)[0].x = near.x;
  assert.equal(executeMeleeSlash(world), true);
  assert.equal(corpses(world).length, 0);

  kill(world, foe(world, 'lancer', 200));
  world.enemies = [];
  const [body] = corpses(world);
  world.player.unlockedWeapons = ['flick'];
  world.player.activeWeapon = 'flick';
  setWeaponCooldown(world.player, 'flick', 0);
  const input = new InputManager();
  input.setVirtualAim(1, 0, true);
  let shots = 0;
  for (let i = 0; i < 60; i++) {
    updateWeaponSystem(world, input, DT);
    shots = Math.max(shots, world.projectiles.activeCount());
    updateCollisionSystem(world, DT);
  }
  assert.ok(shots > 0, 'bullets did cross the body');
  assert.deepEqual(corpses(world), [body]);

  world.detonateExplosion(body.x + 30, body.y, 60, 20, 0, 'rocket', false);
  assert.equal(corpses(world).length, 0);
  runCorpses(world, 5);
  assert.equal(world.enemies.filter(isLevantado).length, 0);
});

test('4. Outside Rift rooms the dead stay dead', () => {
  const quiet = arena('QUIET', 5);
  const boss = arena('QUIET');
  boss.room.isBossRoom = true;
  const bonus = arena('QUIET');
  bonus.room.isBonusRoom = true;
  bonus.room.biomeId = 'void';
  for (const world of [quiet, boss, bonus]) {
    assert.equal(isRiftPresentInRoom(world), false);
    kill(world, foe(world));
    assert.equal(corpses(world).length, 0);
  }
  assert.deepEqual([4, 7, 10, 13].map((n) => isRiftPresentInRoom(arena('QUIET', n))), [true, true, true, true]);
  quiet.room.mutator = 'cursed_bounty';
  assert.equal(isRiftPresentInRoom(quiet), true, 'the conditions that already existed still count');
});

test('5. The room is not clear while a body beats or a Levantado stands', () => {
  const world = arena('CLEAR');
  world.room.exitGate.unlocked = false;
  kill(world, foe(world));
  world.enemies = [];
  updateProgressionSystem(world, DT);
  assert.equal(world.room.exitGate.unlocked, false);
  runCorpses(world, 4.2);
  assert.equal(world.enemies.length, 1);
  updateProgressionSystem(world, DT);
  assert.equal(world.room.exitGate.unlocked, false);
  assert.equal(isRoomPacified(world), false);
  kill(world, world.enemies[0]);
  updateProgressionSystem(world, DT);
  assert.equal(world.room.exitGate.unlocked, true);
});

test('6. Kael warns once per run on entering a Rift room', () => {
  const world = arena('WARN', 3);
  let warned = 0;
  world.bus.on('riftRoomEntered', () => { warned += 1; });
  runCorpses(world, 0.1);
  assert.equal(warned, 0);
  world.room.roomNumber = 4;
  runCorpses(world, 0.1);
  world.room.roomNumber = 7;
  runCorpses(world, 0.1);
  assert.equal(warned, 1);
});

test('7. Same seed, same bodies, same fight', () => {
  const play = (): string => {
    const world = arena('TWIN');
    kill(world, foe(world, 'zigzag', 260));
    foe(world, 'feinter', 320);
    for (let i = 0; i < 420; i++) {
      updateEnemyAISystem(world, new InputManager().pointer, DT);
      updateCollisionSystem(world, DT);
    }
    assert.ok(world.enemies.some(isLevantado));
    return JSON.stringify(world.enemies.map((e) => [e.id, e.x, e.y, e.hp, e.faction]));
  };
  assert.equal(play(), play());
});

test('8. A run saved with a beating body resumes it; an older save resumes with none', () => {
  resetRpgProfileCacheForTest(createEmptyRpgProfile());
  const world = new World(new EventBus<GameEvents>(4), 'SAVE');
  launchExpeditionFromCityHub(world, 'act_1_bastion', 'SAVE');
  clearRoom(world);
  world.room.roomNumber = 4;
  kill(world, foe(world));
  foe(world, 'sniper', 340);
  runCorpses(world, 1);
  const save = captureRunSuspendSave(world, createRunSessionState(), 'save_and_exit', 1000);
  assert.ok(save);
  const resumed = new World(new EventBus<GameEvents>(4), 'FRESH');
  applyRunSuspendSave(resumed, JSON.parse(JSON.stringify(save)), createRunSessionState());
  assert.deepEqual(corpses(resumed), corpses(world));

  const old = JSON.parse(JSON.stringify(save));
  const stripKeys = (node: unknown): void => {
    if (typeof node !== 'object' || node === null) return;
    const rec = node as Record<string, unknown>;
    for (const key of ['faction', 'risingCorpses', 'riftWarningSent']) delete rec[key];
    Object.values(rec).forEach(stripKeys);
  };
  stripKeys(old);
  const legacy = new World(new EventBus<GameEvents>(4), 'FRESH');
  applyRunSuspendSave(legacy, old, createRunSessionState());
  assert.deepEqual(corpses(legacy), []);
  assert.equal(legacy.runtime.riftWarningSent, false);
  assert.equal(legacy.player.faction, 'pacto');
  assert.ok(legacy.enemies.length > 0 && legacy.enemies.every((e) => e.faction === 'marea'));

  const [good] = corpses(world);
  assert.deepEqual(sanitizeRisingCorpses([null, { ...good, x: Number.NaN }, { ...good, archetype: 'boss' }, good, good]), [good]);
});

test('8b. A body that is somebody keeps it in the save, past the cap and when it gets up; an ordinary one has nobody', () => {
  const world = arena('SOMEBODY');
  for (let i = 0; i < CORPSE_RULES.maxBeating; i++) kill(world, foe(world, 'lancer', 200 + i * 40));
  assert.ok(corpses(world).every((c) => !('risenAs' in c)));
  corpses(world).push({ ...corpses(world)[0], id: world.allocId(), risenAs: 'reyes' });
  assert.deepEqual(sanitizeRisingCorpses(JSON.parse(JSON.stringify(corpses(world)))), corpses(world));
  const [plain] = sanitizeRisingCorpses([{ ...corpses(world)[0], risenAs: 'kael' }]);
  assert.equal('risenAs' in plain, false, 'nobody else can be written there');

  world.enemies = [];
  runCorpses(world, 4.2);
  assert.deepEqual(world.enemies.map((e) => e.risenAs), [...Array<undefined>(CORPSE_RULES.maxBeating).fill(undefined), 'reyes']);
  assert.ok(world.enemies.every(isLevantado));
});

test('9. Co-op: the guest sees the same body, beat, cut and rising, and never raises anybody alone', () => {
  assert.equal(PROTOCOL_VERSION, NET_PROTOCOL_VERSION);
  const make = (role: 'host' | 'client'): World => {
    const world = new World(new EventBus<GameEvents>(), 'COOP');
    world.squadRoster = [0, 1].map((slot) => ({ slot, name: `P${slot + 1}`, appearance: world.appearance }));
    world.localSlot = role === 'host' ? 0 : 1;
    world.netRole = role;
    world.resetRun('COOP', false);
    if (role === 'client') world.enterClientMirror();
    return world;
  };
  const host = make('host');
  const guest = make('client');
  clearRoom(host);
  host.room.roomNumber = 4;
  const encoder = new SnapshotDeltaEncoder();
  const decoder = new SnapshotDeltaDecoder();
  const mirror = new ClientMirrorState();
  const fx: NetFxEvent[] = [];
  bindHostFxCollector(host, fx, () => true);
  let tick = 0;
  const sync = (): NetFxEvent[] => {
    tick += 2;
    const snap = buildNetSnapshot(host, { tick, phase: 'playing', roomSerial: 1, modalSecondsLeft: 0, fx: fx.splice(0) });
    const decoded = decoder.decode(JSON.parse(JSON.stringify(encoder.encode(snap))));
    applyNetSnapshot(guest, decoded, mirror, tick / 60);
    return decoded.fxEvents;
  };

  const cutMe = foe(host, 'lancer', 300);
  const riser = foe(host, 'sniper', 500);
  kill(host, cutMe);
  kill(host, riser);
  host.enemies = [];
  runCorpses(host, 1);
  sync();
  const seen = corpses(guest);
  assert.deepEqual(seen.map((c) => [c.id, c.archetype]), [[cutMe.id, 'lancer'], [riser.id, 'sniper']]);
  assert.ok(Math.abs(seen[0].elapsed - 1) < 0.02 && Math.abs(seen[0].x - cutMe.x) < 0.2);
  updateCorpseRisingSystem(guest, 10);
  assert.equal(corpses(guest).length, 2, 'a guest never raises a body');

  // The guest's swing is run by the host as player 2.
  const ally = host.players[1];
  Object.assign(ally, { x: cutMe.x - 45, y: cutMe.y, aimAngle: 0, meleeCooldownTimer: 0 });
  host.withPlayer(ally, () => executeMeleeSlash(host));
  assert.ok(sync().some((ev) => JSON.stringify(ev).includes('corpse_cut')));
  assert.deepEqual(corpses(guest).map((c) => c.id), [riser.id]);

  runCorpses(host, 3.2);
  sync();
  assert.deepEqual(corpses(guest), []);
  const [mirrored] = guest.enemies;
  assert.equal(mirrored.risenFromCorpseId, riser.id);
  assert.equal(mirrored.faction, 'levantado');
});

test('10. A cut body becomes ordinary remains on the floor; one that got up leaves none', () => {
  const world = arena('FLOOR');
  const remains = createCombatRemainsState();
  const floorCount = (): number => remains.fallen.filter((f) => f.active).length;
  kill(world, foe(world, 'lancer', 200));
  kill(world, foe(world, 'lancer', 400));
  world.enemies = [];
  syncBeatingBodies(remains, world, false);
  assert.equal(floorCount(), 0);
  world.detonateExplosion(world.player.x + 200, world.player.y, 40, 10, 0, 'rocket', false);
  syncBeatingBodies(remains, world, false);
  assert.equal(floorCount(), 1);
  runCorpses(world, 4.2);
  syncBeatingBodies(remains, world, false);
  assert.equal(floorCount(), 1);
  const [risen] = world.enemies;
  stampFallenEnemyRemains(remains, risen, 1, 0, false);
  assert.equal(floorCount(), 2);
});
