/**
 * Headless, deterministic Scene Director runtime.
 * Owns per-World scene playback state in a WeakMap (zero DOM, zero Math.random, zero leaks across tests).
 * Emits audio/replication callbacks through a lightweight `SceneHostEffects` port.
 */
import type { RadioSpeakerId } from '../../data/radioCommsCatalog';
import {
  POST_DEATH_WAKEUP_VARIANTS,
  SCENES_BY_ID,
  type SceneActorCue,
  type SceneAudioCue,
  type SceneCameraCue,
  type SceneDef,
  type SceneId,
  type SceneLampCue,
  type SceneLinePayload,
  type SceneLineVariant,
  type ScenePresentationMode,
  type SceneStageMode,
  type SceneStep,
  type StagePlace,
} from '../../data/scenes';
import { SeededRng } from '../../engine/SeededRng';
import type { RunSaveStorageLike } from '../save/runSaveTypes';
import type { World } from '../World';
import type { NarrativeMemory } from './narrativeMemory';
import {
  applyStageCues,
  buildStageSnapshotSlice,
  collectSceneCompletionFacts,
  createInitialSceneStage,
  IDLE_STAGE_SLICE,
  resolveActiveCameraFrame,
  stepStageRuntime,
  type AppliedStageCueDiff,
  type SceneCameraFrameState,
  type SceneStageRuntime,
} from './sceneStageCues';
import { firstShotOf, STAGE_LEAVE_SEC, type StageMoment } from './stageFrame';
import { STAGES } from '../../data/stages';
import { hasStoryFact, recordStoryFact } from './storyFacts';

export interface SceneActiveLine {
  readonly id: string;
  /** Null for a voice that does not come through the radio. */
  readonly speaker: RadioSpeakerId | null;
  /** Whose it is, in a staged scene. */
  readonly name?: string;
  readonly who?: string;
  readonly text: string;
  readonly stealthEcho: boolean;
}

/** A staged scene at this moment: with its name and this, anybody can work out the picture. */
export interface StageNow extends StagePlace, StageMoment {}

export interface SceneSnapshot {
  readonly active: boolean;
  readonly sceneId: SceneId | null;
  readonly mode: ScenePresentationMode | null;
  readonly stageMode: SceneStageMode | null;
  readonly skippable: boolean;
  readonly blocksGameplay: boolean;
  readonly holdsRadio: boolean;
  /** 0 = pure black screen, 1 = table light fully faded in. */
  readonly lightLevel: number;
  readonly currentLine: SceneActiveLine | null;
  readonly awaitingKnock: boolean;
  readonly knockPromptLabel: string | null;
  readonly knocked: boolean;
  readonly inSilence: boolean;
  readonly cameraCue: SceneCameraCue | null;
  readonly actorCues: readonly SceneActorCue[];
  readonly lampCue: SceneLampCue;
  readonly lampWaveProgress: number;
  readonly audioState: SceneAudioCue | null;
  /** In the room, over the game, instead of a picture of its own. */
  readonly staged: boolean;
}

export const IDLE_SCENE_SNAPSHOT: SceneSnapshot = {
  active: false,
  sceneId: null,
  mode: null,
  blocksGameplay: false,
  holdsRadio: false,
  lightLevel: 0,
  currentLine: null,
  awaitingKnock: false,
  knockPromptLabel: null,
  knocked: false,
  inSilence: false,
  staged: false,
  ...IDLE_STAGE_SLICE,
};

export interface SceneHostEffects {
  playBreath(speaker: RadioSpeakerId): void;
  playVoice(speaker: RadioSpeakerId): void;
  playKnock(mode: 'live' | 'echo_return'): void;
  stopRadioAudio?(): void;
  replicateRadioLine?(commId: string): void;
  flushReplicatedRadio?(): void;
  applyCameraCue?(cue: SceneCameraCue): void;
  applyActorCues?(actors: readonly SceneActorCue[]): void;
  applyLampCue?(cue: SceneLampCue): void;
  applyAudioState?(state: SceneAudioCue, sceneId: SceneId): void;
  onSceneFinished?(sceneId: SceneId, skipped: boolean): void;
}

interface ActiveSceneState {
  readonly def: SceneDef;
  /** Those of the scene, until an answer writes what is left. */
  steps: readonly SceneStep[];
  readonly effects: SceneHostEffects;
  readonly stage: SceneStageRuntime;
  moment: StageMoment | null;
  stepIndex: number;
  stepElapsedMs: number;
  stepStarted: boolean;
  breathFired: boolean;
  reminderFired: boolean;
  knocked: boolean;
  postKnockElapsedMs: number;
  lightLevel: number;
  lightFrom: number;
  lightTarget: number;
  currentLine: SceneActiveLine | null;
}

interface WorldSceneRuntime {
  active: ActiveSceneState | null;
  /** The staged scene that has just ended, while its light goes; on a guest, the one the host has on. */
  shown: StageNow | null;
  lastWakeupLineId: string | null;
  wakeupCount: number;
  rng: SeededRng;
  snapshot: SceneSnapshot;
  listeners: Set<(snap: SceneSnapshot) => void>;
}

const runtimeByWorld = new WeakMap<World, WorldSceneRuntime>();

function getRuntime(world: World): WorldSceneRuntime {
  let rt = runtimeByWorld.get(world);
  if (!rt) {
    rt = {
      active: null,
      shown: null,
      lastWakeupLineId: null,
      wakeupCount: 0,
      rng: new SeededRng(`scene:${world.seed}`),
      snapshot: IDLE_SCENE_SNAPSHOT,
      listeners: new Set(),
    };
    runtimeByWorld.set(world, rt);
  }
  return rt;
}

/** Opening (Mara's Table) plays once in solo or co-op host, never for clients or if `intro.seen` / runsCompleted > 0. */
export function shouldPlayOpeningScene(
  netRole: World['netRole'],
  memory: Pick<NarrativeMemory, 'facts' | 'runsCompleted'>,
): boolean {
  if (netRole === 'client') return false;
  if (memory.runsCompleted > 0) return false;
  return !hasStoryFact(memory, 'intro.seen');
}

/** Act 1 Roll Call plays once on Act 1 expeditions, only when neither Ilsa nor Teo is fallen. */
export function shouldPlayAct1RollCall(
  netRole: World['netRole'],
  actOrder: number,
  memory: Pick<NarrativeMemory, 'facts' | 'fallenAllies'>,
): boolean {
  if (netRole === 'client') return false;
  if (actOrder !== 1) return false;
  if (hasStoryFact(memory, 'act1.rollcall.heard')) return false;
  return !memory.fallenAllies.includes('ilsa') && !memory.fallenAllies.includes('teo');
}

/** Deterministic non-repeating picker for Post-Death Wake-Up lines. */
export function pickPostDeathWakeupVariant(
  rng: SeededRng,
  lastLineId: string | null,
  pool: readonly SceneLineVariant[] = POST_DEATH_WAKEUP_VARIANTS,
): SceneLineVariant {
  const candidates = pool.filter((v) => v.id !== lastLineId);
  const list = candidates.length > 0 ? candidates : pool;
  const idx = Math.floor(rng.next() * list.length);
  return list[Math.min(list.length - 1, Math.max(0, idx))];
}

function buildSnapshot(active: ActiveSceneState | null): SceneSnapshot {
  if (!active) return IDLE_SCENE_SNAPSHOT;
  const step = active.steps[active.stepIndex];
  const awaitingKnock = Boolean(step && step.kind === 'knock_wait' && !active.knocked);
  return {
    active: true,
    sceneId: active.def.id,
    mode: active.def.mode,
    blocksGameplay: active.def.blocksGameplay,
    holdsRadio: active.def.holdsRadio,
    lightLevel: active.lightLevel,
    currentLine: active.currentLine,
    awaitingKnock,
    knockPromptLabel: awaitingKnock && step?.kind === 'knock_wait' ? step.promptLabel : null,
    knocked: active.knocked,
    inSilence: Boolean(step && step.kind === 'silence'),
    staged: Boolean(active.def.stage),
    ...buildStageSnapshotSlice(active.stage),
  };
}

function publish(rt: WorldSceneRuntime): void {
  rt.snapshot = buildSnapshot(rt.active);
  for (const listener of rt.listeners) listener(rt.snapshot);
}

export function getSceneSnapshot(world: World): SceneSnapshot { return getRuntime(world).snapshot; }
export function getActiveSceneStepIndex(world: World): number { return getRuntime(world).active?.stepIndex ?? 0; }
export function isSceneActive(world: World): boolean { return getRuntime(world).active !== null; }
export function isStagedSceneOn(world: World): boolean { return Boolean(runtimeByWorld.get(world)?.snapshot.staged); }
/** Nobody moves while it is seen, on the host or on a guest. */
export const isStageFreezing = (world: World): boolean => {
  const snap = runtimeByWorld.get(world)?.snapshot;
  return Boolean(snap?.staged && snap.blocksGameplay);
};
export function isBlockingSceneActive(world: World): boolean { return Boolean(getRuntime(world).active?.def.blocksGameplay); }
export function isSceneHoldingRadio(world: World): boolean { return Boolean(getRuntime(world).active?.def.holdsRadio); }

/** The staged scene on screen in this machine, whoever decides it. */
export function getStageNow(world: World): StageNow | null {
  const rt = runtimeByWorld.get(world);
  if (!rt) return null;
  const { active } = rt;
  return active?.def.stage && active.moment ? { ...active.def.stage, ...active.moment } : rt.shown;
}

/** Time of the picture only: the light of the one that ended, and on a guest the one that goes on. */
export function stepShownStage(world: World, dtSec: number): void {
  const rt = runtimeByWorld.get(world);
  const now = rt?.shown;
  if (!rt || !now || !(dtSec > 0)) return;
  const leaving = now.leaving === null ? null : now.leaving + dtSec;
  rt.shown = leaving !== null && leaving >= STAGE_LEAVE_SEC ? null : { ...now, sec: now.sec + dtSec, leaving };
}

/** Guest only. The clock of the host wins when they drift apart. */
export function mirrorStage(world: World, now: StageNow | null): void {
  const rt = getRuntime(world);
  const old = rt.shown;
  if (!now) {
    if (old && old.leaving === null) rt.shown = { ...old, leaving: 0 };
    return;
  }
  const same = old && old.key === now.key && old.to === now.to && old.leaving === null;
  rt.shown = same && Math.abs(old.sec - now.sec) < 0.35 ? { ...now, sec: old.sec } : now;
}

/** Co-op guest hydration: mirrors the host's active scene without activating local simulation or saving facts. */
export function applyReplicatedSceneSnapshot(world: World, snap: SceneSnapshot | null): void {
  const rt = getRuntime(world);
  if (rt.active) rt.active = null;
  const next = snap ?? IDLE_SCENE_SNAPSHOT;
  rt.snapshot = next;
  for (const listener of rt.listeners) listener(rt.snapshot);
}

export function subscribeSceneState(world: World, listener: (snap: SceneSnapshot) => void): () => void {
  const rt = getRuntime(world);
  rt.listeners.add(listener);
  listener(rt.snapshot);
  return () => { rt.listeners.delete(listener); };
}

function emitLine(active: ActiveSceneState, line: SceneLinePayload): void {
  active.currentLine = { id: line.id, speaker: line.speaker, text: line.text, stealthEcho: Boolean(line.stealthEcho) };
  active.effects.playVoice(line.speaker);
  if (line.replicateRadio) active.effects.replicateRadioLine?.(line.id);
}

function dispatchStageDiff(active: ActiveSceneState, diff: AppliedStageCueDiff): void {
  if (diff.camera) active.effects.applyCameraCue?.(diff.camera);
  if (diff.actors) active.effects.applyActorCues?.(diff.actors);
  if (diff.lamps) active.effects.applyLampCue?.(diff.lamps);
  if (diff.audioState) active.effects.applyAudioState?.(diff.audioState, active.def.id);
}

function enterStep(world: World, rt: WorldSceneRuntime, active: ActiveSceneState, index: number): void {
  active.stepIndex = index;
  active.stepElapsedMs = 0;
  active.stepStarted = true;
  active.breathFired = false;
  active.reminderFired = false;
  active.knocked = false;
  active.postKnockElapsedMs = 0;
  const step: SceneStep | undefined = active.steps[index];
  if (!step) return;

  active.lightFrom = active.lightLevel;
  active.lightTarget = step.lightTarget ?? active.lightLevel;
  dispatchStageDiff(active, applyStageCues(world, active.stage, step));
  if (active.moment && step.shot && step.shot !== active.moment.to) active.moment = { from: active.moment.to, to: step.shot, sec: 0, leaving: null };

  if (step.kind === 'breath') {
    active.currentLine = null;
    if ((step.delayMs ?? 0) <= 0) {
      active.breathFired = true;
      active.effects.playBreath(step.speaker);
    }
  } else if (step.kind === 'silence') {
    active.currentLine = null;
  } else if (step.kind === 'line') {
    emitLine(active, { id: step.id, speaker: step.speaker, text: step.text, replicateRadio: step.replicateRadio, stealthEcho: step.stealthEcho });
  } else if (step.kind === 'said') {
    active.currentLine = { id: step.id, speaker: step.speaker, name: step.name, who: step.who, text: step.text, stealthEcho: false };
  } else if (step.kind === 'knock_cue') {
    active.currentLine = null;
    active.effects.playKnock(step.mode);
  } else if (step.kind === 'knock_wait') {
    if (step.openingLine) emitLine(active, step.openingLine);
  } else if (step.kind === 'random_line') {
    rt.wakeupCount += 1;
    const picked = pickPostDeathWakeupVariant(rt.rng, rt.lastWakeupLineId, step.pool);
    rt.lastWakeupLineId = picked.id;
    emitLine(active, { id: `${step.id}_${picked.id}_${rt.wakeupCount}`, speaker: step.speaker, text: picked.text });
  }
}

function finishScene(
  world: World,
  rt: WorldSceneRuntime,
  skipped: boolean,
  persistFact: boolean,
  storage?: RunSaveStorageLike | null,
): boolean {
  const active = rt.active;
  if (!active) return false;
  rt.active = null;
  if (active.def.stage && active.moment) rt.shown = { ...active.def.stage, ...active.moment, leaving: 0 };
  if (persistFact) {
    const facts = collectSceneCompletionFacts(active.def);
    for (let i = 0; i < facts.length; i++) {
      recordStoryFact(world, facts[i], storage);
    }
  }
  if (skipped) {
    active.effects.stopRadioAudio?.();
    if (active.def.mode === 'radio_live' || active.def.mode === 'playable' || active.def.mode === 'framing') {
      active.effects.flushReplicatedRadio?.();
    }
  }
  publish(rt);
  active.effects.onSceneFinished?.(active.def.id, skipped);
  return true;
}

/** Starts an arbitrary scene definition (catalog or dynamically staged) on `world` (solo or host only). */
export function startCustomScene(world: World, def: SceneDef, effects: SceneHostEffects): boolean {
  if (world.netRole === 'client') return false;
  const rt = getRuntime(world);
  if (rt.active) rt.active = null;
  const stage = createInitialSceneStage(def);
  const active: ActiveSceneState = {
    def,
    steps: def.steps,
    effects,
    stage,
    moment: def.stage ? { from: null, to: firstShotOf(STAGES[def.stage.key]), sec: 0, leaving: null } : null,
    stepIndex: 0,
    stepElapsedMs: 0,
    stepStarted: false,
    breathFired: false,
    reminderFired: false,
    knocked: false,
    postKnockElapsedMs: 0,
    lightLevel: 0,
    lightFrom: 0,
    lightTarget: 0,
    currentLine: null,
  };
  rt.active = active;
  rt.shown = null;
  // Apply scene-root stage cues that are not already overridden on step 0.
  const firstStep = def.steps[0];
  dispatchStageDiff(active, applyStageCues(world, stage, {
    camera: firstStep?.camera ? undefined : def.camera,
    actors: firstStep?.actors ? undefined : def.actors,
    lamps: firstStep?.lamps ? undefined : def.lamps,
    audioState: firstStep?.audioState ? undefined : def.audioState,
  }));
  enterStep(world, rt, active, 0);
  publish(rt);
  return true;
}

/** Starts a catalog scene by `SceneId` on `world`, replacing any previously active scene cleanly. */
export function startScene(world: World, sceneId: SceneId, effects: SceneHostEffects): boolean {
  const def = sceneId === 'stage' ? null : SCENES_BY_ID[sceneId];
  if (!def) return false;
  return startCustomScene(world, def, effects);
}

/** Returns the active scene's blended camera framing override, or null when no camera cue is active. */
export function getActiveSceneCameraFrame(
  world: World,
  fallbackX: number,
  fallbackY: number,
  fallbackZoom: number,
): SceneCameraFrameState | null {
  const active = getRuntime(world).active;
  return resolveActiveCameraFrame(active?.stage ?? null, fallbackX, fallbackY, fallbackZoom);
}

/** After a question, what is left is what the answer leaves. */
function takeBranch(active: ActiveSceneState): void {
  const step = active.steps[active.stepIndex];
  if (step?.kind === 'knock_wait' && step.branch) active.steps = [...active.steps.slice(0, active.stepIndex + 1), ...step.branch(active.knocked)];
}

/** Advances the active scene deterministically by `dtSec` seconds. */
export function stepActiveScene(
  world: World,
  dtSec: number,
  storage?: RunSaveStorageLike | null,
): void {
  if (world.netRole === 'client') return;
  const rt = getRuntime(world);
  const active = rt.active;
  if (!active) return;
  const dtMs = Number.isFinite(dtSec) && dtSec > 0 ? dtSec * 1000 : 0;
  if (dtMs <= 0) return;

  const step = active.steps[active.stepIndex];
  if (!step) {
    finishScene(world, rt, false, true, storage);
    return;
  }

  active.stepElapsedMs += dtMs;
  if (active.moment) active.moment = { ...active.moment, sec: active.moment.sec + dtSec };
  let dirty = stepStageRuntime(active.stage, dtSec);

  // Interpolate table light smoothly over the current step duration (when transitioning).
  if (active.lightFrom !== active.lightTarget) {
    const dur = step.kind === 'knock_wait' ? Math.max(1, step.timeoutMs) : Math.max(1, step.durationMs);
    const t = Math.min(1, active.stepElapsedMs / dur);
    const nextLight = active.lightFrom + (active.lightTarget - active.lightFrom) * t;
    if (Math.abs(nextLight - active.lightLevel) > 0.005 || t >= 1) {
      active.lightLevel = t >= 1 ? active.lightTarget : nextLight;
      dirty = true;
    }
  }

  let advance = false;
  if (step.kind === 'breath') {
    if (!active.breathFired && active.stepElapsedMs >= (step.delayMs ?? 0)) {
      active.breathFired = true;
      active.effects.playBreath(step.speaker);
    }
    if (active.stepElapsedMs >= step.durationMs) advance = true;
  } else if (step.kind === 'silence' || step.kind === 'line' || step.kind === 'said' || step.kind === 'knock_cue' || step.kind === 'random_line') {
    if (active.stepElapsedMs >= step.durationMs) advance = true;
  } else if (step.kind === 'knock_wait') {
    if (active.knocked) {
      active.postKnockElapsedMs += dtMs;
      if (active.postKnockElapsedMs >= step.postKnockHoldMs) advance = true;
    } else {
      if (!active.reminderFired && step.reminderLine && active.stepElapsedMs >= step.reminderAtMs) {
        active.reminderFired = true;
        emitLine(active, step.reminderLine);
        dirty = true;
      }
      if (active.stepElapsedMs >= step.timeoutMs) {
        // Auto-continue without playing knock sounds or adding explanatory text.
        advance = true;
      }
    }
  }

  if (advance) {
    takeBranch(active);
    const nextIdx = active.stepIndex + 1;
    if (nextIdx >= active.steps.length) {
      finishScene(world, rt, false, true, storage);
      return;
    }
    enterStep(world, rt, active, nextIdx);
    publish(rt);
    return;
  }

  if (dirty) publish(rt);
}

/**
 * Handles the player's knock input while a scene is active.
 * Returns `true` when the active scene claims the knock (so normal radio knock logic does NOT run).
 */
export function handleSceneKnock(world: World): boolean {
  if (world.netRole === 'client') return false;
  const rt = getRuntime(world);
  const active = rt.active;
  if (!active) return false;

  const step = active.steps[active.stepIndex];
  if (step && step.kind === 'knock_wait' && !active.knocked) {
    active.knocked = true;
    active.postKnockElapsedMs = 0;
    active.effects.playKnock('live');
    publish(rt);
    return true;
  }
  // Claim the input while any scene owns radio (e.g. Roll Call) so it never triggers `echo.answered`.
  return active.def.holdsRadio;
}

/** Skips the currently active scene, persisting its completion fact and unblocking radio (host/solo only). */
export function skipActiveScene(world: World, storage?: RunSaveStorageLike | null): boolean {
  if (world.netRole === 'client') return false;
  const rt = getRuntime(world);
  const active = rt.active;
  if (active) {
    // It goes as far as the question and no further: nobody answers for the player.
    const ask = active.steps.findIndex((s, i) => i > active.stepIndex && s.kind === 'knock_wait' && s.branch);
    if (ask >= 0) {
      active.effects.stopRadioAudio?.();
      const shot = active.steps.slice(active.stepIndex + 1, ask).reduce((last, s) => s.shot ?? last, active.moment?.to);
      if (active.moment && shot && shot !== active.moment.to) active.moment = { from: active.moment.to, to: shot, sec: 0, leaving: null };
      enterStep(world, rt, active, ask);
      publish(rt);
      return true;
    }
    takeBranch(active);
  }
  return finishScene(world, rt, true, true, storage);
}

/** The scene cannot go on. Gives back what was left to say, so that somebody says it. */
export function breakActiveScene(world: World): readonly { readonly speaker: string; readonly text: string }[] {
  const rt = getRuntime(world);
  const active = rt.active;
  if (!active) return [];
  const left = active.steps.slice(active.stepIndex).filter((s) => s.kind === 'said').map((s) => ({ speaker: s.who, text: s.text }));
  finishScene(world, rt, true, true);
  return left;
}

/** Cancels an active scene without persisting completion (e.g., returning to title or dying mid-scene). */
export function abortActiveScene(world: World): boolean {
  const rt = getRuntime(world);
  if (!rt.active) return false;
  const active = rt.active;
  rt.active = null;
  active.effects.stopRadioAudio?.();
  publish(rt);
  return true;
}

export function resetSceneRuntimeForTest(world: World): void {
  runtimeByWorld.delete(world);
}
