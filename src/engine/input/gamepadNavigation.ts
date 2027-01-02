/**
 * End-to-End Modal Gamepad Navigation:
 * - Stack-managed modal registry wired centrally through `CruciblePanelShell`, `MultiplayerLobby` & `StatusModal`.
 * - D-Pad / left-stick spatial focus with repeat delay, `A` confirm, `B`/`Start` close/back, `LB`/`RB` tab switch.
 * - A press that opens or closes a menu is never read twice: what is held then has to be released first.
 * - Pure `GamepadModalNavController` + `dispatchModalNavActions` for headless unit testing.
 */
import { AIM_DEADZONE, applyRadialDeadzone, isPageActive, PAD, readBrowserPads, type PadLike } from '../GamepadAdapter';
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
  private latchPending = false;

  /** Whatever is held in the next poll has to be released before it counts. */
  public suppressUntilReleased(): void {
    this.latchPending = true;
  }

  public pollPad(pad: PadLike | null | undefined, nowMs: number): GamepadNavAction[] {
    if (!pad || !pad.connected) {
      this.reset();
      return [];
    }
    const actions: GamepadNavAction[] = [];
    const pressed = (i: number): boolean => Boolean(pad.buttons[i]?.pressed);
    const edge = (i: number): boolean => pressed(i) && !this.prevButtons[i];

    if (edge(PAD.A)) actions.push('confirm');
    if (edge(PAD.B) || edge(PAD.START)) actions.push('back');
    if (edge(PAD.LB)) actions.push('tab_prev');
    if (edge(PAD.RB)) actions.push('tab_next');

    const lx = pad.axes[0] ?? 0;
    const ly = pad.axes[1] ?? 0;
    let dir: GamepadNavDirection | null = null;
    if (pressed(PAD.UP) || ly <= -STICK_DEADZONE) dir = 'up';
    else if (pressed(PAD.DOWN) || ly >= STICK_DEADZONE) dir = 'down';
    else if (pressed(PAD.LEFT) || lx <= -STICK_DEADZONE) dir = 'left';
    else if (pressed(PAD.RIGHT) || lx >= STICK_DEADZONE) dir = 'right';

    this.prevButtons = pad.buttons.map((b) => b.pressed);
    if (this.latchPending) {
      this.latchPending = false;
      this.activeDir = dir;
      this.nextRepeatAtMs = Number.POSITIVE_INFINITY;
      return [];
    }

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

/** A slider takes left and right for itself. React hears it as if it had been dragged. */
function nudgeSlider(dir: GamepadNavDirection): boolean {
  const el = document.activeElement;
  if (!(el instanceof HTMLInputElement) || el.type !== 'range' || dir === 'up' || dir === 'down') return false;
  if (dir === 'left') el.stepDown();
  else el.stepUp();
  el.dispatchEvent(new Event('input', { bubbles: true }));
  return true;
}

/** Puts the focus where the hand expects it: on what the panel marks with `data-pad-first`, or on its first control. */
function focusFirst(container: HTMLElement): void {
  const items = getFocusableElements(container);
  const first = items.find((el) => el.dataset.padFirst !== undefined) ?? items[0];
  first?.focus();
  first?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
}

const SCROLL_PX_PER_TICK = 16;
/** The right stick moves the page: there are panels with more to read than to press. */
function scrollPanel(container: HTMLElement, amount: number): void {
  const canScroll = (el: HTMLElement): boolean =>
    el.scrollHeight > el.clientHeight + 1 && /auto|scroll/.test(window.getComputedStyle(el).overflowY);
  let target: HTMLElement | null | undefined = Array.from(container.querySelectorAll<HTMLElement>('*')).find(canScroll);
  for (let el: HTMLElement | null = container; !target && el; el = el.parentElement) if (canScroll(el)) target = el;
  target?.scrollBy(0, amount * SCROLL_PX_PER_TICK);
}

const hasFocusInside = (container: HTMLElement): boolean =>
  document.activeElement instanceof HTMLElement && container.contains(document.activeElement);

export type ModalNavPadSelector = (pads: ReadonlyArray<PadLike | null>) => PadLike | null;
const firstConnectedPad: ModalNavPadSelector = (pads) => pads.find((p) => p?.connected) ?? null;
let selectOwnerPad: ModalNavPadSelector = firstConnectedPad;

/** Whose pad moves the menus. `null` goes back to the first connected one. */
export function setModalNavPadSelector(selector: ModalNavPadSelector | null): void {
  selectOwnerPad = selector ?? firstConnectedPad;
  sharedNavController.suppressUntilReleased();
}

const modalStack: ModalNavEntry[] = [];
let closedCount = 0;
let focusedEntry: ModalNavEntry | null = null;
const sharedNavController = new GamepadModalNavController();
let rafHandle: number | null = null;

function stopNavLoop(): void {
  if (rafHandle !== null && typeof cancelAnimationFrame === 'function') {
    cancelAnimationFrame(rafHandle);
  }
  rafHandle = null;
  focusedEntry = null;
  sharedNavController.reset();
}

function tickNavLoop(nowMs: number): void {
  if (modalStack.length === 0) {
    stopNavLoop();
    return;
  }
  const top = modalStack[modalStack.length - 1];
  if (!isPageActive()) sharedNavController.suppressUntilReleased();
  const pad = isPageActive() ? selectOwnerPad(readBrowserPads()) : null;
  const actions = sharedNavController.pollPad(pad, nowMs);
  const scroll = applyRadialDeadzone(pad?.axes[2] ?? 0, pad?.axes[3] ?? 0, AIM_DEADZONE).y;
  if (scroll !== 0) {
    const container = top.getContainer();
    if (container) scrollPanel(container, scroll);
  }
  if (focusedEntry !== top && globalInputDeviceTracker.getDevice() === 'gamepad') {
    focusedEntry = top;
    const container = top.getContainer();
    if (container && !hasFocusInside(container)) focusFirst(container);
  }
  if (actions.length > 0) {
    globalInputDeviceTracker.reportActivity('gamepad', nowMs);
    dispatchModalNavActions(actions, {
      onMove: (dir) => {
        const container = top.getContainer();
        if (container && !nudgeSlider(dir)) moveSpatialFocusInContainer(container, dir);
      },
      onConfirm: () => {
        const container = top.getContainer();
        if (!container) return;
        // Nothing is chosen without having been seen with the focus on it.
        if (hasFocusInside(container)) (document.activeElement as HTMLElement).click();
        else focusFirst(container);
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
  // The press that opened the first menu is still held: it does not choose anything in it.
  if (modalStack.length === 0) sharedNavController.suppressUntilReleased();
  modalStack.push(entry);
  ensureNavLoop();
  return () => {
    const idx = modalStack.lastIndexOf(entry);
    if (idx >= 0) modalStack.splice(idx, 1);
    if (idx >= 0 && modalStack.length === 0) {
      closedCount += 1;
      stopNavLoop();
    }
  };
}

export function hasOpenModalNav(): boolean {
  return modalStack.length > 0;
}

/** Goes up every time the last menu closes: `GamepadAdapter` uses it to ignore the press that closed it. */
export function getModalNavEpoch(): number {
  return closedCount;
}

export function closeTopModalNav(): boolean {
  const top = modalStack[modalStack.length - 1];
  if (!top) return false;
  top.onClose();
  return true;
}
