/**
 * End-to-End Modal Gamepad Navigation:
 * - Stack-managed modal registry wired centrally through `CruciblePanelShell`, `MultiplayerLobby` & `StatusModal`.
 * - D-Pad / left-stick spatial focus with repeat delay, `A` confirm, `B` close/back, `LB`/`RB` tab switch.
 * - Pure `GamepadModalNavController` + `dispatchModalNavActions` for headless unit testing.
 */
import type { PadLike } from '../GamepadAdapter';
import { globalInputDeviceTracker } from './inputDeviceTracker';

export type GamepadNavDirection = 'up' | 'down' | 'left' | 'right';
export type GamepadNavAction = GamepadNavDirection | 'confirm' | 'back' | 'tab_prev' | 'tab_next';

export interface ModalNavEntry {
  readonly id: string;
  readonly getContainer: () => HTMLElement | null;
  readonly onClose: () => void;
  readonly onTabSwitch?: (dir: -1 | 1) => void;
}

export interface ModalNavHandlers {
  readonly onMove?: (dir: GamepadNavDirection) => void;
  readonly onConfirm?: () => void;
  readonly onBack?: () => void;
  readonly onTabSwitch?: (dir: -1 | 1) => void;
}

const STICK_DEADZONE = 0.55;
const REPEAT_INITIAL_DELAY_MS = 260;
const REPEAT_INTERVAL_MS = 120;

const FOCUSABLE_SELECTOR = [
  'button:not(:disabled)',
  '[href]',
  'input:not(:disabled)',
  'select:not(:disabled)',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

/** Pure edge-triggered + repeat-cadenced gamepad menu controller (zero DOM, zero Math.random). */
export class GamepadModalNavController {
  private prevButtons: boolean[] = [];
  private activeDir: GamepadNavDirection | null = null;
  private nextRepeatAtMs = 0;

  public pollPad(pad: PadLike | null | undefined, nowMs: number): GamepadNavAction[] {
    if (!pad || !pad.connected) {
      this.reset();
      return [];
    }
    const actions: GamepadNavAction[] = [];
    const pressed = (i: number): boolean => Boolean(pad.buttons[i]?.pressed);
    const edge = (i: number): boolean => pressed(i) && !this.prevButtons[i];

    if (edge(0)) actions.push('confirm');
    if (edge(1)) actions.push('back');
    if (edge(4)) actions.push('tab_prev');
    if (edge(5)) actions.push('tab_next');

    const lx = pad.axes[0] ?? 0;
    const ly = pad.axes[1] ?? 0;
    let dir: GamepadNavDirection | null = null;
    if (pressed(12) || ly <= -STICK_DEADZONE) dir = 'up';
    else if (pressed(13) || ly >= STICK_DEADZONE) dir = 'down';
    else if (pressed(14) || lx <= -STICK_DEADZONE) dir = 'left';
    else if (pressed(15) || lx >= STICK_DEADZONE) dir = 'right';

    if (dir !== this.activeDir) {
      this.activeDir = dir;
      if (dir) {
        actions.push(dir);
        this.nextRepeatAtMs = nowMs + REPEAT_INITIAL_DELAY_MS;
      }
    } else if (dir && nowMs >= this.nextRepeatAtMs) {
      actions.push(dir);
      this.nextRepeatAtMs = nowMs + REPEAT_INTERVAL_MS;
    }

    this.prevButtons = pad.buttons.map((b) => b.pressed);
    return actions;
  }

  public reset(): void {
    this.prevButtons = [];
    this.activeDir = null;
    this.nextRepeatAtMs = 0;
  }
}

export function dispatchModalNavActions(
  actions: readonly GamepadNavAction[],
  handlers: ModalNavHandlers,
): void {
  for (let i = 0; i < actions.length; i++) {
    const act = actions[i];
    if (act === 'back') handlers.onBack?.();
    else if (act === 'confirm') handlers.onConfirm?.();
    else if (act === 'tab_prev') handlers.onTabSwitch?.(-1);
    else if (act === 'tab_next') handlers.onTabSwitch?.(1);
    else handlers.onMove?.(act);
  }
}

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  const nodes = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
  return nodes.filter((el) => {
    const style = typeof window !== 'undefined' ? window.getComputedStyle(el) : null;
    if (style && (style.display === 'none' || style.visibility === 'hidden')) return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  });
}

/** Moves focus spatially inside a modal container along `dir` (with cyclic fallback). */
export function moveSpatialFocusInContainer(container: HTMLElement, dir: GamepadNavDirection): boolean {
  const items = getFocusableElements(container);
  if (items.length === 0) return false;
  const current = document.activeElement instanceof HTMLElement && container.contains(document.activeElement)
    ? document.activeElement
    : null;
  if (!current) {
    items[0].focus();
    items[0].scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    return true;
  }
  const cRect = current.getBoundingClientRect();
  const cx = cRect.left + cRect.width * 0.5;
  const cy = cRect.top + cRect.height * 0.5;
  let best: HTMLElement | null = null;
  let bestScore = Number.POSITIVE_INFINITY;

  for (let i = 0; i < items.length; i++) {
    const cand = items[i];
    if (cand === current) continue;
    const r = cand.getBoundingClientRect();
    const dx = r.left + r.width * 0.5 - cx;
    const dy = r.top + r.height * 0.5 - cy;
    const inCone =
      (dir === 'up' && dy < -4) ||
      (dir === 'down' && dy > 4) ||
      (dir === 'left' && dx < -4) ||
      (dir === 'right' && dx > 4);
    if (!inCone) continue;
    const primary = dir === 'left' || dir === 'right' ? Math.abs(dx) : Math.abs(dy);
    const ortho = dir === 'left' || dir === 'right' ? Math.abs(dy) : Math.abs(dx);
    const score = primary + ortho * 2.2;
    if (score < bestScore) {
      bestScore = score;
      best = cand;
    }
  }

  if (!best) {
    const idx = items.indexOf(current);
    const delta = dir === 'up' || dir === 'left' ? -1 : 1;
    best = items[(idx + delta + items.length) % items.length];
  }
  best.focus();
  best.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  return true;
}

const modalStack: ModalNavEntry[] = [];
const sharedNavController = new GamepadModalNavController();
let rafHandle: number | null = null;

function stopNavLoop(): void {
  if (rafHandle !== null && typeof cancelAnimationFrame === 'function') {
    cancelAnimationFrame(rafHandle);
  }
  rafHandle = null;
  sharedNavController.reset();
}

function tickNavLoop(nowMs: number): void {
  if (modalStack.length === 0) {
    stopNavLoop();
    return;
  }
  const top = modalStack[modalStack.length - 1];
  const pad =
    typeof navigator !== 'undefined' && typeof navigator.getGamepads === 'function'
      ? Array.from(navigator.getGamepads()).find((p): p is Gamepad => Boolean(p && p.connected)) ?? null
      : null;

  const actions = sharedNavController.pollPad(pad, nowMs);
  if (actions.length > 0) {
    globalInputDeviceTracker.reportActivity('gamepad', nowMs);
    dispatchModalNavActions(actions, {
      onMove: (dir) => {
        const container = top.getContainer();
        if (container) moveSpatialFocusInContainer(container, dir);
      },
      onConfirm: () => {
        const container = top.getContainer();
        if (!container) return;
        const active = document.activeElement;
        if (active instanceof HTMLElement && container.contains(active)) {
          active.click();
        } else {
          const first = getFocusableElements(container)[0];
          if (first) {
            first.focus();
            first.click();
          }
        }
      },
      onBack: () => top.onClose(),
      onTabSwitch: (dir) => top.onTabSwitch?.(dir),
    });
  }
  rafHandle = requestAnimationFrame(tickNavLoop);
}

function ensureNavLoop(): void {
  if (rafHandle !== null || typeof requestAnimationFrame !== 'function') return;
  rafHandle = requestAnimationFrame(tickNavLoop);
}

export function registerModalNav(entry: ModalNavEntry): () => void {
  modalStack.push(entry);
  ensureNavLoop();
  return () => {
    const idx = modalStack.lastIndexOf(entry);
    if (idx >= 0) modalStack.splice(idx, 1);
    if (modalStack.length === 0) stopNavLoop();
  };
}

export function hasOpenModalNav(): boolean {
  return modalStack.length > 0;
}

export function getModalNavDepth(): number {
  return modalStack.length;
}

export function closeTopModalNav(): boolean {
  const top = modalStack[modalStack.length - 1];
  if (!top) return false;
  top.onClose();
  return true;
}
