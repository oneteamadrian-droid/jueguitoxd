/**
 * Act 1 Antesala ORDEN 9, Centinela Dual Climax Ending & Military Silence (`act1MontesSystem.ts`).
 * Pure headless TypeScript (zero DOM, zero Math.random).
 */
import { hasStoryFact, recordStoryFact } from '../core/narrative/storyFacts';
import type { RunSaveStorageLike } from '../core/save/runSaveTypes';
import { getNarrativeMemory } from '../core/save/worldSaveStore';
import type { EnemyEntity, PlayerEntity } from '../core/types';
import type { World } from '../core/World';
import { findSafeArenaPosition } from '../core/world/worldGeometry';
import { getWorldRegionById } from '../core/worldRegion/ldtkLoader';
import {
  ACT1_MONTES_RULES,
  ANTESALA_SECTOR_ID,
  CENTINELA_FINISH_EXCHANGE,
  CENTINELA_RELIEF_EXCHANGE,
  CENTINELA_ZONE_ID,
  NUCLEO_SECTOR_ID,
  ORDER_9_NODE_ID,
  ORDER_9_PLAQUE_TEXT,
  type Act1MontesRuntimeState,
  type MontesDialogueBeat,
} from '../data/act1CentinelaData';
import { getPalette } from '../data/visualPalette';
import { clearAfflictions, standDown } from './echoWavering';
import { noteStoryVoice } from './story/storyLinePlayer';

export * from '../data/act1CentinelaData';

export interface Order9ExamineResult {
  readonly ok: boolean;
  readonly text: string;
  readonly newlyRecorded: boolean;
}

export interface CentinelaEndingResult {
  readonly ok: boolean;
  readonly reason?: 'montes_unknown' | 'client_readonly' | 'already_resolved';
  readonly exchange: readonly MontesDialogueBeat[];
}

export function createAct1MontesRuntimeState(): Act1MontesRuntimeState {
  return {
    antechamberHushActive: false,
    plaque: null,
    plaqueVisibleTimer: 0,
    defeatThreshold: null,
    climaxOutcome: null,
    activeExchange: null,
    emittedExchangeLines: [],
    wallLampsExtinguished: false,
    militarySilenceActive: false,
    suppressSirens: false,
    suppressRadioChatter: false,
    suppressNoiseSpawns: false,
    windOnlyAmbience: false,
  };
}

export function ensureAct1MontesState(world: World): Act1MontesRuntimeState {
  return (world.runtime.act1Montes ??= createAct1MontesRuntimeState());
}

function isAct1CentinelaContext(world: World): boolean {
  return Boolean(
    world.runtime.act1Montes ||
    world.runtime.stageGraph?.actId === 'act_1_bastion' ||
    world.runtime.worldRegion?.regionId === 'bastionAct1' ||
    world.runtime.campaignCtx?.actId === 'act_1_bastion' ||
    world.room.routeNodeId === NUCLEO_SECTOR_ID,
  );
}

/** The plaque sits on its LDtk node; stage-grid runs have no node and keep the point by the far wall. */
function resolveOrder9PlaquePosition(world: World): { x: number; y: number } {
  const wr = world.runtime.worldRegion;
  const sector = wr ? getWorldRegionById(wr.regionId)?.sectorById[wr.activeSectorId] : undefined;
  const node = sector?.interactables.find((n) => n.nodeId === ORDER_9_NODE_ID);
  return node ?? findSafeArenaPosition(world.room, world.room.width * 0.5, world.room.height * 0.2, 24, world.room.playerSpawn);
}

/** Entering `bastion_b4_antesala_monolito`: silences music/radio and places the concrete Order 9 plaque (host/solo only). */
export function enterAntesalaMonolito(world: World, storage?: RunSaveStorageLike | null): Act1MontesRuntimeState {
  const st = ensureAct1MontesState(world);
  if (world.netRole === 'client') return st;
  const pos = resolveOrder9PlaquePosition(world);
  st.antechamberHushActive = true;
  st.plaque = {
    x: pos.x,
    y: pos.y,
    examined: hasStoryFact(getNarrativeMemory(storage), 'act1.montes.known'),
    holdSec: 0,
    text: ORDER_9_PLAQUE_TEXT,
  };
  world.bus.emit('act1RoomCue', { cue: 'act1_antesala_hush' });
  world.bus.emit('act1MilitarySilenceChanged', { active: true, source: 'antechamber' });
  return st;
}

export function leaveAntesalaMonolito(world: World): void {
  const st = world.runtime.act1Montes;
  if (!st || !st.antechamberHushActive) return;
  st.antechamberHushActive = false;
  st.plaque = null;
  if (!st.militarySilenceActive) world.bus.emit('act1MilitarySilenceChanged', { active: false, source: 'antechamber' });
}

export function isAntechamberHushActive(world: World): boolean {
  return Boolean(world.runtime.act1Montes?.antechamberHushActive);
}

/** Examines the concrete wall plaque in Antesala, revealing Order 9 and recording `act1.montes.known`. */
export function examineOrder9Plaque(world: World, storage?: RunSaveStorageLike | null): Order9ExamineResult {
  if (world.netRole === 'client') return { ok: false, text: ORDER_9_PLAQUE_TEXT, newlyRecorded: false };
  const st = ensureAct1MontesState(world);
  const hadFact = hasStoryFact(getNarrativeMemory(storage), 'act1.montes.known');
  recordStoryFact(world, 'act1.montes.known', storage);
  if (st.plaque) {
    st.plaque.examined = true;
    st.plaque.holdSec = ACT1_MONTES_RULES.plaqueHoldSec;
  }
  st.plaqueVisibleTimer = ACT1_MONTES_RULES.plaqueVisibleSec;
  world.spawnFloatingText(
    st.plaque?.x ?? world.player.x,
    (st.plaque?.y ?? world.player.y) - 28,
    ORDER_9_PLAQUE_TEXT,
    getPalette(world.room.biomeId).ui,
    'callout',
    0.96,
    0,
    5.0,
  );
  world.bus.emit('act1RoomCue', { cue: 'act1_order9_read' });
  return { ok: true, text: ORDER_9_PLAQUE_TEXT, newlyRecorded: !hadFact };
}

export function canRelieveCentinela(world: World, storage?: RunSaveStorageLike | null): boolean {
  return world.netRole !== 'client' && hasStoryFact(getNarrativeMemory(storage), 'act1.montes.known');
}

export function isCentinelaInDefeatThreshold(world: World, boss?: EnemyEntity | null): boolean {
  const th = world.runtime.act1Montes?.defeatThreshold;
  return Boolean(th && (!boss || th.bossId === boss.id));
}

export function isCentinelaThresholdGraceActive(world: World, boss: EnemyEntity): boolean {
  const th = world.runtime.act1Montes?.defeatThreshold;
  // Nothing decides for the player while the key to relieve is held: gear also strikes on its own.
  return Boolean(th && th.bossId === boss.id && (th.graceRemainingSec > 0 || th.reliefHoldSec > 0));
}

function emitExchangeBeat(world: World, st: Act1MontesRuntimeState, beat: MontesDialogueBeat): void {
  st.emittedExchangeLines.push(beat);
  noteStoryVoice(world, beat.speaker, beat.text);
  world.encounter.bossTaunt = beat.text;
  world.encounter.bossTauntTimer = Math.max(2.2, beat.pauseAfterSec + 0.8);
  world.bus.emit('centinelaVoiceLine', {
    speaker: beat.speaker,
    breath: beat.breath,
    text: beat.text,
    phase: 'ending',
    pauseSec: beat.pauseAfterSec,
  });
}

function beginExchange(world: World, st: Act1MontesRuntimeState, ending: 'relieved' | 'finished', beats: readonly MontesDialogueBeat[]): void {
  st.emittedExchangeLines = [];
  st.activeExchange = { ending, beatIndex: 0, beatTimerSec: beats[0]?.pauseAfterSec ?? 0, completed: beats.length <= 1 };
  if (beats[0]) emitExchangeBeat(world, st, beats[0]);
}

/** Activates Military Silence immediately after either Centinela ending until returning to Amarra. */
export function activateMilitarySilence(world: World, source: 'relieved' | 'finished' = 'relieved'): void {
  const st = ensureAct1MontesState(world);
  st.militarySilenceActive = true;
  st.suppressSirens = true;
  st.suppressRadioChatter = true;
  st.suppressNoiseSpawns = true;
  st.windOnlyAmbience = true;
  world.bus.emit('act1RoomCue', { cue: 'act1_military_silence' });
  world.bus.emit('act1MilitarySilenceChanged', { active: true, source });
}

export function isMilitarySilenceActive(world: World): boolean {
  return Boolean(world.runtime.act1Montes?.militarySilenceActive);
}

export function isRadioSuppressedByMontes(world: World): boolean {
  const st = world.runtime.act1Montes;
  return Boolean(st?.militarySilenceActive || st?.antechamberHushActive);
}

export function shouldSuppressNoiseSpawns(world: World): boolean {
  return isMilitarySilenceActive(world);
}

export function shouldSuppressSirens(world: World): boolean {
  const st = world.runtime.act1Montes;
  return Boolean(st?.militarySilenceActive || st?.antechamberHushActive);
}

/** Clears Military Silence upon returning to Amarra (City-Hub). */
export function clearMilitarySilence(world: World): void {
  const st = world.runtime.act1Montes;
  if (!st) return;
  const wasActive = st.militarySilenceActive || st.antechamberHushActive;
  st.climaxOutcome = null;
  st.antechamberHushActive = false;
  st.militarySilenceActive = false;
  st.suppressSirens = false;
  st.suppressRadioChatter = false;
  st.suppressNoiseSpawns = false;
  st.windOnlyAmbience = false;
  if (wasActive) world.bus.emit('act1MilitarySilenceChanged', { active: false, source: 'amarra_return' });
}

/** Cierre A — Relevarla (`act1.montes.relieved`): requires `act1.montes.known`. */
export function tryRelieveCentinela(world: World, boss: EnemyEntity, storage?: RunSaveStorageLike | null): CentinelaEndingResult {
  if (world.netRole === 'client') return { ok: false, reason: 'client_readonly', exchange: [] };
  if (!hasStoryFact(getNarrativeMemory(storage), 'act1.montes.known')) {
    return { ok: false, reason: 'montes_unknown', exchange: [] };
  }
  const st = ensureAct1MontesState(world);
  if (st.climaxOutcome !== null) return { ok: false, reason: 'already_resolved', exchange: [] };
  st.climaxOutcome = 'relieved';
  st.defeatThreshold = null;
  st.wallLampsExtinguished = true;
  standDown(world, boss);
  clearAfflictions(boss);
  const idx = world.enemies.indexOf(boss);
  if (idx >= 0) world.enemies.splice(idx, 1);
  world.route.bossesDefeated += 1;
  world.room.exitGate.unlocked = true;
  recordStoryFact(world, 'act1.montes.relieved', storage);
  recordStoryFact(world, 'act1.boss.defeated', storage);
  beginExchange(world, st, 'relieved', CENTINELA_RELIEF_EXCHANGE);
  world.bus.emit('wallLampsExtinguishWave', {
    x: boss.x,
    y: boss.y,
    wallLengthKm: ACT1_MONTES_RULES.wallLengthKm,
    lampCount: ACT1_MONTES_RULES.wallLampCount,
  });
  activateMilitarySilence(world, 'relieved');
  // Inside the connected Bastión the encounter zone closes itself and announces the clear exactly once.
  if (world.runtime.worldRegion?.activeEncounterZoneId !== CENTINELA_ZONE_ID) {
    world.bus.emit('roomCleared', { roomNumber: world.room.roomNumber, floorNumber: world.room.floorNumber, isBossRoom: true });
  }
  return { ok: true, exchange: CENTINELA_RELIEF_EXCHANGE };
}

/** Cierre B — Rematarla (`act1.montes.finished`): Montes's final line + Kael's report and Military Silence. */
export function finishCentinela(world: World, boss: EnemyEntity, storage?: RunSaveStorageLike | null): CentinelaEndingResult {
  if (world.netRole === 'client') return { ok: false, reason: 'client_readonly', exchange: [] };
  const st = ensureAct1MontesState(world);
  if (st.climaxOutcome !== null) return { ok: false, reason: 'already_resolved', exchange: [] };
  st.climaxOutcome = 'finished';
  st.defeatThreshold = null;
  recordStoryFact(world, 'act1.montes.finished', storage);
  recordStoryFact(world, 'act1.boss.defeated', storage);
  beginExchange(world, st, 'finished', CENTINELA_FINISH_EXCHANGE);
  activateMilitarySilence(world, 'finished');
  void boss;
  return { ok: true, exchange: CENTINELA_FINISH_EXCHANGE };
}

/** Holds Centinela at 1 HP when `act1.montes.known` is recorded so the player may hold relief or strike to finish. */
export function tryHoldCentinelaDefeatThreshold(world: World, boss: EnemyEntity, storage?: RunSaveStorageLike | null): boolean {
  if (!boss.isBoss || boss.bossArchetype !== 'iron_warden' || world.netRole === 'client') return false;
  const st = world.runtime.act1Montes;
  if (st?.climaxOutcome !== null && st?.climaxOutcome !== undefined) return false;
  if (st?.defeatThreshold && st.defeatThreshold.bossId === boss.id) {
    if (st.defeatThreshold.graceRemainingSec > 0) {
      boss.hp = 1;
      return true;
    }
    finishCentinela(world, boss, storage);
    return false;
  }
  if (canRelieveCentinela(world, storage)) {
    const active = ensureAct1MontesState(world);
    boss.hp = 1;
    standDown(world, boss);
    clearAfflictions(boss);
    boss.vx = 0;
    boss.vy = 0;
    active.defeatThreshold = {
      bossId: boss.id,
      canRelieve: true,
      graceRemainingSec: ACT1_MONTES_RULES.thresholdGraceSec,
      reliefHoldSec: 0,
      reliefRequiredSec: ACT1_MONTES_RULES.reliefHoldSec,
      heldThisTick: false,
      anchorX: boss.x,
      anchorY: boss.y,
    };
    return true;
  }
  if (isAct1CentinelaContext(world)) finishCentinela(world, boss, storage);
  return false;
}

export function trackCentinelaReliefInput(world: World, player: PlayerEntity, interactHeld: boolean): boolean {
  const th = world.runtime.act1Montes?.defeatThreshold;
  if (!th || !th.canRelieve) return false;
  if (Math.hypot(player.x - th.anchorX, player.y - th.anchorY) > ACT1_MONTES_RULES.reliefRangePx) return false;
  if (interactHeld) th.heldThisTick = true;
  return true;
}

/** Per-frame tick for Antesala plaque proximity, defeat threshold relief hold, and dialogue pauses. */
export function updateAct1MontesSystem(world: World, dt: number, storage?: RunSaveStorageLike | null): void {
  const st = world.runtime.act1Montes;
  if (!st || dt <= 0 || world.netRole === 'client') return;
  if (st.plaqueVisibleTimer > 0) st.plaqueVisibleTimer = Math.max(0, st.plaqueVisibleTimer - dt);
  if (st.antechamberHushActive && st.plaque && !st.plaque.examined) {
    const near = world.playersInCircle(st.plaque.x, st.plaque.y, ACT1_MONTES_RULES.plaqueReachPx).length > 0;
    st.plaque.holdSec = near ? st.plaque.holdSec + dt : 0;
    if (near && st.plaque.holdSec >= ACT1_MONTES_RULES.plaqueHoldSec) examineOrder9Plaque(world, storage);
  }
  const th = st.defeatThreshold;
  if (th) {
    const boss = world.enemies.find((e) => e.id === th.bossId && !e.dying);
    if (!boss) st.defeatThreshold = null;
    else {
      boss.x = th.anchorX;
      boss.y = th.anchorY;
      boss.vx = 0;
      boss.vy = 0;
      clearAfflictions(boss);
      if (th.graceRemainingSec > 0) th.graceRemainingSec = Math.max(0, th.graceRemainingSec - dt);
      if (th.heldThisTick) {
        th.reliefHoldSec += dt;
        th.heldThisTick = false;
        if (th.reliefHoldSec >= th.reliefRequiredSec) tryRelieveCentinela(world, boss, storage);
      } else th.reliefHoldSec = 0;
    }
  }
  const ex = st.activeExchange;
  if (ex && !ex.completed) {
    const beats = ex.ending === 'relieved' ? CENTINELA_RELIEF_EXCHANGE : CENTINELA_FINISH_EXCHANGE;
    ex.beatTimerSec -= dt;
    if (ex.beatTimerSec <= 0) {
      ex.beatIndex += 1;
      const next = beats[ex.beatIndex];
      if (next) {
        emitExchangeBeat(world, st, next);
        ex.beatTimerSec = next.pauseAfterSec;
      } else ex.completed = true;
    }
  }
}
