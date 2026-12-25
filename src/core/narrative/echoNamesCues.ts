/**
 * Transient presentation cues and audio synchronization for Echo Names (solo, host & co-op guest).
 * Stores per-World visual cues and per-enemy letter-etching progress in WeakMaps so simulation
 * state stays untouched and headless tests never leak state across Worlds.
 * Pure presentation (zero DOM, zero Math.random).
 */
import type { CombatPresentationFx } from '../types';
import type { World } from '../World';
import { ECHO_NAME_RULES, ECHO_NAMES, isEchoNameId, type EchoNameId } from '../../data/echoNames';
import { isEchoWavering } from '../../systems/echoWavering';

export type EchoNameVisualCue =
  | { kind: 'plate_flash'; name: string; x: number; y: number; elapsed: number; duration: number }
  | { kind: 'rested_name'; name: string; x: number; y: number; elapsed: number; duration: number }
  | { kind: 'revive_snap'; x: number; y: number; radius: number; elapsed: number; duration: number };

export interface EchoNameAudioTarget {
  atWorldX(worldX: number, fn: () => void): void;
  playEchoEtchStroke(progress: number): void;
  clearEchoAudioDuck(): void;
}

type CueListener = (fx: CombatPresentationFx) => void;

interface WorldCueRuntime {
  cues: EchoNameVisualCue[];
  etchCounts: Map<number, number>;
  lastRoomRef: object | null;
}

const listenersByWorld = new WeakMap<World, Set<CueListener>>();
const runtimeByWorld = new WeakMap<World, WorldCueRuntime>();

function getRuntime(world: World): WorldCueRuntime {
  let rt = runtimeByWorld.get(world);
  if (!rt) {
    rt = { cues: [], etchCounts: new Map(), lastRoomRef: null };
    runtimeByWorld.set(world, rt);
  }
  return rt;
}

/** Subscribes to Echo Names presentation cues played on this World (solo, host, or co-op guest). */
export function subscribeEchoNamePresentationCue(world: World, listener: CueListener): () => void {
  let set = listenersByWorld.get(world);
  if (!set) {
    set = new Set();
    listenersByWorld.set(world, set);
  }
  set.add(listener);
  return () => {
    set?.delete(listener);
  };
}

/** Notifies local presentation listeners (audio/VFX) when `playCombatPresentationFx` runs. */
export function notifyEchoNamePresentationCue(world: World, fx: CombatPresentationFx): void {
  const set = listenersByWorld.get(world);
  if (!set) return;
  for (const listener of set) listener(fx);
}

/** Pushes a short-lived world-space visual cue rendered by `echoNamesLayer.ts`. */
export function pushEchoNameVisualCue(world: World, cue: EchoNameVisualCue): void {
  const rt = getRuntime(world);
  rt.cues.push(cue);
  if (rt.cues.length > 16) rt.cues.splice(0, rt.cues.length - 16);
}

export function getEchoNameVisualCues(world: World): readonly EchoNameVisualCue[] {
  return getRuntime(world).cues;
}

/** Number of characters of `name` etched so far for a given `recognizeSec` progress. */
export function computeEtchedLetterCount(name: string, recognizeSec: number): number {
  if (recognizeSec <= 0 || name.length === 0) return 0;
  const ratio = Math.max(0, Math.min(1, recognizeSec / ECHO_NAME_RULES.recognizeSec));
  return Math.min(name.length, Math.max(1, Math.ceil(ratio * name.length)));
}

/** Deterministic fading-signal alpha in [0.50, 0.92] so wavering echoes flicker yet stay legible mid-fight. */
export function computeWaverSignalAlpha(enemyId: number, clock: number): number {
  const wave = Math.sin(clock * 11.3 + enemyId * 1.9) * 0.5 + Math.sin(clock * 23.7 + enemyId * 3.1) * 0.5;
  if (wave < -0.55) return 0.5;
  return 0.72 + wave * 0.2;
}

/** Brief horizontal signal jitter (px) on wavering drop-out frames; zero otherwise. */
export function computeWaverSignalJitterX(enemyId: number, clock: number): number {
  const spike = Math.sin(clock * 19.1 + enemyId * 2.3) + Math.sin(clock * 31.7 + enemyId * 0.7);
  if (spike > 1.35) return 2.4;
  if (spike < -1.35) return -2.4;
  return 0;
}

/**
 * Advances Echo Names visual cues, triggers per-letter scraping audio while Interact is held,
 * clears stale state on room change or non-playing phases, and reports whether any echo is wavering.
 */
export function syncEchoNamesAudioFrame(
  world: World,
  audio: EchoNameAudioTarget,
  dt: number,
  isPlaying: boolean,
): boolean {
  const rt = getRuntime(world);
  const safeDt = Number.isFinite(dt) && dt > 0 ? dt : 0;

  if (!isPlaying) {
    if (rt.cues.length > 0) rt.cues.length = 0;
    if (rt.etchCounts.size > 0) rt.etchCounts.clear();
    rt.lastRoomRef = null;
    audio.clearEchoAudioDuck();
    return false;
  }

  if (rt.lastRoomRef !== null && rt.lastRoomRef !== world.room) {
    rt.cues.length = 0;
    rt.etchCounts.clear();
    audio.clearEchoAudioDuck();
  }
  rt.lastRoomRef = world.room;

  for (let i = rt.cues.length - 1; i >= 0; i--) {
    rt.cues[i].elapsed += safeDt;
    if (rt.cues[i].elapsed >= rt.cues[i].duration) rt.cues.splice(i, 1);
  }

  let anyWavering = false;
  const activeIds = new Set<number>();
  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    const st = e.echoName;
    if (!st || !isEchoWavering(e)) continue;
    anyWavering = true;
    activeIds.add(e.id);
    if (st.recognizeSec > 0) {
      const fullName = ECHO_NAMES[st.nameId].name;
      const count = computeEtchedLetterCount(fullName, st.recognizeSec);
      const prev = rt.etchCounts.get(e.id) ?? 0;
      if (count > prev) {
        const ch = fullName[count - 1];
        if (ch && ch.trim().length > 0) {
          const progress = Math.max(0, Math.min(1, st.recognizeSec / ECHO_NAME_RULES.recognizeSec));
          audio.atWorldX(e.x, () => audio.playEchoEtchStroke(progress));
        }
        rt.etchCounts.set(e.id, count);
      }
    } else {
      rt.etchCounts.delete(e.id);
    }
  }
  for (const id of rt.etchCounts.keys()) {
    if (!activeIds.has(id)) rt.etchCounts.delete(id);
  }

  return anyWavering;
}

// ---------------------------------------------------------------------------------------------
// Muro de Nombres session etching tracker (pure TS, headless-safe)
// ---------------------------------------------------------------------------------------------

let seenRestedOnWall: Set<EchoNameId> | null = null;
const restedThisSession = new Set<EchoNameId>();

/** Records that `nameId` was laid to rest during the current session so the wall etches it live once. */
export function markEchoNameRestedThisSession(nameId: EchoNameId): void {
  restedThisSession.add(nameId);
  seenRestedOnWall?.delete(nameId);
}

/** Returns rested names that should etch live on this wall visit, then marks them seen. */
export function consumeNewlyRestedForWall(restedNames: readonly string[]): EchoNameId[] {
  const validRested = restedNames.filter(isEchoNameId);
  if (seenRestedOnWall === null) {
    seenRestedOnWall = new Set(validRested.filter((id) => !restedThisSession.has(id)));
  }
  const newlyRested: EchoNameId[] = [];
  for (const id of validRested) {
    if (!seenRestedOnWall.has(id)) {
      newlyRested.push(id);
      seenRestedOnWall.add(id);
      restedThisSession.delete(id);
    }
  }
  return newlyRested;
}

export function resetNameWallSessionForTest(): void {
  seenRestedOnWall = null;
  restedThisSession.clear();
}
