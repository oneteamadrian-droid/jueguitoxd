import assert from 'node:assert/strict';
import test from 'node:test';
import type { SquadAllyId } from '../data/squadAllies';
import { EventBus } from '../engine/EventBus';
import { SnapshotDeltaDecoder, SnapshotDeltaEncoder } from '../engine/net/netSnapshotCodec';
import { SeededRng } from '../engine/SeededRng';
import { createEnemy } from '../entities/Enemy';
import { createSquadAllyEntity, resolveSquadBreachDecision } from '../systems/squadAllySystem';
import { createSquadAllyWound } from '../systems/squadAllyTypes';
import { scheduleNextCombatWave, updateDynamicWaveDirector } from '../systems/waveDirector';
import { handleNetSnapshot } from './controller/controllerCoopClient';
import { coopAfterRunStart } from './controller/controllerCoopHost';
import { bindRadioCommEvents, presentRadioComm, radioOnDefeat } from './controller/controllerRadioComms';
import type { ControllerState } from './controller/controllerState';
import type { GameController, MpNotice } from './GameController';
import { applyNetFx, bindHostFxCollector, buildNetSnapshot, capFxEvents } from './netSnapshot';
import { createDefaultWorldSaveV2, getNarrativeMemory, resetWorldSaveV2CacheForTest } from './save/worldSaveStore';
import type { GameEvents, NetFxEvent } from './types';
import { World } from './World';

/** One squad member: world plus the slice of controller the radio and the FX receiver use. */
function createSeat(seed: string, role: 'host' | 'client') {
  const bus = new EventBus<GameEvents>();
  const world = new World(bus, seed);
  world.squadRoster = [0, 1].map((slot) => ({ slot, name: `P${slot + 1}`, appearance: world.appearance }));
  world.localSlot = role === 'host' ? 0 : 1;
  world.netRole = role;
  world.resetRun(seed, false);
  if (role === 'client') world.enterClientMirror();
  world.room.obstacles = [];
  world.room.wallBlocks = [];
  const heard: string[] = [];
  const spoken: string[] = [];
  const ctrl = {
    world,
    bus,
    audio: { playRadioComm: (speaker: string, voiceAs?: string) => spoken.push(voiceAs ? `${speaker}->${voiceAs}` : speaker) },
    net: { sendRoomEvent: () => undefined },
  } as unknown as GameController;
  const state = {
    fxBuffer: [],
    pendingFx: [],
    pendingSnap: null,
    lastPrivateSent: new Map(),
    remoteInputs: new Map(),
    noticeListeners: new Set<(n: MpNotice) => void>(),
    radio: { playedThisRun: [], lastCommId: null, echoSignalSent: false, pendingReturn: null },
  } as unknown as ControllerState;
  // Same contract as RadioCommsOverlay: a radio notice goes on air and is reported back to the controller.
  state.noticeListeners.add((n) => {
    heard.push(n.kind === 'radio' ? n.comm.id : n.kind);
    if (n.kind === 'radio') presentRadioComm(ctrl, state, n.comm.id);
  });
  bindRadioCommEvents(ctrl, state);
  bindHostFxCollector(world, state.fxBuffer, () => world.netRole === 'host');
  return { world, bus, ctrl, state, heard, spoken };
}

/** Host + guest joined by the real FX cap, serializer, delta codec (through JSON) and snapshot handler. */
function createSquad(seed: string) {
  const host = createSeat(seed, 'host');
  const guest = createSeat(seed, 'client');
  const encoder = new SnapshotDeltaEncoder();
  const decoder = new SnapshotDeltaDecoder();
  let tick = 0;
  const send = (): NetFxEvent[] => {
    tick += 2;
    const fx = capFxEvents(host.state.fxBuffer.splice(0));
    const snap = buildNetSnapshot(host.world, { tick, phase: 'playing', roomSerial: 1, modalSecondsLeft: 0, fx });
    handleNetSnapshot(guest.ctrl, guest.state, decoder.decode(JSON.parse(JSON.stringify(encoder.encode(snap)))));
    return fx;
  };
  return { host, guest, send };
}

function visuals(world: World) {
  const texts: string[] = [];
  world.floatingTexts.forEachActive((t) => texts.push([t.text, t.color, t.scale, Math.round(t.x), Math.round(t.y)].join('|')));
  const particles: Record<string, number> = {};
  world.particles.forEachActive((p) => { particles[p.color] = (particles[p.color] ?? 0) + 1; });
  const shockwaves = world.shockwaves.map((s) => [Math.round(s.x), Math.round(s.y), s.maxRadius, s.color, s.maxLife]);
  return { texts, particles, shockwaves };
}

test('1) host radio lines and flushes reach the guest overlay and audio without touching guest memory or rules', () => {
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(1));
  const { host, guest, send } = createSquad('COOP-RADIO');

  presentRadioComm(host.ctrl, host.state, 'kael_act1_entry');
  presentRadioComm(host.ctrl, host.state, 'unknown_line');
  assert.deepEqual(getNarrativeMemory().seenCommsIds, ['kael_act1_entry']);

  // Both seats share the save cache in this process, so wipe it to observe only what the guest writes.
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(1));
  const untouched = structuredClone(getNarrativeMemory());
  assert.deepEqual(send(), [{ type: 'radio', commId: 'kael_act1_entry' }]);
  assert.deepEqual(guest.heard, ['kael_act1_entry']);
  assert.deepEqual(guest.spoken, ['kael']);
  assert.deepEqual(guest.state.pendingFx, [], 'radio does not wait for a snapshot of the current room');
  assert.deepEqual(guest.state.fxBuffer, [], 'a guest never forwards what it plays');
  assert.deepEqual(guest.state.radio.playedThisRun, []);

  // Replayed gameplay events must not make the guest choose its own lines.
  applyNetFx(guest.world, { type: 'kill', x: 10, y: 10, isBoss: true });
  applyNetFx(guest.world, { type: 'echo_spawn', kind: 'ilsa', x: 10, y: 10 });
  applyNetFx(guest.world, { type: 'clear' });
  // Malformed ids are ignored.
  host.state.fxBuffer.push({ type: 'radio', commId: 'constructor' }, { type: 'radio' });
  send();
  assert.deepEqual(guest.heard, ['kael_act1_entry']);
  assert.deepEqual(getNarrativeMemory(), untouched);

  // The flush survives a full FX buffer and a region respawn, which restarts the run in the same tick.
  guest.heard.length = 0;
  for (let i = 0; i < 200; i++) host.bus.emit('shieldBroken', { enemyId: 1, x: i, y: 0 });
  radioOnDefeat(host.ctrl, host.state);
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(1));
  coopAfterRunStart(host.ctrl, host.state);
  assert.deepEqual(send(), [{ type: 'radio_flush' }]);
  assert.deepEqual(guest.heard, ['radio_flush']);
  assert.deepEqual(guest.spoken, ['kael']);
  assert.deepEqual(getNarrativeMemory(), untouched);

  // Co-op guests preserve posesAs/voiceAs on mimicked lines (e.g. Echo posing as Brun) with zero protocol change.
  presentRadioComm(host.ctrl, host.state, 'echo_brun_call');
  assert.deepEqual(send(), [{ type: 'radio', commId: 'echo_brun_call' }]);
  assert.equal(guest.spoken.at(-1), 'echo->brun');

  // Solo play records nothing for the network.
  host.world.netRole = 'solo';
  presentRadioComm(host.ctrl, host.state, 'kael_act1_entry');
  assert.deepEqual(host.state.fxBuffer, []);
  resetWorldSaveV2CacheForTest(null);
});

test('2) reinforcement burst, breach decision and Fallen Echo slag replay on guests exactly as on the host', () => {
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(1));
  const { host, guest, send } = createSquad('COOP-CUES');
  const mirrors = (type: NetFxEvent['type'], count: number, act: () => void): string[] => {
    for (const w of [host.world, guest.world]) {
      w.floatingTexts.clear();
      w.particles.clear();
      w.shockwaves = [];
    }
    act();
    const shown = visuals(host.world);
    const sent = send();
    assert.deepEqual(sent.map((ev) => ev.type), Array(count).fill(type));
    for (const ev of guest.state.pendingFx.splice(0)) applyNetFx(guest.world, ev);
    assert.deepEqual(visuals(guest.world), shown, type);
    return shown.texts;
  };
  const setAlly = (id: SquadAllyId): void => {
    host.world.runtime.squadAlly = {
      assignedAllyId: id,
      activeAlly: createSquadAllyEntity(id, 300, 300),
      wound: createSquadAllyWound(),
      pendingCharges: [],
      decision: 'pending',
      decisionPromptPending: true,
      sacrificeDamageBonusPct: 0,
      preserveCooldownMult: 1,
    };
  };

  // (a) A six-seat wave lands in a single tick: no enemy may lose its burst to the per-type FX cap.
  const w = host.world;
  w.enemies = [];
  w.encounter.totalWaves = 2;
  w.encounter.wavesSpawned = 1;
  assert.ok(scheduleNextCombatWave(w));
  const base = w.encounter.pendingWaveTelegraphs![0];
  w.encounter.pendingWaveTelegraphs = Array.from({ length: 16 }, (_, i) => ({ ...base, id: 9000 + i, x: 200 + i * 20, isElite: i === 0 }));
  send();
  guest.state.pendingFx = [];
  mirrors('reinforcement_spawn', 16, () => updateDynamicWaveDirector(w, 5));
  assert.equal(guest.world.shockwaves[0].maxRadius, 74);
  assert.equal(guest.world.shockwaves[1].maxRadius, 56);

  // (b) Both outcomes of the breach decision.
  setAlly('ilsa');
  const kept = mirrors('breach_preserved', 1, () => assert.ok(resolveSquadBreachDecision(w, 'preserved').ok));
  assert.match(kept[0], /ILSA RESISTE · -30% CD/);
  setAlly('teo');
  const closed = mirrors('breach_sacrificed', 1, () => assert.ok(resolveSquadBreachDecision(w, 'sacrificed').ok));
  assert.match(closed[0], /COMPUERTA CERRADA/);

  resetWorldSaveV2CacheForTest(null);
});
