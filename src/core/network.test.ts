import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyNetFx,
  applyNetSnapshot,
  applyPrivateState,
  bindHostFxCollector,
  buildNetSnapshot,
  buildPrivateState,
  capFxEvents,
  ClientMirrorState,
  stepClientInterpolation,
} from './netSnapshot';
import type { GameEvents, NetFxEvent, NetWorldSnapshot, PetEntity, SquadSeat } from './types';
import { World } from './World';
import { createPickup } from '../entities/Pickup';
import { EventBus } from '../engine/EventBus';
import { RemoteInput } from '../engine/RemoteInput';
import { simulatePredictedStep } from '../engine/net/netPrediction';
import { quantizeInputCommand } from '../engine/net/netProtocol';
import { SnapshotDeltaDecoder, SnapshotDeltaEncoder } from '../engine/net/netSnapshotCodec';
import { updateMovementSystem } from '../systems/MovementSystem';
import { createEmptyRpgProfile } from './rpg/rpgCharacter';
import { selectRpgClass } from './rpg/rpgClasses';
import { equipGear } from './rpg/rpgEquipment';
import { extractSquadLoadoutSnapshot, sanitizeSquadLoadoutSnapshot } from './rpg/squadLoadout';

function createSquadWorld(count: number, seed: string, role: 'host' | 'client', localSlot = 0): World {
  const world = new World(new EventBus<GameEvents>(4), seed);
  const roster: SquadSeat[] = Array.from({ length: count }, (_, i) => ({
    slot: i,
    name: `P${i + 1}`,
    appearance: { ...world.appearance, visorColor: i === 0 ? '#38bdf8' : i === 1 ? '#f43f5e' : '#22c55e' },
  }));
  world.squadRoster = roster;
  world.localSlot = localSlot;
  world.netRole = role;
  world.resetRun(seed, false);
  if (role === 'client') world.enterClientMirror();
  return world;
}

function countActive<T extends { active: boolean }>(pool: { forEachActive: (cb: (item: T) => void) => void }): number {
  let count = 0;
  pool.forEachActive(() => {
    count += 1;
  });
  return count;
}

function roundTrip<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function readPet(world: World): PetEntity | null {
  return world.pet;
}

test('capFxEvents enforces specific per-type caps and the default cap of 4', () => {
  const specificCaps: Array<[NetFxEvent['type'], number]> = [
    ['shot', 8],
    ['hit', 10],
    ['kill', 8],
    ['melee', 4],
    ['explosion', 5],
    ['enemy_attack', 6],
  ];
  const defaultTypes: NetFxEvent['type'][] = [
    'ability', 'dash', 'hurt', 'pickup', 'clear', 'boss_phase', 'reaction', 'shield_break',
  ];

  const burst: NetFxEvent[] = [];
  for (const [type] of specificCaps) {
    for (let i = 0; i < 15; i++) burst.push({ type, value: i });
  }
  for (const type of defaultTypes) {
    for (let i = 0; i < 9; i++) burst.push({ type, value: i });
  }

  const capped = capFxEvents(burst);
  for (const [type, expectedCap] of specificCaps) {
    const kept = capped.filter((ev) => ev.type === type);
    assert.equal(kept.length, expectedCap, `expected ${expectedCap} ${type} events`);
    assert.deepEqual(kept.map((ev) => ev.value), Array.from({ length: expectedCap }, (_, i) => i));
  }
  for (const type of defaultTypes) {
    const kept = capped.filter((ev) => ev.type === type);
    assert.equal(kept.length, 4, `expected default cap 4 for ${type}`);
    assert.deepEqual(kept.map((ev) => ev.value), [0, 1, 2, 3]);
  }
});

test('applyNetFx replays all 14 FX event types onto world.bus and VFX pools cleanly', () => {
  const world = createSquadWorld(2, 'FXPLAY1', 'client', 0);
  const seenBus = new Map<string, unknown[]>();
  const channels: Array<keyof GameEvents> = [
    'shotFired', 'meleeSwung', 'abilityUsed', 'elementalReaction', 'explosion', 'enemyHit', 'enemyKilled',
    'playerDashed', 'playerDamaged', 'pickupCollected', 'roomCleared', 'bossPhaseChanged', 'enemyAttack', 'shieldBroken',
  ];
  for (const name of channels) {
    world.bus.on(name, (payload) => {
      const list = seenBus.get(String(name)) ?? [];
      list.push(payload);
      seenBus.set(String(name), list);
    });
  }

  const events: NetFxEvent[] = [
    { type: 'shot', x: 100, y: 120, angle: 0.5, weapon: 'sniper', slot: 1 },
    { type: 'melee', x: 110, y: 130, angle: 1.2, hits: 2, deflected: 1 },
    { type: 'ability', x: 140, y: 150, value: 3 },
    { type: 'reaction', x: 160, y: 170, kind: 'acid_burst' },
    { type: 'reaction', x: 165, y: 175, kind: 'thermal_shock' },
    { type: 'explosion', x: 180, y: 190, radius: 110, kind: 'explosive' },
    { type: 'hit', x: 200, y: 210, amount: 42, isReflexCrit: true },
    { type: 'kill', x: 220, y: 230, archetype: 'boss', isBoss: true, isElite: false },
    { type: 'dash', x: 240, y: 250, angle: 0.4, dirX: 1, dirY: 0, slot: 1 },
    { type: 'hurt', x: 260, y: 270, amount: 1, value: 4, slot: 0 },
    { type: 'pickup', x: 280, y: 290, kind: 'mana', value: 25 },
    { type: 'clear', isBossRoom: true },
    { type: 'boss_phase', x: 300, y: 310, phase: 2 },
    { type: 'enemy_attack', x: 320, y: 330, archetype: 'bulwark', variant: 'wall_slam' },
    { type: 'shield_break', x: 340, y: 350 },
  ];
  for (const ev of events) applyNetFx(world, ev);

  assert.equal(seenBus.size, 14, 'all 14 FX bus channels must fire');
  assert.equal(seenBus.get('elementalReaction')?.length, 2);
  assert.equal(world.muzzleFlashes.length, 1);
  assert.equal(world.muzzleFlashes[0].color, '#f43f5e');
  assert.equal(world.slashes.length, 1);
  assert.equal(world.shockwaves.length, 6);
  assert.equal(world.floorDecals.length, 1);
  assert.equal(world.dashGhosts.length, 1);
  assert.equal(world.dashGhosts[0].color, '#f43f5e');
  assert.ok(countActive(world.particles) >= 50);

  const texts: string[] = [];
  world.floatingTexts.forEachActive((ft) => texts.push(ft.text));
  assert.ok(texts.includes('42'), 'hit FX with positive damage spawns floating damage text');
});

test('bindHostFxCollector respects isRecording, enforces 120-event cap, and unsubscribes cleanly', () => {
  const world = createSquadWorld(2, 'FXHOST1', 'host', 0);
  world.players[1].x = 412.36;
  world.players[1].y = 288.74;
  const sink: NetFxEvent[] = [];
  let recording = false;
  const unbind = bindHostFxCollector(world, sink, () => recording);

  world.bus.emit('shotFired', { x: 10, y: 20, angle: 0.5, weapon: 'flick' });
  world.bus.emit('roomCleared', { roomNumber: 1, floorNumber: 1, isBossRoom: false });
  assert.equal(sink.length, 0, 'must not record while isRecording returns false');

  recording = true;
  world.bus.emit('shotFired', { x: 10.14, y: 20.26, angle: 0.567, weapon: 'plasma' });
  world.bus.emit('meleeSwung', { x: 11, y: 21, angle: 1.111, hits: 1, deflected: 2 });
  world.bus.emit('abilityUsed', { x: 12, y: 22, converted: 4 });
  world.bus.emit('elementalReaction', { x: 13, y: 23, kind: 'acid_burst' });
  world.bus.emit('explosion', { x: 14, y: 24, radius: 95, kind: 'rocket' });
  world.bus.emit('enemyHit', { enemyId: 1, damage: 25, x: 15, y: 25, isReflexCrit: true });
  world.bus.emit('enemyKilled', { enemyId: 1, archetype: 'sniper', x: 16, y: 26, scoreAwarded: 100, isBoss: false, isElite: true });
  world.bus.emit('playerDashed', { x: 17, y: 27, dirX: 0, dirY: 1 });
  world.bus.emit('playerDamaged', { amount: 1, remainingHp: 3, slot: 1 });
  world.bus.emit('pickupCollected', { kind: 'vitality', value: 1, x: 18, y: 28 });
  world.bus.emit('roomCleared', { roomNumber: 1, floorNumber: 1, isBossRoom: true });
  world.bus.emit('bossPhaseChanged', { x: 19, y: 29, phase: 2 });
  world.bus.emit('enemyAttack', { enemyId: 2, archetype: 'boss', x: 20, y: 30, variant: 'slam' });
  world.bus.emit('shieldBroken', { enemyId: 2, x: 21, y: 31 });

  assert.equal(sink.length, 14);
  assert.deepEqual(sink[0], { type: 'shot', x: 10.1, y: 20.3, angle: 0.57, weapon: 'plasma', slot: 0 });
  assert.deepEqual(sink[8], { type: 'hurt', x: 412.4, y: 288.7, amount: 1, value: 3, slot: 1 });

  for (let i = 0; i < 150; i++) world.bus.emit('shotFired', { x: i, y: i, angle: 0, weapon: 'flick' });
  assert.equal(sink.length, 120, 'collector must enforce hard cap of 120 FX events per batch');

  sink.length = 0;
  unbind();
  world.bus.emit('shotFired', { x: 50, y: 60, angle: 0, weapon: 'flick' });
  world.bus.emit('shieldBroken', { enemyId: 3, x: 50, y: 60 });
  assert.equal(sink.length, 0, 'unsubscribe must detach all bus listeners');
});

test('stepClientInterpolation eases short displacements and snaps teleports (> 260 px)', () => {
  const host = createSquadWorld(2, 'INTERP1', 'host', 0);
  const client = createSquadWorld(2, 'INTERP1', 'client', 1);
  client.applyRemoteRoom(roundTrip(host.room));
  const mirror = new ClientMirrorState();

  const hostEnemy = host.enemies[0];
  hostEnemy.x = 300;
  hostEnemy.y = 300;
  applyNetSnapshot(client, roundTrip(buildNetSnapshot(host, { tick: 1, phase: 'playing', roomSerial: 1, modalSecondsLeft: 0, fx: [] })), mirror, 0);

  const mirrored = client.enemies.find((e) => e.id === hostEnemy.id);
  assert.ok(mirrored);
  assert.equal(mirrored.x, 300);

  // Short displacement (60 px): eases smoothly rather than snapping on a single tick.
  hostEnemy.x = 360;
  applyNetSnapshot(client, roundTrip(buildNetSnapshot(host, { tick: 4, phase: 'playing', roomSerial: 1, modalSecondsLeft: 0, fx: [] })), mirror, 0.05);
  stepClientInterpolation(mirror, 0.05);
  assert.ok(mirrored.x > 300 && mirrored.x < 360, `expected eased x in (300, 360), got ${mirrored.x}`);
  assert.equal(mirrored.prevX, 300);

  // Teleport displacement (> 260 px): snaps immediately in one tick.
  hostEnemy.x = 700;
  applyNetSnapshot(client, roundTrip(buildNetSnapshot(host, { tick: 7, phase: 'playing', roomSerial: 1, modalSecondsLeft: 0, fx: [] })), mirror, 0.1);
  stepClientInterpolation(mirror, 0.1);
  assert.equal(mirrored.x, 700);
  assert.equal(mirrored.prevX, 700);
});

test('applyNetSnapshot releases vanished projectiles to the pool and purges removed entities from tracked', () => {
  const host = createSquadWorld(2, 'PURGE01', 'host', 0);
  const client = createSquadWorld(2, 'PURGE01', 'client', 1);
  client.applyRemoteRoom(roundTrip(host.room));
  const mirror = new ClientMirrorState();

  const p1 = host.spawnProjectile({ owner: 'player', kind: 'bolt', x: 200, y: 200, vx: 300, vy: 0, radius: 5, damage: 10, maxLife: 2, pierceLeft: 0, color: '#38bdf8' });
  const p2 = host.spawnProjectile({ owner: 'enemy', kind: 'enemy', x: 260, y: 200, vx: -200, vy: 0, radius: 6, damage: 1, maxLife: 2, pierceLeft: 0, color: '#f43f5e' });
  const pickup = createPickup(host.allocId(), 'shard', 310, 240, 0, 0, 15);
  host.pickups.push(pickup);
  host.room.floorNumber = 2;
  host.syncStagePet(2);
  const removedEnemyId = host.enemies[0].id;

  applyNetSnapshot(client, roundTrip(buildNetSnapshot(host, { tick: 1, phase: 'playing', roomSerial: 1, modalSecondsLeft: 0, fx: [] })), mirror, 0);

  assert.equal(countActive(client.projectiles), 2);
  const mirroredVanishingProj = mirror.projectiles.get(p1.id);
  assert.ok(mirroredVanishingProj);
  for (const key of [`j${p1.id}`, `j${p2.id}`, `e${removedEnemyId}`, `k${pickup.id}`, 'pet']) {
    assert.equal(mirror.tracked.has(key), true, `expected tracked key ${key}`);
  }

  host.projectiles.release(p1);
  host.enemies = host.enemies.slice(1);
  host.pickups = [];
  host.pet = null;

  applyNetSnapshot(client, roundTrip(buildNetSnapshot(host, { tick: 4, phase: 'playing', roomSerial: 1, modalSecondsLeft: 0, fx: [] })), mirror, 0.05);

  assert.equal(countActive(client.projectiles), 1, 'vanished projectile must be released back to the pool');
  assert.equal(mirroredVanishingProj.active, false);
  assert.equal(mirror.projectiles.has(p1.id), false);
  assert.equal(mirror.projectiles.has(p2.id), true);
  for (const key of [`j${p1.id}`, `e${removedEnemyId}`, `k${pickup.id}`, 'pet']) {
    assert.equal(mirror.tracked.has(key), false, `removed key ${key} must be purged`);
  }
  assert.equal(readPet(client), null);
});

test('applyNetSnapshot synchronizes all sanctuaryState stations', () => {
  const host = createSquadWorld(2, 'SANCT01', 'host', 0);
  const client = createSquadWorld(2, 'SANCT01', 'client', 1);

  host.room.bonusAltar = { x: 200, y: 200, radius: 34, used: false };
  host.room.gashapon = { x: 300, y: 200, radius: 30, cost: 40, usesLeft: 3, exploded: false, shakeTimer: 0, lastOutcome: 'none' };
  host.room.challengeObelisk = { x: 400, y: 200, radius: 32, state: 'idle', currentWave: 0, totalWaves: 3, waveDelayTimer: 0 };
  host.room.npc = { kind: 'blacksmith', x: 500, y: 200, radius: 30, usesLeft: 2 };
  host.room.weaponDrop = { weaponId: 'shotgun', x: 600, y: 200, radius: 24, collected: false };
  client.applyRemoteRoom(roundTrip(host.room));

  host.room.bonusAltar.used = true;
  host.room.gashapon.usesLeft = 1;
  host.room.gashapon.exploded = true;
  host.room.challengeObelisk.state = 'active';
  host.room.challengeObelisk.currentWave = 2;
  host.room.npc.usesLeft = 0;
  host.room.weaponDrop.collected = true;

  applyNetSnapshot(client, roundTrip(buildNetSnapshot(host, { tick: 10, phase: 'playing', roomSerial: 2, modalSecondsLeft: 0, fx: [] })), new ClientMirrorState(), 0.2);

  assert.equal(client.room.bonusAltar?.used, true);
  assert.equal(client.room.gashapon?.usesLeft, 1);
  assert.equal(client.room.gashapon?.exploded, true);
  assert.equal(client.room.challengeObelisk?.state, 'active');
  assert.equal(client.room.challengeObelisk?.currentWave, 2);
  assert.equal(client.room.npc?.usesLeft, 0);
  assert.equal(client.room.weaponDrop?.collected, true);
});

test('snapshot filters detonated hazards and syncs pickups, statusZones, mortarTelegraphs, and pet', () => {
  const host = createSquadWorld(2, 'ENVSYN1', 'host', 0);
  const client = createSquadWorld(2, 'ENVSYN1', 'client', 1);
  host.room.floorNumber = 2;
  host.syncStagePet(2);
  client.applyRemoteRoom(roundTrip(host.room));
  client.pet = null;

  host.hazards = [
    { id: 501, kind: 'explosive', x: 250.4, y: 310.6, radius: 20, hp: 15, maxHp: 30, hitFlashTimer: 0.084, detonated: false },
    { id: 502, kind: 'cryo', x: 400, y: 310, radius: 20, hp: 0, maxHp: 30, hitFlashTimer: 0, detonated: true },
  ];
  host.pickups = [
    createPickup(601, 'shard', 210.2, 220.4, 0, 0, 18),
    createPickup(602, 'mana', 240.6, 260.8, 0, 0, 25),
  ];
  host.statusZones = [{ id: 701, kind: 'cryo', x: 350, y: 280, radius: 140, life: 4.5, maxLife: 5.2 }];
  host.mortarTelegraphs = [{ id: 801, x: 420, y: 330, radius: 72, timer: 0.8, maxTimer: 1.2, damage: 1, color: '#f97316' }];
  const hostPet = readPet(host);
  assert.ok(hostPet);
  hostPet.x = 315.4;
  hostPet.y = 275.8;
  hostPet.facing = 1.25;
  hostPet.bobPhase = 2.5;

  const snap: NetWorldSnapshot = roundTrip(buildNetSnapshot(host, { tick: 12, phase: 'playing', roomSerial: 3, modalSecondsLeft: 0, fx: [] }));
  assert.equal(snap.hazards.length, 1, 'detonated hazards must be filtered out of snapshot');
  assert.equal(snap.hazards[0].id, 501);

  const mirror = new ClientMirrorState();
  applyNetSnapshot(client, snap, mirror, 0.3);

  assert.equal(client.hazards.length, 1);
  assert.equal(client.hazards[0].hp, 15);
  assert.equal(client.hazards[0].hitFlashTimer, 0.08);
  assert.equal(client.pickups.length, 2);
  assert.equal(client.pickups[1].kind, 'mana');
  assert.equal(client.pickups[1].value, 25);
  assert.deepEqual(client.statusZones, snap.statusZones);
  assert.notEqual(client.statusZones[0], snap.statusZones[0]);
  assert.deepEqual(client.mortarTelegraphs, snap.mortarTelegraphs);
  assert.notEqual(client.mortarTelegraphs[0], snap.mortarTelegraphs[0]);
  const syncedPet = readPet(client);
  assert.ok(syncedPet);
  assert.equal(syncedPet.kind, hostPet.kind);
  assert.equal(syncedPet.facing, 1.25);
  assert.equal(syncedPet.bobPhase, 2.5);
  assert.equal(mirror.tracked.has('pet'), true);
});

test('buildPrivateState and applyPrivateState sync valid slots and return null for missing slots', () => {
  const host = createSquadWorld(2, 'PRIV01', 'host', 0);
  const clientSlot1 = createSquadWorld(2, 'PRIV01', 'client', 1);
  const clientSlot0 = createSquadWorld(2, 'PRIV01', 'client', 0);

  assert.equal(buildPrivateState(host, 99, 10), null);
  assert.equal(buildPrivateState(host, -1, 10), null);

  const p1 = host.getPlayerBySlot(1);
  assert.ok(p1);
  p1.stats.moveSpeed = 365;
  p1.synergies.ricochet = 2;
  host.appliedUpgrades = ['Rebote Táctico'];
  host.withPlayer(p1, () => host.rollStagePerks(false));
  host.modalOwnerSlot = 1;
  host.upgradeMode = 'boss_reward';
  host.bossWeaponOffer = 'rocket';
  host.pendingWeaponOffer = 'plasma';

  const privForOwner = buildPrivateState(host, 1, 9.5);
  const privForOther = buildPrivateState(host, 0, 9.5);
  assert.ok(privForOwner);
  assert.ok(privForOther);
  assert.equal(privForOwner.stats.moveSpeed, 365);
  assert.equal(privForOwner.synergies.ricochet, 2);
  assert.equal(privForOwner.bossWeaponOffer, 'rocket');
  assert.equal(privForOwner.pendingWeaponOffer, 'plasma');
  assert.ok(privForOwner.upgradeChoices.length > 0);
  assert.equal(privForOther.upgradeChoices.length, 0);
  assert.equal(privForOther.bossWeaponOffer, null);
  assert.equal(privForOther.pendingWeaponOffer, null);

  const mirror1 = new ClientMirrorState();
  applyPrivateState(clientSlot1, roundTrip(privForOwner), mirror1);
  assert.equal(mirror1.privateState?.modalSecondsLeft, 9.5);
  assert.equal(clientSlot1.getLocalPlayer().stats.moveSpeed, 365);
  assert.equal(clientSlot1.getLocalPlayer().synergies.ricochet, 2);
  assert.deepEqual(clientSlot1.appliedUpgrades, ['Rebote Táctico']);
  assert.equal(clientSlot1.rerollCostOverride, privForOwner.rerollCost);
  assert.equal(clientSlot1.bossWeaponOffer, 'rocket');
  assert.equal(clientSlot1.pendingWeaponOffer, 'plasma');
  assert.equal(clientSlot1.upgradeChoices.length, privForOwner.upgradeChoices.length);
  assert.equal(typeof clientSlot1.upgradeChoices[0].effect?.kind, 'string');

  clientSlot0.upgradeChoices = [{ id: 'stale', title: 'Stale', tag: 'Espada', summary: 'x', effect: { kind: 'noop' } }];
  applyPrivateState(clientSlot0, roundTrip(privForOther), new ClientMirrorState());
  assert.equal(clientSlot0.upgradeChoices.length, 0, 'non-owner client must clear stale modal choices');
});

test('tactical combat states, classSkillZones, enemy statuses, and projectile flags round-trip via compact codec', () => {
  const host = createSquadWorld(2, 'TACRT1', 'host', 0);
  const client = createSquadWorld(2, 'TACRT1', 'client', 1);
  client.applyRemoteRoom(roundTrip(host.room));
  const p = host.players[0];
  p.parryWindowTimer = 0.14; p.parryCooldown = 0.62; p.triggerHeat = 0.75;
  p.manaSpendPauseSec = 0.45; p.lowManaFlashTimer = 0.3; p.commitmentSlowTimer = 0.2;
  const e = host.enemies[0];
  e.stunTimer = 1.2; e.fractureTimer = 2; e.burnTimer = 1.5; e.bleedTimer = 1; e.markTimer = 3;
  e.stingerStacks = 4; e.rpgAffix = 'vampiric'; e.bossVariantId = 'overclocked';
  host.classSkillZones = [{ id: 901, kind: 'stasis_dome', ownerSlot: 1, x: 410, y: 290, radius: 135, timer: 2.4, maxTimer: 3.5, color: '#38bdf8', secondaryColor: '#e0f2fe', damage: 20, flags: ['slow'] }];
  const pr = host.spawnProjectile({ owner: 'player', kind: 'bolt', x: 250, y: 260, vx: 650, vy: 0, radius: 6, damage: 50, maxLife: 1.5, pierceLeft: 1, color: '#fef08a', relicTint: '#fde047' });
  pr.parryReflected = true; pr.overcharged = true;
  const wire = roundTrip(new SnapshotDeltaEncoder().encode(buildNetSnapshot(host, { tick: 5, phase: 'playing', roomSerial: 1, modalSecondsLeft: 0, fx: [] })));
  applyNetSnapshot(client, new SnapshotDeltaDecoder().decode(wire), new ClientMirrorState(), 0.1);
  const cp = client.getPlayerBySlot(0)!;
  assert.deepEqual([cp.parryWindowTimer, cp.parryCooldown, cp.triggerHeat, cp.manaSpendPauseSec, cp.lowManaFlashTimer, cp.commitmentSlowTimer], [0.14, 0.62, 0.75, 0.45, 0.3, 0.2]);
  assert.equal(client.classSkillZones[0]?.kind, 'stasis_dome');
  const ce = client.enemies.find((x) => x.id === e.id)!;
  assert.ok((ce.stunTimer ?? 0) > 0 && (ce.fractureTimer ?? 0) > 0 && (ce.burnTimer ?? 0) > 0 && (ce.bleedTimer ?? 0) > 0 && (ce.markTimer ?? 0) > 0);
  assert.deepEqual([ce.stingerStacks, ce.rpgAffix, ce.bossVariantId], [4, 'vampiric', 'overclocked']);
  let found: [boolean | undefined, boolean | undefined, string | null | undefined] | null = null;
  client.projectiles.forEachActive((proj) => { if (proj.id === pr.id) found = [proj.parryReflected, proj.overcharged, proj.relicTint]; });
  assert.deepEqual(found, [true, true, '#fde047']);
});

test('prediction with commitmentSlowTimer matches host and RemoteInput hydrates aimWorldX/Y pointer', () => {
  const host = createSquadWorld(1, 'COMMIT1', 'host', 0);
  const guest = createSquadWorld(1, 'COMMIT1', 'client', 0);
  guest.applyRemoteRoom(roundTrip(host.room));
  host.player.commitmentSlowTimer = 0.2; guest.player.commitmentSlowTimer = 0.2;
  const ri = new RemoteInput();
  ri.ingest(quantizeInputCommand({ moveX: 1, moveY: 0, aimAngle: 0.25, hasExplicitAim: true, hasAimWorld: true, aimWorldX: 642.44, aimWorldY: 318.76, primaryHeld: false, primaryJustPressed: false, secondaryHeld: false, dashPressed: false, meleePressed: false, abilityPressed: false, interactPressed: false }));
  const rSnap = ri.getSnapshot();
  assert.deepEqual([rSnap.pointer.inside, rSnap.virtualAimActive, rSnap.pointer.worldX, rSnap.pointer.worldY], [true, false, 642.4, 318.8]);
  for (let i = 0; i < 6; i++) {
    updateMovementSystem(host, ri, 1 / 60);
    host.player.commitmentSlowTimer = Math.max(0, (host.player.commitmentSlowTimer ?? 0) - 1 / 60);
    simulatePredictedStep(guest, guest.player, { moveX: 1, moveY: 0, aimAngle: host.player.aimAngle, hasExplicitAim: true, dashPressed: false }, 1 / 60);
  }
  assert.ok(Math.abs(host.player.x - guest.player.x) < 0.05);
});

test('SquadLoadoutSnapshot gives each seat independent class/gear and sanitizes tampered stats', () => {
  const hostProf = selectRpgClass(createEmptyRpgProfile(), 'iron_vanguard');
  let guestProf = selectRpgClass(createEmptyRpgProfile(), 'chrono_warden');
  guestProf.gearInventory.push({ uid: 'custom_rail', templateId: 'wpn_brutal_rail', slot: 'base_weapon', rarity: 'legendary', tags: ['critico'], affixes: [], upgradeLevel: 1, maxSockets: 3, sockets: [null, null, null] });
  guestProf = equipGear(guestProf, 'custom_rail', 'base_weapon').profile;
  const cleanGuest = sanitizeSquadLoadoutSnapshot({ ...extractSquadLoadoutSnapshot(guestProf), level: 1, attributes: { strength: 99, dexterity: 99, intellect: 0, vigor: 0, luck: 0 } });
  assert.ok(cleanGuest && cleanGuest.attributes.strength === 0 && cleanGuest.attributes.dexterity === 0);
  const world = new World(new EventBus<GameEvents>(4), 'LOADOUT1');
  world.rpgProfile = hostProf;
  world.squadRoster = [
    { slot: 0, name: 'Host', appearance: world.appearance, loadout: extractSquadLoadoutSnapshot(hostProf) },
    { slot: 1, name: 'Guest', appearance: world.appearance, loadout: cleanGuest },
    { slot: 2, name: 'Fallback', appearance: world.appearance },
  ];
  world.initPlayers();
  assert.deepEqual([world.getPlayerBySlot(0)?.classId, world.getPlayerBySlot(1)?.classId, world.getPlayerBySlot(1)?.activeWeapon, world.getPlayerBySlot(2)?.classId], ['iron_vanguard', 'chrono_warden', 'railgun', 'iron_vanguard']);
  assert.notEqual(world.getPlayerBySlot(0)?.activeWeapon, world.getPlayerBySlot(1)?.activeWeapon);
});
