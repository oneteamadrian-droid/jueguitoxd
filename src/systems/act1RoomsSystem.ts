/**
 * Act 1 recorded rooms (order 6): the night of the Bastion told through four places.
 * - Lía: a sealed door in the 2nd or 3rd combat room of Stage 1-1 repeats the same three words. Her plate always
 *   lies in that room. Opening the door shows a Name that already wavers and never runs out of time: recognize
 *   her (with the plate) or finish her. Leaving her there brings her back next run.
 * - Brun: entering the first combat room of Stage 1-2, a corporal calls for help. The seed decides whether he is
 *   real or a Portavoz with his voice and no breath (`radioCommsCatalog`). The storeroom heals or ambushes.
 * - Batteries: two switches (Stage 1-1 rooms 1-3 and Stage 1-2 rooms 1-2) open the third exit of the gate.
 * - Ilsa's letter: with Ilsa in the squad, the first cleared combat room of Stage 1-2 drops it.
 * Props are keyed per room (`${stage}:${nodeId}`), placed safely via `findSafeArenaPosition`, and survive revisits
 * and suspend-saves. Solo only for now: in co-op the stages play as before. Every roll uses its own `SeededRng`.
 */
import { resolveWorldDifficultyContext } from '../core/difficultyCurve';
import { recordStoryFact } from '../core/narrative/storyFacts';
import type { RunSaveStorageLike } from '../core/save/runSaveTypes';
import { getNarrativeMemory } from '../core/save/worldSaveStore';
import type { EnemyEntity } from '../core/types';
import type { World } from '../core/World';
import { findSafeArenaPosition } from '../core/world/worldGeometry';
import { ACT1_ROOM_RULES, ACT1_TEXTS, type Act1PropKind } from '../data/act1Rooms';
import { ECHO_NAME_RULES } from '../data/echoNames';
import { isPeacefulStageNodeKind } from '../data/expeditionStages';
import { getPalette } from '../data/visualPalette';
import { SeededRng } from '../engine/SeededRng';
import { createEnemy } from '../entities/Enemy';
import { createPickup } from '../entities/Pickup';
import {
  createAct1RoomsRunState,
  sanitizeAct1RoomsRunState,
  serializeAct1RoomsRunState,
  type Act1LetterOverlayState,
  type Act1Prop,
  type Act1RoomBounds,
  type Act1RoomState,
  type Act1RoomsRunState,
} from './act1RoomsPersistence';
import { hasBeatingCorpses } from './corpseRising';
import { ensureEchoNamesRunState } from './echoNamesSystem';
import { isAllyInAct1Squad } from './squadRosterSystem';
import { getActiveSectorLookup } from './worldRegionCollision';

export {
  createAct1RoomsRunState,
  sanitizeAct1RoomsRunState,
  serializeAct1RoomsRunState,
  type Act1LetterOverlayState,
  type Act1Prop,
  type Act1RoomBounds,
  type Act1RoomState,
  type Act1RoomsRunState,
};

const LIA_NAME_ID = 'lia_estevez' as const;
/** Minimum readability window for Lía's spoken callout (>= 2.5 s, fits inside the 4 s repeat interval). */
export const LIA_VOICE_VISIBLE_SEC = 2.8;

function rngFor(world: World, key: string): SeededRng {
  return new SeededRng(`${world.seed.trim().toUpperCase()}:act1_rooms:${key}`);
}

/** Stable room identity unique across stages (`${stage}:${nodeId}`). */
export function getAct1RoomKey(world: World): string | null {
  const graph = world.runtime.stageGraph;
  const nodeId = graph?.currentNodeId || world.route.currentNodeId || world.room.routeNodeId || '';
  if (!nodeId) return null;
  const stage = graph?.stageIndex ?? resolveWorldDifficultyContext(world).stageIndex;
  return `${stage}:${nodeId}`;
}

function isAct1RoomsActive(world: World): boolean {
  if (world.netRole === 'client') return false;
  if (world.room.isBossRoom || world.room.isBonusRoom) return false;
  if (world.runtime.cityHub || world.runtime.campaignCtx?.isHubMode) return false;
  const graph = world.runtime.stageGraph;
  if (graph?.actId !== 'act_1_bastion') return false;
  const node = graph.nodes[graph.currentNodeId];
  if (node && isPeacefulStageNodeKind(node.kind)) return false;
  return true;
}

function isRenderableAct1Room(world: World): boolean {
  if (world.room.isBossRoom || world.room.isBonusRoom) return false;
  if (world.runtime.cityHub || world.runtime.campaignCtx?.isHubMode) return false;
  const graph = world.runtime.stageGraph;
  if (graph) {
    if (graph.actId !== 'act_1_bastion') return false;
    const node = graph.nodes[graph.currentNodeId];
    if (node && isPeacefulStageNodeKind(node.kind)) return false;
  }
  return true;
}

function getActiveRoomEntry(world: World, strictAct1 = true): Act1RoomState | null {
  const st = world.runtime.act1Rooms;
  if (!st) return null;
  if (strictAct1 ? !isAct1RoomsActive(world) : !isRenderableAct1Room(world)) return null;
  const key = getAct1RoomKey(world);
  if (!key) return null;
  return st.rooms[key] ?? null;
}

export function getActiveAct1RoomProps(world: World): readonly Act1Prop[] {
  return getActiveRoomEntry(world, false)?.props ?? [];
}

export function areActiveAct1PropsRevealed(world: World): boolean {
  return Boolean(getActiveRoomEntry(world, false)?.revealed);
}

export function getActiveAct1LetterState(world: World): Act1LetterOverlayState | null {
  const sec = world.runtime.act1Rooms?.activeLetterSec ?? 0;
  if (sec <= 0) return null;
  return {
    lines: ACT1_TEXTS.ilsaLetter,
    remainingSec: sec,
    durationSec: ACT1_ROOM_RULES.letterReadSec,
  };
}

function ensureState(world: World): Act1RoomsRunState {
  return (world.runtime.act1Rooms ??= createAct1RoomsRunState(world.seed));
}

/** Maps that already have the object on a node of their own: the prop is that object, not a second one. */
const NODES_BY_KIND: Partial<Record<Act1PropKind, readonly string[]>> = {
  lia_door: ['bastion_b1_lia_door'],
  battery_switch: ['bastion_b2_battery_switch_1', 'bastion_b3_battery_switch_2'],
  storeroom: ['bastion_b2_brun_storeroom'],
};

function placeSafeProp(world: World, kind: Act1PropKind, targetX: number, targetY: number, radius: number): Act1Prop {
  const node = getActiveSectorLookup(world)?.sector.interactables.find((n) => NODES_BY_KIND[kind]?.includes(n.nodeId));
  if (node) return { kind, x: node.x, y: node.y, hold: 0, done: false };
  const pos = findSafeArenaPosition(world.room, targetX, targetY, radius, world.room.playerSpawn);
  return { kind, x: pos.x, y: pos.y, hold: 0, done: false };
}

/** Called once per freshly spawned combat room: decides which props this room holds. */
export function onAct1CombatRoomSpawned(world: World, storage?: RunSaveStorageLike | null): void {
  if (!isAct1RoomsActive(world)) return;
  const roomKey = getAct1RoomKey(world);
  if (!roomKey) return;
  const st = ensureState(world);
  if (st.countedRoomKeys.includes(roomKey)) return;

  st.countedRoomKeys.push(roomKey);
  const stage = world.runtime.stageGraph?.stageIndex ?? resolveWorldDifficultyContext(world).stageIndex;
  const ordinal = (st.combatRoomsByStage[String(stage)] ?? 0) + 1;
  st.combatRoomsByStage[String(stage)] = ordinal;
  const memory = getNarrativeMemory(storage);
  const { width: w, height: h } = world.room;
  const facts = memory.facts;
  const props: Act1Prop[] = [];

  if (stage === 1 && ordinal === st.liaRoom && !facts.includes('act1.lia.rested') && !facts.includes('act1.lia.finished')) {
    props.push(placeSafeProp(world, 'lia_door', w * 0.86, h * 0.3, 28));
  }
  const scheduledBattery = (stage === 1 && ordinal === st.batteryRoomStage1) || (stage === 2 && ordinal === st.batteryRoomStage2);
  const retryBattery = st.legacyBatteryRetry && (stage === 1 || stage === 2);
  if ((scheduledBattery || retryBattery) && st.switchesCut < ACT1_ROOM_RULES.switchesNeeded) {
    if (!scheduledBattery) st.legacyBatteryRetry = false;
    props.push(placeSafeProp(world, 'battery_switch', w * 0.5, h * 0.16, 24));
  }
  const scheduledBrun = stage === 2 && ordinal === 1 && !st.brunCalled;
  const retryBrun = st.legacyBrunRetry && stage >= 2;
  if ((scheduledBrun || retryBrun) && !facts.includes('act1.brun.saved') && !facts.includes('act1.brun.lure')) {
    st.brunCalled = true;
    st.legacyBrunRetry = false;
    props.push(placeSafeProp(world, 'storeroom', w * 0.12, h * 0.5, 28));
    world.bus.emit('act1RoomCue', { cue: st.brunIsReal ? 'act1_brun_call' : 'act1_brun_call_lure' });
  }
  const wantsLetter = (!st.letterDropped || st.legacyLetterRetry) && stage >= 2;
  if (wantsLetter && isAllyInAct1Squad(world, 'ilsa', storage) && !facts.includes('act1.ilsa.letter.read')) {
    st.letterDropped = true;
    st.legacyLetterRetry = false;
    props.push(placeSafeProp(world, 'ilsa_letter', w * 0.42, h * 0.62, 20));
  }

  if (props.length > 0) {
    st.rooms[roomKey] = { props, revealed: false };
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
  return !hasBeatingCorpses(world) && world.enemies.every((e) => e.dying || isLia(world, e));
}

function spawnLia(world: World, x: number, y: number): void {
  const st = ensureState(world);
  const pos = findSafeArenaPosition(world.room, x, y, 22, world.room.playerSpawn);
  const lia = createEnemy(world.allocId(), 'feinter', pos, Math.max(1, world.room.floorNumber), rngFor(world, 'lia_body'));
  lia.hp = 1;
  lia.faction = 'levantado';
  lia.echoName = {
    nameId: LIA_NAME_ID,
    waverRemaining: ECHO_NAME_RULES.waverSec - ECHO_NAME_RULES.waverGraceSec - 0.05,
    recognizeSec: 0,
    wavered: true,
    anchorX: pos.x,
    anchorY: pos.y,
  };
  world.enemies.push(lia);
  st.liaEnemyId = lia.id;
  st.liaRoomKey = getAct1RoomKey(world);
}

/** Lía never times out while she wavers; she leaves only by resting or by a blow. */
function tickLia(world: World, storage?: RunSaveStorageLike | null): void {
  const st = world.runtime.act1Rooms;
  if (!st || st.liaEnemyId === null) return;
  if (st.liaRoomKey !== getAct1RoomKey(world)) {
    st.liaEnemyId = null;
    st.liaRoomKey = null;
    return;
  }
  const lia = world.enemies.find((e) => e.id === st.liaEnemyId);
  if (lia && !lia.dying && lia.echoName) {
    const patient = ECHO_NAME_RULES.waverSec - ECHO_NAME_RULES.waverGraceSec - 0.05;
    if (lia.echoName.waverRemaining > 0) lia.echoName.waverRemaining = Math.max(lia.echoName.waverRemaining, patient);
    return;
  }
  st.liaEnemyId = null;
  st.liaRoomKey = null;
  const rested = getNarrativeMemory(storage).restedNames.includes(LIA_NAME_ID);
  recordStoryFact(world, rested ? 'act1.lia.rested' : 'act1.lia.finished', storage);
}

function revealProps(world: World, st: Act1RoomsRunState, roomEntry: Act1RoomState): void {
  roomEntry.revealed = true;
  for (const p of roomEntry.props) {
    if (p.done) continue;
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
  const pos = findSafeArenaPosition(world.room, world.room.width * 0.55, door.y + 60, 22, world.room.playerSpawn);
  names.plate = { nameId: LIA_NAME_ID, x: pos.x, y: pos.y };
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
    st.activeLetterSec = ACT1_ROOM_RULES.letterReadSec;
  } else if (st.brunIsReal) {
    recordStoryFact(world, 'act1.brun.saved', storage);
    const pos = findSafeArenaPosition(world.room, p.x + 40, p.y, 18, world.room.playerSpawn);
    world.pickups.push(createPickup(world.allocId(), 'vitality', pos.x, pos.y, 0, 0, 1));
  } else {
    recordStoryFact(world, 'act1.brun.lure', storage);
    const rng = rngFor(world, 'lure');
    const floor = Math.max(1, world.room.floorNumber);
    const leadPos = findSafeArenaPosition(world.room, p.x + 30, p.y, 22, world.room.playerSpawn);
    world.enemies.push(createEnemy(world.allocId(), 'resonante_portavoz', leadPos, floor, rng));
    for (let i = 0; i < ACT1_ROOM_RULES.lureExtraEnemies; i++) {
      const addPos = findSafeArenaPosition(world.room, p.x + 70, p.y - 50 + i * 100, 20, leadPos);
      world.enemies.push(createEnemy(world.allocId(), 'swarmer', addPos, floor, rng));
    }
  }
}

function holdSecFor(kind: Act1PropKind): number {
  if (kind === 'lia_door') return ACT1_ROOM_RULES.doorOpenSec;
  if (kind === 'battery_switch') return ACT1_ROOM_RULES.batterySwitchSec;
  if (kind === 'storeroom') return ACT1_ROOM_RULES.storeroomSec;
  return 0;
}

/** Host/solo tick: advances letter timer, reveals active room's props once clear, and lets the squad interact. */
export function updateAct1RoomsSystem(world: World, dt: number, storage?: RunSaveStorageLike | null): void {
  const st = world.runtime.act1Rooms;
  if (!st || dt <= 0 || world.netRole === 'client') return;
  if (st.activeLetterSec > 0) {
    st.activeLetterSec = Math.max(0, st.activeLetterSec - dt);
  }
  tickLia(world, storage);
  const roomEntry = getActiveRoomEntry(world, true);
  if (!roomEntry || roomEntry.props.length === 0 || !world.room.exitGate.unlocked) return;
  if (!roomEntry.revealed) revealProps(world, st, roomEntry);

  for (const p of roomEntry.props) {
    if (p.done) continue;
    if (p.kind === 'lia_door') {
      placeLiaPlate(world, p, storage);
      if (st.liaVoicesLeft > 0) {
        st.liaVoiceTimer -= dt;
        if (st.liaVoiceTimer <= 0) {
          st.liaVoiceTimer = ACT1_ROOM_RULES.liaVoiceIntervalSec;
          st.liaVoicesLeft -= 1;
          world.spawnFloatingText(
            p.x,
            p.y - 34,
            `${ACT1_TEXTS.liaSpeakerLabel}: ${ACT1_TEXTS.liaVoice}`,
            getPalette(world.room.biomeId).ui,
            'callout',
            1.0,
            0,
            LIA_VOICE_VISIBLE_SEC,
          );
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
