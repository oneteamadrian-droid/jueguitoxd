import assert from 'node:assert/strict';
import test from 'node:test';
import { ARENA_CONFIG } from '../core/config';
import type { GameController, MpNotice } from '../core/GameController';
import { answerRadioComm } from '../core/controller/controllerRadioComms';
import type { ControllerState } from '../core/controller/controllerState';
import { beginStageExpedition, enterStageNode, saveCurrentStageRoomState } from '../core/expedition/stageRoomPersistence';
import { pointInsideObstacles } from '../core/room/roomGeometry';
import { applyRunSuspendSave, captureRunSuspendSave } from '../core/save/runSaveSerializer';
import { createDefaultWorldSaveV2, getNarrativeMemory, resetWorldSaveV2CacheForTest } from '../core/save/worldSaveStore';
import type { GameEvents, RoomLayout } from '../core/types';
import { World } from '../core/World';
import { createRunSessionState } from '../core/world/runStateStore';
import { ACT1_ROOM_RULES, ACT1_TEXTS } from '../data/act1Rooms';
import { isPeacefulStageNodeKind } from '../data/expeditionStages';
import { RADIO_COMMS_MAP } from '../data/radioCommsCatalog';
import { EventBus } from '../engine/EventBus';
import { buildRadioCommSteps, getRadioBreathTiming } from '../engine/audio/sfxRadioComms';
import {
  areActiveAct1PropsRevealed,
  chooseAct1BatteriesExit,
  createAct1RoomsRunState,
  getAct1BatteriesExtraElites,
  getAct1RoomKey,
  getActiveAct1LetterState,
  getActiveAct1RoomProps,
  isAct1BatteriesExitOpen,
  LIA_VOICE_VISIBLE_SEC,
  onAct1CombatRoomSpawned,
  sanitizeAct1RoomsRunState,
  updateAct1RoomsSystem,
  type Act1Prop,
} from './act1RoomsSystem';
import { ensureEchoNamesRunState } from './echoNamesSystem';
import { updateEchoNamesSystem } from './echoWavering';
import { createSquadAllyEntity, resolveSquadBreachDecision } from './squadAllySystem';
import { createSquadAllyWound } from './squadAllyTypes';

/** An Act 1 room that is already clear, holding only the given props in the active room key. */
function clearedRoom(seed: string, props: Act1Prop['kind'][]): World {
  const world = new World(new EventBus<GameEvents>(), seed);
  beginStageExpedition(world, 'act_1_bastion', 1);
  world.enemies = [];
  world.room.exitGate.unlocked = true;
  const key = getAct1RoomKey(world)!;
  const st = createAct1RoomsRunState(seed);
  st.countedRoomKeys.push(key);
  st.rooms[key] = {
    revealed: false,
    props: props.map((kind, i) => ({ kind, x: 200 + i * 220, y: 200, hold: 0, done: false })),
  };
  world.runtime.act1Rooms = st;
  return world;
}

function step(world: World, sec: number, holdInteract = false): void {
  for (let t = 0; t < sec - 1e-9; t += 0.1) {
    if (holdInteract) ensureEchoNamesRunState(world).heldSlots.push(world.player.slot);
    updateEchoNamesSystem(world, 0.1);
    updateAct1RoomsSystem(world, 0.1);
  }
}

/** Grid BFS reachability check from `playerSpawn` to `(tx, ty)` using player radius clearance. */
function isReachableFromSpawn(room: RoomLayout, tx: number, ty: number, cell = 24): boolean {
  const solids = [...room.wallBlocks, ...room.obstacles];
  const wall = ARENA_CONFIG.wallThickness;
  const cols = Math.ceil(room.width / cell);
  const rows = Math.ceil(room.height / cell);
  const toCell = (x: number, y: number): [number, number] => [
    Math.max(0, Math.min(cols - 1, Math.floor(x / cell))),
    Math.max(0, Math.min(rows - 1, Math.floor(y / cell))),
  ];
  const passable = (cx: number, cy: number): boolean => {
    const px = cx * cell + cell * 0.5;
    const py = cy * cell + cell * 0.5;
    if (px < wall + 12 || px > room.width - wall - 12 || py < wall + 12 || py > room.height - wall - 12) return false;
    return !pointInsideObstacles(px, py, 14, solids);
  };
  const [sx, sy] = toCell(room.playerSpawn.x, room.playerSpawn.y);
  const [gx, gy] = toCell(tx, ty);
  const visited = new Uint8Array(cols * rows);
  const q: number[] = [sy * cols + sx];
  visited[sy * cols + sx] = 1;
  while (q.length > 0) {
    const idx = q.shift()!;
    const cx = idx % cols;
    const cy = Math.floor(idx / cols);
    if (Math.abs(cx - gx) <= 1 && Math.abs(cy - gy) <= 1) return true;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || nx >= cols || ny < 0 || ny >= rows) continue;
      const nIdx = ny * cols + nx;
      if (visited[nIdx] || !passable(nx, ny)) continue;
      visited[nIdx] = 1;
      q.push(nIdx);
    }
  }
  return false;
}

test('1) Lía refuses without her plate, rests with it, speaks >= 2.5s, writes her fact and never comes back', () => {
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(60));
  const world = clearedRoom('LIA-DOOR', ['lia_door']);
  const door = getActiveAct1RoomProps(world)[0];
  // Step one tick away from the door to hear her voice line and verify its >= 2.5 s visibility duration.
  world.player.x = 600;
  world.player.y = 600;
  step(world, 0.2);
  let voiceLife = 0;
  world.floatingTexts.forEachActive((ft) => {
    if (ft.text.includes(ACT1_TEXTS.liaVoice)) voiceLife = Math.max(voiceLife, ft.maxLife);
  });
  assert.ok(voiceLife >= 2.5 && voiceLife === LIA_VOICE_VISIBLE_SEC, `Expected Lía voice >= 2.5s, got ${voiceLife}`);

  world.player.x = door.x;
  world.player.y = door.y;
  step(world, ACT1_ROOM_RULES.doorOpenSec + 0.2);
  const lia = world.enemies.find((e) => e.echoName?.nameId === 'lia_estevez');
  assert.ok(lia, 'Opening the door shows Lía');
  assert.equal(ensureEchoNamesRunState(world).plate?.nameId, 'lia_estevez', 'Her plate lies in the room');

  // Without the plate she refuses, and she never runs out of time.
  world.player.x = lia.x + 20;
  world.player.y = lia.y;
  step(world, 6, true);
  assert.ok(world.enemies.includes(lia));
  assert.ok((lia.echoName?.waverRemaining ?? 0) > 0, 'She keeps wavering while nobody strikes her');

  // Pick the plate up, then recognize her.
  const plate = ensureEchoNamesRunState(world).plate!;
  world.player.x = plate.x;
  world.player.y = plate.y;
  step(world, 0.2);
  assert.ok(getNarrativeMemory().knownNames.includes('lia_estevez'));
  world.player.x = lia.x + 20;
  world.player.y = lia.y;
  step(world, 1.5, true);
  assert.equal(world.enemies.includes(lia), false);
  assert.ok(getNarrativeMemory().facts.includes('act1.lia.rested'));

  // A new run never builds her door again.
  const next = new World(new EventBus<GameEvents>(), 'LIA-NEXT');
  beginStageExpedition(next, 'act_1_bastion', 1);
  next.runtime.act1Rooms = { ...createAct1RoomsRunState('LIA-NEXT'), liaRoom: 1 };
  onAct1CombatRoomSpawned(next);
  assert.equal(getActiveAct1RoomProps(next).some((p) => p.kind === 'lia_door'), false);
  resetWorldSaveV2CacheForTest(null);
});

test('2) Brun\'s call is fixed by the seed; the false one has his voice and no breath, and answering it feeds the echo', () => {
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(61));
  assert.equal(createAct1RoomsRunState('BRUN-1').brunIsReal, createAct1RoomsRunState('BRUN-1').brunIsReal);
  const seeds = Array.from({ length: 40 }, (_, i) => `BRUN-${i}`);
  assert.ok(seeds.some((s) => createAct1RoomsRunState(s).brunIsReal));
  assert.ok(seeds.some((s) => !createAct1RoomsRunState(s).brunIsReal));

  const real = RADIO_COMMS_MAP.brun_call;
  const lure = RADIO_COMMS_MAP.echo_brun_call;
  assert.equal(lure.text, real.text);
  assert.equal(lure.posesAs, 'brun');
  assert.equal(getRadioBreathTiming(real.speaker).breathes, true);
  assert.equal(getRadioBreathTiming(lure.speaker).breathes, false);
  const lureSteps = buildRadioCommSteps(lure.speaker, lure.posesAs);
  const realSteps = buildRadioCommSteps(real.speaker);
  assert.equal(lureSteps.some((s) => s.kind === 'breath'), false);
  assert.deepEqual(
    lureSteps.filter((s) => s.kind === 'voice').map((s) => s.voice),
    realSteps.filter((s) => s.kind === 'voice').map((s) => s.voice),
    'Portavoz mimicking Brun uses 100% of Brun voice parameters (zero echo bleed)',
  );
  assert.deepEqual(
    lureSteps.find((s) => s.kind === 'tail')?.tail,
    realSteps.find((s) => s.kind === 'tail')?.tail,
  );

  const world = new World(new EventBus<GameEvents>(), 'BRUN-KNOCK');
  beginStageExpedition(world, 'act_1_bastion', 2);
  const notices: MpNotice[] = [];
  const ctrl = { world, audio: { playRadioKnock: () => undefined } } as unknown as GameController;
  const state = {
    noticeListeners: new Set([(n: MpNotice) => { notices.push(n); }]),
    radio: { playedThisRun: [], lastCommId: null, echoSignalSent: false, pendingReturn: null, activeCommId: lure.id, activeCommVisible: true, activeCommAnswered: false },
  } as unknown as ControllerState;
  assert.equal(answerRadioComm(ctrl, state), true);
  assert.ok(getNarrativeMemory().facts.includes('echo.answered'));
  const reply = notices.find((n) => n.kind === 'radio');
  assert.ok(reply && reply.kind === 'radio');
  assert.equal(reply.comm.id, 'echo_brun_knock_reply', 'The borrowed voice answers in the same borrowed voice');
  resetWorldSaveV2CacheForTest(null);
});

test('3) Two cut switches open the third exit, which excludes holding and closing the gate', () => {
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(62));
  const world = clearedRoom('GATE-THIRD', ['battery_switch', 'battery_switch']);
  const [a, b] = getActiveAct1RoomProps(world);
  world.player.x = a.x;
  world.player.y = a.y;
  step(world, ACT1_ROOM_RULES.batterySwitchSec + 0.2);
  assert.equal(isAct1BatteriesExitOpen(world), false, 'One switch is not enough');
  world.player.x = b.x;
  world.player.y = b.y;
  step(world, ACT1_ROOM_RULES.batterySwitchSec + 0.2);
  assert.equal(isAct1BatteriesExitOpen(world), true);

  world.runtime.squadAlly = {
    assignedAllyId: 'teo',
    activeAlly: createSquadAllyEntity('teo', world.player.x + 40, world.player.y),
    wound: createSquadAllyWound(),
    pendingCharges: [],
    decision: 'pending',
    decisionPromptPending: true,
    sacrificeDamageBonusPct: 0,
    preserveCooldownMult: 1,
  };
  assert.ok(resolveSquadBreachDecision(world, 'preserved').ok);
  chooseAct1BatteriesExit(world);
  const facts = getNarrativeMemory().facts;
  assert.ok(facts.includes('act1.gate.batteries'));
  assert.equal(facts.includes('act1.gate.preserved') || facts.includes('act1.gate.sacrificed'), false);
  assert.equal(world.runtime.squadAlly.preserveCooldownMult, 1, 'No hold bonus: nobody held the door');
  assert.equal(getNarrativeMemory().fallenAllies.includes('teo'), false);

  beginStageExpedition(world, 'act_1_bastion', 3);
  assert.equal(getAct1BatteriesExtraElites(world), ACT1_ROOM_RULES.batteriesExtraElites);
  beginStageExpedition(world, 'act_1_bastion', 4);
  assert.equal(getAct1BatteriesExtraElites(world), 0);
  resetWorldSaveV2CacheForTest(null);
});

test('4) Prop lifecycle: no leak into peaceful or other combat rooms, reappears on revisit without double-counting', () => {
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(63));
  const world = new World(new EventBus<GameEvents>(), 'PROP-LIFECYCLE');
  const graph = beginStageExpedition(world, 'act_1_bastion', 1);
  const startId = graph.startNodeId;
  const peacefulId = graph.nodeOrder.find((id) => isPeacefulStageNodeKind(graph.nodes[id].kind));
  const otherCombatId = graph.nodeOrder.find(
    (id) => id !== startId && !isPeacefulStageNodeKind(graph.nodes[id].kind) && graph.nodes[id].kind !== 'boss' && graph.nodes[id].kind !== 'miniboss',
  );
  assert.ok(peacefulId && otherCombatId, 'Stage 1 graph must have a peaceful room and a second combat room');

  // Force battery switch in room 1 so startId definitely has a prop.
  const startKey = getAct1RoomKey(world)!;
  world.runtime.act1Rooms = {
    ...createAct1RoomsRunState('PROP-LIFECYCLE'),
    batteryRoomStage1: 1,
    liaRoom: 2,
  };
  onAct1CombatRoomSpawned(world);
  world.enemies = [];
  world.room.exitGate.unlocked = true;
  step(world, 0.1);
  assert.equal(getActiveAct1RoomProps(world).length, 1);
  assert.equal(areActiveAct1PropsRevealed(world), true);
  const origPos = { x: getActiveAct1RoomProps(world)[0].x, y: getActiveAct1RoomProps(world)[0].y };
  const countBeforeMoves = world.runtime.act1Rooms!.combatRoomsByStage['1'];
  saveCurrentStageRoomState(world);

  // Move to peaceful room (treasure/shop/sanctuary): prop must NOT leak!
  enterStageNode(world, peacefulId, 'south', false);
  step(world, 0.2);
  assert.equal(getActiveAct1RoomProps(world).length, 0, 'Peaceful room must never show Act 1 props');
  assert.equal(areActiveAct1PropsRevealed(world), false);
  saveCurrentStageRoomState(world);

  // Move to another combat room: original room's battery switch must NOT appear here.
  enterStageNode(world, otherCombatId, 'south', false);
  world.enemies = [];
  world.room.exitGate.unlocked = true;
  step(world, 0.1);
  assert.equal(
    getActiveAct1RoomProps(world).some((p) => p.kind === 'battery_switch'),
    false,
    'Second combat room must not inherit first room switch',
  );
  const countAfterSecondCombat = world.runtime.act1Rooms!.combatRoomsByStage['1'];
  assert.equal(countAfterSecondCombat, countBeforeMoves + 1);
  saveCurrentStageRoomState(world);

  // Return to original room: original prop reappears in exact coords and combat room count does not inflate.
  enterStageNode(world, startId, 'north', false);
  onAct1CombatRoomSpawned(world);
  assert.equal(getAct1RoomKey(world), startKey);
  assert.equal(getActiveAct1RoomProps(world).length, 1);
  assert.equal(areActiveAct1PropsRevealed(world), true);
  assert.deepEqual(
    { x: getActiveAct1RoomProps(world)[0].x, y: getActiveAct1RoomProps(world)[0].y },
    origPos,
  );
  assert.equal(world.runtime.act1Rooms!.combatRoomsByStage['1'], countAfterSecondCombat);
  resetWorldSaveV2CacheForTest(null);
});

test('5) Save/resume round trip preserves all 4 prop kinds (used & unused), validates corrupt entries, and migrates legacy saves', () => {
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(64));
  const world = new World(new EventBus<GameEvents>(), 'SAVE-ACT1');
  beginStageExpedition(world, 'act_1_bastion', 2);
  world.enemies = [];
  world.room.exitGate.unlocked = true;
  const key = getAct1RoomKey(world)!;
  const st = createAct1RoomsRunState('SAVE-ACT1');
  st.countedRoomKeys.push(key);
  st.rooms[key] = {
    revealed: true,
    props: [
      { kind: 'lia_door', x: 310, y: 210, hold: 0.4, done: false },
      { kind: 'battery_switch', x: 460, y: 180, hold: 0, done: true },
      { kind: 'storeroom', x: 240, y: 360, hold: 0.2, done: false },
      { kind: 'ilsa_letter', x: 520, y: 410, hold: 0, done: true },
    ],
  };
  world.runtime.act1Rooms = st;

  const snap = captureRunSuspendSave(world, createRunSessionState(), 'room_calm', 1700000000000);
  assert.ok(snap);
  const restored = new World(new EventBus<GameEvents>(), 'OTHER');
  applyRunSuspendSave(restored, snap, createRunSessionState());
  assert.equal(areActiveAct1PropsRevealed(restored), true);
  const props = getActiveAct1RoomProps(restored);
  assert.equal(props.length, 4);
  assert.deepEqual(
    props.map((p) => ({ kind: p.kind, x: p.x, y: p.y, done: p.done, hold: p.hold })),
    [
      { kind: 'lia_door', x: 310, y: 210, done: false, hold: 0 },
      { kind: 'battery_switch', x: 460, y: 180, done: true, hold: 0 },
      { kind: 'storeroom', x: 240, y: 360, done: false, hold: 0 },
      { kind: 'ilsa_letter', x: 520, y: 410, done: true, hold: 0 },
    ],
  );

  // Corrupt / out-of-bounds / bad-type props are dropped by sanitizer.
  const sanitized = sanitizeAct1RoomsRunState(
    {
      combatRoomsByStage: { '1': 1 },
      rooms: {
        [key]: {
          revealed: true,
          props: [
            { kind: 'bogus_kind', x: 100, y: 100, done: false },
            { kind: 'lia_door', x: Number.NaN, y: 100, done: false },
            { kind: 'battery_switch', x: 9999, y: 100, done: false },
            { kind: 'storeroom', x: 200, y: 200, done: 'nope' },
            { kind: 'ilsa_letter', x: 220, y: 220, done: false },
          ],
        },
      },
    },
    'SAVE-ACT1',
    { width: world.room.width, height: world.room.height, activeRoomKey: key },
  );
  assert.ok(sanitized);
  assert.equal(sanitized.rooms[key].props.length, 1);
  assert.equal(sanitized.rooms[key].props[0].kind, 'ilsa_letter');

  // Legacy pre-change save (no `rooms` map, `props: []`): grants one retry for lost switch, Brun, and letter.
  const legacyRaw = {
    combatRoomsByStage: { '1': 3, '2': 2 },
    switchesCut: 1,
    batteriesChosen: false,
    brunCalled: true,
    letterDropped: true,
    props: [],
    propsRevealed: false,
  };
  const migrated = sanitizeAct1RoomsRunState(legacyRaw, 'LEGACY-SEED');
  assert.ok(migrated);
  assert.equal(migrated.legacyBatteryRetry, true);
  assert.equal(migrated.legacyBrunRetry, true);
  assert.equal(migrated.legacyLetterRetry, true);

  const wLegacy = new World(new EventBus<GameEvents>(), 'LEGACY-SEED');
  const g2 = beginStageExpedition(wLegacy, 'act_1_bastion', 2);
  wLegacy.runtime.squadAlly = {
    assignedAllyId: 'ilsa',
    activeAlly: createSquadAllyEntity('ilsa', wLegacy.player.x + 30, wLegacy.player.y),
    wound: createSquadAllyWound(),
    pendingCharges: [],
    decision: 'pending',
    decisionPromptPending: false,
    sacrificeDamageBonusPct: 0,
    preserveCooldownMult: 1,
  };
  wLegacy.runtime.act1Rooms = migrated;
  const nextCombatId = g2.nodeOrder.find(
    (id) => id !== g2.startNodeId && !isPeacefulStageNodeKind(g2.nodes[id].kind) && g2.nodes[id].kind !== 'boss' && g2.nodes[id].kind !== 'miniboss',
  )!;
  enterStageNode(wLegacy, nextCombatId, 'south', false);
  const retryKinds = getActiveAct1RoomProps(wLegacy).map((p) => p.kind).sort();
  assert.deepEqual(retryKinds, ['battery_switch', 'ilsa_letter', 'storeroom']);
  assert.equal(wLegacy.runtime.act1Rooms.legacyBatteryRetry, false, 'Retry is granted once only');
  assert.equal(wLegacy.runtime.act1Rooms.legacyBrunRetry, false);
  assert.equal(wLegacy.runtime.act1Rooms.legacyLetterRetry, false);
  resetWorldSaveV2CacheForTest(null);
});

test('6) Multi-seed placement check: all Act 1 props spawn deterministically, outside obstacles and reachable', () => {
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(65));
  for (let i = 0; i < 20; i++) {
    const seed = `PLACE-SEED-${i}`;
    for (const stage of [1, 2] as const) {
      const w1 = new World(new EventBus<GameEvents>(), seed);
      beginStageExpedition(w1, 'act_1_bastion', stage);
      if (stage === 2) {
        w1.runtime.squadAlly = {
          assignedAllyId: 'ilsa',
          activeAlly: createSquadAllyEntity('ilsa', w1.player.x + 30, w1.player.y),
          wound: createSquadAllyWound(),
          pendingCharges: [],
          decision: 'pending',
          decisionPromptPending: false,
          sacrificeDamageBonusPct: 0,
          preserveCooldownMult: 1,
        };
      }
      w1.runtime.act1Rooms = {
        ...createAct1RoomsRunState(seed),
        liaRoom: 1,
        batteryRoomStage1: 1,
        batteryRoomStage2: 1,
      };
      onAct1CombatRoomSpawned(w1);

      // Second run with same seed must yield exact same coordinates.
      const w2 = new World(new EventBus<GameEvents>(), seed);
      beginStageExpedition(w2, 'act_1_bastion', stage);
      if (stage === 2) {
        w2.runtime.squadAlly = {
          assignedAllyId: 'ilsa',
          activeAlly: createSquadAllyEntity('ilsa', w2.player.x + 30, w2.player.y),
          wound: createSquadAllyWound(),
          pendingCharges: [],
          decision: 'pending',
          decisionPromptPending: false,
          sacrificeDamageBonusPct: 0,
          preserveCooldownMult: 1,
        };
      }
      w2.runtime.act1Rooms = {
        ...createAct1RoomsRunState(seed),
        liaRoom: 1,
        batteryRoomStage1: 1,
        batteryRoomStage2: 1,
      };
      onAct1CombatRoomSpawned(w2);

      const p1 = getActiveAct1RoomProps(w1);
      const p2 = getActiveAct1RoomProps(w2);
      assert.ok(p1.length > 0, `Expected props for ${seed} stage ${stage}`);
      assert.deepEqual(
        p1.map((p) => [p.kind, p.x, p.y]),
        p2.map((p) => [p.kind, p.x, p.y]),
        `Determinism failed for ${seed} stage ${stage}`,
      );
      const solids = [...w1.room.wallBlocks, ...w1.room.obstacles];
      for (const prop of p1) {
        assert.equal(
          pointInsideObstacles(prop.x, prop.y, 18, solids),
          false,
          `Prop ${prop.kind} overlaps obstacle in ${seed} stage ${stage}`,
        );
        assert.equal(
          isReachableFromSpawn(w1.room, prop.x, prop.y),
          true,
          `Prop ${prop.kind} unreachable in ${seed} stage ${stage}`,
        );
      }
    }
  }
  resetWorldSaveV2CacheForTest(null);
});

test('7) Ilsa letter displays all 3 lines verbatim for 7 s of active game time and freezes while paused', () => {
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(66));
  const world = clearedRoom('ILSA-LETTER', ['ilsa_letter']);
  const letterProp = getActiveAct1RoomProps(world)[0];
  world.player.x = letterProp.x;
  world.player.y = letterProp.y;
  step(world, 0.1);

  assert.ok(getNarrativeMemory().facts.includes('act1.ilsa.letter.read'), 'Fact recorded on open');
  const opened = getActiveAct1LetterState(world);
  assert.ok(opened, 'Letter overlay state becomes active');
  assert.deepEqual(opened.lines, ACT1_TEXTS.ilsaLetter);
  assert.equal(opened.durationSec, ACT1_ROOM_RULES.letterReadSec);
  assert.ok(opened.remainingSec >= 6.8 && opened.remainingSec <= 7.0);

  // Advance 3.5 s of active game time -> still visible.
  step(world, 3.5);
  const mid = getActiveAct1LetterState(world);
  assert.ok(mid && mid.remainingSec > 3.0);

  // While paused, updateAct1RoomsSystem is not ticked (or dt = 0) -> timer freezes.
  const beforePause = mid.remainingSec;
  updateAct1RoomsSystem(world, 0);
  assert.equal(getActiveAct1LetterState(world)?.remainingSec, beforePause);

  // Advance another 3.0 s (total 6.5 s < 7 s) -> still visible!
  step(world, 3.0);
  assert.ok(getActiveAct1LetterState(world), 'Must remain visible for at least 7 s of active time');

  // Finish remaining time -> closes cleanly.
  step(world, 0.7);
  assert.equal(getActiveAct1LetterState(world), null);
  resetWorldSaveV2CacheForTest(null);
});
