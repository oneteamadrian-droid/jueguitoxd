/**
 * Live renderer lifecycle, diagnostics & clean hybrid <-> canvas switching extracted from `GameController`.
 * Replaces the HTML `<canvas>` element when switching backends so HTML5's permanent 2D/WebGL context lock
 * can never trap the player on canvas or produce a blank screen.
 */
import {
  createGameRenderer,
  hasRendererBackend,
  type RendererBackendId,
  type RendererSelectionResult,
} from '../../renderer/rendererContract';
import {
  syncRendererUrlQuery,
  writeRendererPreference,
} from '../../renderer/rendererPreference';
import type { GameController } from '../GameController';
import { bindRendererContextLoss } from './controllerContextLoss';
import * as feedback from './controllerFeedback';
import { emitHudNow, snapCameraToLocal, type ControllerState } from './controllerState';

export interface SwitchRendererOptions {
  readonly persist?: boolean;
  readonly syncUrl?: boolean;
  readonly webglSupported?: boolean;
  readonly ensureHybrid?: () => Promise<void>;
}

/** Returns live runtime renderer diagnostics (reflects async WebGL fallback without erasing sync fallback causes). */
export function getLiveRendererDiagnostics(
  ctrl: GameController,
  state: ControllerState,
): RendererSelectionResult {
  const live = ctrl.renderer.getRuntimeDiagnostics?.();
  if (live && (live.fallbackReason !== null || state.rendererSelection.fallbackReason === null)) {
    state.rendererSelection = live;
    ctrl.rendererSelection = live;
    return live;
  }
  return state.rendererSelection;
}

/** Binds context-loss and runtime-fallback listeners on the currently active renderer. */
export function bindRendererRuntimeListeners(ctrl: GameController, state: ControllerState): void {
  bindRendererContextLoss(ctrl, state);
  ctrl.renderer.setFallbackListener?.((selection) => {
    state.rendererSelection = selection;
    ctrl.rendererSelection = selection;
    emitHudNow(ctrl, state);
  });
}

function replaceCanvasElement(current: HTMLCanvasElement): HTMLCanvasElement {
  if (typeof document === 'undefined' || !current.parentElement) return current;
  const fresh = document.createElement('canvas');
  fresh.className = current.className;
  const testId = current.getAttribute?.('data-testid');
  if (testId) fresh.setAttribute('data-testid', testId);
  current.parentElement.insertBefore(fresh, current);
  current.remove();
  return fresh;
}

async function defaultEnsureHybridRegistered(): Promise<void> {
  if (hasRendererBackend('hybrid')) return;
  const mod = await import('../../renderer/hybrid/HybridRenderer');
  mod.registerHybridRendererBackend();
}

/**
 * Cleanly switches between `'hybrid'` and `'canvas'` without a stale fallback latch:
 * persists the explicit user preference, swaps to a fresh `<canvas>`, mounts the new backend,
 * rebinds input/quality/listeners, clears room caches, and emits HUD immediately.
 */
export async function switchRendererBackend(
  ctrl: GameController,
  state: ControllerState,
  targetBackend: RendererBackendId,
  options?: SwitchRendererOptions,
): Promise<RendererSelectionResult> {
  if (options?.persist !== false) {
    writeRendererPreference(targetBackend);
  }
  if (options?.syncUrl !== false) {
    syncRendererUrlQuery(targetBackend);
  }
  if (targetBackend === 'hybrid' && !hasRendererBackend('hybrid')) {
    await (options?.ensureHybrid ?? defaultEnsureHybridRegistered)();
  }

  ctrl.renderer.setContextLossListener?.(null);
  ctrl.renderer.setFallbackListener?.(null);
  ctrl.renderer.dispose();

  const oldCanvas = state.canvas;
  oldCanvas.removeEventListener('pointerdown', state.handleFirstUserGesture);
  if (typeof window !== 'undefined') ctrl.input.detach();

  const nextCanvas = replaceCanvasElement(oldCanvas);
  state.canvas = nextCanvas;
  if (typeof window !== 'undefined') {
    ctrl.input.attach(
      nextCanvas,
      (code) => {
        ctrl.audio.unlock();
        feedback.handleShortcut(ctrl, state, code);
      },
      (dir) => {
        if (ctrl.fsm.is('playing') || ctrl.fsm.is('hub')) {
          ctrl.cycleWeapon(dir);
        }
      },
    );
  }
  nextCanvas.addEventListener('pointerdown', state.handleFirstUserGesture, { passive: true });

  const created = createGameRenderer(nextCanvas, {
    preferredBackend: targetBackend,
    ...(options?.webglSupported !== undefined ? { webglSupported: options.webglSupported } : {}),
  });
  ctrl.renderer = created.renderer;
  ctrl.rendererSelection = created.selection;
  state.rendererSelection = created.selection;
  state.contextLost = false;

  ctrl.renderer.setLowQualityLighting?.(ctrl.world.lowQualityLighting);
  if (ctrl.renderer.setGraphicsQuality) {
    ctrl.renderer.setGraphicsQuality(ctrl.world.graphicsQuality);
  } else {
    ctrl.renderer.setBloomQuality?.(ctrl.world.bloomQuality);
  }
  bindRendererRuntimeListeners(ctrl, state);
  ctrl.renderer.clearRoomCaches();
  snapCameraToLocal(ctrl);
  emitHudNow(ctrl, state);
  return getLiveRendererDiagnostics(ctrl, state);
}
