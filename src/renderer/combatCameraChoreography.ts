/**
 * Dynamic Combat Camera Choreography (`combatCameraChoreography.ts`):
 * Purely visual, zero-per-frame-allocation camera feel layer layered cleanly on top
 * of `Camera` inside `CanvasRenderer` and synchronized across Normal/Emissive/Deferred/UV passes:
 * - Aim Look-Ahead: up to 38px (hard-capped <= 42px) along normalized aim vector in combat rooms
 *   (disabled in Hub and zeroed when `reducedMotion` is enabled), exponentially damped (`1 - exp(-dt * 8)`).
 * - Directional Recoil Kick: 4-12px impulse opposite to weapon fire / melee slash vector (capped <= 14px),
 *   spring-damped recovery (`1 - exp(-dt * 18)`).
 * - Tactical Micro-Zoom: +0.035 parry / +0.025 multi-kill (>= 3) / +0.055 boss phase break,
 *   clamped to `1.0..1.06`, decaying smoothly over `0.28s`, disabled under `reducedMotion`.
 */
import type { WeaponId } from '../core/types';
import { getCombatRecoilPx } from '../data/weaponImpactTable';
import type { Camera } from '../engine/Camera';

export const CAMERA_CHOREOGRAPHY_CONFIG = {
  maxLookAheadPx: 38,
  hardMaxLookAheadPx: 42,
  lookAheadDampRate: 8,
  minRecoilImpulsePx: 4,
  maxRecoilImpulsePx: 12,
  maxRecoilPx: 14,
  recoilDampRate: 18,
  minZoomScale: 1.0,
  maxZoomScale: 1.06,
  zoomDecaySec: 0.28,
  zoomBoostParry: 0.035,
  zoomBoostMultiKill: 0.025,
  zoomBoostBossPhase: 0.055,
} as const;

export type CombatCameraZoomReason = 'parry' | 'multi_kill' | 'boss_phase';

export interface CombatCameraView {
  aimX: number;
  aimY: number;
  zoom: number;
  shakeX: number;
  shakeY: number;
  lookAheadX: number;
  lookAheadY: number;
  recoilX: number;
  recoilY: number;
  zoomScale: number;
}

export interface CombatCameraChoreographyState {
  lookAheadX: number;
  lookAheadY: number;
  recoilX: number;
  recoilY: number;
  zoomBoost: number;
  zoomPeakBoost: number;
  zoomTimerSec: number;
  zoomScale: number;
  moodZoomMult: number;
  focusOffsetX: number;
  focusOffsetY: number;
  readonly resolvedView: CombatCameraView;
}

export interface CombatCameraStepInput {
  readonly dtSec: number;
  readonly aimDirX: number;
  readonly aimDirY: number;
  readonly aimWeight?: number;
  readonly lookAheadRateOverride?: number;
  readonly moodZoomMult?: number;
  readonly focusOffsetX?: number;
  readonly focusOffsetY?: number;
  readonly isHub: boolean;
  readonly reducedMotion: boolean;
  readonly shakeScale?: number;
}

function clampFinite(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return value < min ? min : value > max ? max : value;
}

export function createCombatCameraChoreographyState(): CombatCameraChoreographyState {
  return {
    lookAheadX: 0,
    lookAheadY: 0,
    recoilX: 0,
    recoilY: 0,
    zoomBoost: 0,
    zoomPeakBoost: 0,
    zoomTimerSec: 0,
    zoomScale: CAMERA_CHOREOGRAPHY_CONFIG.minZoomScale,
    moodZoomMult: 1.0,
    focusOffsetX: 0,
    focusOffsetY: 0,
    resolvedView: {
      aimX: 0,
      aimY: 0,
      zoom: 1,
      shakeX: 0,
      shakeY: 0,
      lookAheadX: 0,
      lookAheadY: 0,
      recoilX: 0,
      recoilY: 0,
      zoomScale: 1,
    },
  };
}

export function resetCombatCameraChoreography(state: CombatCameraChoreographyState): void {
  state.lookAheadX = 0;
  state.lookAheadY = 0;
  state.recoilX = 0;
  state.recoilY = 0;
  state.zoomBoost = 0;
  state.zoomPeakBoost = 0;
  state.zoomTimerSec = 0;
  state.zoomScale = CAMERA_CHOREOGRAPHY_CONFIG.minZoomScale;
  state.moodZoomMult = 1.0;
  state.focusOffsetX = 0;
  state.focusOffsetY = 0;
}

/** Resolves tactile directional recoil strength (4-12px) from the unified weapon impact table. */
export function resolveWeaponRecoilStrengthPx(
  source: WeaponId | 'melee' | 'hammer' | 'parry',
): number {
  return getCombatRecoilPx(source);
}

/**
 * Applies a directional recoil impulse opposite to the shot/slash vector `(shotDirX, shotDirY)`.
 * Clamped to `<= 14px` total magnitude and suppressed when `reducedMotion` is enabled.
 */
export function applyCombatCameraRecoil(
  state: CombatCameraChoreographyState,
  shotDirX: number,
  shotDirY: number,
  strengthPx: number,
  reducedMotion = false,
  shakeScale = 1,
): void {
  const scale = clampFinite(shakeScale, 0, 1, 1);
  if (reducedMotion || scale <= 0) {
    state.recoilX = 0;
    state.recoilY = 0;
    return;
  }
  const len = Math.hypot(shotDirX, shotDirY);
  if (!Number.isFinite(len) || len < 1e-4) return;
  const impulse = clampFinite(strengthPx, 0, CAMERA_CHOREOGRAPHY_CONFIG.maxRecoilImpulsePx, 0) * scale;
  if (impulse <= 0) return;

  // Kick opposite to the shot/slash vector
  state.recoilX += (-shotDirX / len) * impulse;
  state.recoilY += (-shotDirY / len) * impulse;

  const mag = Math.hypot(state.recoilX, state.recoilY);
  const cap = CAMERA_CHOREOGRAPHY_CONFIG.maxRecoilPx * scale;
  if (mag > cap && mag > 1e-4) {
    state.recoilX = (state.recoilX / mag) * cap;
    state.recoilY = (state.recoilY / mag) * cap;
  }
}

/**
 * Triggers a tactical micro-zoom pulse (`1.0..1.06`, decaying smoothly over `0.28s`).
 * Suppressed cleanly under `reducedMotion`.
 */
export function triggerCombatCameraMicroZoom(
  state: CombatCameraChoreographyState,
  reasonOrBoost: CombatCameraZoomReason | number,
  reducedMotion = false,
  shakeScale = 1,
): void {
  const scale = clampFinite(shakeScale, 0, 1, 1);
  if (reducedMotion || scale <= 0) {
    state.zoomBoost = 0;
    state.zoomPeakBoost = 0;
    state.zoomTimerSec = 0;
    state.zoomScale = CAMERA_CHOREOGRAPHY_CONFIG.minZoomScale;
    return;
  }
  const rawBoost =
    reasonOrBoost === 'parry'
      ? CAMERA_CHOREOGRAPHY_CONFIG.zoomBoostParry
      : reasonOrBoost === 'multi_kill'
        ? CAMERA_CHOREOGRAPHY_CONFIG.zoomBoostMultiKill
        : reasonOrBoost === 'boss_phase'
          ? CAMERA_CHOREOGRAPHY_CONFIG.zoomBoostBossPhase
          : reasonOrBoost;
  const maxBoost = CAMERA_CHOREOGRAPHY_CONFIG.maxZoomScale - CAMERA_CHOREOGRAPHY_CONFIG.minZoomScale;
  const boost = clampFinite(rawBoost, 0, maxBoost, 0) * Math.max(0.5, scale);
  if (boost <= 0) return;
  state.zoomPeakBoost = Math.min(maxBoost, Math.max(state.zoomBoost, boost));
  state.zoomBoost = state.zoomPeakBoost;
  state.zoomTimerSec = CAMERA_CHOREOGRAPHY_CONFIG.zoomDecaySec;
  state.zoomScale = clampFinite(
    CAMERA_CHOREOGRAPHY_CONFIG.minZoomScale + state.zoomBoost,
    CAMERA_CHOREOGRAPHY_CONFIG.minZoomScale,
    CAMERA_CHOREOGRAPHY_CONFIG.maxZoomScale,
    CAMERA_CHOREOGRAPHY_CONFIG.minZoomScale,
  );
}

/** Advances aim look-ahead, spring-damped recoil recovery, and micro-zoom decay (zero allocs). */
export function stepCombatCameraChoreography(
  state: CombatCameraChoreographyState,
  input: CombatCameraStepInput,
): void {
  const dt = clampFinite(input.dtSec, 0, 0.1, 0);
  const scale = clampFinite(input.shakeScale ?? 1, 0, 1, 1);

  if (input.reducedMotion || scale <= 0) {
    resetCombatCameraChoreography(state);
    return;
  }

  // 1. Aim Look-Ahead (up to 38px along normalized aim vector, disabled in Hub)
  let targetLookX = 0;
  let targetLookY = 0;
  if (!input.isHub) {
    const aimLen = Math.hypot(input.aimDirX, input.aimDirY);
    const weight = clampFinite(input.aimWeight ?? 1, 0, 1, 1);
    if (Number.isFinite(aimLen) && aimLen > 1e-4 && weight > 0) {
      const dist = Math.min(
        CAMERA_CHOREOGRAPHY_CONFIG.hardMaxLookAheadPx,
        CAMERA_CHOREOGRAPHY_CONFIG.maxLookAheadPx * weight * scale,
      );
      targetLookX = (input.aimDirX / aimLen) * dist;
      targetLookY = (input.aimDirY / aimLen) * dist;
    }
  }
  const lookRate = clampFinite(
    input.lookAheadRateOverride ?? CAMERA_CHOREOGRAPHY_CONFIG.lookAheadDampRate,
    2.0,
    18.0,
    CAMERA_CHOREOGRAPHY_CONFIG.lookAheadDampRate,
  );
  const lookBlend = 1 - Math.exp(-dt * lookRate);
  state.lookAheadX += (targetLookX - state.lookAheadX) * lookBlend;
  state.lookAheadY += (targetLookY - state.lookAheadY) * lookBlend;
  state.moodZoomMult = input.isHub ? 1.0 : clampFinite(input.moodZoomMult ?? 1.0, 0.88, 1.12, 1.0);
  state.focusOffsetX = input.isHub ? 0 : clampFinite(input.focusOffsetX ?? 0, -140, 140, 0);
  state.focusOffsetY = input.isHub ? 0 : clampFinite(input.focusOffsetY ?? 0, -140, 140, 0);
  const lookMag = Math.hypot(state.lookAheadX, state.lookAheadY);
  if (lookMag > CAMERA_CHOREOGRAPHY_CONFIG.hardMaxLookAheadPx) {
    const ratio = CAMERA_CHOREOGRAPHY_CONFIG.hardMaxLookAheadPx / lookMag;
    state.lookAheadX *= ratio;
    state.lookAheadY *= ratio;
  } else if (lookMag < 0.01 && targetLookX === 0 && targetLookY === 0) {
    state.lookAheadX = 0;
    state.lookAheadY = 0;
  }

  // 2. Directional Recoil Kick spring recovery (`1 - exp(-dt * 18)`)
  const recoilBlend = 1 - Math.exp(-dt * CAMERA_CHOREOGRAPHY_CONFIG.recoilDampRate);
  state.recoilX += (0 - state.recoilX) * recoilBlend;
  state.recoilY += (0 - state.recoilY) * recoilBlend;
  const recoilMag = Math.hypot(state.recoilX, state.recoilY);
  if (recoilMag > CAMERA_CHOREOGRAPHY_CONFIG.maxRecoilPx) {
    const ratio = CAMERA_CHOREOGRAPHY_CONFIG.maxRecoilPx / recoilMag;
    state.recoilX *= ratio;
    state.recoilY *= ratio;
  } else if (recoilMag < 0.02) {
    state.recoilX = 0;
    state.recoilY = 0;
  }

  // 3. Tactical Micro-Zoom smooth decay over `0.28s`
  if (state.zoomTimerSec > 0 && state.zoomPeakBoost > 0) {
    state.zoomTimerSec = Math.max(0, state.zoomTimerSec - dt);
    const t = state.zoomTimerSec / CAMERA_CHOREOGRAPHY_CONFIG.zoomDecaySec;
    state.zoomBoost = state.zoomPeakBoost * (t * t);
    if (state.zoomTimerSec <= 0) {
      state.zoomBoost = 0;
      state.zoomPeakBoost = 0;
    }
  } else {
    state.zoomBoost = 0;
    state.zoomPeakBoost = 0;
  }
  state.zoomScale = clampFinite(
    CAMERA_CHOREOGRAPHY_CONFIG.minZoomScale + state.zoomBoost,
    CAMERA_CHOREOGRAPHY_CONFIG.minZoomScale,
    CAMERA_CHOREOGRAPHY_CONFIG.maxZoomScale,
    CAMERA_CHOREOGRAPHY_CONFIG.minZoomScale,
  );
}

/** Resolves synchronized effective camera transform into a reused view struct (zero allocs). */
export function resolveCombatCameraView(
  state: CombatCameraChoreographyState,
  camera: Pick<Camera, 'x' | 'y' | 'zoom' | 'shakeX' | 'shakeY'>,
): CombatCameraView {
  const baseZoom = Math.max(0.5, Number.isFinite(camera.zoom) ? camera.zoom : 1);
  const view = state.resolvedView;
  view.aimX = (Number.isFinite(camera.x) ? camera.x : 0) + state.lookAheadX + state.focusOffsetX;
  view.aimY = (Number.isFinite(camera.y) ? camera.y : 0) + state.lookAheadY + state.focusOffsetY;
  view.zoom = Math.max(0.5, baseZoom * state.zoomScale * state.moodZoomMult);
  view.shakeX = (Number.isFinite(camera.shakeX) ? camera.shakeX : 0) + state.recoilX;
  view.shakeY = (Number.isFinite(camera.shakeY) ? camera.shakeY : 0) + state.recoilY;
  view.lookAheadX = state.lookAheadX;
  view.lookAheadY = state.lookAheadY;
  view.recoilX = state.recoilX;
  view.recoilY = state.recoilY;
  view.zoomScale = state.zoomScale;
  return view;
}
