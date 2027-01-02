import type { PadInputSink } from './inputTypes';

export interface PadLike {
  connected: boolean;
  axes: readonly number[];
  buttons: ReadonlyArray<{ pressed: boolean; value: number }>;
}

/** What a pad asks for that is not a hand on the weapon. `LocalPadInput` keeps them as one-shots. */
export interface GamepadActions {
  interact: () => void;
  cycleWeapon: (dir: 1 | -1) => void;
  togglePause: () => void;
  radioKnock?: () => void;
  /** RB, besides the blade: whatever else [F] does where the hero stands. */
  strike?: () => void;
  toggleMap?: () => void;
  toggleBuild?: () => void;
  glance?: () => void;
  ping?: () => void;
}

export interface GamepadAdapterOptions {
  /** `null`: the first connected pad. A number: that slot and no other. */
  readonly padIndex?: number | null;
  readonly getPads?: () => ReadonlyArray<PadLike | null>;
  readonly isPageActive?: () => boolean;
}

/** Standard Gamepad API button numbers. */
export const PAD = {
  A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, VIEW: 8, START: 9, L3: 10, R3: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15,
} as const;

export const MOVE_DEADZONE = 0.17;
export const AIM_DEADZONE = 0.19;
/** Worn sticks never reach 1: full speed is given a little before the rim. */
const STICK_RIM = 0.95;
const TRIGGER_ON = 0.25;
const TRIGGER_OFF = 0.15;

/** Radial deadzone, rescaled so that the stick starts from zero at its edge. */
export function applyRadialDeadzone(x: number, y: number, deadzone: number): { x: number; y: number } {
  const mag = Math.hypot(x, y);
  if (!(mag > deadzone)) return { x: 0, y: 0 };
  const scaled = Math.min(1, (mag - deadzone) / (STICK_RIM - deadzone));
  return { x: (x / mag) * scaled, y: (y / mag) * scaled };
}

export function readBrowserPads(): ReadonlyArray<PadLike | null> {
  return typeof navigator !== 'undefined' && typeof navigator.getGamepads === 'function' ? Array.from(navigator.getGamepads()) : [];
}

/** False while the window is in the background: a browser may keep answering with the last thing the pad said. */
export function isPageActive(): boolean {
  if (typeof document === 'undefined') return true;
  return !document.hidden && (typeof document.hasFocus !== 'function' || document.hasFocus());
}

/**
 * Twin-stick controller support (Xbox / PlayStation / most Bluetooth pads). Every action has its own button,
 * so nothing waits to find out whether a press is a tap or a hold.
 *
 *  LS: move · RS: aim (holds the last angle) · RT: fire · LT: class skill · LB: dash · RB: sword / parry, held: heavy cut
 *  A: interact · B: pulse · X: reload · Y: next weapon · R3 held: tracking beam · L3: glance
 *  D-pad ▲: map · ▼: medkit · ◀: radio · ▶: build · View: ping · Start: menu
 */
export class GamepadAdapter {
  public padIndex: number | null;
  private readonly getPads: () => ReadonlyArray<PadLike | null>;
  private readonly pageActive: () => boolean;

  /** Buttons as the pad has them, and as the game was told. They differ while a press is being ignored. */
  private down: boolean[] = [];
  private prev: boolean[] = [];
  private ignored: boolean[] = [];
  private latchPending = false;
  private menuEpoch = 0;

  private slot: number | null = null;
  private dropped = false;
  private driving = false;
  private moving = false;
  private aimedWithStick = false;
  /** Something has been written since the last time the hands were cleared. */
  private engaged = false;

  constructor(options: GamepadAdapterOptions = {}) {
    this.padIndex = options.padIndex ?? null;
    this.getPads = options.getPads ?? readBrowserPads;
    this.pageActive = options.isPageActive ?? isPageActive;
  }

  /** Somebody was touching the pad in the last poll. */
  public get isDriving(): boolean {
    return this.driving;
  }

  /** The slot of the pad in use, or null without one. */
  public get connectedIndex(): number | null {
    return this.slot;
  }

  /** True once for every time the pad in use was unplugged. */
  public takeDisconnect(): boolean {
    const was = this.dropped;
    this.dropped = false;
    return was;
  }

  /** `menuEpoch` changes every time the menus close: whatever is held at that moment belongs to the menu. */
  public poll(sink: PadInputSink, actions: GamepadActions, menuEpoch = this.menuEpoch): boolean {
    if (menuEpoch !== this.menuEpoch) {
      this.menuEpoch = menuEpoch;
      this.suppressUntilReleased(sink);
    }
    if (!this.pageActive()) {
      this.suppressUntilReleased(sink);
      return this.slot !== null;
    }

    const pads = this.getPads();
    const found = this.padIndex ?? pads.findIndex((p) => Boolean(p?.connected));
    const pad = pads[found];
    if (!pad?.connected) {
      this.drop(sink);
      return false;
    }
    if (this.slot !== null && this.slot !== found) this.drop(sink);
    this.slot = found;
    this.readButtons(pad);

    const move = applyRadialDeadzone(pad.axes[0] ?? 0, pad.axes[1] ?? 0, MOVE_DEADZONE);
    const aim = applyRadialDeadzone(pad.axes[2] ?? 0, pad.axes[3] ?? 0, AIM_DEADZONE);
    const moves = move.x !== 0 || move.y !== 0;
    const aims = aim.x !== 0 || aim.y !== 0;
    const on = (i: number): boolean => this.down[i] === true && !this.ignored[i];
    const pressed = (i: number): boolean => on(i) && !this.prev[i];
    const hold = (i: number, write: (held: boolean) => void): void => {
      if (on(i) || this.prev[i]) write(on(i));
    };

    this.driving = moves || aims || this.down.some(Boolean);
    if (this.driving) this.engaged = true;

    // A pad lying on the table writes nothing: the keyboard and the touch sticks share these fields.
    if (moves || this.moving) sink.setVirtualMove(move.x, move.y);
    this.moving = moves;
    if (aims) {
      sink.setPadAim(Math.atan2(aim.y, aim.x));
      this.aimedWithStick = true;
    } else if (moves && on(PAD.RT) && !this.aimedWithStick) {
      // Whoever has not touched the right stick yet shoots where they run.
      sink.setPadAim(Math.atan2(move.y, move.x));
    }

    hold(PAD.RT, (held) => sink.setPadFire(held));
    hold(PAD.RB, (held) => sink.setCorpseCut(held));
    hold(PAD.R3, (held) => sink.setVirtualTrack(held));
    hold(PAD.A, (held) => sink.setVirtualInteract(held));
    hold(PAD.DOWN, (held) => sink.setVirtualMedkit(held));
    hold(PAD.LEFT, (held) => sink.setVirtualRadio(held));

    if (pressed(PAD.LB)) sink.triggerVirtualDash();
    if (pressed(PAD.LT)) sink.triggerVirtualClassSkill();
    if (pressed(PAD.B)) sink.triggerVirtualAbility();
    if (pressed(PAD.X)) sink.triggerVirtualReload();
    if (pressed(PAD.RB)) {
      sink.triggerVirtualMelee();
      actions.strike?.();
    }
    if (pressed(PAD.A)) actions.interact();
    if (pressed(PAD.Y)) actions.cycleWeapon(1);
    if (pressed(PAD.LEFT)) actions.radioKnock?.();
    if (pressed(PAD.UP)) actions.toggleMap?.();
    if (pressed(PAD.RIGHT)) actions.toggleBuild?.();
    if (pressed(PAD.L3)) actions.glance?.();
    if (pressed(PAD.VIEW)) actions.ping?.();
    if (pressed(PAD.START)) actions.togglePause();

    this.prev = this.down.map((_, i) => on(i));
    return true;
  }

  /** Lets go of everything now, and ignores whatever is still held until it is released and pressed again. */
  public suppressUntilReleased(sink: PadInputSink): void {
    this.latchPending = true;
    this.driving = false;
    this.moving = false;
    this.prev = [];
    if (!this.engaged) return;
    this.engaged = false;
    sink.setVirtualMove(0, 0);
    sink.setPadFire(false);
    sink.setCorpseCut(false);
    sink.setVirtualTrack(false);
    sink.setVirtualInteract(false);
    sink.setVirtualMedkit(false);
    sink.setVirtualRadio(false);
    sink.clearTaps();
  }

  private readButtons(pad: PadLike): void {
    this.down = pad.buttons.map((b, i) =>
      i === PAD.LT || i === PAD.RT ? b.value > (this.down[i] ? TRIGGER_OFF : TRIGGER_ON) : b.pressed);
    this.ignored = this.down.map((held, i) => held && (this.latchPending || this.ignored[i] === true));
    this.latchPending = false;
  }

  private drop(sink: PadInputSink): void {
    if (this.slot === null) return;
    this.slot = null;
    this.dropped = true;
    this.down = [];
    this.aimedWithStick = false;
    this.suppressUntilReleased(sink);
  }
}
