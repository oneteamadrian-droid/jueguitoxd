import assert from 'node:assert/strict';
import test from 'node:test';
import { sanitizeInputCommand } from '../../serverSanitizers';
import { PROTOCOL_VERSION } from '../../serverMultiplayer';
import { launchExpeditionFromCityHub } from '../core/hub/cityHubSimulation';
import { applyNetFx, applyNetSnapshot, bindHostFxCollector, buildNetSnapshot, ClientMirrorState } from '../core/netSnapshot';
import { createEmptyRpgProfile } from '../core/rpg/rpgCharacter';
import { resetRpgProfileCacheForTest } from '../core/rpg/rpgPersistence';
import { applyRunSuspendSave, captureRunSuspendSave } from '../core/save/runSaveSerializer';
import type { GameEvents, HazardEntity, NetFxEvent, WeaponId } from '../core/types';
import { World } from '../core/World';
import { createRunSessionState } from '../core/world/runStateStore';
import { AMMO_TABLE, describeShotCost, getWeaponCalibre } from '../data/ammoTable';
import { WEAPON_META_MAP } from '../data/weapons';
import { EventBus } from '../engine/EventBus';
import { InputManager } from '../engine/InputManager';
import { NET_PROTOCOL_VERSION, quantizeInputCommand } from '../engine/net/netProtocol';
import { SnapshotDeltaDecoder, SnapshotDeltaEncoder } from '../engine/net/netSnapshotCodec';
import { PICKUP_KINDS } from '../engine/net/netSnapshotFieldHelpers';
import { RemoteInput } from '../engine/RemoteInput';
import { createEnemy } from '../entities/Enemy';
import { createPickup } from '../entities/Pickup';
import { getActiveReloadState, triggerActiveReloadPress } from './activeReload';
import { getAmmoReadout, getPlayerAmmo, hasReserveRoom, sanitizeAmmoBySlot } from './ammo';
import { dropCrateAmmo, dropEnemyAmmo } from './ammoDrops';
import { updateEnvironmentCollisions } from './collisionEnvironment';
import { getMovementFeelRuntime } from './movementFeel';
import { grantRelic } from './RelicSystem';
import { setWeaponCooldown } from './weapons/weaponStats';
import { updateWeaponSystem } from './WeaponSystem';

const DT = 1 / 60;

function arena(seed: string, weapons: [WeaponId, ...WeaponId[]]): World {
  const world = new World(new EventBus<GameEvents>(4), seed);
  world.resetRun(seed, false, 1);
  world.enemies = [];
  world.pickups = [];
  world.room.obstacles = [];
  world.room.wallBlocks = [];
  world.runtime.ammoBySlot = {};
  world.player.unlockedWeapons = [...weapons];
  world.player.activeWeapon = weapons[0];
  world.player.mana = world.player.maxMana;
  world.player.triggerHeat = 0;
  world.player.aimAngle = 0;
  return world;
}

/** Holds the trigger for one step with the weapon off cooldown. */
function pull(world: World): void {
  setWeaponCooldown(world.player, world.player.activeWeapon, 0);
  world.player.commitmentSlowTimer = 0;
  const input = new InputManager();
  input.setVirtualAim(1, 0, true);
  updateWeaponSystem(world, input, DT);
}

const idle = (world: World, seconds: number): void => {
  const input = new InputManager();
  for (let t = 0; t < seconds; t += DT) updateWeaponSystem(world, input, DT);
};

const setAmmo = (world: World, id: WeaponId, rounds: number, reserve: number): void => {
  const ammo = getPlayerAmmo(world, world.player);
  ammo.rounds[id] = rounds;
  const calibre = getWeaponCalibre(id);
  assert.ok(calibre);
  ammo.reserve[calibre] = reserve;
};

const counts = (world: World, id: WeaponId): [number, number] => {
  const a = getAmmoReadout(world, world.player, id);
  assert.ok(a);
  return [a.rounds, a.reserve];
};

test('1. Runs saved before #118 resume without throwing, and ammo survives a save round-trip', () => {
  resetRpgProfileCacheForTest(createEmptyRpgProfile());
  const w1 = new World(new EventBus<GameEvents>(3), 'AMMO_SAVE');
  launchExpeditionFromCityHub(w1, 'act_1_bastion', 'AMMO_SAVE');
  w1.player.unlockedWeapons = ['shotgun', 'flick'];
  w1.player.activeWeapon = 'shotgun';
  setAmmo(w1, 'shotgun', 2, 5);
  const save = captureRunSuspendSave(w1, createRunSessionState(), 'room_calm', 1);
  assert.ok(save);

  const w2 = new World(new EventBus<GameEvents>(3), 'OTHER');
  applyRunSuspendSave(w2, JSON.parse(JSON.stringify(save)));
  assert.deepEqual(counts(w2, 'shotgun'), [2, 5]);

  const old = JSON.parse(JSON.stringify(save)) as typeof save;
  const runtime = old.world.runtime as unknown as Record<string, unknown>;
  delete runtime.movementFeelBySlot;
  delete runtime.activeReloadBySlot;
  delete runtime.ammoBySlot;
  const w3 = new World(new EventBus<GameEvents>(3), 'OLD');
  applyRunSuspendSave(w3, old);
  assert.doesNotThrow(() => {
    getMovementFeelRuntime(w3, w3.player.slot);
    idle(w3, 0.1);
  });
  assert.deepEqual(counts(w3, 'shotgun'), [6, AMMO_TABLE.heavy.weaponGrant]);

  const hostile = sanitizeAmmoBySlot({ 0: { rounds: { shotgun: 999, flick: 4, nope: 3 }, reserve: { heavy: -5, light: 'x' } }, 1: null });
  // A saved magazine may be a drum, the largest one that fits.
  assert.deepEqual(hostile[0].rounds, { shotgun: 10 });
  assert.deepEqual(hostile[0].reserve, { light: 0, heavy: 0, explosive: 0 });
  assert.equal(hostile[1], undefined);
});

test('2. The shotgun fires 6 rounds, reloads from reserve by itself, and ends dry without touching MP', () => {
  const world = arena('AMMO_SHOTGUN', ['shotgun', 'flick']);
  setAmmo(world, 'shotgun', 6, 4);
  const mana = world.player.mana;
  let clicks = 0;
  world.bus.on('ammoDryFire', () => { clicks += 1; });

  const shots = world.shotsFired;
  for (let i = 0; i < 6; i++) pull(world);
  assert.equal(world.shotsFired - shots, 6);
  assert.deepEqual(counts(world, 'shotgun'), [0, 4]);

  pull(world);
  assert.equal(world.shotsFired - shots, 6, 'an empty magazine does not fire');
  assert.equal(getActiveReloadState(world, 0).active, true, 'it reloads by itself while there is reserve');
  idle(world, 1.6);
  assert.deepEqual(counts(world, 'shotgun'), [4, 0], 'a reload never moves more than the reserve holds');

  for (let i = 0; i < 4; i++) pull(world);
  assert.equal(clicks, 0);
  let shown = 0;
  for (let i = 0; i < 60; i++) {
    pull(world);
    world.floatingTexts.forEachActive((t) => { if (t.text === 'SIN MUNICIÓN') shown += 1; });
    world.floatingTexts.clear();
  }
  assert.equal(getActiveReloadState(world, 0).active, false, 'nothing to reload');
  assert.ok(clicks >= 2 && clicks <= 3, `one click per 0.4 s, got ${clicks}`);
  assert.ok(shown >= 1 && shown <= 2, `one notice per 0.9 s, got ${shown}`);
  assert.equal(world.shotsFired - shots, 10);
  assert.ok(world.player.mana >= mana, 'ballistic weapons never spend MP');
  assert.equal(world.player.activeWeapon, 'shotgun', 'never switches weapon by itself');
});

test('3. Swapping keeps every round, cancels the reload and grants the reserve only once', () => {
  const world = arena('AMMO_SWAP', ['shotgun', 'sniper']);
  assert.deepEqual(counts(world, 'shotgun'), [6, 16], 'two heavy weapons, two grants');
  for (let i = 0; i < 3; i++) pull(world);
  assert.equal(triggerActiveReloadPress(world, world.player), 'started');
  world.switchWeaponSlot(1);
  idle(world, 2);
  assert.equal(world.player.activeWeapon, 'sniper');
  assert.equal(getActiveReloadState(world, 0).active, false);
  world.switchWeaponSlot(0);
  idle(world, 0.1);
  assert.deepEqual(counts(world, 'shotgun'), [3, 16]);

  world.player.unlockedWeapons = ['flick', 'sniper'];
  world.player.activeWeapon = 'flick';
  idle(world, 0.1);
  world.player.unlockedWeapons = ['shotgun', 'sniper'];
  world.player.activeWeapon = 'shotgun';
  assert.deepEqual(counts(world, 'shotgun'), [3, 16], 'dropping and picking it up again is not a refill');
});

test('4. A perfect reload loads the magazine and its rounds deal +20%; relic-free shots spare the round', () => {
  const world = arena('AMMO_PERFECT', ['gauss_repeater']);
  const damageOfShot = (): number => {
    world.projectiles.clear();
    world.player.relicShots = 0; // out of the way of the bonus every few shots
    pull(world);
    let dmg = 0;
    world.projectiles.forEachActive((p) => { dmg = Math.max(dmg, p.damage); });
    return dmg;
  };
  const normal = damageOfShot();
  assert.ok(normal > 0);
  assert.equal(triggerActiveReloadPress(world, world.player), 'started');
  const st = getActiveReloadState(world, 0);
  st.progress = (st.sweetStart + st.sweetEnd) / 2;
  assert.equal(triggerActiveReloadPress(world, world.player), 'perfect');
  assert.deepEqual(counts(world, 'gauss_repeater'), [18, 29]);
  const armed = st.empoweredRounds;
  const base = WEAPON_META_MAP.gauss_repeater.damage;
  for (let i = 0; i < armed; i++) {
    const boosted = damageOfShot();
    assert.ok(Math.abs(boosted - normal * 1.2) <= 1, `${boosted} against ${normal}`);
  }
  assert.equal(damageOfShot(), normal, 'only the armed rounds hit harder');
  assert.equal(WEAPON_META_MAP.gauss_repeater.damage, base);

  const free = arena('AMMO_FREE', ['shotgun']);
  grantRelic(free, free.player, 'overload_battery');
  free.player.stats.manaCostMultiplier = 0.4;
  free.player.relicShots = 0;
  const everyN = 5;
  for (let i = 0; i < everyN; i++) pull(free);
  assert.equal(counts(free, 'shotgun')[0], 6 - (everyN - 1), 'the fifth shot is free; MP discounts save no rounds');
});

test('5. Energy weapons keep MP, heat and the vent; blood weapons use no ammo', () => {
  const world = arena('AMMO_ENERGY', ['flick']);
  assert.equal(getAmmoReadout(world, world.player, 'flick'), null);
  const mana = world.player.mana;
  pull(world);
  assert.ok(world.player.mana < mana);
  world.player.triggerHeat = 0.9;
  assert.equal(triggerActiveReloadPress(world, world.player), 'started');
  const st = getActiveReloadState(world, 0);
  st.progress = (st.sweetStart + st.sweetEnd) / 2;
  assert.equal(triggerActiveReloadPress(world, world.player), 'perfect');
  assert.equal(world.player.triggerHeat, 0);
  for (const id of ['blood_siphon', 'sacrificial_chalice'] as const) assert.equal(getWeaponCalibre(id), null);
  assert.equal(describeShotCost('shotgun'), '1 Pesada');
  assert.match(describeShotCost('flick'), /MP$/);
});

test('6. Melee hits 1 and 2 are free; hit 3 costs MP or lands as a normal hit', () => {
  const swing = (mana: number): { spent: number[]; damage: number[]; world: World } => {
    const world = arena('MELEE_COMBO', ['voltaic_katana']);
    world.player.stats.reflexCritMultiplier = 1;
    const spent: number[] = [];
    const pay = world.spendMana.bind(world);
    let asked = 0;
    world.spendMana = (cost) => {
      asked += cost;
      return pay(cost);
    };
    const damage: number[] = [];
    for (let i = 0; i < 3; i++) {
      const foe = createEnemy(world.allocId(), 'censor', { x: world.player.x + 60, y: world.player.y }, 1, world.rng);
      foe.hp = foe.maxHp = 5000;
      foe.shield = 0;
      world.enemies = [foe];
      world.player.mana = mana; // hits give some MP back
      asked = 0;
      pull(world);
      spent.push(asked);
      damage.push(5000 - foe.hp);
    }
    return { spent, damage, world };
  };
  const rich = swing(100);
  assert.deepEqual(rich.spent, [0, 0, WEAPON_META_MAP.voltaic_katana.manaCost]);
  const poor = swing(0);
  assert.ok(poor.damage[2] > 0, 'the third hit still lands');
  assert.ok(poor.damage[2] < rich.damage[2], 'without MP it is not a finisher');
  assert.equal(poor.world.player.meleeComboStep, 0, 'the combo goes round');
});

test('7. Drops follow the loot stream: same seed, same pickups; only carried calibres; pity once per 12 s', () => {
  const run = (weapons: [WeaponId, ...WeaponId[]]): string[] => {
    const world = arena('AMMO_DROPS', weapons);
    const foe = createEnemy(1, 'feinter', { x: 600, y: 400 }, 1, world.rng);
    const crate: HazardEntity = {
      id: 2, kind: 'crate', x: 500, y: 300, radius: 20, hp: 0, maxHp: 22, hitFlashTimer: 0, detonated: true,
    };
    for (let i = 0; i < 40; i++) {
      dropEnemyAmmo(world, foe);
      dropCrateAmmo(world, crate);
    }
    return world.pickups.map((p) => `${p.kind}:${p.value}:${p.vx.toFixed(4)}`);
  };
  const first = run(['shotgun', 'stinger']);
  assert.deepEqual(first, run(['shotgun', 'stinger']));
  assert.ok(first.length > 8 && first.length < 45);
  assert.ok(first.every((p) => /^ammo_(heavy:[34]|light:1[02]):/.test(p)));

  const energy = arena('AMMO_NONE', ['flick']);
  const state = JSON.stringify(energy.rngs.loot);
  dropEnemyAmmo(energy, createEnemy(1, 'feinter', { x: 1, y: 1 }, 1, energy.rng));
  assert.equal(energy.pickups.length, 0);
  assert.equal(JSON.stringify(energy.rngs.loot), state, 'no roll when nobody carries ballistic weapons');

  const elite = arena('AMMO_ELITE', ['rocket']);
  const boss = createEnemy(1, 'feinter', { x: 1, y: 1 }, 1, elite.rng);
  boss.isElite = true;
  for (let i = 0; i < 5; i++) dropEnemyAmmo(elite, boss);
  assert.deepEqual(elite.pickups.map((p) => p.kind), Array(5).fill('ammo_explosive'));

  const starved = arena('AMMO_PITY', ['shotgun']);
  const foe = createEnemy(1, 'feinter', { x: 600, y: 400 }, 1, starved.rng);
  setAmmo(starved, 'shotgun', 2, 3);
  starved.rngs.loot.chance = () => false;
  dropEnemyAmmo(starved, foe);
  dropEnemyAmmo(starved, foe);
  assert.deepEqual(starved.pickups.map((p) => p.kind), ['ammo_heavy'], 'guaranteed once');
  idle(starved, 12.1);
  dropEnemyAmmo(starved, foe);
  assert.equal(starved.pickups.length, 2, 'and again after 12 s');
});

test('8. A pickup stays on the floor while the reserve is full and is collected once there is room', () => {
  const world = arena('AMMO_PICKUP', ['shotgun']);
  setAmmo(world, 'shotgun', 6, AMMO_TABLE.heavy.maxReserve);
  const step = (): void => updateEnvironmentCollisions(world, DT, []);
  const drop = createPickup(world.allocId(), 'ammo_heavy', world.player.x, world.player.y, 0, 0, 3);
  world.pickups = [drop];
  const life = drop.life;
  for (let i = 0; i < 120; i++) step();
  assert.equal(world.pickups.length, 1);
  assert.equal(drop.life, life, 'it does not fade while nobody can take it');

  setAmmo(world, 'shotgun', 6, AMMO_TABLE.heavy.maxReserve - 2);
  for (let i = 0; i < 60 && world.pickups.length > 0; i++) step();
  assert.equal(world.pickups.length, 0);
  assert.equal(hasReserveRoom(world, world.player, 'heavy'), false);
});

test('9. Co-op: a guest press of [R] reloads on the host, and both screens count the same rounds', () => {
  assert.equal(NET_PROTOCOL_VERSION, PROTOCOL_VERSION);
  assert.deepEqual([...PICKUP_KINDS], ['vitality', 'shard', 'mana', 'ammo_light', 'ammo_heavy', 'ammo_explosive']);

  const make = (role: 'host' | 'client'): World => {
    const world = new World(new EventBus<GameEvents>(), 'AMMO_COOP');
    world.squadRoster = [0, 1].map((slot) => ({ slot, name: `P${slot + 1}`, appearance: world.appearance }));
    world.localSlot = role === 'host' ? 0 : 1;
    world.netRole = role;
    world.resetRun('AMMO_COOP', false);
    if (role === 'client') world.enterClientMirror();
    return world;
  };
  const host = make('host');
  const guest = make('client');
  host.enemies = [];
  const encoder = new SnapshotDeltaEncoder();
  const decoder = new SnapshotDeltaDecoder();
  const mirror = new ClientMirrorState();
  const fx: NetFxEvent[] = [];
  bindHostFxCollector(host, fx, () => true);
  let tick = 0;
  const sync = (): void => {
    tick += 2;
    const snap = buildNetSnapshot(host, { tick, phase: 'playing', roomSerial: 1, modalSecondsLeft: 0, fx: fx.splice(0) });
    const decoded = decoder.decode(JSON.parse(JSON.stringify(encoder.encode(snap))));
    applyNetSnapshot(guest, decoded, mirror, tick / 60);
    for (const ev of decoded.fxEvents) applyNetFx(guest, ev);
  };

  const ally = host.players[1];
  ally.unlockedWeapons = ['shotgun', 'flick'];
  ally.activeWeapon = 'shotgun';
  host.withPlayer(ally, () => setAmmo(host, 'shotgun', 1, 9));
  host.pickups = [createPickup(host.allocId(), 'ammo_explosive', 100, 100, 0, 0, 1)];
  sync();
  const mine = guest.players[1];
  assert.deepEqual(getAmmoReadout(guest, mine, 'shotgun'), { rounds: 1, reserve: 9, magSize: 6 });
  assert.deepEqual(guest.pickups.map((p) => p.kind), ['ammo_explosive']);

  const raw = { seq: 1, moveX: 0, moveY: 0, aimAngle: 0, primaryHeld: false, reloadPressed: true };
  const cmd = sanitizeInputCommand(JSON.parse(JSON.stringify(quantizeInputCommand(raw as Parameters<typeof quantizeInputCommand>[0]))));
  assert.equal(cmd?.reloadPressed, true);
  const remote = new RemoteInput();
  remote.ingest(cmd as unknown as Parameters<RemoteInput['ingest']>[0]);
  remote.advanceQueuedInput();
  host.withPlayer(ally, () => updateWeaponSystem(host, remote, DT));
  sync();
  assert.equal(getActiveReloadState(host, 1).active, true);
  assert.equal(getActiveReloadState(guest, 1).active, true, 'the guest sees its own reload bar');
  host.withPlayer(ally, () => idle(host, 2));
  sync();
  assert.deepEqual(getAmmoReadout(guest, mine, 'shotgun'), { rounds: 6, reserve: 4, magSize: 6 });
  assert.equal(getActiveReloadState(guest, 1).active, false);

  let heard = 0;
  guest.bus.on('ammoDryFire', () => { heard += 1; });
  host.withPlayer(ally, () => { setAmmo(host, 'shotgun', 0, 0); pull(host); });
  sync();
  assert.equal(heard, 1, 'the dry click reaches the guest');
});
