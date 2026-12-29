/**
 * Tres Somatic Fear System (`somaticFearSystem.ts`):
 * - States: `'calm' | 'alert' | 'fear' | 'exhausted'`.
 * - Triggered ONLY in scripted narrative moments (Reyes rising / cutting a Name, fake-Ilsa radio beat,
 *   Bed 7, Monolith antechamber) via `triggerSomaticFearBeat(world, kind, durationSec)`.
 * - Exposes `idleHandTremor01`, `shortBreathActive`, `twoTapOffbeatMs` for HUD/renderer/audio.
 * - NEVER reduces combat aim accuracy or steals player control. Pure headless TypeScript.
 */
import type { World } from '../core/World';

export type SomaticFearState = 'calm' | 'alert' | 'fear' | 'exhausted';

export type SomaticFearBeatKind =
  | 'reyes_rising'
  | 'cut_name_or_reyes'
  | 'fake_ilsa_radio'
  | 'bed_7'
  | 'monolith_antechamber'
  | 'descent_exhaustion'
  | 'hundred_bodies_gesture';

export interface SomaticFearRuntime {
  state: SomaticFearState;
  activeKind: SomaticFearBeatKind | null;
  timerSec: number;
  durationSec: number;
  exhaustedTimerSec: number;
  phaseSec: number;
  /** Subtle tremor (0..1) on idle hands only; never modifies aimAngle or shot spread. */
  idleHandTremor01: number;
  /** Signals shallow/short breath cues for audio & HUD presentation. */
  shortBreathActive: boolean;
  /** Slight offbeat timing offset in ms for two-tap mic / heartbeat feel. */
  twoTapOffbeatMs: number;
}

export interface SomaticFearSignals {
  readonly state: SomaticFearState;
  readonly activeKind: SomaticFearBeatKind | null;
  readonly idleHandTremor01: number;
  readonly shortBreathActive: boolean;
  readonly twoTapOffbeatMs: number;
}

interface BeatPreset {
  readonly initialState: 'alert' | 'fear';
  readonly defaultDurationSec: number;
  readonly exhaustedTailSec: number;
  readonly tremorPeak01: number;
  readonly offbeatMs: number;
}

const BEAT_PRESETS: Readonly<Record<SomaticFearBeatKind, BeatPreset>> = {
  reyes_rising: { initialState: 'fear', defaultDurationSec: 4.11, exhaustedTailSec: 1.5, tremorPeak01: 0.92, offbeatMs: 88 },
  cut_name_or_reyes: { initialState: 'fear', defaultDurationSec: 2.4, exhaustedTailSec: 1.25, tremorPeak01: 0.85, offbeatMs: 76 },
  fake_ilsa_radio: { initialState: 'fear', defaultDurationSec: 3.2, exhaustedTailSec: 1.2, tremorPeak01: 0.78, offbeatMs: 94 },
  bed_7: { initialState: 'fear', defaultDurationSec: 3.6, exhaustedTailSec: 1.6, tremorPeak01: 0.82, offbeatMs: 82 },
  monolith_antechamber: { initialState: 'alert', defaultDurationSec: 3.0, exhaustedTailSec: 0.9, tremorPeak01: 0.48, offbeatMs: 46 },
  descent_exhaustion: { initialState: 'fear', defaultDurationSec: 0, exhaustedTailSec: 3.0, tremorPeak01: 0.9, offbeatMs: 68 },
  hundred_bodies_gesture: { initialState: 'fear', defaultDurationSec: 4.5, exhaustedTailSec: 1.8, tremorPeak01: 0.96, offbeatMs: 96 },
};

export const SOMATIC_FEAR_CONFIG = {
  idleSpeedThresholdPx: 36,
  exhaustedTremorScale: 0.35,
  exhaustedOffbeatMs: 32,
} as const;

export function createSomaticFearRuntime(): SomaticFearRuntime {
  return {
    state: 'calm',
    activeKind: null,
    timerSec: 0,
    durationSec: 0,
    exhaustedTimerSec: 0,
    phaseSec: 0,
    idleHandTremor01: 0,
    shortBreathActive: false,
    twoTapOffbeatMs: 0,
  };
}

export function getSomaticFearRuntime(world: World): SomaticFearRuntime {
  if (!world.runtime.somaticFear) world.runtime.somaticFear = createSomaticFearRuntime();
  return world.runtime.somaticFear;
}

function refreshSignals(world: World, rt: SomaticFearRuntime): void {
  const player = world.getLocalPlayer();
  const moveSpeed = player ? Math.hypot(player.vx, player.vy) : 0;
  const isIdleHands =
    Boolean(player) &&
    moveSpeed <= SOMATIC_FEAR_CONFIG.idleSpeedThresholdPx &&
    !player.weaponCharging &&
    player.dashTimer <= 0;

  if (rt.state === 'calm') {
    rt.idleHandTremor01 = 0;
    rt.shortBreathActive = false;
    rt.twoTapOffbeatMs = 0;
    return;
  }

  const preset = rt.activeKind ? BEAT_PRESETS[rt.activeKind] : BEAT_PRESETS.reyes_rising;
  const wave = 0.72 + 0.28 * Math.sin(rt.phaseSec * 19.0);

  if (rt.state === 'exhausted') {
    const tailRatio = Math.max(0, Math.min(1, rt.exhaustedTimerSec / Math.max(0.2, preset.exhaustedTailSec)));
    rt.idleHandTremor01 = isIdleHands
      ? +(preset.tremorPeak01 * SOMATIC_FEAR_CONFIG.exhaustedTremorScale * tailRatio * wave).toFixed(3)
      : 0;
    rt.shortBreathActive = tailRatio > 0.25;
    rt.twoTapOffbeatMs = Math.round(SOMATIC_FEAR_CONFIG.exhaustedOffbeatMs * tailRatio);
    return;
  }

  const progressRatio = rt.durationSec > 0 ? Math.max(0, Math.min(1, rt.timerSec / rt.durationSec)) : 0;
  const intensity = 0.45 + 0.55 * progressRatio;
  rt.idleHandTremor01 = isIdleHands ? +(preset.tremorPeak01 * intensity * wave).toFixed(3) : 0;
  rt.shortBreathActive = rt.state === 'fear' || progressRatio > 0.35;
  rt.twoTapOffbeatMs = Math.round(preset.offbeatMs * intensity);
}

/** Triggers a scripted narrative somatic fear beat on Tres (never modifies aim or player controls). */
export function triggerSomaticFearBeat(
  world: World,
  kind: SomaticFearBeatKind,
  durationSec?: number,
): SomaticFearRuntime {
  const rt = getSomaticFearRuntime(world);
  const preset = BEAT_PRESETS[kind];
  const resolved =
    typeof durationSec === 'number' && Number.isFinite(durationSec) && durationSec > 0
      ? durationSec
      : preset.defaultDurationSec;

  rt.activeKind = kind;
  rt.state = preset.initialState;
  rt.durationSec = Math.max(rt.timerSec, resolved);
  rt.timerSec = Math.max(rt.timerSec, resolved);
  rt.exhaustedTimerSec = preset.exhaustedTailSec;
  refreshSignals(world, rt);

  world.bus.emit('somaticFearBeat', {
    kind,
    state: rt.state,
    durationSec: rt.durationSec,
    twoTapOffbeatMs: rt.twoTapOffbeatMs,
  });
  return rt;
}

/** Holds Tres in the somatic `'exhausted'` state (e.g. Act 2 El Descenso Floor 4 & exit room) without ever altering combat aim or controls. */
export function sustainSomaticExhaustion(
  world: World,
  durationSec = 2.5,
): SomaticFearRuntime {
  const rt = getSomaticFearRuntime(world);
  const safeDuration = Number.isFinite(durationSec) && durationSec > 0 ? durationSec : 2.5;
  rt.activeKind = 'descent_exhaustion';
  rt.state = 'exhausted';
  rt.timerSec = 0;
  rt.durationSec = 0;
  rt.exhaustedTimerSec = Math.max(rt.exhaustedTimerSec, safeDuration);
  refreshSignals(world, rt);
  return rt;
}

/** Advances somatic fear timers deterministically each simulation step. */
export function tickSomaticFearSystem(world: World, dt: number): SomaticFearRuntime {
  const rt = getSomaticFearRuntime(world);
  if (dt <= 0) return rt;
  rt.phaseSec += dt;

  if (rt.state === 'fear' || rt.state === 'alert') {
    rt.timerSec = Math.max(0, rt.timerSec - dt);
    if (rt.timerSec <= 1e-6) {
      rt.timerSec = 0;
      if (rt.state === 'fear' && rt.exhaustedTimerSec > 0) {
        rt.state = 'exhausted';
      } else {
        rt.state = 'calm';
        rt.activeKind = null;
        rt.exhaustedTimerSec = 0;
      }
    }
  } else if (rt.state === 'exhausted') {
    rt.exhaustedTimerSec = Math.max(0, rt.exhaustedTimerSec - dt);
    if (rt.exhaustedTimerSec <= 1e-6) {
      rt.exhaustedTimerSec = 0;
      rt.state = 'calm';
      rt.activeKind = null;
    }
  }

  refreshSignals(world, rt);
  return rt;
}

export function getSomaticFearSignals(world: World): SomaticFearSignals {
  const rt = getSomaticFearRuntime(world);
  return {
    state: rt.state,
    activeKind: rt.activeKind,
    idleHandTremor01: rt.idleHandTremor01,
    shortBreathActive: rt.shortBreathActive,
    twoTapOffbeatMs: rt.twoTapOffbeatMs,
  };
}
