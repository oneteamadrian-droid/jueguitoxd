/**
 * "Oído en la Puerta" — diegetic bulkhead listening system.
 * When Tres stands close to a sealed transition/bulkhead (without entering), this system resolves
 * ONLY a subtle audio cue and a slight camera lean toward the door:
 *   - `sahri_unison_breath`      -> Marea squad (`escuadra`)
 *   - `reversed_rain_lamp_double` -> Rift / Grieta (`grieta` / `rift`)
 *   - `dry_dead_air`             -> Stalk / ambush (`acecho` / `stalk`)
 *   - `warm_hum`                 -> Safe refuge or story room (`refuge` / `historia`)
 *   - `single_heavy_boot`        -> Duel / lone champion (`duelo` / `duel`)
 * Never emits text, icons, minimap reveals, or enemy counts.
 * Pure headless TypeScript (zero DOM, zero Math.random).
 */
import type { BreathCueKind, DoorAmbienceCueKind } from '../audio/bastionAudioSynth';
import type { Vec2 } from '../core/types';

export type DoorListenSectorKind =
  | 'combat'
  | 'escuadra'
  | 'grieta'
  | 'rift'
  | 'acecho'
  | 'stalk'
  | 'refuge'
  | 'refugio'
  | 'sanctuary'
  | 'historia'
  | 'duelo'
  | 'duel'
  | 'boss'
  | 'unknown';

export type DoorListenEncounterKind =
  | 'escuadra'
  | 'grieta'
  | 'rift'
  | 'acecho'
  | 'stalk'
  | 'refuge'
  | 'historia'
  | 'duelo'
  | 'duel'
  | 'boss'
  | 'none';

export type DoorListenOwner = 'pacto' | 'marea' | 'levantado' | 'grieta' | 'neutral' | 'none';

/** Decoupled bulkhead/transition descriptor wired by the Bastión/sector integrator. */
export interface DoorListenSource {
  /** Optional stable id for cooldown tracking across frames. */
  readonly id?: string;
  readonly sectorKind?: DoorListenSectorKind | string;
  readonly encounterKind?: DoorListenEncounterKind | string;
  readonly owner?: DoorListenOwner | string;
  /** World-space position of the sealed bulkhead (required for proximity & camera lean). */
  readonly x?: number;
  readonly y?: number;
  /** Defaults to `true`. Unsealed/open transitions emit no listen cue. */
  readonly sealed?: boolean;
  /** Optional per-door listen radius override (defaults to `DOOR_LISTEN_RULES.radiusPx`). */
  readonly listenRadiusPx?: number;
}

export type DoorListenCueId =
  | 'sahri_unison_breath'
  | 'reversed_rain_lamp_double'
  | 'dry_dead_air'
  | 'warm_hum'
  | 'single_heavy_boot'
  | 'none';

export interface DoorListenCueResult {
  readonly cueId: DoorListenCueId;
  /** Small camera lean vector toward the sealed bulkhead (zero when no positions are supplied). */
  readonly cameraLean: Readonly<Vec2>;
  /** Seconds between repeated diegetic pulses while Tres stays pressed near the bulkhead. */
  readonly repeatIntervalSec: number;
  readonly audible: boolean;
}

export interface DoorListenActiveState {
  readonly doorId: string;
  readonly source: DoorListenSource;
  readonly cueId: Exclude<DoorListenCueId, 'none'>;
  readonly cameraLean: Readonly<Vec2>;
  readonly repeatIntervalSec: number;
  readonly worldX: number;
}

export interface DoorListenRuntimeState {
  activeDoorId: string | null;
  activeCueId: DoorListenCueId;
  cameraLean: Vec2;
  pulseCooldownSec: number;
}

/** Minimal structural subset of `AudioEngine` needed to sound a bulkhead cue. */
export interface DoorListenAudioLike {
  atWorldX(worldX: number, fn: () => void): void;
  playBreathCue(kind: BreathCueKind): boolean;
  playReversedRainPulse(intensity?: number): boolean;
  playStalkStep(worldX: number): void;
  playDoorAmbienceCue?(kind: DoorAmbienceCueKind): boolean;
}

export const DOOR_LISTEN_RULES = {
  /** Radius in world px around a sealed transition where Tres hears what waits behind it. */
  radiusPx: 84,
  /** Maximum subtle camera lean toward the bulkhead in world px. */
  maxCameraLeanPx: 18,
  /** Camera lean easing speed (1/sec). */
  cameraLeanLerpRate: 9,
  /** Repeat intervals per cue kind while staying near the sealed door. */
  repeatSec: {
    sahri_unison_breath: 2.8,
    reversed_rain_lamp_double: 3.1,
    dry_dead_air: 2.4,
    warm_hum: 2.6,
    single_heavy_boot: 3.4,
  },
} as const;

const round2 = (n: number): number => Math.round(n * 100) / 100;

function normalizeToken(value: string | undefined): string {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function classifyCueFromToken(token: string): DoorListenCueId {
  if (!token || token === 'none' || token === 'unknown') return 'none';
  if (token === 'duelo' || token === 'duel' || token === 'boss' || token === 'miniboss') {
    return 'single_heavy_boot';
  }
  if (token === 'acecho' || token === 'stalk') {
    return 'dry_dead_air';
  }
  if (token === 'grieta' || token === 'rift' || token === 'corrupted') {
    return 'reversed_rain_lamp_double';
  }
  if (token === 'refuge' || token === 'refugio' || token === 'sanctuary' || token === 'historia') {
    return 'warm_hum';
  }
  if (token === 'escuadra' || token === 'marea' || token === 'squad') {
    return 'sahri_unison_breath';
  }
  return 'none';
}

function resolveCueId(source: DoorListenSource): DoorListenCueId {
  if (source.sealed === false) return 'none';
  const fromEncounter = classifyCueFromToken(normalizeToken(source.encounterKind));
  if (fromEncounter !== 'none') return fromEncounter;

  const sector = normalizeToken(source.sectorKind);
  const fromSector = classifyCueFromToken(sector);
  if (fromSector !== 'none') return fromSector;

  const owner = normalizeToken(source.owner);
  if (owner === 'grieta' || owner === 'levantado' || owner === 'rift') return 'reversed_rain_lamp_double';
  if (owner === 'marea' || owner === 'sahri') return 'sahri_unison_breath';
  if (owner === 'pacto') return 'warm_hum';
  if (sector === 'combat') return 'dry_dead_air';
  return 'none';
}

function computeCameraLean(source: DoorListenSource, listenerPos?: Vec2): Vec2 | null {
  if (!listenerPos || typeof source.x !== 'number' || typeof source.y !== 'number') {
    return { x: 0, y: 0 };
  }
  const dx = source.x - listenerPos.x;
  const dy = source.y - listenerPos.y;
  const dist = Math.hypot(dx, dy);
  const radius = source.listenRadiusPx ?? DOOR_LISTEN_RULES.radiusPx;
  if (dist > radius) return null;
  const proximity = Math.max(0.25, Math.min(1, 1 - dist / Math.max(1, radius)));
  const mag = DOOR_LISTEN_RULES.maxCameraLeanPx * proximity;
  if (dist < 1e-3) return { x: 0, y: -round2(mag) };
  return { x: round2((dx / dist) * mag), y: round2((dy / dist) * mag) };
}

/**
 * Pure diegetic door-listen resolver.
 * When `listenerPos` and bulkhead coordinates (`source.x`, `source.y`) are provided, also validates
 * radius proximity and computes the small camera lean vector toward the sealed bulkhead.
 */
export function getDoorListenCue(
  source: DoorListenSource,
  listenerPos?: Vec2,
): DoorListenCueResult {
  const cueId = resolveCueId(source);
  if (cueId === 'none') {
    return { cueId: 'none', cameraLean: { x: 0, y: 0 }, repeatIntervalSec: 0, audible: false };
  }
  const lean = computeCameraLean(source, listenerPos);
  if (lean === null) {
    return { cueId: 'none', cameraLean: { x: 0, y: 0 }, repeatIntervalSec: 0, audible: false };
  }
  return {
    cueId,
    cameraLean: lean,
    repeatIntervalSec: DOOR_LISTEN_RULES.repeatSec[cueId],
    audible: true,
  };
}

/** Finds the closest sealed audible bulkhead within listening radius of `listenerPos`. */
export function evaluateDoorListen(
  listenerPos: Vec2,
  doors: readonly DoorListenSource[],
): DoorListenActiveState | null {
  let best: DoorListenActiveState | null = null;
  let bestDist = Infinity;

  for (let i = 0; i < doors.length; i++) {
    const door = doors[i];
    if (typeof door.x !== 'number' || typeof door.y !== 'number') continue;
    const res = getDoorListenCue(door, listenerPos);
    if (!res.audible || res.cueId === 'none') continue;
    const dist = Math.hypot(door.x - listenerPos.x, door.y - listenerPos.y);
    if (dist < bestDist) {
      bestDist = dist;
      best = {
        doorId: door.id ?? `door:${i}:${Math.round(door.x)},${Math.round(door.y)}`,
        source: door,
        cueId: res.cueId,
        cameraLean: res.cameraLean,
        repeatIntervalSec: res.repeatIntervalSec,
        worldX: door.x,
      };
    }
  }
  return best;
}

/** Plays the matching PR 2 / Bastión AudioEngine sound for a resolved door cue at `worldX`. */
export function playDoorListenCue(
  audio: DoorListenAudioLike,
  cueId: DoorListenCueId,
  worldX: number,
): boolean {
  if (cueId === 'none') return false;
  if (cueId === 'sahri_unison_breath') {
    audio.atWorldX(worldX, () => { audio.playBreathCue('sahri_double'); });
    return true;
  }
  if (cueId === 'reversed_rain_lamp_double') {
    audio.atWorldX(worldX, () => {
      audio.playReversedRainPulse(0.62);
      audio.playDoorAmbienceCue?.('lamp_double_beat');
    });
    return true;
  }
  if (cueId === 'dry_dead_air') {
    audio.atWorldX(worldX, () => { audio.playDoorAmbienceCue?.('dry_dead_air'); });
    return true;
  }
  if (cueId === 'warm_hum') {
    audio.atWorldX(worldX, () => { audio.playDoorAmbienceCue?.('warm_hum'); });
    return true;
  }
  audio.playStalkStep(worldX);
  return true;
}

export function createDoorListenRuntimeState(): DoorListenRuntimeState {
  return {
    activeDoorId: null,
    activeCueId: 'none',
    cameraLean: { x: 0, y: 0 },
    pulseCooldownSec: 0,
  };
}

/**
 * Advances bulkhead listening state: smoothly eases camera lean toward the active door and triggers
 * rate-limited diegetic audio cues while Tres stays near a sealed bulkhead.
 */
export function stepDoorListenSystem(
  state: DoorListenRuntimeState,
  listenerPos: Vec2,
  doors: readonly DoorListenSource[],
  dt: number,
  audio?: DoorListenAudioLike | null,
): DoorListenActiveState | null {
  const safeDt = Math.max(0, dt);
  const active = evaluateDoorListen(listenerPos, doors);
  const targetX = active ? active.cameraLean.x : 0;
  const targetY = active ? active.cameraLean.y : 0;
  const alpha = Math.min(1, safeDt * DOOR_LISTEN_RULES.cameraLeanLerpRate);
  state.cameraLean.x = round2(state.cameraLean.x + (targetX - state.cameraLean.x) * alpha);
  state.cameraLean.y = round2(state.cameraLean.y + (targetY - state.cameraLean.y) * alpha);

  if (!active) {
    state.activeDoorId = null;
    state.activeCueId = 'none';
    state.pulseCooldownSec = 0;
    return null;
  }

  const switchedDoor = state.activeDoorId !== active.doorId || state.activeCueId !== active.cueId;
  state.activeDoorId = active.doorId;
  state.activeCueId = active.cueId;
  state.pulseCooldownSec = switchedDoor ? 0 : Math.max(0, state.pulseCooldownSec - safeDt);

  if (state.pulseCooldownSec <= 0) {
    if (audio) playDoorListenCue(audio, active.cueId, active.worldX);
    state.pulseCooldownSec = active.repeatIntervalSec;
  }
  return active;
}
