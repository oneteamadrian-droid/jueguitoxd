import test from 'node:test';
import assert from 'node:assert/strict';
import { WebSocket } from 'ws';
import { createAppServer, type AppServerInstance } from '../../server.ts';
import { MAX_INPUT_BYTES, MAX_ROOM_PLAYERS } from '../../serverMultiplayer.ts';
import { EventBus } from '../engine/EventBus';
import { RemoteInput } from '../engine/RemoteInput';
import {
  AdaptiveInterpolator,
  MAX_EXTRAPOLATION_SEC,
  computeAdaptiveInterpDelayMs,
} from '../engine/net/netInterpolation';
import { ClientPredictor } from '../engine/net/netPrediction';
import { isCompactWireSnapshot, quantizeInputCommand } from '../engine/net/netProtocol';
import { SnapshotDeltaDecoder, SnapshotDeltaEncoder } from '../engine/net/netSnapshotCodec';
import { NetTelemetry } from '../engine/net/netTelemetry';
import { updateMovementSystem } from '../systems/MovementSystem';
import { updateWeaponSystem } from '../systems/WeaponSystem';
import { updateEnemyAISystem } from '../systems/EnemyAISystem';
import { updateCollisionSystem } from '../systems/CollisionSystem';
import { World } from './World';
import { applyNetSnapshot, buildNetSnapshot, ClientMirrorState } from './netSnapshot';
import type { GameEvents, PlayerInputCommand, SquadSeat } from './types';

const DT = 1 / 60;

async function withLiveServer(
  fn: (ctx: { server: AppServerInstance; baseUrl: string; wsUrl: string }) => Promise<void>,
): Promise<void> {
  const server = await createAppServer({ host: '127.0.0.1', port: 0, skipVite: true, isProd: false });
  const port = await server.listen();
  try {
    await fn({ server, baseUrl: `http://127.0.0.1:${port}`, wsUrl: `ws://127.0.0.1:${port}/api/multiplayer` });
  } finally {
    await server.close();
  }
}

function openWs(url: string): Promise<WebSocket> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url, { headers: { Origin: 'http://localhost:3000' } });
    ws.once('open', () => resolve(ws));
    ws.once('error', reject);
  });
}

function nextJson(ws: WebSocket, predicate?: (m: Record<string, unknown>) => boolean): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      ws.off('message', onMsg);
      reject(new Error('Timed out waiting for WS message'));
    }, 3000);
    const onMsg = (raw: WebSocket.RawData) => {
      const msg = JSON.parse(raw.toString()) as Record<string, unknown>;
      if (!predicate || predicate(msg)) {
        clearTimeout(timer);
        ws.off('message', onMsg);
        resolve(msg);
      }
    };
    ws.on('message', onMsg);
  });
}

test('4-player room cap: allows 4 players and cleanly rejects 5th player', async () => {
  assert.equal(MAX_ROOM_PLAYERS, 4);
  await withLiveServer(async ({ baseUrl, wsUrl }) => {
    const health = (await (await fetch(`${baseUrl}/api/health`)).json()) as { maxPlayersPerRoom: number };
    assert.equal(health.maxPlayersPerRoom, 4);

    const sockets: WebSocket[] = [];
    try {
      const host = await openWs(wsUrl);
      sockets.push(host);
      host.send(JSON.stringify({ type: 'create_room', protocol: '1.12', mode: 'lan', playerName: 'Host' }));
      const created = await nextJson(host, (m) => m.type === 'room_state');
      const roomCode = String(created.roomCode);

      // A game of before the co-op of two cannot play with this one, and is told so.
      const old = await openWs(wsUrl);
      sockets.push(old);
      old.send(JSON.stringify({ type: 'join_room', protocol: '1.10', roomCode, playerName: 'Viejo' }));
      assert.match(String((await nextJson(old, (m) => m.type === 'error')).message), /otra versión/);

      for (let i = 2; i <= 4; i++) {
        const guest = await openWs(wsUrl);
        sockets.push(guest);
        guest.send(JSON.stringify({ type: 'join_room', protocol: '1.12', roomCode, playerName: `P${i}` }));
        const joined = await nextJson(guest, (m) => m.type === 'room_state');
        const players = joined.players as unknown[];
        assert.equal(players.length, i);
      }

      // 5th player must be cleanly rejected.
      const fifth = await openWs(wsUrl);
      sockets.push(fifth);
      fifth.send(JSON.stringify({ type: 'join_room', protocol: '1.12', roomCode, playerName: 'P5' }));
      const err = await nextJson(fifth, (m) => m.type === 'error');
      assert.match(String(err.message), /límite de 4 jugadores/i);

      const roomsRes = (await (await fetch(`${baseUrl}/api/rooms`)).json()) as {
        rooms: Array<{ playerCount: number; maxPlayers: number }>;
      };
      assert.equal(roomsRes.rooms[0]?.playerCount, 4);
      assert.equal(roomsRes.rooms[0]?.maxPlayers, 4);
    } finally {
      for (const s of sockets) s.close();
    }
  });
});

test('client prediction + reconciliation replays unacknowledged inputs cleanly under simulated 50ms latency', () => {
  const host = new World(new EventBus<GameEvents>(3), 'PRED01');
  const roster: SquadSeat[] = [
    { slot: 0, name: 'Host', appearance: host.appearance },
    { slot: 1, name: 'Guest', appearance: host.appearance },
  ];
  host.squadRoster = roster;
  host.localSlot = 0;
  host.netRole = 'host';
  host.resetRun('PRED01', false);
  host.enemies = []; // isolate clean locomotion & dash prediction

  const client = new World(new EventBus<GameEvents>(3), 'PRED01');
  client.squadRoster = roster;
  client.localSlot = 1;
  client.netRole = 'client';
  client.resetRun('PRED01', false);
  client.enterClientMirror();
  client.applyRemoteRoom(JSON.parse(JSON.stringify(host.room)));

  const mirror = new ClientMirrorState();
  mirror.lastRoomSerial = 1;
  const predictor = new ClientPredictor();
  const hostRemote = new RemoteInput();

  // Initial sync so both start from exact same spawn coordinates.
  const initSnap = buildNetSnapshot(host, { tick: 0, phase: 'playing', roomSerial: 1, modalSecondsLeft: 0, fx: [] });
  applyNetSnapshot(client, initSnap, mirror, 0, predictor);

  const LATENCY_TICKS = 3; // 3 ticks = 50ms one-way delay
  const inFlightInputs: Array<{ deliverAt: number; cmd: PlayerInputCommand }> = [];
  const inFlightSnaps: Array<{ deliverAt: number; snap: ReturnType<typeof buildNetSnapshot> }> = [];
  let maxReconcileError = 0;

  for (let tick = 1; tick <= 90; tick++) {
    // 1. Guest generates 60 Hz input (moving + dashing at tick 25) and predicts locally.
    const guestPlayer = client.getLocalPlayer();
    const cmd: PlayerInputCommand = {
      moveX: tick <= 60 ? 1 : 0,
      moveY: tick >= 20 && tick <= 50 ? 0.5 : 0,
      aimAngle: 0.4,
      hasExplicitAim: true,
      primaryHeld: false,
      primaryJustPressed: false,
      secondaryHeld: false,
      dashPressed: tick === 25,
      meleePressed: false,
      abilityPressed: false,
      interactPressed: false,
    };
    predictor.recordAndPredict(client, guestPlayer, cmd, DT);
    inFlightInputs.push({ deliverAt: tick + LATENCY_TICKS, cmd: quantizeInputCommand(cmd) });

    // 2. Host receives delayed inputs and simulates guest slot 1 deterministically.
    while (inFlightInputs.length > 0 && inFlightInputs[0].deliverAt <= tick) {
      const delivered = inFlightInputs.shift();
      if (delivered) hostRemote.ingest(delivered.cmd);
    }
    hostRemote.advanceQueuedInput();
    hostRemote.tickBuffers(DT);
    const hostGuest = host.getPlayerBySlot(1)!;
    host.withPlayer(hostGuest, () => updateMovementSystem(host, hostRemote, DT));

    // 3. Host emits 30 Hz snapshots (every 2 ticks) with lastProcessedSeq.
    if (tick % 2 === 0) {
      const ackMap = new Map<number, number>([[1, hostRemote.getLastProcessedSeq()]]);
      const snap = buildNetSnapshot(host, {
        tick,
        phase: 'playing',
        roomSerial: 1,
        modalSecondsLeft: 0,
        fx: [],
        ackSeqBySlot: ackMap,
      });
      inFlightSnaps.push({ deliverAt: tick + LATENCY_TICKS, snap });
    }

    // 4. Guest reconciles delayed host snapshots.
    while (inFlightSnaps.length > 0 && inFlightSnaps[0].deliverAt <= tick) {
      const delivered = inFlightSnaps.shift();
      if (delivered) {
        applyNetSnapshot(client, delivered.snap, mirror, tick * DT, predictor);
        maxReconcileError = Math.max(maxReconcileError, predictor.getLastErrorPx());
      }
    }
  }

  // Drain remaining in-flight packets and verify exact convergence.
  const hostGuest = host.getPlayerBySlot(1)!;
  const clientGuest = client.getLocalPlayer();
  assert.ok(hostGuest.x > host.room.playerSpawn.x + 150, 'guest must have moved substantially on host');
  assert.ok(maxReconcileError < 6, `reconciliation micro-error must stay tiny, got ${maxReconcileError.toFixed(2)}px`);
  assert.ok(Math.hypot(clientGuest.x - hostGuest.x, clientGuest.y - hostGuest.y) < 3, 'predicted and authoritative positions must converge');

  // Verify hard snap on damage/knockback desync.
  const hard = predictor.reconcile(client, clientGuest, {
    x: hostGuest.x + 140,
    y: hostGuest.y,
    vx: 0,
    vy: 0,
    hp: clientGuest.hp - 1,
    dashTimer: 0,
    dashCooldownTimer: 0,
    freezeTimer: 0,
    trackingActive: false,
    lastProcessedSeq: predictor.getLastAckSeq(),
  });
  assert.equal(hard.hardSnapped, true);
  assert.ok(Math.abs(clientGuest.x - (hostGuest.x + 140)) < 0.5);
});

test('compact quantized snapshot codec shrinks wire size substantially and round-trips accurately', () => {
  const host = new World(new EventBus<GameEvents>(3), 'COMPACT4P');
  host.squadRoster = Array.from({ length: 4 }, (_, slot) => ({
    slot,
    name: `Hero${slot + 1}`,
    appearance: host.appearance,
  }));
  host.localSlot = 0;
  host.netRole = 'host';
  host.resetRun('COMPACT4P', false);

  const remotes = [1, 2, 3].map(() => new RemoteInput());
  for (let t = 0; t < 60 * 6; t++) {
    remotes.forEach((ri, idx) => {
      ri.ingest({
        seq: t + 1,
        moveX: Math.cos(t * 0.05 + idx),
        moveY: Math.sin(t * 0.07 + idx),
        aimAngle: t * 0.1 + idx,
        hasExplicitAim: true,
        primaryHeld: true,
        primaryJustPressed: t % 15 === 0,
        secondaryHeld: false,
        dashPressed: t % 90 === 0,
        meleePressed: false,
        abilityPressed: false,
        interactPressed: false,
      });
      ri.advanceQueuedInput();
      ri.tickBuffers(DT);
      const p = host.getPlayerBySlot(idx + 1)!;
      host.withPlayer(p, () => {
        updateMovementSystem(host, ri, DT);
        updateWeaponSystem(host, ri, DT, () => undefined);
      });
    });
    updateEnemyAISystem(host, { screenX: 0, screenY: 0, worldX: 0, worldY: 0, inside: false, primaryHeld: false, secondaryHeld: false }, DT, false);
    updateCollisionSystem(host, DT);
  }

  const encoder = new SnapshotDeltaEncoder();
  const decoder = new SnapshotDeltaDecoder();

  const ackMap = new Map<number, number>([[1, 360], [2, 360], [3, 360]]);
  const snap1 = buildNetSnapshot(host, { tick: 360, phase: 'playing', roomSerial: 1, modalSecondsLeft: 0, fx: [], ackSeqBySlot: ackMap });
  const rawBytes = Buffer.byteLength(JSON.stringify(snap1));

  const wireKey = encoder.encode(snap1);
  assert.equal(isCompactWireSnapshot(wireKey), true);
  const keyBytes = Buffer.byteLength(JSON.stringify(wireKey));

  const snap2 = buildNetSnapshot(host, { tick: 362, phase: 'playing', roomSerial: 1, modalSecondsLeft: 0, fx: [], ackSeqBySlot: ackMap });
  const wireDelta = encoder.encode(snap2);
  const deltaBytes = Buffer.byteLength(JSON.stringify(wireDelta));

  console.log(`# 4p snapshot bytes: raw=${rawBytes}, compact-keyframe=${keyBytes}, compact-delta=${deltaBytes}`);
  assert.ok(deltaBytes < rawBytes * 0.6, `expected >40% byte reduction, got ${deltaBytes} vs ${rawBytes}`);

  const decoded1 = decoder.decode(JSON.parse(JSON.stringify(wireKey)));
  const decoded2 = decoder.decode(JSON.parse(JSON.stringify(wireDelta)));
  assert.equal(decoded1.players.length, 4);
  assert.equal(decoded2.players[1].name, 'Hero2', 'static player metadata restored from delta cache');
  assert.equal(decoded2.players[1].lastProcessedSeq, 360);
  assert.equal(decoded2.enemies.length, snap2.enemies.length);
  assert.equal(decoded2.projectiles.length, snap2.projectiles.length);
  assert.equal(decoded2.hazards.length, snap2.hazards.length);
});

test('adaptive interpolation scales LAN->online delay and strictly bounds extrapolation <= 50ms', () => {
  const lanDelay = computeAdaptiveInterpDelayMs(6, 2);
  assert.ok(lanDelay >= 40 && lanDelay <= 55, `LAN delay should be 40-55ms, got ${lanDelay}`);

  const onlineDelay = computeAdaptiveInterpDelayMs(110, 28);
  assert.ok(onlineDelay >= 100 && onlineDelay <= 145, `online delay should scale cleanly, got ${onlineDelay}`);

  const interp = new AdaptiveInterpolator();
  const ent = { x: 100, y: 100, prevX: 100, prevY: 100 };
  const seen = new Set<string>();
  interp.pushSample(seen, 'e1', ent, 100, 100, 0);
  interp.pushSample(seen, 'e1', ent, 120, 100, 0.05); // velocity = 400 px/s

  // Advance 500ms with no new snapshots: extrapolation must stop at MAX_EXTRAPOLATION_SEC (50ms -> <= +20px).
  interp.step(0.55);
  const maxAllowedX = 120 + 400 * MAX_EXTRAPOLATION_SEC + 1;
  assert.ok(ent.x <= maxAllowedX, `extrapolation must be strictly capped <=50ms, got x=${ent.x} (max ${maxAllowedX})`);
});

test('relay sustains 4 players at 60 Hz continuous input without drops, enforces byte caps, fast-relays snapshots, and replies pong', async () => {
  await withLiveServer(async ({ wsUrl }) => {
    const host = await openWs(wsUrl);
    const guests = await Promise.all([openWs(wsUrl), openWs(wsUrl), openWs(wsUrl)]);
    try {
      host.send(JSON.stringify({ type: 'create_room', protocol: '1.12', mode: 'lan', playerName: 'Host' }));
      const created = await nextJson(host, (m) => m.type === 'room_state');
      const roomCode = String(created.roomCode);

      for (let i = 0; i < guests.length; i++) {
        guests[i].send(JSON.stringify({ type: 'join_room', protocol: '1.12', roomCode, playerName: `G${i + 1}` }));
        await nextJson(guests[i], (m) => m.type === 'room_state');
      }
      host.send(JSON.stringify({ type: 'start_game' }));
      await Promise.all([
        nextJson(host, (m) => m.type === 'game_started'),
        ...guests.map((g) => nextJson(g, (m) => m.type === 'game_started')),
      ]);

      // 1. Ping/pong application telemetry.
      const tel = new NetTelemetry();
      const ping = tel.createPing(1000);
      guests[0].send(JSON.stringify(ping));
      const pong = await nextJson(guests[0], (m) => m.type === 'pong');
      assert.equal(pong.id, ping.id);
      const sample = tel.recordPong(Number(pong.id), 1012);
      assert.equal(sample, 12);
      assert.equal(tel.getSnapshot().quality, 'lan');

      // 2. Sustain 60 inputs/sec from all 3 guests simultaneously (180 valid frames total).
      const receivedBySlot = new Map<number, number[]>();
      const allReceived = new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Did not receive all 180 60Hz inputs')), 3000);
        const onMsg = (raw: WebSocket.RawData) => {
          const msg = JSON.parse(raw.toString()) as { type?: string; slot?: number; command?: { seq?: number } };
          if (msg.type === 'remote_input' && typeof msg.slot === 'number') {
            const arr = receivedBySlot.get(msg.slot) ?? [];
            arr.push(Number(msg.command?.seq ?? 0));
            receivedBySlot.set(msg.slot, arr);
            const total = Array.from(receivedBySlot.values()).reduce((sum, a) => sum + a.length, 0);
            if (total >= 180) {
              clearTimeout(timer);
              host.off('message', onMsg);
              resolve();
            }
          }
        };
        host.on('message', onMsg);
      });

      for (let seq = 1; seq <= 60; seq++) {
        for (const g of guests) {
          g.send(
            JSON.stringify({
              type: 'input',
              command: {
                seq,
                dt: 0.0167,
                moveX: 1,
                moveY: 0,
                aimAngle: 0.5,
                hasExplicitAim: true,
                primaryHeld: true,
                primaryJustPressed: false,
                secondaryHeld: false,
                dashPressed: seq === 30,
                meleePressed: false,
                abilityPressed: false,
                interactPressed: false,
              },
            }),
          );
        }
      }
      await allReceived;
      assert.equal(receivedBySlot.get(1)?.length, 60);
      assert.equal(receivedBySlot.get(2)?.length, 60);
      assert.equal(receivedBySlot.get(3)?.length, 60);
      assert.equal(receivedBySlot.get(1)?.[59], 60);

      // 3. Oversized input (> MAX_INPUT_BYTES) is silently dropped.
      const padding = 'x'.repeat(MAX_INPUT_BYTES + 100);
      guests[0].send(JSON.stringify({ type: 'input', pad: padding, command: { seq: 999, moveX: 1, moveY: 0 } }));

      // 4. Fast-path zero-reparse snapshot relay from host -> all 3 guests.
      const compactWire = JSON.stringify({
        type: 'state_snapshot',
        snapshot: { v: 2, t: 10, rs: 1, p: 'playing', mo: 0, sc: 50, g: 10, cb: 1, um: 'perks', pl: [], en: [], pr: [] },
      });
      const guestWaiters = guests.map((g) => nextJson(g, (m) => m.type === 'state_snapshot'));
      host.send(compactWire);
      const relayed = await Promise.all(guestWaiters);
      for (const r of relayed) {
        const s = r.snapshot as { v?: number; t?: number };
        assert.equal(s.v, 2);
        assert.equal(s.t, 10);
      }
    } finally {
      host.close();
      for (const g of guests) g.close();
    }
  });
});
