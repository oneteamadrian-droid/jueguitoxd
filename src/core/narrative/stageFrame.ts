/**
 * What a staged scene looks like at one moment: a pure function of two shots and a clock, so the host and a guest who
 * only knows their names see the same. Nothing here reads the world.
 */
import type { StageDef, StagePose, StageShot, StageSpot } from '../../data/stages/stageTypes';

export interface StageSpotNow {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly face: number;
  readonly pose: StagePose;
  readonly seen: number;
  readonly act: number;
  /** World px covered since the shot began: the feet follow it. */
  readonly walked: number;
}

export interface StageLightNow { readonly x: number; readonly y: number; readonly r: number; readonly hex: string; readonly a: number }

export interface StageFrame {
  readonly camera: { readonly x: number; readonly y: number; readonly zoom: number };
  /** How much of the camera is of the scene. */
  readonly weight: number;
  readonly dark: number;
  readonly lights: readonly StageLightNow[];
  readonly cast: readonly StageSpotNow[];
}

interface ShotState {
  readonly camera: readonly [number, number, number];
  readonly dark: number;
  readonly lights: ReadonlyMap<string, Required<StageLightFull>>;
  readonly cast: ReadonlyMap<string, Required<StageSpot>>;
}
interface StageLightFull { x: number; y: number; r: number; hex: string; a: number }

export const STAGE_BLEND_SEC = 1.1;
/** The light comes back and the camera lets go after the last word, with the game already running. */
export const STAGE_LEAVE_SEC = 0.9;
const LAMP_HEX = '#ffb454';
const WALK_PX = 3;

const known = new WeakMap<StageDef, ReadonlyMap<string, ShotState>>();

/** Every shot with what it inherits from the ones written before it. */
export function shotStatesOf(def: StageDef): ReadonlyMap<string, ShotState> {
  const before = known.get(def);
  if (before) return before;
  const out = new Map<string, ShotState>();
  let last: ShotState = { camera: [0, 0, 1], dark: 0, lights: new Map(), cast: new Map() };
  for (const [id, shot] of Object.entries<StageShot>(def.shots)) {
    const lights = new Map(last.lights);
    for (const [name, l] of Object.entries(shot.lights ?? {})) lights.set(name, { ...(lights.get(name) ?? { x: 0, y: 0, r: 120, hex: LAMP_HEX, a: 0 }), ...l });
    const cast = new Map(last.cast);
    for (const [name, s] of Object.entries(shot.cast ?? {})) cast.set(name, { ...(cast.get(name) ?? { x: 0, y: 0, face: Math.PI, pose: 'idle' as const, seen: 1, act: 0 }), ...s });
    last = { camera: shot.camera ?? last.camera, dark: shot.dark ?? last.dark, lights, cast };
    out.set(id, last);
  }
  known.set(def, out);
  return out;
}

export const firstShotOf = (def: StageDef): string => Object.keys(def.shots)[0];

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const ease = (t: number): number => t * t * (3 - 2 * t);
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

export interface StageMoment {
  /** Shot it comes from. Null for a place that is waiting or was left behind: it has people and nothing else. */
  readonly from: string | null;
  readonly to: string;
  /** Seconds in this shot. */
  readonly sec: number;
  /** Seconds since the last word, or null while it goes on. */
  readonly leaving: number | null;
}

/**
 * `flip` is -1 when the place is seen mirrored. With `still`, for reduced motion, there is one camera for the whole
 * scene and nobody crosses it: whoever would have walked fades out and is there.
 */
export function stageFrameAt(def: StageDef, now: StageMoment, flip: 1 | -1 = 1, still = false): StageFrame {
  const states = shotStatesOf(def);
  const to = states.get(now.to) ?? states.get(firstShotOf(def))!;
  const from = now.from === null ? null : states.get(now.from) ?? null;
  const shot = def.shots[now.to] ?? {};
  const blend = Math.max(0.05, shot.blend ?? STAGE_BLEND_SEC);
  const at = (delay: number): number => ease(clamp01((now.sec - delay) / blend));
  const t = at(0);
  const stay = now.leaving === null ? 1 : 1 - ease(clamp01(now.leaving / STAGE_LEAVE_SEC));
  const seenFrom = still ? states.get(stillShotOf(def))! : to;

  const cast: StageSpotNow[] = [];
  const rest = def.rest ? states.get(def.rest) : undefined;
  let order = 0;
  for (const [id, b] of to.cast) {
    const a = from?.cast.get(id) ?? b;
    const moves = a !== b;
    const k = at(moves && shot.wave ? order++ * shot.wave : 0);
    const far = Math.hypot(b.x - a.x, b.y - a.y);
    const walking = !still && far > WALK_PX && k > 0.01 && k < 0.99;
    const jumps = still && far > WALK_PX;
    const place = jumps ? (k < 0.5 ? 0 : 1) : k;
    const left = now.leaving !== null && !rest?.cast.has(id) ? stay : 1;
    const seen = mix(from && !from.cast.has(id) ? 0 : a.seen, b.seen, k) * left * (jumps ? Math.abs(1 - 2 * k) : 1);
    const face = walking ? Math.atan2(b.y - a.y, b.x - a.x) : k < 0.5 ? a.face : b.face;
    cast.push({
      id, seen, x: mix(a.x, b.x, place) * flip, y: mix(a.y, b.y, place), face: flip < 0 ? Math.PI - face : face,
      pose: walking ? 'move' : k < 0.5 ? a.pose : b.pose, act: mix(a.act, b.act, k), walked: far * k,
    });
  }

  const lights: StageLightNow[] = [];
  for (const [name, b] of to.lights) {
    const a = from?.lights.get(name);
    const alpha = mix(a?.a ?? 0, b.a, t) * stay;
    if (alpha <= 0.005) continue;
    lights.push({ x: mix(a?.x ?? b.x, b.x, t) * flip, y: mix(a?.y ?? b.y, b.y, t), r: mix(a?.r ?? b.r, b.r, t), hex: b.hex, a: alpha });
  }

  const eye = from && !still ? from.camera : seenFrom.camera;
  const c = still ? 1 : t;
  return {
    camera: { x: mix(eye[0], seenFrom.camera[0], c) * flip, y: mix(eye[1], seenFrom.camera[1], c), zoom: still ? 1 : mix(eye[2], seenFrom.camera[2], c) },
    weight: (now.from === firstShotOf(def) ? t : 1) * stay,
    dark: mix(from?.dark ?? 0, to.dark, t) * stay,
    lights, cast,
  };
}

/** The second shot: the first is the place before anybody came near. */
const stillShotOf = (def: StageDef): string => Object.keys(def.shots)[1] ?? firstShotOf(def);
