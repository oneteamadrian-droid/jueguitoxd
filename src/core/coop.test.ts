import test from 'node:test';
import assert from 'node:assert/strict';
import { COOP_SCALING, MAX_PLAYERS, getCoopScaling } from './config';
import { applyNetSnapshot, buildNetSnapshot, buildPrivateState, applyPrivateState, ClientMirrorState, stepClientInterpolation } from './netSnapshot';
import type { PlayerInputCommand, SquadSeat } from './types';
import { World } from './World';
import { resetRpgProfileCacheForTest } from './rpg/rpgPersistence';
import { EventBus } from '../engine/EventBus';
import { InputManager } from '../engine/InputManager';
import { parseServerAddress } from '../engine/MultiplayerClient';
import { RemoteInput } from '../engine/RemoteInput';
import { updateCollisionSystem } from '../systems/CollisionSystem';
import { updateEnemyAISystem } from '../systems/EnemyAISystem';
import { updateMovementSystem } from '../systems/MovementSystem';
import { updatePetSystem } from '../systems/PetSystem';
import { updateProgressionSystem } from '../systems/ProgressionSystem';
import { beginRelicTick, grantRelic, updateRelicSystem } from '../systems/RelicSystem';
import { updateWeaponSystem } from '../systems/WeaponSystem';
import { updateClassSkillRuntime } from '../systems/skills/classActiveSkills';
import type { GameEvents } from './types';

const DT = 1 / 60;

function makeSquad(n: number, seed = 'COOP01'): { world: World; inputs: Map<number, RemoteInput>; local: InputManager } {
  const world = new World(new EventBus<GameEvents>(3), seed);
  const roster: SquadSeat[] = Array.from({ length: n }, (_, i) => ({
    slot: i,
    name: `P${i + 1}`,
    appearance: world.appearance,
  }));
  world.squadRoster = n > 1 ? roster : [];
  world.localSlot = 0;
  world.netRole = n > 1 ? 'host' : 'solo';
  world.resetRun(seed, false);
  const inputs = new Map<number, RemoteInput>();
  for (let i = 1; i < n; i++) inputs.set(i, new RemoteInput());
  return { world, inputs, local: new InputManager() };
}

/** Mirrors GameController.runSquadSystems + progression, without any DOM. */
function stepHost(world: World, inputs: Map<number, RemoteInput>, local: InputManager): void {
  beginRelicTick(world);
  const lp = world.getLocalPlayer();
  local.tickBuffers(DT);
  world.withPlayer(lp, () => {
    updateMovementSystem(world, local, DT);
    updateWeaponSystem(world, local, DT, () => undefined);
  });
  for (const p of world.players) {
    if (p === lp) continue;
    const ri = inputs.get(p.slot);
    if (!ri) continue;
    ri.tickBuffers(DT);
    world.withPlayer(p, () => {
      updateMovementSystem(world, ri, DT);
      updateWeaponSystem(world, ri, DT, () => undefined);
    });
  }
  const lead = world.livingPlayers()[0];
  if (lead) world.withPlayer(lead, () => updatePetSystem(world, DT));
  updateEnemyAISystem(world, local.pointer, DT, false);
  updateRelicSystem(world, DT);
  updateClassSkillRuntime(world, DT);
  updateCollisionSystem(world, DT);
  world.updateRevive(DT);
  updateProgressionSystem(world, DT);
}

function randomCommand(t: number, slot: number): PlayerInputCommand {
  const a = t * 0.05 + slot;
  return {
    moveX: Math.cos(a),
    moveY: Math.sin(a * 1.3),
    aimAngle: a * 2,
    hasExplicitAim: true,
    primaryHeld: true,
    primaryJustPressed: t % 20 === 0,
    secondaryHeld: false,
    dashPressed: t % 97 === 0,
    meleePressed: t % 53 === 0,
    abilityPressed: t % 211 === 0,
    interactPressed: false,
  };
}

function assertFinite(world: World): void {
  for (const p of world.players) {
    assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.hp), `player ${p.slot} has NaN`);
  }
  for (const e of world.enemies) {
    assert.ok(Number.isFinite(e.x) && Number.isFinite(e.y) && Number.isFinite(e.hp), `enemy ${e.id} has NaN`);
  }
}

test('co-op scaling is defined and strictly harder for every squad size 1..4', () => {
  assert.equal(MAX_PLAYERS, 4);
  let prevHp = 0;
  let prevCount = -1;
  for (let n = 1; n <= 4; n++) {
    const c = COOP_SCALING[n as 1 | 2 | 3 | 4];
    assert.equal(c.playerCount, n);
    assert.ok(c.enemyHpMult > prevHp);
    assert.ok(c.enemyCountBonus > prevCount);
    prevHp = c.enemyHpMult;
    prevCount = c.enemyCountBonus;
  }
  assert.equal(getCoopScaling(0).playerCount, 1);
  assert.equal(getCoopScaling(5).playerCount, 4);
  assert.equal(getCoopScaling(99).playerCount, 4);
  assert.equal(getCoopScaling(Number.NaN).playerCount, 1);
});

test('a 4-player squad spawns four distinct heroes, clamps extra roster entries, and scales enemies', () => {
  const solo = makeSquad(1);
  const squad = makeSquad(4);
  const oversized = makeSquad(6);
  assert.equal(squad.world.players.length, 4);
  assert.equal(oversized.world.players.length, 4, 'worldSquad must clamp roster strictly to MAX_PLAYERS=4');
  assert.equal(new Set(squad.world.players.map((p) => p.slot)).size, 4);
  const spots = new Set(squad.world.players.map((p) => `${Math.round(p.x)},${Math.round(p.y)}`));
  assert.equal(spots.size, 4, 'players must not spawn on top of each other');
  assert.ok(squad.world.enemies.length > solo.world.enemies.length, 'Co-op adds composition pressure (more squad units)');
  assert.ok(squad.world.enemies.length <= 22);
  const soloHp = solo.world.enemies[0].maxHp;
  const sameArch = squad.world.enemies.find((e) => e.archetype === solo.world.enemies[0].archetype);
  assert.ok(sameArch && sameArch.maxHp === soloHp, `Encounter Director co-op must add composition pressure, NOT HP bloat (${sameArch?.maxHp} vs ${soloHp})`);
});

test('solo run is unchanged by the squad refactor (one player, no downed state on first hit)', () => {
  const { world } = makeSquad(1);
  assert.equal(world.players.length, 1);
  assert.equal(world.player, world.players[0]);
  world.player.invulnTimer = 0;
  world.player.hp = 1;
  world.damagePlayer(1, 'test');
  assert.equal(world.player.hp, 0);
  assert.equal(world.allPlayersDown(), true);
  assert.ok(world.defeatBeatTimer > 0);
});

test('4 players fight for 25 simulated seconds without NaN, crashes, or lost ownership', () => {
  const { world, inputs, local } = makeSquad(4);
  const owners = new Set<number>();
  for (let t = 0; t < 60 * 25; t++) {
    for (const [slot, ri] of inputs) ri.ingest(randomCommand(t, slot));
    stepHost(world, inputs, local);
    world.projectiles.forEachActive((p) => {
      if (p.owner === 'player') owners.add(p.ownerSlot);
    });
    if (t % 120 === 0) assertFinite(world);
  }
  assertFinite(world);
  assert.ok(owners.size >= 3, `shots should be attributed to several players, got ${[...owners]}`);
  assert.equal(world.player, world.players[0], 'acting player must be restored after every tick');
});

test('enemies hunt the NEAREST living squad member', () => {
  const { world } = makeSquad(3);
  world.enemies = world.enemies.slice(0, 1);
  const e = world.enemies[0];
  e.x = 300;
  e.y = 300;
  e.attackState = 'idle';
  world.players[0].x = 1100;
  world.players[0].y = 700;
  world.players[1].x = 1100;
  world.players[1].y = 600;
  world.players[2].x = 380;
  world.players[2].y = 320;
  assert.equal(world.nearestLivingPlayer(e.x, e.y)?.slot, 2);
  world.players[2].hp = 0;
  assert.equal(world.nearestLivingPlayer(e.x, e.y)?.slot, 1);
});

test('a downed player is revived by a nearby teammate, and the run only ends when ALL are down', () => {
  const { world } = makeSquad(2);
  const [a, b] = world.players;
  a.invulnTimer = 0;
  a.dashTimer = 0;
  a.hp = 1;
  world.withPlayer(a, () => world.damagePlayer(1, 'test'));
  assert.equal(a.hp, 0);
  assert.equal(a.downed, true);
  assert.equal(world.allPlayersDown(), false, 'team still has a living member');
  assert.notEqual(world.defeatBeatTimer, 0.5, 'run must NOT end while a teammate is alive');

  // teammate far away: revive progress must not advance
  b.x = a.x + 500;
  b.y = a.y;
  for (let i = 0; i < 120; i++) world.updateRevive(DT);
  assert.equal(a.hp, 0);

  // teammate close: revived in a few seconds
  b.x = a.x + 30;
  b.y = a.y;
  for (let i = 0; i < 60 * 4; i++) world.updateRevive(DT);
  assert.ok(a.hp > 0, 'teammate should have revived the downed player');
  assert.equal(a.downed, false);

  // everybody down -> run over
  for (const p of world.players) {
    p.invulnTimer = 0;
    p.dashTimer = 0;
    p.hp = 1;
    world.withPlayer(p, () => world.damagePlayer(1, 'test'));
  }
  assert.equal(world.allPlayersDown(), true);
  const outcome = (() => {
    let o = updateProgressionSystem(world, 1);
    for (let i = 0; i < 5 && !o.triggerGameOver; i++) o = updateProgressionSystem(world, 1);
    return o;
  })();
  assert.equal(outcome.triggerGameOver, true);
});

test('fallen heroes stand back up (half HP) when the squad reaches the next room', () => {
  const { world } = makeSquad(3);
  const down = world.players[1];
  down.hp = 0;
  down.downed = true;
  world.room.exitGate.unlocked = true;
  world.enemies = [];
  world.loadNextCombatRoom();
  assert.ok(down.hp >= 1);
  assert.equal(down.downed, false);
});

test('snapshots rebuild the world on a remote client (4 players, mid-combat) and stay small', () => {
  const host = makeSquad(4, 'NETSYNC');
  for (let t = 0; t < 60 * 6; t++) {
    for (const [slot, ri] of host.inputs) ri.ingest(randomCommand(t, slot));
    stepHost(host.world, host.inputs, host.local);
  }

  const snap = buildNetSnapshot(host.world, { tick: 1, phase: 'playing', roomSerial: 1, modalSecondsLeft: 0, fx: [] });
  const wire = JSON.stringify(JSON.parse(JSON.stringify(snap))); // must survive a JSON round trip
  const bytes = Buffer.byteLength(wire);
  console.log(`# snapshot bytes (4 players, 6s of combat): ${bytes}`);
  assert.ok(bytes < 20_000, `snapshot too large for 30 Hz x 3 clients: ${bytes} bytes`);

  // Remote client in slot 3
  const client = new World(new EventBus<GameEvents>(3), 'NETSYNC');
  client.squadRoster = host.world.squadRoster;
  client.localSlot = 3;
  client.netRole = 'client';
  client.resetRun('NETSYNC', false);
  client.enterClientMirror();
  client.applyRemoteRoom(JSON.parse(JSON.stringify(host.world.room)));
  const mirror = new ClientMirrorState();
  mirror.lastRoomSerial = 1;

  applyNetSnapshot(client, JSON.parse(wire), mirror, 0);
  assert.equal(client.player.slot, 3, 'client keeps controlling its own slot');
  assert.equal(client.players.length, 4);
  assert.equal(client.enemies.length, host.world.enemies.length);
  for (const hp of host.world.players) {
    const cp = client.getPlayerBySlot(hp.slot);
    assert.ok(cp);
    assert.equal(cp?.hp, hp.hp);
    assert.ok(Math.abs((cp?.x ?? 0) - hp.x) < 0.2);
  }
  assert.equal(client.score, host.world.score);
  let liveShots = 0;
  host.world.projectiles.forEachActive(() => (liveShots += 1));
  let mirrored = 0;
  client.projectiles.forEachActive(() => (mirrored += 1));
  assert.equal(mirrored, liveShots);

  // Private state (stats + upgrade offers) reaches only the right player
  const priv = buildPrivateState(host.world, 3, 0);
  assert.ok(priv);
  applyPrivateState(client, JSON.parse(JSON.stringify(priv)), mirror);
  assert.equal(client.player.stats.dashCooldown, host.world.getPlayerBySlot(3)?.stats.dashCooldown);

  // Interpolation: a moved enemy glides toward its new position instead of teleporting
  const target = host.world.enemies[0];
  const mirroredEnemy = client.enemies.find((e) => e.id === target.id);
  assert.ok(mirroredEnemy);
  const beforeX = mirroredEnemy?.x ?? 0;
  const moved = JSON.parse(wire);
  moved.enemies[0].x = beforeX + 40;
  applyNetSnapshot(client, moved, mirror, 0.05);
  for (let i = 0; i < 30; i++) stepClientInterpolation(mirror, 0.05 + i * DT);
  assert.ok((mirroredEnemy?.x ?? 0) > beforeX + 25, 'enemy should have eased toward its new position');
});

test('modal choices are private: only the window owner receives offers', () => {
  const { world } = makeSquad(3, 'MODAL1');
  world.withPlayer(world.players[2], () => world.rollStagePerks(false));
  world.modalOwnerSlot = 2;
  const owner = buildPrivateState(world, 2, 5);
  const other = buildPrivateState(world, 1, 5);
  assert.ok((owner?.upgradeChoices.length ?? 0) > 0);
  assert.equal(other?.upgradeChoices.length, 0);
  for (const c of owner?.upgradeChoices ?? []) {
    assert.equal('apply' in c, false, 'functions must never travel over the wire');
  }
});

test('RemoteInput latches one-shot presses between ticks and neutralises silent clients', () => {
  const ri = new RemoteInput();
  ri.ingest({ ...randomCommand(0, 1), dashPressed: true, moveX: 1, moveY: 0 });
  ri.ingest({ ...randomCommand(1, 1), dashPressed: false, moveX: 1, moveY: 0 });
  ri.tickBuffers(DT);
  assert.equal(ri.consumeDashBuffer(), true, 'a dash press must survive the next packet');
  assert.equal(ri.consumeDashBuffer(), false, 'and only fire once');
  assert.equal(ri.getSnapshot().moveX, 1);
  for (let i = 0; i < 60; i++) ri.tickBuffers(DT); // 1 second of silence
  assert.equal(ri.getSnapshot().moveX, 0, 'a client that stopped sending must stop running');
  ri.ingest({ ...randomCommand(2, 1), moveX: 999, moveY: 999 });
  const m = Math.hypot(ri.getSnapshot().moveX, ri.getSnapshot().moveY);
  assert.ok(m <= 1.0001, 'movement vector is clamped (anti-cheat)');
});

test('parseServerAddress accepts what people really type', () => {
  assert.equal(parseServerAddress('192.168.1.20')?.ws, 'ws://192.168.1.20:3000/api/multiplayer');
  assert.equal(parseServerAddress('192.168.1.20:3000')?.http, 'http://192.168.1.20:3000');
  assert.equal(parseServerAddress('http://192.168.0.5:4000/')?.display, '192.168.0.5:4000');
  assert.equal(parseServerAddress('mi-juego.onrender.com')?.ws, 'wss://mi-juego.onrender.com/api/multiplayer');
  assert.equal(parseServerAddress('https://mi-juego.onrender.com')?.http, 'https://mi-juego.onrender.com');
  assert.equal(parseServerAddress('localhost:3000')?.ws, 'ws://localhost:3000/api/multiplayer');
  assert.equal(parseServerAddress(''), null);
  assert.equal(parseServerAddress('   '), null);
  assert.equal(parseServerAddress('hola'), null);
  assert.equal(parseServerAddress('javascript:alert(1)'), null);
});

test('co-op stepHost simulation with relics and [Q] skill is bit-for-bit deterministic and diverges on different seed', () => {
  const runCoop = (seed: string) => {
    resetRpgProfileCacheForTest();
    const { world, inputs, local } = makeSquad(4, seed);
    const classes = ['iron_vanguard', 'sigil_acolyte', 'abyss_stalker', 'chrono_warden'] as const;
    world.players.forEach((p, idx) => {
      p.classId = classes[idx];
      grantRelic(world, p, idx % 2 === 0 ? 'orbital_aegis' : 'kinetic_ricochet');
    });

    let kills = 0;
    world.bus.on('enemyKilled', () => {
      kills += 1;
    });

    for (let t = 0; t < 60 * 6; t++) {
      const a = t * 0.04;
      local.setVirtualMove(Math.cos(a), Math.sin(a));
      local.setVirtualAim(Math.cos(a * 1.5), Math.sin(a * 1.5), true);
      if (t % 90 === 10) local.triggerVirtualDash();
      if (t % 150 === 5) local.triggerVirtualClassSkill();

      for (const [slot, ri] of inputs) {
        ri.ingest({
          ...randomCommand(t, slot),
          classSkillPressed: t % 150 === 5 + slot,
        });
      }
      stepHost(world, inputs, local);
    }

    const projectiles: Array<{ id: number; owner: string; kind: string; x: number; y: number; vx: number; vy: number; life: number }> = [];
    world.projectiles.forEachActive((p) => {
      projectiles.push({ id: p.id, owner: p.owner, kind: p.kind, x: p.x, y: p.y, vx: p.vx, vy: p.vy, life: p.life });
    });

    return {
      rngState: world.rng.getState(),
      score: world.score,
      kills,
      shotsFired: world.shotsFired,
      shotsHit: world.shotsHit,
      players: world.players.map((p) => ({
        slot: p.slot,
        x: p.x,
        y: p.y,
        vx: p.vx,
        vy: p.vy,
        hp: p.hp,
        mana: p.mana,
        dashCooldownTimer: p.dashCooldownTimer,
        classSkillCooldownTimer: p.classSkillCooldownTimer ?? 0,
        weaponCooldowns: { ...p.weaponCooldowns },
        relicOrbAngle: p.relicOrbAngle,
        relicProcCooldowns: { ...p.relicProcCooldowns },
      })),
      enemies: world.enemies.map((e) => ({
        id: e.id,
        archetype: e.archetype,
        x: e.x,
        y: e.y,
        vx: e.vx,
        vy: e.vy,
        hp: e.hp,
        shield: e.shield,
        dying: e.dying,
        attackState: e.attackState,
        attackTimer: e.attackTimer,
        attackCooldown: e.attackCooldown,
      })),
      projectiles,
    };
  };

  const simA = runCoop('COOPDET1');
  const simB = runCoop('COOPDET1');
  const simDiff = runCoop('COOPDET2');

  assert.ok(simA.shotsFired > 20, 'expected co-op squad to fire shots');
  assert.ok(
    simA.players.some((p) => p.classSkillCooldownTimer > 0),
    'expected [Q] class skill cooldowns to be ticked by updateClassSkillRuntime in stepHost',
  );
  assert.ok(
    simA.players.some((p) => p.relicOrbAngle > 0),
    'expected orbital_aegis angle to advance via updateRelicSystem in stepHost',
  );
  assert.deepEqual(simA, simB, 'co-op stepHost must be bit-for-bit deterministic for identical seed and inputs');
  assert.notEqual(simA.rngState, simDiff.rngState, 'different co-op seed must diverge RNG state');
  assert.notDeepEqual(simA.enemies, simDiff.enemies, 'different co-op seed must diverge enemy state');
});
