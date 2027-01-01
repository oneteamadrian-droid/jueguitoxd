import assert from 'node:assert/strict';
import test from 'node:test';
import { ILSA_SHIELD_PULSE, TEO_SATCHEL_CHARGE, type SquadAllyId } from '../data/squadAllies';
import { EventBus } from '../engine/EventBus';
import { SnapshotDeltaDecoder, SnapshotDeltaEncoder } from '../engine/net/netSnapshotCodec';
import { SeededRng } from '../engine/SeededRng';
import { createEnemy } from '../entities/Enemy';
import { buildHudDecisionSnapshot } from '../systems/decisionHudSnapshot';
import {
  createDefaultFallenEchoRunState,
  FALLEN_ECHO_ILSA_PULSE,
  FALLEN_ECHO_TEO_SATCHEL,
  updateFallenEchoSystem,
} from '../systems/fallenEchoSystem';
import { createSquadAllyEntity, resolveSquadBreachDecision, updateSquadAllySystem } from '../systems/squadAllySystem';
import { createSquadAllyWound } from '../systems/squadAllyTypes';
import { collectEnemyEncounterVisualState } from '../systems/telegraphVisualCollector';
import { scheduleNextCombatWave, updateDynamicWaveDirector } from '../systems/waveDirector';
import { coopAfterRunStart } from './controller/controllerCoopHost';
import type { ControllerState } from './controller/controllerState';
import { beginStageExpedition } from './expedition/stageRoomPersistence';
import type { GameController } from './GameController';
import {
  applyNetFx,
  applyNetSnapshot,
  bindHostFxCollector,
  buildNetSnapshot,
  capFxEvents,
  ClientMirrorState,
  stepClientInterpolation,
} from './netSnapshot';
import { createDefaultWorldSaveV2, resetWorldSaveV2CacheForTest, updateNarrativeMemory } from './save/worldSaveStore';
import type { EnemyEntity, GameEvents, NetFxEvent } from './types';
import { World } from './World';

const json = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

function createWorld(seed: string, role: 'host' | 'client'): World {
  const world = new World(new EventBus<GameEvents>(), seed);
  world.squadRoster = [0, 1].map((slot) => ({ slot, name: `P${slot + 1}`, appearance: world.appearance }));
  world.localSlot = role === 'host' ? 0 : 1;
  world.netRole = role;
  world.resetRun(seed, false);
  if (role === 'client') world.enterClientMirror();
  return world;
}

/** Host + guest joined by the real serializer, delta codec (through JSON), applier and FX pipeline. */
function createLink(seed: string) {
  const host = createWorld(seed, 'host');
  host.enemies = [];
  host.room.obstacles = [];
  host.room.wallBlocks = [];
  const guest = createWorld(seed, 'client');
  guest.applyRemoteRoom(json(host.room));
  const encoder = new SnapshotDeltaEncoder();
  const decoder = new SnapshotDeltaDecoder();
  const mirror = new ClientMirrorState();
  const fx: NetFxEvent[] = [];
  bindHostFxCollector(host, fx, () => host.netRole === 'host');
  let tick = 0;
  const sync = () => {
    tick += 2;
    const sent = capFxEvents(fx.splice(0));
    const snap = buildNetSnapshot(host, { tick, phase: 'playing', roomSerial: 1, modalSecondsLeft: 0, fx: sent });
    const wire = json(encoder.encode(snap));
    const decoded = decoder.decode(wire);
    applyNetSnapshot(guest, decoded, mirror, tick / 60);
    for (const ev of decoded.fxEvents) applyNetFx(guest, ev);
    return { wire, sent };
  };
  return { host, guest, mirror, sync, now: () => tick / 60 };
}

function setAlly(world: World, id: SquadAllyId): void {
  world.runtime.squadAlly = {
    assignedAllyId: id,
    activeAlly: { ...createSquadAllyEntity(id, world.player.x + 40, world.player.y), actionCooldown: 0 },
    wound: createSquadAllyWound(),
    pendingCharges: [],
    decision: 'pending',
    decisionPromptPending: false,
    sacrificeDamageBonusPct: 0,
    preserveCooldownMult: 1,
  };
}

function addEnemy(world: World, echo?: SquadAllyId): EnemyEntity {
  const pos = { x: world.player.x + 160, y: world.player.y };
  const e = createEnemy(world.allocId(), 'lancer', pos, 1, new SeededRng('parity'), { isElite: Boolean(echo) });
  e.hp = e.maxHp = 5000;
  if (echo) {
    e.fallenEchoAllyId = echo;
    e.fallenEchoState = { cooldown: 0, shieldTimer: 0, shieldAngle: 0 };
  }
  world.enemies.push(e);
  return e;
}

/** Everything a cue leaves on screen, without the randomised particle motion. */
function visuals(world: World) {
  const texts: Array<{ text: string; color: string; scale: number; x: number; y: number }> = [];
  world.floatingTexts.forEachActive((t) =>
    texts.push({ text: t.text, color: t.color, scale: t.scale, x: Math.round(t.x), y: Math.round(t.y) }),
  );
  const particles: Record<string, number> = {};
  world.particles.forEachActive((p) => { particles[p.color] = (particles[p.color] ?? 0) + 1; });
  return {
    texts,
    particles,
    shockwaves: world.shockwaves.map((s) => [Math.round(s.x), Math.round(s.y), s.maxRadius, s.color, s.maxLife]),
    decals: world.floorDecals.map((d) => [Math.round(d.x), Math.round(d.y), d.kind, d.radius]),
  };
}

function clearVisuals(...worlds: World[]): void {
  for (const w of worlds) {
    w.floatingTexts.clear();
    w.particles.clear();
    w.shockwaves = [];
    w.floorDecals = [];
  }
}

test('1) Host -> codec -> guest hydrates reinforcement telegraphs, squad ally and Fallen Echo identically', () => {
  const { host, guest, mirror, sync, now } = createLink('PARITY-STATE');
  host.encounter.totalWaves = 2;
  host.encounter.wavesSpawned = 1;
  assert.ok(scheduleNextCombatWave(host));
  const waves = host.encounter.pendingWaveTelegraphs!;
  waves[0].isElite = true;
  waves[0].ruleAffix = 'gravity_anchor';
  waves[0].timer = 0.45;

  setAlly(host, 'teo');
  const squad = host.runtime.squadAlly!;
  Object.assign(squad.activeAlly!, { x: 300.5, y: 280.5, prevX: 300.5, prevY: 280.5, facing: 1.25, bobPhase: 3.5, actionCooldown: 4.75 });
  squad.pendingCharges = [
    { startX: 300.5, startY: 280, targetX: 420, targetY: 260.5, fuseRemaining: 0.35, fuseTotal: 0.7, radius: 76, damage: 28, stunSec: 0.6 },
  ];
  assert.ok(resolveSquadBreachDecision(host, 'preserved').ok);

  const echo = addEnemy(host, 'ilsa');
  echo.fallenEchoState = { cooldown: 5.5, shieldTimer: 0.65, shieldAngle: -1.2 };
  addEnemy(host);
  host.runtime.fallenEcho = {
    ...createDefaultFallenEchoRunState(),
    pendingCharges: [
      { ownerEnemyId: echo.id, startX: 100, startY: 120.5, targetX: 220, targetY: 240, fuseRemaining: 0.4, fuseTotal: 0.85, radius: 76, damage: 1 },
    ],
  };
  sync();

  assert.deepEqual(guest.encounter.pendingWaveTelegraphs, json(waves));
  const reticles = (w: World) => collectEnemyEncounterVisualState(w).telegraphs.filter((t) => t.id <= -10000);
  assert.equal(reticles(guest).length, waves.length);
  assert.deepEqual(reticles(guest), reticles(host));

  assert.deepEqual(guest.runtime.squadAlly, json(squad), 'ally entity, charges, decision and multipliers');
  assert.equal(guest.runtime.squadAlly!.preserveCooldownMult, 0.7);
  const pill = buildHudDecisionSnapshot(guest).squadAlly;
  assert.equal(pill?.callsign, 'TEO');
  assert.deepEqual(pill, buildHudDecisionSnapshot(host).squadAlly);

  assert.deepEqual(
    guest.enemies.map((e) => [e.id, e.fallenEchoAllyId, e.fallenEchoState]),
    host.enemies.map((e) => [e.id, e.fallenEchoAllyId, e.fallenEchoState]),
  );
  assert.deepEqual(guest.runtime.fallenEcho?.pendingCharges, host.runtime.fallenEcho.pendingCharges);

  // The ally keeps its identity across snapshots and glides to the new position instead of snapping.
  const mirrored = guest.runtime.squadAlly!.activeAlly!;
  squad.activeAlly!.x += 40;
  sync();
  assert.equal(guest.runtime.squadAlly!.activeAlly, mirrored);
  stepClientInterpolation(mirror, now() + 0.02);
  assert.ok(mirrored.x > 300.5 && mirrored.x < 340.5, `expected interpolated x, got ${mirrored.x}`);
});

test('2) Delta encoding clears telegraphs, charges, echoes and the ally as soon as they end', () => {
  const { host, guest, mirror, sync } = createLink('PARITY-CLEAR');
  host.encounter.totalWaves = 2;
  host.encounter.wavesSpawned = 1;
  scheduleNextCombatWave(host);
  setAlly(host, 'teo');
  const echo = addEnemy(host, 'teo');
  updateSquadAllySystem(host, 1 / 60);
  updateFallenEchoSystem(host, 1 / 60);
  sync();
  assert.ok(guest.encounter.pendingWaveTelegraphs!.length > 0);
  assert.equal(guest.runtime.squadAlly!.pendingCharges.length, 1);
  assert.equal(guest.runtime.fallenEcho!.pendingCharges.length, 1);

  // Markers become enemies, both satchels detonate and the Echo dies.
  updateDynamicWaveDirector(host, 1);
  updateSquadAllySystem(host, 1);
  // The Echo's charge flies 0.4s before its 0.85s fuse starts burning.
  updateFallenEchoSystem(host, 1.3);
  host.enemies = host.enemies.filter((e) => e !== echo);
  const ended = sync().wire;
  assert.equal(ended.wt, undefined);
  assert.equal(ended.ec, undefined);
  assert.equal(ended.sq?.c, undefined);
  assert.deepEqual(guest.encounter.pendingWaveTelegraphs, []);
  assert.deepEqual(guest.runtime.squadAlly!.pendingCharges, []);
  assert.deepEqual(guest.runtime.fallenEcho!.pendingCharges, []);
  assert.ok(guest.enemies.length > 0 && guest.enemies.every((e) => !e.fallenEchoAllyId && !e.fallenEchoState));

  // Sacrifice removes the ally but keeps the HUD pill; leaving the run state clears everything.
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(1));
  assert.ok(resolveSquadBreachDecision(host, 'sacrificed').ok);
  sync();
  assert.equal(guest.runtime.squadAlly!.activeAlly, null);
  assert.equal(mirror.tracked.has('squadAlly'), false);
  assert.deepEqual(buildHudDecisionSnapshot(guest).squadAlly, buildHudDecisionSnapshot(host).squadAlly);
  assert.equal(buildHudDecisionSnapshot(guest).squadAlly?.sacrificeBonusPct, 25);
  host.runtime.squadAlly = null;
  assert.equal(sync().wire.sq, undefined);
  assert.equal(guest.runtime.squadAlly, null);
  assert.equal(buildHudDecisionSnapshot(guest).squadAlly, null);
  resetWorldSaveV2CacheForTest(null);
});

test('3) netFxPipeline replays reinforcement, squad ally and Fallen Echo FX on guests exactly as the host shows them', () => {
  const { host, guest, sync } = createLink('PARITY-FX');
  const cues: GameEvents['enemyTelegraph'][] = [];
  const spawns: GameEvents['fallenEchoSpawned'][] = [];
  guest.bus.on('enemyTelegraph', (ev) => cues.push(ev));
  guest.bus.on('fallenEchoSpawned', (ev) => spawns.push(ev));

  /** Runs one host action and requires the guest to end up with the same visuals. */
  const mirrors = (expected: NetFxEvent['type'][], act: () => void): void => {
    clearVisuals(host, guest);
    act();
    const shown = visuals(host);
    const { sent } = sync();
    assert.deepEqual(sent.map((ev) => ev.type), expected);
    assert.deepEqual(visuals(guest), shown, `guest visuals for ${expected.join(', ')}`);
  };
  const shoot = (owner: 'player' | 'enemy', at: { x: number; y: number }) =>
    host.spawnProjectile({ owner, kind: owner === 'enemy' ? 'enemy' : 'bolt', x: at.x + 20, y: at.y, vx: 0, vy: 0, radius: 5, damage: 1, maxLife: 5, pierceLeft: 0, color: '#ffffff' });

  // Reinforcements: floating text + a single audio cue on the guest's own bus.
  host.encounter.totalWaves = 2;
  host.encounter.wavesSpawned = 1;
  host.encounter.waveIsStage1Room1 = true;
  mirrors(['cue', 'reinforcement'], () => scheduleNextCombatWave(host));
  assert.match(visuals(guest).texts[0].text, /^⚔ REFUERZOS · OLEADA 2\/2$/);
  assert.equal(cues.length, 1);
  assert.equal(cues[0].tier, 'T2');
  host.encounter.pendingWaveTelegraphs = [];

  // Ilsa: pulse + destroyed projectile.
  addEnemy(host);
  setAlly(host, 'ilsa');
  shoot('enemy', host.runtime.squadAlly!.activeAlly!);
  mirrors(['ally_shield', 'ally_shield_block'], () => updateSquadAllySystem(host, 1 / 60));
  assert.equal(guest.runtime.squadAlly!.activeAlly!.shieldPulseTimer, 1.18);
  assert.equal(guest.shockwaves[0].maxRadius, ILSA_SHIELD_PULSE.radius);

  // Teo: throw, then detonation (its damage travels as ordinary hit events, not checked here).
  setAlly(host, 'teo');
  mirrors(['ally_charge'], () => updateSquadAllySystem(host, 1 / 60));
  host.enemies = [];
  mirrors(['ally_blast'], () => updateSquadAllySystem(host, TEO_SATCHEL_CHARGE.fuseSec + 0.01));
  host.runtime.squadAlly = null;

  // Fallen Echo abilities.
  const ilsa = addEnemy(host, 'ilsa');
  // Shot from the side facing the squad: the frontal shield only covers its front.
  shoot('player', { x: ilsa.x - 60, y: ilsa.y });
  mirrors(['echo_shield', 'echo_shield_block'], () => updateFallenEchoSystem(host, 1 / 60));
  assert.equal(guest.shockwaves[0].maxRadius, FALLEN_ECHO_ILSA_PULSE.radius);
  host.enemies = [];
  addEnemy(host, 'teo');
  mirrors(['echo_charge'], () => updateFallenEchoSystem(host, 1 / 60));
  host.enemies = [];
  for (const p of host.players) p.y += 400;
  mirrors(['echo_blast'], () => updateFallenEchoSystem(host, FALLEN_ECHO_TEO_SATCHEL.flightSec + FALLEN_ECHO_TEO_SATCHEL.fuseSec + 0.01));

  // An Echo in the opening room of an expedition spawns before the run-start reset of the FX buffer.
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(2));
  updateNarrativeMemory({ fallenAllies: ['ilsa'] });
  const opening = createWorld('PARITY-OPENING', 'host');
  const fxBuffer: NetFxEvent[] = [{ type: 'shield_break', x: 1, y: 1 }];
  bindHostFxCollector(opening, fxBuffer, () => true);
  opening.runtime.fallenEcho = { ...createDefaultFallenEchoRunState(opening.seed, ['ilsa']), targetEligibleRoom: 0 };
  beginStageExpedition(opening, 'act_2_crucible', 1);
  const spawned = opening.enemies.find((e) => e.fallenEchoAllyId);
  assert.ok(spawned);
  const ctrl = { world: opening, net: { sendRoomEvent: () => undefined } } as unknown as GameController;
  const state = { fxBuffer, lastPrivateSent: new Map(), remoteInputs: new Map() } as unknown as ControllerState;
  coopAfterRunStart(ctrl, state);
  assert.deepEqual(fxBuffer.map((ev) => ev.type), ['echo_spawn']);
  clearVisuals(guest);
  applyNetFx(guest, json(fxBuffer[0]));
  assert.equal(spawns.length, 1);
  assert.equal(spawns[0].allyId, 'ilsa');
  assert.equal(spawns[0].name, 'ECO DE ILSA');
  assert.equal(guest.shockwaves.length, 1);
  resetWorldSaveV2CacheForTest(null);
});
