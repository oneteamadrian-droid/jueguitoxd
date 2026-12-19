/**
 * Live Input Device Tracker with 300 ms hysteresis to prevent glyph flicker:
 * Auto-detects `keyboard_mouse` | `gamepad` | `touch` and drives Action Dock + Diegetic Onboarding glyph labels.
 * Pure TypeScript core (DOM listeners safely guarded for headless tests).
 */
import type { InputGlyphMode } from '../../systems/diegeticOnboarding';

export type InputDeviceKind = 'keyboard_mouse' | 'gamepad' | 'touch';
export const INPUT_DEVICE_HYSTERESIS_MS = 300 as const;

export function deviceKindToGlyphMode(kind: InputDeviceKind): InputGlyphMode {
  if (kind === 'gamepad') return 'gamepad';
  if (kind === 'touch') return 'touch';
  return 'pc';
}

export class InputDeviceTracker {
  private activeDevice: InputDeviceKind;
  private lastSwitchAtMs = Number.NEGATIVE_INFINITY;
  private lastActiveAtMs = Number.NEGATIVE_INFINITY;
  private readonly listeners = new Set<(device: InputDeviceKind) => void>();

  constructor(
    initial: InputDeviceKind = 'keyboard_mouse',
    private readonly hysteresisMs: number = INPUT_DEVICE_HYSTERESIS_MS,
  ) {
    this.activeDevice = initial;
  }

  public getDevice(): InputDeviceKind {
    return this.activeDevice;
  }

  public getGlyphMode(): InputGlyphMode {
    return deviceKindToGlyphMode(this.activeDevice);
  }

  /**
   * Reports activity from a candidate input device at `nowMs`.
   * Returns `true` only when the active device actually switched after clearing the hysteresis window.
   */
  public reportActivity(candidate: InputDeviceKind, nowMs: number = Date.now()): boolean {
    const safeNow = Number.isFinite(nowMs) ? nowMs : 0;
    if (candidate === this.activeDevice) {
      this.lastActiveAtMs = safeNow;
      return false;
    }
    const anchor = Math.max(this.lastSwitchAtMs, this.lastActiveAtMs);
    if (Number.isFinite(anchor) && safeNow - anchor < this.hysteresisMs) {
      return false;
    }
    this.activeDevice = candidate;
    this.lastSwitchAtMs = safeNow;
    this.lastActiveAtMs = safeNow;
    for (const listener of this.listeners) {
      listener(candidate);
    }
    return true;
  }

  public subscribe(listener: (device: InputDeviceKind) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
}

export const globalInputDeviceTracker = new InputDeviceTracker();

/** Attaches window input listeners driving `globalInputDeviceTracker` (ref-counted, safe in headless). */
let activeRefCount = 0;
let teardownListeners: (() => void) | null = null;

export function attachGlobalInputDeviceListeners(): () => void {
  if (typeof window === 'undefined') return () => undefined;
  activeRefCount += 1;
  if (!teardownListeners) {
    let lastMouseX = Number.NaN;
    let lastMouseY = Number.NaN;
    const onKeyDown = () => globalInputDeviceTracker.reportActivity('keyboard_mouse', performance.now());
    const onTouchStart = () => globalInputDeviceTracker.reportActivity('touch', performance.now());
    const onPointerDown = (ev: PointerEvent) => {
      if (ev.pointerType === 'touch') globalInputDeviceTracker.reportActivity('touch', performance.now());
      else globalInputDeviceTracker.reportActivity('keyboard_mouse', performance.now());
    };
    const onPointerMove = (ev: PointerEvent) => {
      if (ev.pointerType === 'touch') {
        globalInputDeviceTracker.reportActivity('touch', performance.now());
        return;
      }
      if (ev.pointerType !== 'mouse') return;
      if (Number.isFinite(lastMouseX) && Math.hypot(ev.clientX - lastMouseX, ev.clientY - lastMouseY) < 6) {
        return;
      }
      lastMouseX = ev.clientX;
      lastMouseY = ev.clientY;
      globalInputDeviceTracker.reportActivity('keyboard_mouse', performance.now());
    };
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('touchstart', onTouchStart, { capture: true, passive: true });
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('pointermove', onPointerMove, { capture: true, passive: true });
    teardownListeners = () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('touchstart', onTouchStart, true);
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('pointermove', onPointerMove, true);
    };
  }
  let disposed = false;
  return () => {
    if (disposed) return;
    disposed = true;
    activeRefCount = Math.max(0, activeRefCount - 1);
    if (activeRefCount === 0 && teardownListeners) {
      teardownListeners();
      teardownListeners = null;
    }
  };
}
