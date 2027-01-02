/**
 * Host -> Guest Act 1 Co-op Narrative Synchronization (`narrativeNetSync.ts`).
 * Host decides; guests experience as squad:
 * - `buildNetNarrativeSnapshot` reads live host state (pure, deterministic, omits empty fields).
 * - `applyNetNarrativeSnapshot` hydrates read-only client presentation idempotently and NEVER writes
 *   `NarrativeMemory`, `StoryFactId`, or persistent saves.
 */
import type { RadioSpeakerId } from '../../data/radioCommsCatalog';
import { createLampPanel, type LampState, type RoomLightKind } from '../../data/roomLight';
import type { SceneId, ScenePresentationMode, SceneStageMode } from '../../data/scenes';
import { SQUAD_BREACH_DECISION, type SquadAllyId } from '../../data/squadAllies';
import { ORDER_9_PLAQUE_TEXT } from '../../data/act1CentinelaData';
import type { TruceHold } from '../factionTypes';
import {
  applyReplicatedSceneSnapshot, getActiveSceneStepIndex, getSceneSnapshot, getStageNow, IDLE_SCENE_SNAPSHOT, mirrorStage, type StageNow, type SceneSnapshot,
} from '../narrative/sceneDirector';
import { hasStoryFact } from '../narrative/storyFacts';
import { getNarrativeMemory } from '../save/worldSaveStore';
import type { World } from '../World';
import { createAct1MontesRuntimeState } from '../../systems/act1MontesSystem';
import { ensureDecisionWorldState } from '../../systems/decisionNodeRuntime';
import { applyReplicatedGateStandoff, GATE_SCENE_TEXTS, getGateSceneState, type GateStagePhase } from '../../systems/gateSceneSystem';
import { createReyesRunState, type ReyesPhase } from '../../systems/reyesState';
import { getStoryFigures, getStoryMarkers, getStoryPlaces, mirrorStoryFloor, type SharedStoryFloor } from '../../systems/story/storyBeatDriver';
import { getStorySpeaker } from '../../systems/story/storyLinePlayer';
import { getActiveStoryRoomInstance } from '../../systems/storyRoomPlacement';
import { createTruceRunState, type TruceOutcome, type TrucePhase } from '../../systems/truceState';
import { createYharaRunState, type YharaPhase } from '../../systems/yharaState';

export interface NetActiveSceneSnapshot {
  /** A staged scene: with its name, its shots and its clock a guest works out the same picture. */
  stage?: StageNow; name?: string; who?: string; asks?: string;
  sceneId: SceneId; mode: ScenePresentationMode; stageMode?: SceneStageMode;
  lineIndex: number; lineId?: string; speaker?: RadioSpeakerId; text?: string;
  breath?: 'R' | 'S'; stealthEcho?: boolean; lightLevel?: number;
  inSilence?: boolean; knocked?: boolean; skippable: boolean;
}

export interface NetTruceHeldActor {
  id: number; faceX: number; faceY: number; gesture: TruceHold['gesture']; unarmed: boolean; fade: number;
}

export interface NetNarrativeSnapshot {
  /** Marks of the scenes on the floor, and who stands there. */
  storyFloor?: SharedStoryFloor;
  /** Who says the line that is on screen. */
  voice?: string;
  scene?: NetActiveSceneSnapshot;
  lampsOut?: boolean;
  lightKind?: RoomLightKind;
  lampPanelState?: LampState;
  lampPanelPos?: [number, number];
  activeRoomCue?: string;
  trucePhase?: TrucePhase;
  truceNodeId?: string;
  truceOutcome?: TruceOutcome | null;
  teruEnemyId?: number | null;
  itheEnemyId?: number | null;
  truceWeapon?: [number, number] | null;
  heldActors?: NetTruceHeldActor[];
  reyes?: { phase: ReyesPhase; x: number; y: number; facing: number };
  yhara?: { phase: YharaPhase; x: number; y: number; facing: number; fade: number };
  gateActive?: boolean;
  gatePhase?: GateStagePhase;
  gateAllyId?: SquadAllyId;
  gateBatteriesAvailable?: boolean;
  gateBulkheadSealed?: boolean;
  kaelLine?: string;
  choicePending?: boolean;
  montesOrderKnown?: boolean;
  antechamberHushActive?: boolean;
  centinelaPhaseLine?: string;
  centinelaSpeaker?: string;
  centinelaBreath?: 'R' | 'S';
  wallLampsExtinguished?: boolean;
  militarySilenceActive?: boolean;
}

export type CompactWireNarrativeSnapshot = NetNarrativeSnapshot;

const syncedNarrativeByWorld = new WeakMap<World, NetNarrativeSnapshot | null>();
const r1 = (n: number): number => Math.round(n * 10) / 10;
const r2 = (n: number): number => Math.round(n * 100) / 100;

export function getSyncedNarrativeState(world: World): NetNarrativeSnapshot | null {
  return syncedNarrativeByWorld.get(world) ?? null;
}

function resolveGateKaelLine(phase: GateStagePhase, kaelDisobeyedPact: boolean): string {
  if (kaelDisobeyedPact) return GATE_SCENE_TEXTS.kaelDisobeysLine;
  if (phase === 'kael_order_beat1') return GATE_SCENE_TEXTS.kaelOrderBeat1;
  if (phase === 'kael_order_beat2' || phase === 'awaiting_choice') return GATE_SCENE_TEXTS.kaelOrderBeat2;
  return '';
}

function resolveActiveRoomCue(world: World): string | undefined {
  const montes = world.runtime.act1Montes;
  if (montes?.militarySilenceActive) return 'military_silence';
  if (montes?.antechamberHushActive) return 'antesala_hush';
  const truce = world.runtime.truce;
  if (truce && truce.phase !== 'reserved' && truce.phase !== 'done' && world.runtime.stageGraph?.currentNodeId === truce.nodeId) {
    return `truce:${truce.phase}`;
  }
  const story = getActiveStoryRoomInstance(world);
  if (story) return `story:${story.roomId}`;
  if (world.room.lampPanel?.state === 'off') return 'lamps_out';
  if (world.room.lampPanel?.state === 'failing') return 'lamps_failing';
  if (world.room.lightKind === 'oscura') return 'stalk';
  const g = world.runtime.stageGraph;
  return g?.nodes[g.currentNodeId]?.encounterKind === 'duelo' ? 'duel' : undefined;
}

function buildScenePayload(world: World, scene: SceneSnapshot): NetActiveSceneSnapshot | undefined {
  if (!scene.active || !scene.sceneId || !scene.mode) return undefined;
  const line = scene.currentLine;
  const now = scene.staged ? getStageNow(world) : null;
  const breath: 'R' | 'S' | undefined = line ? (line.stealthEcho || line.speaker === 'echo' ? 'S' : 'R') : undefined;
  return {
    sceneId: scene.sceneId,
    mode: scene.mode,
    ...(scene.stageMode ? { stageMode: scene.stageMode } : {}),
    lineIndex: getActiveSceneStepIndex(world),
    ...(line ? { lineId: line.id, text: line.text, ...(line.speaker ? { speaker: line.speaker } : {}), ...(line.name !== undefined ? { name: line.name, who: line.who } : {}) } : {}),
    ...(now && now.leaving === null ? { stage: { ...now, x: r1(now.x), y: r1(now.y), sec: r2(now.sec) } } : {}),
    ...(now && scene.awaitingKnock && scene.knockPromptLabel ? { asks: scene.knockPromptLabel } : {}),
    ...(breath ? { breath } : {}),
    ...(line?.stealthEcho ? { stealthEcho: true } : {}),
    ...(scene.lightLevel > 0 ? { lightLevel: r2(scene.lightLevel) } : {}),
    ...(scene.inSilence ? { inSilence: true } : {}),
    ...(scene.knocked ? { knocked: true } : {}),
    skippable: scene.skippable,
  };
}

/** Host -> Guests: builds a compact serializable Act 1 narrative snapshot, or undefined when inactive. */
export function buildNetNarrativeSnapshot(world: World, activeScene?: SceneSnapshot | null): NetNarrativeSnapshot | undefined {
  const out: NetNarrativeSnapshot = {};
  let hasAny = false;
  const sceneSnap = activeScene === undefined ? getSceneSnapshot(world) : activeScene;
  const scene = sceneSnap ? buildScenePayload(world, sceneSnap) : undefined;
  if (scene) { out.scene = scene; hasAny = true; }

  const marks = getStoryMarkers(world);
  const figures = getStoryFigures(world);
  const places = getStoryPlaces(world);
  if (marks.length > 0 || figures.length > 0 || places.length > 0) {
    out.storyFloor = { markers: marks.map((m) => ({ ...m, x: r1(m.x), y: r1(m.y), progress: r2(m.progress) })), figures: figures.map((f) => ({ id: f.id, x: r1(f.x), y: r1(f.y) })), ...(places.length > 0 ? { places } : {}) };
    hasAny = true;
  }
  const speaker = getStorySpeaker(world);
  if (speaker) { out.voice = speaker; hasAny = true; }

  const panel = world.room.lampPanel;
  const lightKind = world.room.lightKind;
  if (lightKind === 'oscura' || panel?.state === 'off') { out.lampsOut = true; hasAny = true; }
  if (lightKind && lightKind !== 'clara') { out.lightKind = lightKind; hasAny = true; }
  if (panel) { out.lampPanelState = panel.state; out.lampPanelPos = [Math.round(panel.x), Math.round(panel.y)]; hasAny = true; }
  const cue = resolveActiveRoomCue(world);
  if (cue) { out.activeRoomCue = cue; hasAny = true; }

  const truce = world.runtime.truce;
  if (truce && truce.phase !== 'reserved') {
    out.trucePhase = truce.phase;
    out.truceNodeId = truce.nodeId;
    if (truce.outcome !== null) out.truceOutcome = truce.outcome;
    if (truce.teruEnemyId !== null) out.teruEnemyId = truce.teruEnemyId;
    if (truce.itheEnemyId !== null) out.itheEnemyId = truce.itheEnemyId;
    if (truce.weapon) out.truceWeapon = [Math.round(truce.weapon.x), Math.round(truce.weapon.y)];
    const held: NetTruceHeldActor[] = [];
    for (const e of world.enemies) {
      if (!e.dying && e.truceHold) {
        held.push({ id: e.id, faceX: Math.round(e.truceHold.faceX), faceY: Math.round(e.truceHold.faceY), gesture: e.truceHold.gesture, unarmed: e.truceHold.unarmed, fade: r2(e.truceHold.fade) });
      }
    }
    if (held.length > 0) out.heldActors = held;
    hasAny = true;
  }

  const reyes = world.runtime.reyes;
  if (reyes) { out.reyes = { phase: reyes.phase, x: r1(reyes.x), y: r1(reyes.y), facing: r2(reyes.facing) }; hasAny = true; }
  const yhara = world.runtime.yhara;
  if (yhara) { out.yhara = { phase: yhara.phase, x: r1(yhara.x), y: r1(yhara.y), facing: r2(yhara.facing), fade: r2(yhara.fade) }; hasAny = true; }

  const gate = getGateSceneState(world);
  const modal = world.runtime.decisions?.activeModal;
  const modalIsGate = modal?.kind === 'squad_breach';
  if (gate && gate.phase !== 'idle') {
    const choicePending = (gate.choiceMade === null && gate.phase !== 'resolved') || modalIsGate;
    out.gateActive = choicePending || gate.bulkheadSealed;
    out.gatePhase = gate.phase;
    out.gateAllyId = gate.allyId;
    if (gate.batteriesAvailable) out.gateBatteriesAvailable = true;
    if (gate.bulkheadSealed) out.gateBulkheadSealed = true;
    const kaelLine = resolveGateKaelLine(gate.phase, gate.kaelDisobeyedPact);
    if (kaelLine) out.kaelLine = kaelLine;
    out.choicePending = choicePending;
    hasAny = true;
  } else if (modalIsGate && modal?.squadAllyId) {
    out.gateActive = true;
    out.gateAllyId = modal.squadAllyId;
    if (modal.batteriesExit) out.gateBatteriesAvailable = true;
    out.kaelLine = modal.kaelLine ?? GATE_SCENE_TEXTS.kaelOrderBeat1;
    out.choicePending = true;
    hasAny = true;
  }

  const montes = world.runtime.act1Montes;
  const centinela = world.runtime.centinelaNarrative;
  if (montes || centinela) {
    const orderKnown = Boolean(montes?.plaque?.examined) || (world.netRole !== 'client' && hasStoryFact(getNarrativeMemory(), 'act1.montes.known'));
    if (orderKnown) { out.montesOrderKnown = true; hasAny = true; }
    if (montes?.antechamberHushActive) { out.antechamberHushActive = true; hasAny = true; }
    if (montes?.wallLampsExtinguished) { out.wallLampsExtinguished = true; hasAny = true; }
    if (montes?.militarySilenceActive) { out.militarySilenceActive = true; hasAny = true; }
    const lastEx = montes?.emittedExchangeLines[montes.emittedExchangeLines.length - 1];
    const lineText = centinela?.lastCue && centinela.lastCueTimerSec > 0 ? centinela.lastCue.text : (lastEx?.text ?? '');
    if (lineText) {
      out.centinelaPhaseLine = lineText;
      out.centinelaSpeaker = centinela?.lastCue?.speaker ?? lastEx?.speaker;
      out.centinelaBreath = centinela?.lastCue?.breath ?? lastEx?.breath;
      hasAny = true;
    }
  }
  return hasAny ? out : undefined;
}

function mirrorSceneToClient(world: World, scene: NetActiveSceneSnapshot | undefined): void {
  mirrorStage(world, scene?.stage ?? null);
  if (!scene) { applyReplicatedSceneSnapshot(world, null); return; }
  const isFull = scene.mode === 'fullscreen' || scene.mode === 'cinematic';
  applyReplicatedSceneSnapshot(world, {
    ...IDLE_SCENE_SNAPSHOT,
    active: true,
    sceneId: scene.sceneId,
    mode: scene.mode,
    stageMode: scene.stageMode ?? (isFull ? 'cinematic' : 'playable'),
    skippable: false,
    blocksGameplay: isFull,
    holdsRadio: true,
    lightLevel: scene.lightLevel ?? (isFull ? 1 : 0),
    staged: Boolean(scene.stage),
    currentLine: scene.text !== undefined && (scene.speaker || scene.name !== undefined)
      ? { id: scene.lineId ?? `${scene.sceneId}:${scene.lineIndex}`, speaker: scene.speaker ?? null, name: scene.name, who: scene.who, text: scene.text, stealthEcho: Boolean(scene.stealthEcho) }
      : null,
    awaitingKnock: Boolean(scene.asks),
    knockPromptLabel: scene.asks ?? null,
    knocked: Boolean(scene.knocked),
    inSilence: Boolean(scene.inSilence),
  });
}

function mirrorTruceAndActors(world: World, snap: NetNarrativeSnapshot | undefined): void {
  if (snap?.trucePhase) {
    const t = createTruceRunState(snap.truceNodeId ?? (world.room.routeNodeId || 'truce'), snap.trucePhase);
    t.outcome = snap.truceOutcome ?? null;
    t.teruEnemyId = snap.teruEnemyId ?? null;
    t.itheEnemyId = snap.itheEnemyId ?? null;
    t.weapon = snap.truceWeapon ? { x: snap.truceWeapon[0], y: snap.truceWeapon[1] } : null;
    world.runtime.truce = t;
    const heldMap = new Map((snap.heldActors ?? []).map((h) => [h.id, h]));
    for (const e of world.enemies) {
      const h = heldMap.get(e.id);
      if (h) e.truceHold = { faceX: h.faceX, faceY: h.faceY, gesture: h.gesture, unarmed: h.unarmed, fade: h.fade };
      else delete e.truceHold;
    }
  } else {
    world.runtime.truce = null;
    for (const e of world.enemies) delete e.truceHold;
  }

  if (snap?.reyes) {
    const r = world.runtime.reyes ?? createReyesRunState(snap.reyes.x, snap.reyes.y);
    Object.assign(r, { phase: snap.reyes.phase, prevX: r.x, prevY: r.y, x: snap.reyes.x, y: snap.reyes.y, facing: snap.reyes.facing });
    world.runtime.reyes = r;
  } else world.runtime.reyes = null;

  if (snap?.yhara) {
    const y = world.runtime.yhara ?? createYharaRunState(snap.yhara.x, snap.yhara.y);
    Object.assign(y, { phase: snap.yhara.phase, prevX: y.x, prevY: y.y, x: snap.yhara.x, y: snap.yhara.y, facing: snap.yhara.facing, fade: snap.yhara.fade });
    world.runtime.yhara = y;
  } else world.runtime.yhara = null;
}

function mirrorGateAndMontes(world: World, snap: NetNarrativeSnapshot | undefined): void {
  const ds = ensureDecisionWorldState(world);
  if (snap?.gateActive && snap.gateAllyId) {
    applyReplicatedGateStandoff(world, {
      phase: snap.gatePhase ?? (snap.choicePending ? 'awaiting_choice' : 'resolved'),
      phaseElapsedSec: 0, allyId: snap.gateAllyId, survivingTeammateId: null, amarraReactionAllyId: null,
      batteriesAvailable: Boolean(snap.gateBatteriesAvailable),
      bulkheadPos: { x: world.room.exitGate.x - 42, y: world.room.exitGate.y },
      bulkheadSealed: Boolean(snap.gateBulkheadSealed), tossedGifts: [],
      choiceMade: snap.choicePending ? null : (snap.gateBulkheadSealed ? 'sacrificed' : 'preserved'),
      civiliansSaved: 0, civiliansLost: 0, turretCoverDisabled: false, kaelDisobeyedPact: false,
    });
    if (snap.choicePending) {
      ds.activeModal = {
        kind: 'squad_breach', nodeId: SQUAD_BREACH_DECISION.nodeId, squadAllyId: snap.gateAllyId,
        batteriesExit: Boolean(snap.gateBatteriesAvailable), readOnlyForGuest: true,
        kaelLine: snap.kaelLine ?? GATE_SCENE_TEXTS.kaelOrderBeat1, vote: null,
      };
    } else if (ds.activeModal?.kind === 'squad_breach') ds.activeModal = null;
  } else {
    applyReplicatedGateStandoff(world, null);
    if (ds.activeModal?.kind === 'squad_breach') ds.activeModal = null;
  }

  const hasMontes = Boolean(
    snap?.montesOrderKnown || snap?.antechamberHushActive || snap?.militarySilenceActive ||
    snap?.wallLampsExtinguished || snap?.centinelaPhaseLine,
  );
  const prevSilence = Boolean(world.runtime.act1Montes?.militarySilenceActive);
  const prevHush = Boolean(world.runtime.act1Montes?.antechamberHushActive);
  if (hasMontes && snap) {
    const m = world.runtime.act1Montes ?? createAct1MontesRuntimeState();
    const silence = Boolean(snap.militarySilenceActive);
    Object.assign(m, {
      antechamberHushActive: Boolean(snap.antechamberHushActive),
      wallLampsExtinguished: Boolean(snap.wallLampsExtinguished),
      militarySilenceActive: silence,
      suppressSirens: silence, suppressRadioChatter: silence, suppressNoiseSpawns: silence, windOnlyAmbience: silence,
    });
    if (m.antechamberHushActive || snap.montesOrderKnown) {
      m.plaque ??= { x: world.room.width * 0.5, y: world.room.height * 0.2, examined: false, holdSec: 0, text: ORDER_9_PLAQUE_TEXT };
      m.plaque.examined = Boolean(snap.montesOrderKnown);
    }
    world.runtime.act1Montes = m;
    if (silence !== prevSilence) world.bus.emit('act1MilitarySilenceChanged', { active: silence, source: 'relieved' });
    else if (!silence && m.antechamberHushActive !== prevHush) world.bus.emit('act1MilitarySilenceChanged', { active: m.antechamberHushActive, source: 'antechamber' });
    if (snap.centinelaPhaseLine) {
      world.encounter.bossTaunt = snap.centinelaPhaseLine;
      world.encounter.bossTauntTimer = Math.max(world.encounter.bossTauntTimer, 0.5);
    }
  } else if (world.runtime.act1Montes) {
    world.runtime.act1Montes = null;
    if (prevSilence || prevHush) world.bus.emit('act1MilitarySilenceChanged', { active: false, source: 'amarra_return' });
  }
}

/** Client-side idempotent hydration of host Act 1 narrative state. NEVER mutates NarrativeMemory or StoryFactId. */
export function applyNetNarrativeSnapshot(world: World, snap: NetNarrativeSnapshot | undefined): void {
  syncedNarrativeByWorld.set(world, snap ? { ...snap } : null);
  mirrorStoryFloor(world, snap?.storyFloor ?? null);
  mirrorSceneToClient(world, snap?.scene);
  if (snap?.lightKind) world.room.lightKind = snap.lightKind;
  else if (snap?.lampsOut) world.room.lightKind = 'oscura';
  if (snap?.lampPanelState) {
    if (!world.room.lampPanel && snap.lampPanelPos) world.room.lampPanel = createLampPanel(snap.lampPanelPos[0], snap.lampPanelPos[1]);
    if (world.room.lampPanel) world.room.lampPanel.state = snap.lampPanelState;
  }
  mirrorTruceAndActors(world, snap);
  mirrorGateAndMontes(world, snap);
}

export const encodeNarrativeWire = (snap?: NetNarrativeSnapshot): CompactWireNarrativeSnapshot | undefined => snap;
export const decodeNarrativeWire = (wire?: CompactWireNarrativeSnapshot): { narrative?: NetNarrativeSnapshot } =>
  (wire ? { narrative: wire } : {});
