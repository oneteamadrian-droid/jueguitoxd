import assert from 'node:assert/strict';
import test from 'node:test';
import type { GameController, MpNotice } from '../core/GameController';
import { answerRadioComm } from '../core/controller/controllerRadioComms';
import type { ControllerState } from '../core/controller/controllerState';
import { beginStageExpedition } from '../core/expedition/stageRoomPersistence';
import { createDefaultWorldSaveV2, getNarrativeMemory, resetWorldSaveV2CacheForTest } from '../core/save/worldSaveStore';
import type { GameEvents } from '../core/types';
import { World } from '../core/World';
import { ACT1_ROOM_RULES } from '../data/act1Rooms';
import { RADIO_COMMS_MAP } from '../data/radioCommsCatalog';
import { EventBus } from '../engine/EventBus';
import { buildRadioCommSteps, getRadioBreathTiming } from '../engine/audio/sfxRadioComms';
import {
  chooseAct1BatteriesExit,
  createAct1RoomsRunState,
  getAct1BatteriesExtraElites,
  isAct1BatteriesExitOpen,
  onAct1CombatRoomSpawned,
  updateAct1RoomsSystem,
  type Act1Prop,
} from './act1RoomsSystem';
import { ensureEchoNamesRunState } from './echoNamesSystem';
import { updateEchoNamesSystem } from './echoWavering';
import { createSquadAllyEntity, resolveSquadBreachDecision } from './squadAllySystem';

/** An Act 1 room that is already clear, holding only the given props. */
function clearedRoom(seed: string, props: Act1Prop['kind'][]): World {
  const world = new World(new EventBus<GameEvents>(), seed);
  beginStageExpedition(world, 'act_1_bastion', 1);
  world.enemies = [];
  world.room.exitGate.unlocked = true;
  const st = createAct1RoomsRunState(seed);
  st.props = props.map((kind, i) => ({ kind, x: 200 + i * 220, y: 200, hold: 0, done: false }));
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

test('1) Lía refuses without her plate, rests with it, writes her fact and never comes back', () => {
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(60));
  const world = clearedRoom('LIA-DOOR', ['lia_door']);
  const door = world.runtime.act1Rooms!.props[0];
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
  assert.equal(next.runtime.act1Rooms.props.some((p) => p.kind === 'lia_door'), false);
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
  assert.equal(buildRadioCommSteps(lure.speaker, lure.posesAs).some((s) => s.kind === 'breath'), false);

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
  const [a, b] = world.runtime.act1Rooms!.props;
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
