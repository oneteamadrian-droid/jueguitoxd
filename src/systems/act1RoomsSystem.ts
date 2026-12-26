/**
 * Act 1 recorded rooms (order 6): the night of the Bastion told through four places.
 * - Lía: a sealed door in the 2nd or 3rd combat room of Stage 1-1 repeats the same three words. Her plate always
 *   lies in that room. Opening the door shows a Name that already wavers and never runs out of time: recognize
 *   her (with the plate) or finish her. Leaving her there brings her back next run.
 * - Brun: entering the first combat room of Stage 1-2, a corporal calls for help. The seed decides whether he is
 *   real or a Portavoz with his voice and no breath (`radioCommsCatalog`). The storeroom heals or ambushes.
 * - Batteries: two switches (Stage 1-1 rooms 1-3 and Stage 1-2 rooms 1-2) open the third exit of the gate.
 * - Ilsa's letter: with Ilsa in the squad, the first cleared combat room of Stage 1-2 drops it.
 * Props are used by standing next to them once the room is clear, so input and co-op need nothing new.
 * Solo only for now: in co-op the stages play as before. Every roll uses its own `SeededRng` string.
 */
import { resolveWorldDifficultyContext } from '../core/difficultyCurve';
import { recordStoryFact } from '../core/narrative/storyFacts';
import type { RunSaveStorageLike } from '../core/save/runSaveTypes';
import { getNarrativeMemory } from '../core/save/worldSaveStore';
import type { EnemyEntity } from '../core/types';
import type { World } from '../core/World';
import { ACT1_ROOM_RULES, ACT1_TEXTS, type Act1PropKind } from '../data/act1Rooms';
import { ECHO_NAME_RULES } from '../data/echoNames';
import { getPalette } from '../data/visualPalette';
import { SeededRng } from '../engine/SeededRng';
import { createEnemy } from '../entities/Enemy';
import { createPickup } from '../entities/Pickup';
import { ensureEchoNamesRunState } from './echoNamesSystem';
import { getActiveSquadAllyId } from './squadAllySystem';

const LIA_NAME_ID = 'lia_estevez' as const;

export interface Act1Prop {
  kind: Act1PropKind;
  x: number;
  y: number;
  /** Seconds someone has stood at it without stepping away. */
  hold: number;
  done: boolean;
}

export interface Act1RoomsRunState {
  /** Combat rooms entered per Act 1 stage this run (`'1'`, `'2'`). */
  combatRoomsByStage: Record<string, number>;
  liaRoom: number;
  batteryRoomStage1: number;
  batteryRoomStage2: number;
  brunIsReal: boolean;
  switchesCut: number;
  batteriesChosen: boolean;
  brunCalled: boolean;
  letterDropped: boolean;
  /** Props of the current room, revealed once it is clear (never saved). */
  props: Act1Prop[];
  propsRevealed: boolean;
  liaVoiceTimer: number;
  liaVoicesLeft: number;
  liaEnemyId: number | null;
  liaRoomNumber: number;
}

function rngFor(world: World, key: string): SeededRng {
  return new SeededRng(`${world.seed.trim().toUpperCase()}:act1_rooms:${key}`);
}

export function createAct1RoomsRunState(seed: string): Act1RoomsRunState {
  const rng = (key: string) => new SeededRng(`${seed.trim().toUpperCase()}:act1_rooms:${key}`);
  const liaChoices = ACT1_ROOM_RULES.liaRoomChoices;
  return {
    combatRoomsByStage: {},
    liaRoom: liaChoices[rng('lia').int(0, liaChoices.length - 1)],
    batteryRoomStage1: rng('battery1').int(1, ACT1_ROOM_RULES.batteryStage1Rooms),
    batteryRoomStage2: rng('battery2').int(1, ACT1_ROOM_RULES.batteryStage2Rooms),
    brunIsReal: rng('brun').chance(0.5),
    switchesCut: 0,
    batteriesChosen: false,
    brunCalled: false,
    letterDropped: false,
    props: [],
    propsRevealed: false,
    liaVoiceTimer: 0,
    liaVoicesLeft: 0,
    liaEnemyId: null,
    liaRoomNumber: -1,
  };
}

/** Saved runs keep their picks and progress; the current room's props are rebuilt on the next room. */
export function sanitizeAct1RoomsRunState(raw: unknown, seed: string): Act1RoomsRunState | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const r = raw as Partial<Act1RoomsRunState>;
  const base = createAct1RoomsRunState(seed);
  const counts: Record<string, number> = {};
  if (r.combatRoomsByStage && typeof r.combatRoomsByStage === 'object') {
    for (const [k, v] of Object.entries(r.combatRoomsByStage)) if (Number.isFinite(v)) counts[k] = Math.max(0, Math.floor(v));
  }
  return {
    ...base,
    combatRoomsByStage: counts,
    switchesCut: Math.max(0, Math.min(ACT1_ROOM_RULES.switchesNeeded, Math.floor(Number(r.switchesCut) || 0))),
    batteriesChosen: Boolean(r.batteriesChosen),
    brunCalled: Boolean(r.brunCalled),
    letterDropped: Boolean(r.letterDropped),
  };
}

function isAct1RoomsActive(world: World): boolean {
  if (world.netRole !== 'solo' || world.players.length > 1) return false;
  if (world.room.isBossRoom || world.room.isBonusRoom) return false;
  if (world.runtime.cityHub || world.runtime.campaignCtx?.isHubMode) return false;
  return world.runtime.stageGraph?.actId === 'act_1_bastion';
}

function ensureState(world: World): Act1RoomsRunState {
  return (world.runtime.act1Rooms ??= createAct1RoomsRunState(world.seed));
}

/** Called once per freshly spawned combat room: decides which props this room holds. */
export function onAct1CombatRoomSpawned(world: World, storage?: RunSaveStorageLike | null): void {
  if (world.runtime.act1Rooms) {
    world.runtime.act1Rooms.props = [];
    world.runtime.act1Rooms.propsRevealed = false;
  }
  if (!isAct1RoomsActive(world)) return;
  const st = ensureState(world);
  const stage = resolveWorldDifficultyContext(world).stageIndex;
  const ordinal = (st.combatRoomsByStage[String(stage)] ?? 0) + 1;
  st.combatRoomsByStage[String(stage)] = ordinal;
  const memory = getNarrativeMemory(storage);
  const { width: w, height: h } = world.room;
  const facts = memory.facts;

  if (stage === 1 && ordinal === st.liaRoom && !facts.includes('act1.lia.rested') && !facts.includes('act1.lia.finished')) {
    st.props.push({ kind: 'lia_door', x: w * 0.86, y: h * 0.3, hold: 0, done: false });
  }
  const batteryHere = (stage === 1 && ordinal === st.batteryRoomStage1) || (stage === 2 && ordinal === st.batteryRoomStage2);
  if (batteryHere && st.switchesCut < ACT1_ROOM_RULES.switchesNeeded) {
    st.props.push({ kind: 'battery_switch', x: w * 0.5, y: h * 0.16, hold: 0, done: false });
  }
  if (stage === 2 && ordinal === 1 && !st.brunCalled && !facts.includes('act1.brun.saved') && !facts.includes('act1.brun.lure')) {
    st.brunCalled = true;
    st.props.push({ kind: 'storeroom', x: w * 0.12, y: h * 0.5, hold: 0, done: false });
    world.bus.emit('act1RoomCue', { cue: st.brunIsReal ? 'act1_brun_call' : 'act1_brun_call_lure' });
  }
  if (stage === 2 && !st.letterDropped && getActiveSquadAllyId(world) === 'ilsa' && !facts.includes('act1.ilsa.letter.read')) {
    st.letterDropped = true;
    st.props.push({ kind: 'ilsa_letter', x: w * 0.42, y: h * 0.62, hold: 0, done: false });
  }
}

/** Extra elite per combat room once the batteries are dark, until the end of Stage 1-3. */
export function getAct1BatteriesExtraElites(world: World): number {
  const st = world.runtime.act1Rooms;
  if (!st?.batteriesChosen || world.runtime.stageGraph?.actId !== 'act_1_bastion') return 0;
  const stage = resolveWorldDifficultyContext(world).stageIndex;
  return stage <= ACT1_ROOM_RULES.batteriesExtraUntilStage ? ACT1_ROOM_RULES.batteriesExtraElites : 0;
}

export function isAct1BatteriesExitOpen(world: World): boolean {
  return (world.runtime.act1Rooms?.switchesCut ?? 0) >= ACT1_ROOM_RULES.switchesNeeded;
}

/** The squad chose the third exit: records it and turns on the extra elites. */
export function chooseAct1BatteriesExit(world: World, storage?: RunSaveStorageLike | null): void {
  if (world.netRole === 'client') return;
  ensureState(world).batteriesChosen = true;
  // The ally lives because the batteries went dark, not because anyone held the door: no hold bonus.
  if (world.runtime.squadAlly) world.runtime.squadAlly.preserveCooldownMult = 1;
  recordStoryFact(world, 'act1.gate.batteries', storage);
  world.bus.emit('act1RoomCue', { cue: 'act1_batteries_chosen' });
}

function isLia(world: World, e: EnemyEntity): boolean {
  return world.runtime.act1Rooms?.liaEnemyId === e.id;
}

function roomIsQuiet(world: World): boolean {
  return world.enemies.every((e) => e.dying || isLia(world, e));
}

function spawnLia(world: World, x: number, y: number): void {
  const st = ensureState(world);
  const lia = createEnemy(world.allocId(), 'feinter', { x, y }, Math.max(1, world.room.floorNumber), rngFor(world, 'lia_body'));
  lia.hp = 1;
  lia.echoName = {
    nameId: LIA_NAME_ID,
    waverRemaining: ECHO_NAME_RULES.waverSec - ECHO_NAME_RULES.waverGraceSec - 0.05,
    recognizeSec: 0,
    wavered: true,
    anchorX: x,
    anchorY: y,
  };
  world.enemies.push(lia);
  st.liaEnemyId = lia.id;
  st.liaRoomNumber = world.room.roomNumber;
}

/** Lía never times out while she wavers; she leaves only by resting or by a blow. */
function tickLia(world: World, storage?: RunSaveStorageLike | null): void {
  const st = world.runtime.act1Rooms;
  if (!st || st.liaEnemyId === null) return;
  if (st.liaRoomNumber !== world.room.roomNumber) {
    st.liaEnemyId = null;
    return;
  }
  const lia = world.enemies.find((e) => e.id === st.liaEnemyId);
  if (lia && !lia.dying && lia.echoName) {
    const patient = ECHO_NAME_RULES.waverSec - ECHO_NAME_RULES.waverGraceSec - 0.05;
    if (lia.echoName.waverRemaining > 0) lia.echoName.waverRemaining = Math.max(lia.echoName.waverRemaining, patient);
    return;
  }
  st.liaEnemyId = null;
  const rested = getNarrativeMemory(storage).restedNames.includes(LIA_NAME_ID);
  recordStoryFact(world, rested ? 'act1.lia.rested' : 'act1.lia.finished', storage);
}

function revealProps(world: World, st: Act1RoomsRunState): void {
  st.propsRevealed = true;
  for (const p of st.props) {
    if (p.kind === 'lia_door') {
      st.liaVoiceTimer = 0;
      st.liaVoicesLeft = ACT1_ROOM_RULES.liaVoiceRepeats;
    }
    if (p.kind === 'battery_switch') world.bus.emit('act1RoomCue', { cue: 'act1_battery_seen' });
  }
}

function placeLiaPlate(world: World, door: Act1Prop, storage?: RunSaveStorageLike | null): void {
  if (getNarrativeMemory(storage).knownNames.includes(LIA_NAME_ID)) return;
  const names = ensureEchoNamesRunState(world);
  if (names.plate) return;
  names.plate = { nameId: LIA_NAME_ID, x: world.room.width * 0.55, y: door.y + 60 };
}

function useProp(world: World, st: Act1RoomsRunState, p: Act1Prop, storage?: RunSaveStorageLike | null): void {
  const ui = getPalette(world.room.biomeId).ui;
  p.done = true;
  if (p.kind === 'lia_door') {
    st.liaVoicesLeft = 0;
    spawnLia(world, p.x - 40, p.y + 10);
  } else if (p.kind === 'battery_switch') {
    st.switchesCut = Math.min(ACT1_ROOM_RULES.switchesNeeded, st.switchesCut + 1);
    world.spawnFloatingText(p.x, p.y - 30, `${ACT1_TEXTS.batteryCut} ${st.switchesCut}/${ACT1_ROOM_RULES.switchesNeeded}`, ui, 'callout', 1.05);
  } else if (p.kind === 'ilsa_letter') {
    recordStoryFact(world, 'act1.ilsa.letter.read', storage);
    ACT1_TEXTS.ilsaLetter.forEach((line, i) => {
      world.spawnFloatingText(world.room.width * 0.5, world.room.height * 0.36 + i * 22, line, ui, 'callout', 0.95);
    });
  } else if (st.brunIsReal) {
    recordStoryFact(world, 'act1.brun.saved', storage);
    world.pickups.push(createPickup(world.allocId(), 'vitality', p.x + 40, p.y, 0, 0, 1));
  } else {
    recordStoryFact(world, 'act1.brun.lure', storage);
    const rng = rngFor(world, 'lure');
    const floor = Math.max(1, world.room.floorNumber);
    world.enemies.push(createEnemy(world.allocId(), 'resonante_portavoz', { x: p.x + 30, y: p.y }, floor, rng));
    for (let i = 0; i < ACT1_ROOM_RULES.lureExtraEnemies; i++) {
      world.enemies.push(createEnemy(world.allocId(), 'swarmer', { x: p.x + 70, y: p.y - 50 + i * 100 }, floor, rng));
    }
  }
}

function holdSecFor(kind: Act1PropKind): number {
  if (kind === 'lia_door') return ACT1_ROOM_RULES.doorOpenSec;
  if (kind === 'battery_switch') return ACT1_ROOM_RULES.batterySwitchSec;
  if (kind === 'storeroom') return ACT1_ROOM_RULES.storeroomSec;
  return 0;
}

/** Solo tick: reveals the room's props once it is clear, then lets the squad use them by standing close. */
export function updateAct1RoomsSystem(world: World, dt: number, storage?: RunSaveStorageLike | null): void {
  const st = world.runtime.act1Rooms;
  if (!st || dt <= 0 || world.netRole !== 'solo') return;
  tickLia(world, storage);
  if (st.props.length === 0 || !world.room.exitGate.unlocked) return;
  if (!st.propsRevealed) revealProps(world, st);

  for (const p of st.props) {
    if (p.done) continue;
    if (p.kind === 'lia_door') {
      placeLiaPlate(world, p, storage);
      if (st.liaVoicesLeft > 0) {
        st.liaVoiceTimer -= dt;
        if (st.liaVoiceTimer <= 0) {
          st.liaVoiceTimer = ACT1_ROOM_RULES.liaVoiceIntervalSec;
          st.liaVoicesLeft -= 1;
          world.spawnFloatingText(p.x, p.y - 34, `${ACT1_TEXTS.liaSpeakerLabel}: ${ACT1_TEXTS.liaVoice}`, getPalette(world.room.biomeId).ui, 'callout', 1.0);
        }
      }
    }
    const near = world.playersInCircle(p.x, p.y, ACT1_ROOM_RULES.propReachPx).length > 0;
    if (p.kind === 'storeroom' && !st.brunIsReal) {
      if (world.playersInCircle(p.x, p.y, ACT1_ROOM_RULES.lureTriggerPx).length > 0) useProp(world, st, p, storage);
      continue;
    }
    p.hold = near && roomIsQuiet(world) ? p.hold + dt : 0;
    if (near && p.hold >= holdSecFor(p.kind)) useProp(world, st, p, storage);
  }
}
