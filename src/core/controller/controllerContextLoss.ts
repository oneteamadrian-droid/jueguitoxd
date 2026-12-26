/**
 * Solo-safe WebGL context-loss guard:
 * - Freezes simulation ONLY in solo while the renderer reports context loss (until recovery or first canvas fallback frame).
 * - Never freezes co-op hosts/clients so other players are never stalled.
 * - Never alters manual pause state (`ctrl.fsm.phase === 'paused'`), so a manually paused player stays paused after recovery.
 */
import type { GameController } from '../GameController';
import type { World } from '../World';
import { emitHudNow, type ControllerState } from './controllerState';

export const CONTEXT_LOSS_NOTICE_TEXT = 'Recuperando la imagen…' as const;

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
