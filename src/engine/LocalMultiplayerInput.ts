import type { EnemyEntity, PlayerEntity, PlayerInputCommand } from '../core/types';
import type { InputManager } from './InputManager';

export interface LocalControlGuide {
  slot: number;
  label: string;
  move: string;
  fire: string;
  melee: string;
  dash: string;
  ability: string;
  weapon: string;
}

export const LOCAL_CONTROL_GUIDES: readonly LocalControlGuide[] = [
  {
    slot: 0,
    label: 'J1 (Teclado + Ratón)',
    move: 'WASD',
    fire: 'Clic Izq. / J',
    melee: 'Clic Der. / E',
    dash: 'Espacio',
    ability: 'C',
    weapon: '1-2 / Q',
  },
  {
    slot: 1,
    label: 'J2 (Flechas o Mando 1)',
    move: 'Flechas',
    fire: 'Shift Der. / Num0',
    melee: 'Num1 / /',
    dash: 'Num2 / .',
    ability: 'Num3 / ,',
    weapon: 'Num4',
  },
  {
    slot: 2,
    label: 'J3 (IJKL o Mando 2)',
    move: 'I J K L',
    fire: 'U',
    melee: 'O',
    dash: 'H',
    ability: 'Y',
    weapon: 'N',
  },
  {
    slot: 3,
    label: 'J4 (TFGH o Mando 3)',
    move: 'T F G H',
    fire: 'R',
    melee: 'B',
    dash: 'V',
    ability: 'G',
    weapon: '4 / 5',
  },
];

interface PadPrevButtons {
  dash: boolean;
  melee: boolean;
  ability: boolean;
  switchW: boolean;
  fire: boolean;
}

function emptyCommand(aimAngle = -Math.PI * 0.5): PlayerInputCommand {
  return {
    moveX: 0,
    moveY: 0,
    aimAngle,
    hasExplicitAim: false,
    primaryHeld: false,
    primaryJustPressed: false,
    secondaryHeld: false,
    dashPressed: false,
    meleePressed: false,
    abilityPressed: false,
    interactPressed: false,
  };
}

/**
 * Smart auto-aim assist for keyboard-only local co-op players (J2–J4) when they don't have a mouse/right-stick.
 * Locks onto the nearest living hostile within range (preferring enemies in their movement hemisphere),
 * or falls back to their movement heading.
 */
export function resolveCoopAimAngle(
  player: PlayerEntity,
  enemies: readonly EnemyEntity[],
  moveX: number,
  moveY: number,
): number {
  const hasMove = Math.hypot(moveX, moveY) > 0.15;
  const moveAngle = hasMove ? Math.atan2(moveY, moveX) : player.aimAngle;

  let bestEnemy: EnemyEntity | null = null;
  let bestScore = Infinity;

  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    if (e.dying) continue;
    const dx = e.x - player.x;
    const dy = e.y - player.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 640) continue;

    let penalty = 0;
    if (hasMove && dist > 90) {
      const ang = Math.atan2(dy, dx);
      const diff = Math.abs(Math.atan2(Math.sin(ang - moveAngle), Math.cos(ang - moveAngle)));
      penalty = diff * 95;
    }
    const score = dist + penalty;
    if (score < bestScore) {
      bestScore = score;
      bestEnemy = e;
    }
  }

  if (bestEnemy) {
    return Math.atan2(bestEnemy.y - player.y, bestEnemy.x - player.x);
  }
  return moveAngle;
}

/**
 * Handles up to 4 simultaneous local players across shared keyboard + HTML5 Gamepad API.
 */
export class LocalMultiplayerInput {
  private readonly keysHeld = new Set<string>();
  private readonly keysJustPressed = new Set<string>();
  private readonly padPrev = new Map<number, PadPrevButtons>();
  private attached = false;

  public attach(): void {
    if (this.attached || typeof window === 'undefined') return;
    this.attached = true;
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
  }

  public detach(): void {
    if (!this.attached || typeof window === 'undefined') return;
    this.attached = false;
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    this.clearAll();
  }

  public clearAll(): void {
    this.keysHeld.clear();
    this.keysJustPressed.clear();
  }

  public endFixedStep(): void {
    this.keysJustPressed.clear();
  }

  public getConnectedGamepadCount(): number {
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return 0;
    const pads = navigator.getGamepads();
    let count = 0;
    for (let i = 0; i < pads.length; i++) {
      if (pads[i]?.connected) count += 1;
    }
    return count;
  }

  /**
   * Builds a PlayerInputCommand for Player 1 (slot 0) from the primary InputManager.
   * When localCoop is true, P1 uses WASD only so Arrow keys are dedicated to P2.
   */
  public samplePrimaryInput(
    input: InputManager,
    player: PlayerEntity,
    localCoop: boolean,
  ): PlayerInputCommand {
    const snap = input.getSnapshot();
    let moveX = snap.moveX;
    let moveY = snap.moveY;

    if (localCoop) {
      // Re-sample WASD-only so Arrow keys don't steer both P1 and P2 simultaneously
      let wx = 0;
      let wy = 0;
      if (this.keysHeld.has('KeyA')) wx -= 1;
      if (this.keysHeld.has('KeyD')) wx += 1;
      if (this.keysHeld.has('KeyW')) wy -= 1;
      if (this.keysHeld.has('KeyS')) wy += 1;
      if (wx !== 0 && wy !== 0) {
        const inv = 1 / Math.SQRT2;
        wx *= inv;
        wy *= inv;
      }
      moveX = wx;
      moveY = wy;
    }

    let aimAngle = player.aimAngle;
    let hasExplicitAim = false;
    if (snap.virtualAimActive) {
      aimAngle = snap.virtualAimAngle;
      hasExplicitAim = true;
    } else if (snap.pointer.inside) {
      aimAngle = Math.atan2(snap.pointer.worldY - player.y, snap.pointer.worldX - player.x);
      hasExplicitAim = true;
    }

    const dashPressed = input.consumeDashBuffer();
    const primaryJustPressed = input.consumeFlickBuffer() || snap.primaryJustPressed;
    const meleePressed = input.consumeMeleeBuffer();
    const abilityPressed = input.consumeAbilityBuffer();

    return {
      moveX,
      moveY,
      aimAngle,
      hasExplicitAim,
      aimWorldX: snap.pointer.inside && !snap.virtualAimActive ? snap.pointer.worldX : undefined,
      aimWorldY: snap.pointer.inside && !snap.virtualAimActive ? snap.pointer.worldY : undefined,
      primaryHeld: snap.primaryHeld,
      primaryJustPressed,
      secondaryHeld: snap.secondaryHeld,
      dashPressed,
      meleePressed,
      abilityPressed,
      interactPressed: this.keysJustPressed.has('KeyE'),
    };
  }

  /**
   * Builds a PlayerInputCommand for local co-op slots 1, 2, or 3 (J2, J3, J4)
   * combining dedicated keyboard bindings AND connected HTML5 Gamepads.
   */
  public sampleLocalSlot(
    slot: number,
    player: PlayerEntity,
    enemies: readonly EnemyEntity[],
  ): PlayerInputCommand {
    const cmd = emptyCommand(player.aimAngle);
    let moveX = 0;
    let moveY = 0;

    if (slot === 1) {
      // J2: Arrow keys + RightShift/Numpad0/Enter
      if (this.keysHeld.has('ArrowLeft')) moveX -= 1;
      if (this.keysHeld.has('ArrowRight')) moveX += 1;
      if (this.keysHeld.has('ArrowUp')) moveY -= 1;
      if (this.keysHeld.has('ArrowDown')) moveY += 1;

      cmd.primaryHeld =
        this.keysHeld.has('ShiftRight') ||
        this.keysHeld.has('Numpad0') ||
        this.keysHeld.has('Enter');
      cmd.primaryJustPressed =
        this.keysJustPressed.has('ShiftRight') ||
        this.keysJustPressed.has('Numpad0') ||
        this.keysJustPressed.has('Enter');
      cmd.meleePressed =
        this.keysJustPressed.has('Numpad1') || this.keysJustPressed.has('Slash');
      cmd.dashPressed =
        this.keysJustPressed.has('Numpad2') || this.keysJustPressed.has('Period');
      cmd.abilityPressed =
        this.keysJustPressed.has('Numpad3') || this.keysJustPressed.has('Comma');
      cmd.interactPressed = cmd.meleePressed;
      if (this.keysJustPressed.has('Numpad4') || this.keysJustPressed.has('Backslash')) {
        cmd.cycleWeaponDelta = 1;
      }
    } else if (slot === 2) {
      // J3: IJKL + U/O/H/Y/N
      if (this.keysHeld.has('KeyJ')) moveX -= 1;
      if (this.keysHeld.has('KeyL')) moveX += 1;
      if (this.keysHeld.has('KeyI')) moveY -= 1;
      if (this.keysHeld.has('KeyK')) moveY += 1;

      cmd.primaryHeld = this.keysHeld.has('KeyU');
      cmd.primaryJustPressed = this.keysJustPressed.has('KeyU');
      cmd.meleePressed = this.keysJustPressed.has('KeyO');
      cmd.dashPressed = this.keysJustPressed.has('KeyH');
      cmd.abilityPressed = this.keysJustPressed.has('KeyY');
      cmd.interactPressed = cmd.meleePressed;
      if (this.keysJustPressed.has('KeyN')) {
        cmd.cycleWeaponDelta = 1;
      }
    } else if (slot === 3) {
      // J4: TFGH or Numpad 8456 + R/B/V/G
      if (this.keysHeld.has('KeyF') || this.keysHeld.has('Numpad4')) moveX -= 1;
      if (this.keysHeld.has('KeyH') || this.keysHeld.has('Numpad6')) moveX += 1;
      if (this.keysHeld.has('KeyT') || this.keysHeld.has('Numpad8')) moveY -= 1;
      if (this.keysHeld.has('KeyG') || this.keysHeld.has('Numpad5')) moveY += 1;

      cmd.primaryHeld = this.keysHeld.has('KeyR') || this.keysHeld.has('Numpad7');
      cmd.primaryJustPressed = this.keysJustPressed.has('KeyR') || this.keysJustPressed.has('Numpad7');
      cmd.meleePressed = this.keysJustPressed.has('KeyB') || this.keysJustPressed.has('Numpad9');
      cmd.dashPressed = this.keysJustPressed.has('KeyV') || this.keysJustPressed.has('NumpadAdd');
      cmd.abilityPressed = this.keysJustPressed.has('Digit6') || this.keysJustPressed.has('NumpadSubtract');
      cmd.interactPressed = cmd.meleePressed;
      if (this.keysJustPressed.has('Digit5') || this.keysJustPressed.has('NumpadMultiply')) {
        cmd.cycleWeaponDelta = 1;
      }
    }

    if (moveX !== 0 && moveY !== 0) {
      const inv = 1 / Math.SQRT2;
      moveX *= inv;
      moveY *= inv;
    }

    // Merge Gamepad input if a controller is connected for this co-op slot (Gamepad 0 -> J2, Gamepad 1 -> J3, Gamepad 2 -> J4)
    const padIndex = slot - 1;
    const pad = this.readGamepad(padIndex);
    if (pad) {
      if (Math.hypot(pad.moveX, pad.moveY) > 0.15) {
        moveX = pad.moveX;
        moveY = pad.moveY;
      }
      if (pad.hasExplicitAim) {
        cmd.aimAngle = pad.aimAngle;
        cmd.hasExplicitAim = true;
      }
      cmd.primaryHeld = cmd.primaryHeld || pad.primaryHeld;
      cmd.primaryJustPressed = cmd.primaryJustPressed || pad.primaryJustPressed;
      cmd.dashPressed = cmd.dashPressed || pad.dashPressed;
      cmd.meleePressed = cmd.meleePressed || pad.meleePressed;
      cmd.abilityPressed = cmd.abilityPressed || pad.abilityPressed;
      cmd.interactPressed = cmd.interactPressed || pad.meleePressed;
      if (pad.cycleWeaponDelta) {
        cmd.cycleWeaponDelta = pad.cycleWeaponDelta;
      }
    }

    cmd.moveX = moveX;
    cmd.moveY = moveY;

    if (!cmd.hasExplicitAim) {
      cmd.aimAngle = resolveCoopAimAngle(player, enemies, moveX, moveY);
    }

    return cmd;
  }

  private readGamepad(index: number): PlayerInputCommand | null {
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return null;
    const pads = navigator.getGamepads();
    const gp = pads[index];
    if (!gp || !gp.connected) return null;

    const deadzone = 0.2;
    let mx = Math.abs(gp.axes[0] ?? 0) > deadzone ? (gp.axes[0] ?? 0) : 0;
    let my = Math.abs(gp.axes[1] ?? 0) > deadzone ? (gp.axes[1] ?? 0) : 0;
    const mag = Math.hypot(mx, my);
    if (mag > 1) {
      mx /= mag;
      my /= mag;
    }

    const rx = Math.abs(gp.axes[2] ?? 0) > 0.25 ? (gp.axes[2] ?? 0) : 0;
    const ry = Math.abs(gp.axes[3] ?? 0) > 0.25 ? (gp.axes[3] ?? 0) : 0;
    const hasExplicitAim = Math.hypot(rx, ry) > 0.25;

    const btn = (idx: number): boolean => Boolean(gp.buttons[idx]?.pressed || (gp.buttons[idx]?.value ?? 0) > 0.45);
    const fireNow = btn(7) || btn(5) || btn(0); // RT / RB / A
    const dashNow = btn(6) || btn(4) || btn(2); // LT / LB / X
    const meleeNow = btn(1); // B
    const abilityNow = btn(3); // Y
    const switchNow = btn(14) || btn(15) || btn(8); // D-Pad L/R or Select

    const prev = this.padPrev.get(index) ?? {
      dash: false,
      melee: false,
      ability: false,
      switchW: false,
      fire: false,
    };

    const out: PlayerInputCommand = {
      moveX: mx,
      moveY: my,
      aimAngle: hasExplicitAim ? Math.atan2(ry, rx) : 0,
      hasExplicitAim,
      primaryHeld: fireNow,
      primaryJustPressed: fireNow && !prev.fire,
      secondaryHeld: false,
      dashPressed: dashNow && !prev.dash,
      meleePressed: meleeNow && !prev.melee,
      abilityPressed: abilityNow && !prev.ability,
      interactPressed: meleeNow && !prev.melee,
      cycleWeaponDelta: switchNow && !prev.switchW ? 1 : undefined,
    };

    this.padPrev.set(index, {
      dash: dashNow,
      melee: meleeNow,
      ability: abilityNow,
      switchW: switchNow,
      fire: fireNow,
    });

    return out;
  }

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
    if (!this.keysHeld.has(e.code)) {
      this.keysJustPressed.add(e.code);
    }
    this.keysHeld.add(e.code);
  };

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    this.keysHeld.delete(e.code);
  };

  private readonly onBlur = (): void => {
    this.clearAll();
  };
}
