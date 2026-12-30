import type { InputManager } from './InputManager';

export interface PadLike {
  connected: boolean;
  axes: readonly number[];
  buttons: ReadonlyArray<{ pressed: boolean; value: number }>;
}

export interface GamepadActions {
  interact: () => void;
  cycleWeapon: (dir: 1 | -1) => void;
  togglePause: () => void;
  radioKnock?: () => void;
}

const DEADZONE = 0.22;
const dz = (v: number | undefined): number => (typeof v === 'number' && Math.abs(v) > DEADZONE ? v : 0);

/**
 * Standard-mapping controller support (Xbox / PlayStation / most Android Bluetooth pads) layered on top
 * of the virtual touch API, so no gameplay code had to change.
 *
 *  Left stick: move · Right stick: aim · RT/RB: fire · LT: precision tracking
 *  A: dash · B / LB: sword · X: pulse ability · Y: interact · D-pad ◀▶: switch weapon · Start: menu
 */
export class GamepadAdapter {
  private prev: boolean[] = [];
  private driving = false;

  constructor(private readonly getPads: () => ReadonlyArray<PadLike | null> = () => (typeof navigator !== 'undefined' && navigator.getGamepads ? Array.from(navigator.getGamepads()) : [])) {}

  public get isDriving(): boolean {
    return this.driving;
  }

  public poll(input: InputManager, actions: GamepadActions): boolean {
    const pad = this.getPads().find((p): p is PadLike => Boolean(p && p.connected)) ?? null;
    if (!pad) {
      this.release(input);
      return false;
    }

    const lx = dz(pad.axes[0]);
    const ly = dz(pad.axes[1]);
    const rx = pad.axes[2] ?? 0;
    const ry = pad.axes[3] ?? 0;
    const fire = (pad.buttons[7]?.value ?? 0) > 0.3 || Boolean(pad.buttons[5]?.pressed);
    const track = (pad.buttons[6]?.value ?? 0) > 0.3;

    const moving = lx !== 0 || ly !== 0;
    if (moving) {
      input.setVirtualMove(lx, ly);
      this.driving = true;
    } else if (this.driving) {
      input.setVirtualMove(0, 0);
    }

    const aiming = Math.hypot(rx, ry) > 0.2;
    if (aiming) {
      input.setVirtualAim(rx, ry, fire);
      this.driving = true;
    } else if (fire && moving) {
      // Firing without touching the right stick shoots where you are running.
      input.setVirtualAim(lx, ly, true);
      this.driving = true;
    } else if (this.driving) {
      input.setVirtualAim(0, 0, false);
    }
    if (track || this.driving) input.setVirtualTrack(track);

    const pressed = (i: number): boolean => Boolean(pad.buttons[i]?.pressed);
    const edge = (i: number): boolean => pressed(i) && !this.prev[i];
    if (edge(0)) input.triggerVirtualDash();
    if (edge(1) || edge(4)) input.triggerVirtualMelee();
    if (edge(2)) input.triggerVirtualAbility();
    if (edge(3)) actions.interact();
    if (pressed(3) || this.prev[3]) input.setVirtualInteract(pressed(3));
    if (edge(14)) actions.cycleWeapon(-1);
    if (edge(15)) actions.cycleWeapon(1);
    if (edge(8)) actions.radioKnock?.();
    if (pressed(8) || this.prev[8]) input.setVirtualRadio(pressed(8));
    if (edge(9)) actions.togglePause();
    this.prev = pad.buttons.map((b) => b.pressed);
    return true;
  }

  private release(input: InputManager): void {
    if (this.prev[3]) {
      input.setVirtualInteract(false);
      this.prev[3] = false;
    }
    if (this.prev[8]) {
      input.setVirtualRadio(false);
      this.prev[8] = false;
    }
    if (!this.driving) return;
    this.driving = false;
    this.prev = [];
    input.setVirtualMove(0, 0);
    input.setVirtualAim(0, 0, false);
    input.setVirtualTrack(false);
  }
}
