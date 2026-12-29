/**
 * Headless stage cue helpers for the upgraded Scene Director:
 * - Enforces VISION.md cinematography mode caps (`framing <= 20 s`, `cinematic <= 90 s`, always skippable).
 * - Collects all declared story facts (`completionFact`, `factOnComplete`, `storyFact`) so skipping
 *   a scene NEVER leaves campaign state inconsistent.
 * - Applies camera framing interpolation, actor staging cues, and room lamp cues deterministically
 *   without DOM or Math.random.
 */
import type {
  SceneActorCue,
  SceneAudioCue,
  SceneCameraCue,
  SceneDef,
  SceneLampCue,
  SceneStageMode,
  SceneStep,
  SceneStepStageCues,
} from '../../data/scenes';
import type { StoryFactId } from '../types';
import { clampEntityToArena, type World } from '../World';

export const SCENE_MODE_LIMITS_MS = {
  framing: 20_000,
  cinematic: 90_000,
} as const;

export interface SceneCameraFrameState {
  readonly targetX: number;
  readonly targetY: number;
  readonly zoom: number;
  readonly lerpSec: number;
  readonly weight: number;
}

export interface SceneStageRuntime {
  readonly stageMode: SceneStageMode;
  readonly skippable: boolean;
  cameraCue: SceneCameraCue | null;
  cameraElapsedSec: number;
  actorCues: readonly SceneActorCue[];
  lampCue: SceneLampCue;
  lampWaveProgress: number;
  audioState: SceneAudioCue | null;
}

export interface SceneStageSnapshotSlice {
  readonly stageMode: SceneStageMode | null;
  readonly skippable: boolean;
  readonly cameraCue: SceneCameraCue | null;
  readonly actorCues: readonly SceneActorCue[];
  readonly lampCue: SceneLampCue;
  readonly lampWaveProgress: number;
  readonly audioState: SceneAudioCue | null;
}

export const IDLE_STAGE_SLICE: SceneStageSnapshotSlice = {
  stageMode: null,
  skippable: false,
  cameraCue: null,
  actorCues: [],
  lampCue: 'keep',
  lampWaveProgress: 0,
  audioState: null,
};

/** Resolves the canonical VISION.md cinematography mode (`playable` | `framing` | `cinematic`). */
export function resolveSceneStageMode(def: Pick<SceneDef, 'mode' | 'stageMode'>): SceneStageMode {
  if (def.stageMode) return def.stageMode;
  if (def.mode === 'playable' || def.mode === 'framing' || def.mode === 'cinematic') {
    return def.mode;
  }
  return def.mode === 'fullscreen' ? 'cinematic' : 'playable';
}

/** Per VISION.md & ACTS.md, every scene (especially every `cinematic`) is ALWAYS skippable. */
export function isSceneSkippable(def: Pick<SceneDef, 'mode' | 'stageMode'>): boolean {
  void def;
  return true;
}

/** Collects every declared completion/story fact on a scene so skip and completion write identical facts. */
export function collectSceneCompletionFacts(
  def: Pick<SceneDef, 'completionFact' | 'factOnComplete' | 'storyFact'>,
): StoryFactId[] {
  const out: StoryFactId[] = [];
  for (const fact of [def.completionFact, def.factOnComplete, def.storyFact]) {
    if (fact && !out.includes(fact)) out.push(fact);
  }
  return out;
}

/** Upper-bound duration of a scene definition in milliseconds (counting `knock_wait` timeout). */
export function computeSceneDurationMs(def: Pick<SceneDef, 'steps'>): number {
  let total = 0;
  for (let i = 0; i < def.steps.length; i++) {
    const step: SceneStep = def.steps[i];
    total += step.kind === 'knock_wait' ? step.timeoutMs + step.postKnockHoldMs : step.durationMs;
  }
  return total;
}

/** Validates that `framing` stays <= 20 s and `cinematic` stays <= 90 s. */
export function validateSceneDurationBudget(def: Pick<SceneDef, 'mode' | 'stageMode' | 'steps'>): {
  readonly ok: boolean;
  readonly stageMode: SceneStageMode;
  readonly durationMs: number;
  readonly maxMs: number | null;
} {
  const stageMode = resolveSceneStageMode(def);
  const durationMs = computeSceneDurationMs(def);
  if (stageMode === 'framing') {
    return { ok: durationMs <= SCENE_MODE_LIMITS_MS.framing, stageMode, durationMs, maxMs: SCENE_MODE_LIMITS_MS.framing };
  }
  if (stageMode === 'cinematic') {
    return { ok: durationMs <= SCENE_MODE_LIMITS_MS.cinematic, stageMode, durationMs, maxMs: SCENE_MODE_LIMITS_MS.cinematic };
  }
  return { ok: true, stageMode, durationMs, maxMs: null };
}

export function createInitialSceneStage(def: SceneDef): SceneStageRuntime {
  return {
    stageMode: resolveSceneStageMode(def),
    skippable: isSceneSkippable(def),
    cameraCue: def.camera ?? null,
    cameraElapsedSec: 0,
    actorCues: def.actors ? [...def.actors] : [],
    lampCue: def.lamps ?? 'keep',
    lampWaveProgress: 0,
    audioState: def.audioState ?? null,
  };
}

/** Applies a room lamp cue (`keep` | `dim` | `out` | `extinguish_wave`) deterministically to `world.room`. */
export function applySceneLampCueToWorld(world: World, lampCue: SceneLampCue): void {
  if (lampCue === 'keep') return;
  const panel = world.room.lampPanel;
  if (lampCue === 'dim') {
    if (world.room.lightKind !== 'oscura') world.room.lightKind = 'penumbra';
    return;
  }
  if (lampCue === 'out') {
    world.room.lightKind = 'oscura';
    if (panel) {
      panel.state = 'off';
      panel.hold = 0;
    }
    return;
  }
  // `extinguish_wave`: lamps fail along the wall into darkness.
  world.room.lightKind = 'oscura';
  if (panel) {
    panel.state = 'failing';
    panel.clock = 0;
  }
}

/** Positions or turns staged actors (`player`/`tres`, active squad ally `ilsa`/`teo`) within room bounds. */
export function applySceneActorCuesToWorld(world: World, actors: readonly SceneActorCue[]): void {
  for (let i = 0; i < actors.length; i++) {
    const cue = actors[i];
    if (cue.id === 'player' || cue.id === 'tres') {
      const p = world.player;
      if (!p) continue;
      if (typeof cue.x === 'number' && Number.isFinite(cue.x)) p.x = cue.x;
      if (typeof cue.y === 'number' && Number.isFinite(cue.y)) p.y = cue.y;
      if (typeof cue.facing === 'number' && Number.isFinite(cue.facing)) p.aimAngle = cue.facing;
      clampEntityToArena(p, world.room);
      continue;
    }
    const ally = world.runtime.squadAlly?.activeAlly;
    if (ally && (cue.id === ally.id || cue.id === 'ally')) {
      if (typeof cue.x === 'number' && Number.isFinite(cue.x)) ally.x = cue.x;
      if (typeof cue.y === 'number' && Number.isFinite(cue.y)) ally.y = cue.y;
      if (typeof cue.facing === 'number' && Number.isFinite(cue.facing)) ally.facing = cue.facing;
      ally.vx = 0;
      ally.vy = 0;
      clampEntityToArena(ally, world.room);
    }
  }
}

export interface AppliedStageCueDiff {
  readonly camera?: SceneCameraCue;
  readonly actors?: readonly SceneActorCue[];
  readonly lamps?: SceneLampCue;
  readonly audioState?: SceneAudioCue;
}

/** Applies any stage cues present on a scene root or step, mutating `stage` and returning fired cues. */
export function applyStageCues(
  world: World,
  stage: SceneStageRuntime,
  cues: SceneStepStageCues,
): AppliedStageCueDiff {
  let camera: SceneCameraCue | undefined;
  let actors: readonly SceneActorCue[] | undefined;
  let lamps: SceneLampCue | undefined;
  let audioState: SceneAudioCue | undefined;

  if (cues.camera) {
    stage.cameraCue = { ...cues.camera };
    stage.cameraElapsedSec = 0;
    camera = stage.cameraCue;
  }
  if (cues.actors && cues.actors.length > 0) {
    stage.actorCues = cues.actors.map((a) => ({ ...a }));
    applySceneActorCuesToWorld(world, stage.actorCues);
    actors = stage.actorCues;
  }
  if (cues.lamps) {
    stage.lampCue = cues.lamps;
    if (cues.lamps === 'extinguish_wave') stage.lampWaveProgress = 0;
    applySceneLampCueToWorld(world, cues.lamps);
    lamps = cues.lamps;
  }
  if (cues.audioState) {
    stage.audioState = cues.audioState;
    audioState = cues.audioState;
  }

  return { camera, actors, lamps, audioState };
}

/** Advances camera blend weight & lamp extinguish wave deterministically by `dtSec`. */
export function stepStageRuntime(stage: SceneStageRuntime, dtSec: number): boolean {
  if (!Number.isFinite(dtSec) || dtSec <= 0) return false;
  let dirty = false;
  if (stage.cameraCue) {
    const lerpSec = Math.max(0.05, stage.cameraCue.lerpSec ?? 0.6);
    if (stage.cameraElapsedSec < lerpSec) {
      stage.cameraElapsedSec = Math.min(lerpSec, stage.cameraElapsedSec + dtSec);
      dirty = true;
    }
  }
  if (stage.lampCue === 'extinguish_wave' && stage.lampWaveProgress < 1) {
    stage.lampWaveProgress = Math.min(1, stage.lampWaveProgress + dtSec / 1.8);
    dirty = true;
  }
  return dirty;
}

/** Resolves the blended camera framing override for the renderer/controller camera, if any. */
export function resolveActiveCameraFrame(
  stage: SceneStageRuntime | null,
  fallbackX: number,
  fallbackY: number,
  fallbackZoom: number,
): SceneCameraFrameState | null {
  if (!stage?.cameraCue) return null;
  const cue = stage.cameraCue;
  const lerpSec = Math.max(0.05, cue.lerpSec ?? 0.6);
  const weight = Math.max(0, Math.min(1, stage.cameraElapsedSec / lerpSec));
  const targetX = typeof cue.targetX === 'number' && Number.isFinite(cue.targetX) ? cue.targetX : fallbackX;
  const targetY = typeof cue.targetY === 'number' && Number.isFinite(cue.targetY) ? cue.targetY : fallbackY;
  const zoom = typeof cue.zoom === 'number' && Number.isFinite(cue.zoom) ? cue.zoom : fallbackZoom;
  return { targetX, targetY, zoom, lerpSec, weight };
}

export function buildStageSnapshotSlice(stage: SceneStageRuntime | null): SceneStageSnapshotSlice {
  if (!stage) return IDLE_STAGE_SLICE;
  return {
    stageMode: stage.stageMode,
    skippable: stage.skippable,
    cameraCue: stage.cameraCue,
    actorCues: stage.actorCues,
    lampCue: stage.lampCue,
    lampWaveProgress: +stage.lampWaveProgress.toFixed(3),
    audioState: stage.audioState,
  };
}
