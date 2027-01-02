/**
 * Tactile Dual-Motor Gamepad Haptics + Mobile `navigator.vibrate` Fallback:
 * - Light pulse (40 ms, 0.25) on crit / shield shatter
 * - Sharp dual-motor kick (90 ms, 0.75) on Perfect Parry / T3 Interrupt
 * - Deep rumble (180 ms, 0.90) on Boss phase change / defeat
 * Scaled cleanly by the camera/haptics Options slider (0 = disabled).
 */
export type HapticEventPresetId =
  | 'crit_or_shatter'
  | 'parry_or_t3_interrupt'
  | 'boss_phase_or_defeat'
  | 'dash'
  | 'hurt';

export interface HapticPreset {
  readonly durationMs: number;
  readonly strongMagnitude: number;
  readonly weakMagnitude: number;
}

export const HAPTICS_PRESETS: Readonly<Record<HapticEventPresetId, HapticPreset>> = {
  crit_or_shatter: { durationMs: 40, strongMagnitude: 0.25, weakMagnitude: 0.25 },
  parry_or_t3_interrupt: { durationMs: 90, strongMagnitude: 0.75, weakMagnitude: 0.75 },
  boss_phase_or_defeat: { durationMs: 180, strongMagnitude: 0.9, weakMagnitude: 0.9 },
  dash: { durationMs: 16, strongMagnitude: 0.1, weakMagnitude: 0.15 },
  hurt: { durationMs: 45, strongMagnitude: 0.45, weakMagnitude: 0.4 },
};

export interface ScaledHapticCommand {
  readonly durationMs: number;
  readonly strongMagnitude: number;
  readonly weakMagnitude: number;
  readonly vibrateMs: number;
}

export interface HapticActuatorLike {
  playEffect?: (
    type: 'dual-rumble',
    params: { startDelay: number; duration: number; strongMagnitude: number; weakMagnitude: number },
  ) => Promise<unknown> | unknown;
}

export interface HapticPadLike {
  readonly connected: boolean;
  readonly vibrationActuator?: HapticActuatorLike | null;
}

export interface TriggerHapticOptions {
  readonly intensityScale: number;
  readonly enabled?: boolean;
  /** Only that pad, and never the phone. Without it, the first pad that can shake. */
  readonly padIndex?: number;
  readonly getPads?: () => ReadonlyArray<HapticPadLike | null>;
  readonly vibrate?: (ms: number) => boolean | void;
}

/** Pure scaler computing dual-motor magnitudes & fallback vibrate duration; returns `null` when disabled (0%). */
export function computeScaledHapticCommand(
  presetId: HapticEventPresetId,
  intensityScale: number,
  enabled = true,
): ScaledHapticCommand | null {
  if (!enabled || !Number.isFinite(intensityScale) || intensityScale <= 0) return null;
  const scale = Math.max(0, Math.min(1, intensityScale));
  const preset = HAPTICS_PRESETS[presetId];
  return {
    durationMs: preset.durationMs,
    strongMagnitude: +(preset.strongMagnitude * scale).toFixed(4),
    weakMagnitude: +(preset.weakMagnitude * scale).toFixed(4),
    vibrateMs: Math.max(1, Math.round(preset.durationMs * scale)),
  };
}

/** Fires gamepad dual-motor rumble when available, falling back to mobile `navigator.vibrate`. Never throws. */
export function triggerTactileHaptic(
  presetId: HapticEventPresetId,
  opts: TriggerHapticOptions,
): boolean {
  const cmd = computeScaledHapticCommand(presetId, opts.intensityScale, opts.enabled ?? true);
  if (!cmd) return false;

  try {
    const pads = opts.getPads
      ? opts.getPads()
      : typeof navigator !== 'undefined' && typeof navigator.getGamepads === 'function'
        ? (Array.from(navigator.getGamepads()) as ReadonlyArray<HapticPadLike | null>)
        : [];
    const canShake = (p: HapticPadLike | null | undefined): boolean => Boolean(p?.connected && p.vibrationActuator?.playEffect);
    const pad = opts.padIndex === undefined ? pads.find(canShake) : [pads[opts.padIndex]].find(canShake);
    if (pad?.vibrationActuator?.playEffect) {
      void pad.vibrationActuator.playEffect('dual-rumble', {
        startDelay: 0,
        duration: cmd.durationMs,
        strongMagnitude: cmd.strongMagnitude,
        weakMagnitude: cmd.weakMagnitude,
      });
      return true;
    }
  } catch {
    /* ignore unsupported actuator */
  }
  if (opts.padIndex !== undefined) return false;

  try {
    const vibrateFn =
      opts.vibrate ??
      (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function'
        ? (ms: number) => navigator.vibrate(ms)
        : null);
    if (vibrateFn) {
      vibrateFn(cmd.vibrateMs);
      return true;
    }
  } catch {
    /* ignore blocked vibration API */
  }
  return false;
}
