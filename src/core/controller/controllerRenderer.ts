/**
 * Live renderer lifecycle, diagnostics, solo-safe WebGL context-loss guard,
 * and clean hybrid <-> canvas switching for `GameController`.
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
import type { World } from '../World';
import * as feedback from './controllerFeedback';
import { emitHudNow, snapCameraToLocal, type ControllerState } from './controllerState';

export const CONTEXT_LOSS_NOTICE_TEXT = 'Recuperando la imagen…' as const;

export interface SwitchRendererOptions {
  readonly persist?: boolean;
  readonly syncUrl?: boolean;
  readonly webglSupported?: boolean;
  readonly ensureHybrid?: () => Promise<void>;
}

export function isSoloContextLossEligible(world: World): boolean {
  return world.netRole === 'solo' && world.players.length <= 1;
}

export function isRendererContextLost(ctrl: GameController): boolean {
  return Boolean(ctrl.renderer.isContextLost?.());
}

/** True when solo simulation must remain paused waiting for WebGL recovery or first canvas fallback frame. */
export function isSoloFrozenByContextLoss(ctrl: GameController, state: ControllerState): boolean {
  return isSoloContextLossEligible(ctrl.world) && (state.contextLost || isRendererContextLost(ctrl));
}

/**
 * Synchronizes `state.contextLost` with the active renderer, resets solo accumulator/inputs on transitions,
 * and pushes an immediate HUD update so `"Recuperando la imagen…"` appears/clears on the exact frame.
 */
export function syncContextLossState(ctrl: GameController, state: ControllerState): boolean {
  const lost = isRendererContextLost(ctrl);
  if (lost === state.contextLost) return lost;
  state.contextLost = lost;
  if (isSoloContextLossEligible(ctrl.world)) {
    ctrl.input.clearAll();
    ctrl.loop.resetAccumulator();
  }
  emitHudNow(ctrl, state);
  return lost;
}

export function bindRendererContextLoss(ctrl: GameController, state: ControllerState): void {
  ctrl.renderer.setContextLossListener?.(() => {
    syncContextLossState(ctrl, state);
  });
  syncContextLossState(ctrl, state);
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
