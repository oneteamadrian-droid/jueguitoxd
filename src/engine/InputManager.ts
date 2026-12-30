import { screenToWorldWithCamera } from '../systems/atmosphereAndCamera';

export interface PointerState {
  screenX: number;
  screenY: number;
  worldX: number;
  worldY: number;
  inside: boolean;
  primaryHeld: boolean;
  secondaryHeld: boolean;
}

export interface InputSnapshot {
  moveX: number;
  moveY: number;
  dashBuffered: boolean;
  meleeBuffered: boolean;
  abilityBuffered: boolean;
  classSkillBuffered?: boolean;
  reloadBuffered?: boolean;
  /** Interact ([E], pad Y or the touch button) is being held. */
  interactHeld?: boolean;
  /** Manual medkit key ([H] or virtual touch button) is being held. */
  medkitHeld?: boolean;
  /** The buffered melee came from Interact, so it may be claimed by a recognition. */
  meleeFromInteract?: boolean;
  primaryHeld: boolean;
  primaryJustPressed: boolean;
  secondaryHeld: boolean;
  virtualAimActive: boolean;
  virtualAimAngle: number;
  pointer: PointerState;
}

/**
 * The minimal input surface consumed by the movement/weapon systems.
 * InputManager (local keyboard/touch) and RemoteInput (network squad member) both implement it,
 * which is what lets the exact same single-player systems drive every player in co-op.
 */
export interface PlayerInputSource {
  tickBuffers(dt: number): void;
  consumeDashBuffer(): boolean;
  consumeFlickBuffer(): boolean;
  consumeMeleeBuffer(): boolean;
  consumeAbilityBuffer(): boolean;
  consumeClassSkillBuffer?(): boolean;
  consumeReloadBuffer?(): boolean;
  getSnapshot(): InputSnapshot;
}

/**
 * Unified input hub separating continuous held intents from edge-triggered
 * justPressed actions, with dash/shot/melee/ability input buffering, focus-loss cleanup,
 * live DOMRect screen-to-world projection, mouse-wheel weapon switching, and virtual mobile sticks.
 */
export class InputManager implements PlayerInputSource {
  private readonly keysHeld = new Set<string>();
  private readonly keysJustPressed = new Set<string>();

  private primaryHeld = false;
  private primaryJustPressed = false;
  private secondaryHeld = false;

  // Virtual touch controls state (mobile twin-stick + action buttons)
  private virtualMoveX = 0;
  private virtualMoveY = 0;
  private virtualAimActive = false;
  private virtualAimAngle = -Math.PI * 0.5;
  private virtualPrimaryHeld = false;
  private virtualSecondaryHeld = false;
  private virtualInteractHeld = false;
  private virtualMedkitHeld = false;
  private meleeFromInteract = false;

  private dashBufferTimer = 0;
  private flickBufferTimer = 0;
  private meleeBufferTimer = 0;
  private abilityBufferTimer = 0;
  private classSkillBufferTimer = 0;
  private reloadBufferTimer = 0;

  private canvas: HTMLCanvasElement | null = null;
  private canvasRect: DOMRect | null = null;
  private resizeObserver: ResizeObserver | null = null;

  public readonly pointer: PointerState = {
    screenX: 0,
    screenY: 0,
    worldX: 0,
    worldY: 0,
    inside: false,
    primaryHeld: false,
    secondaryHeld: false,
  };

  private onKeyShortcut?: (code: string) => void;
  private onWheel?: (dir: 1 | -1) => void;

  public attach(
    canvas: HTMLCanvasElement,
    onKeyShortcut?: (code: string) => void,
    onWheel?: (dir: 1 | -1) => void,
  ): void {
    this.detach();
    this.canvas = canvas;
    this.onKeyShortcut = onKeyShortcut;
    this.onWheel = onWheel;
    this.updateRect();

    this.resizeObserver = new ResizeObserver(() => this.updateRect());
    this.resizeObserver.observe(canvas);

    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleWindowBlur);
    window.addEventListener('orientationchange', this.handleOrientationChange);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);

    canvas.addEventListener('pointermove', this.handlePointerMove);
    canvas.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointerup', this.handlePointerUp);
    canvas.addEventListener('pointerleave', this.handlePointerLeave);
    canvas.addEventListener('contextmenu', this.handleContextMenu);
    canvas.addEventListener('wheel', this.handleWheel, { passive: true });
  }

  private readonly handleOrientationChange = (): void => {
    this.updateRect();
  };

  public detach(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleWindowBlur);
    window.removeEventListener('orientationchange', this.handleOrientationChange);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    window.removeEventListener('pointerup', this.handlePointerUp);

    if (this.canvas) {
      this.canvas.removeEventListener('pointermove', this.handlePointerMove);
      this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
      this.canvas.removeEventListener('pointerleave', this.handlePointerLeave);
      this.canvas.removeEventListener('contextmenu', this.handleContextMenu);
      this.canvas.removeEventListener('wheel', this.handleWheel);
    }
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
    this.canvas = null;
    this.canvasRect = null;
    this.clearAll();
  }

  public updateRect(): void {
    if (!this.canvas) return;
    this.canvasRect = this.canvas.getBoundingClientRect();
  }

  public setVirtualMove(x: number, y: number): void {
    const mag = Math.hypot(x, y);
    if (mag > 1) {
      this.virtualMoveX = x / mag;
      this.virtualMoveY = y / mag;
    } else {
      this.virtualMoveX = x;
      this.virtualMoveY = y;
    }
  }

  public setVirtualAim(dx: number, dy: number, firing: boolean): void {
    const mag = Math.hypot(dx, dy);
    if (mag > 0.14) {
      this.virtualAimActive = true;
      this.virtualAimAngle = Math.atan2(dy, dx);
      this.virtualPrimaryHeld = firing;
    } else {
      this.virtualAimActive = false;
      this.virtualPrimaryHeld = false;
    }
  }

  public setVirtualTrack(active: boolean): void {
    this.virtualSecondaryHeld = active;
  }

  public triggerVirtualDash(): void {
    this.dashBufferTimer = 0.14;
  }

  public setVirtualInteract(held: boolean): void {
    this.virtualInteractHeld = held;
  }

  public setVirtualMedkit(held: boolean): void {
    this.virtualMedkitHeld = held;
  }

  public triggerVirtualMelee(): void {
    this.meleeBufferTimer = 0.16;
    this.meleeFromInteract = false;
  }

  public triggerVirtualAbility(): void {
    this.abilityBufferTimer = 0.18;
  }

  public triggerVirtualClassSkill(): void {
    this.classSkillBufferTimer = 0.18;
  }

  /** For a door: forgets what was tapped and keeps what the player still holds, so nobody stops walking or shooting. */
  public clearTaps(): void {
    this.keysJustPressed.clear();
    this.primaryJustPressed = false;
    this.dashBufferTimer = 0;
    this.flickBufferTimer = 0;
    this.meleeBufferTimer = 0;
    this.abilityBufferTimer = 0;
    this.classSkillBufferTimer = 0;
    this.reloadBufferTimer = 0;
  }

  public clearAll(): void {
    this.clearTaps();
    this.keysHeld.clear();
    this.primaryHeld = false;
    this.secondaryHeld = false;
    this.virtualMoveX = 0;
    this.virtualMoveY = 0;
    this.virtualAimActive = false;
    this.virtualPrimaryHeld = false;
    this.virtualSecondaryHeld = false;
    this.virtualInteractHeld = false;
    this.virtualMedkitHeld = false;
    this.pointer.primaryHeld = false;
    this.pointer.secondaryHeld = false;
  }

  public updateWorldPointer(
    cameraX: number,
    cameraY: number,
    viewportWidth: number,
    viewportHeight: number,
    cameraZoom = 1,
  ): void {
    const rect = this.canvasRect;
    const mappedX =
      rect && rect.width > 0 && viewportWidth > 0
        ? (this.pointer.screenX / rect.width) * viewportWidth
        : this.pointer.screenX;
    const mappedY =
      rect && rect.height > 0 && viewportHeight > 0
        ? (this.pointer.screenY / rect.height) * viewportHeight
        : this.pointer.screenY;
    const pos = screenToWorldWithCamera(mappedX, mappedY, viewportWidth, viewportHeight, {
      aimX: cameraX,
      aimY: cameraY,
      zoom: cameraZoom,
    });
    this.pointer.worldX = pos.x;
    this.pointer.worldY = pos.y;
  }

  public tickBuffers(dt: number): void {
    if (this.dashBufferTimer > 0) this.dashBufferTimer = Math.max(0, this.dashBufferTimer - dt);
    if (this.flickBufferTimer > 0) this.flickBufferTimer = Math.max(0, this.flickBufferTimer - dt);
    if (this.meleeBufferTimer > 0) this.meleeBufferTimer = Math.max(0, this.meleeBufferTimer - dt);
    if (this.abilityBufferTimer > 0) this.abilityBufferTimer = Math.max(0, this.abilityBufferTimer - dt);
    if (this.classSkillBufferTimer > 0) this.classSkillBufferTimer = Math.max(0, this.classSkillBufferTimer - dt);
    if (this.reloadBufferTimer > 0) this.reloadBufferTimer = Math.max(0, this.reloadBufferTimer - dt);
  }

  public consumeDashBuffer(): boolean {
    if (this.dashBufferTimer > 0) {
      this.dashBufferTimer = 0;
      return true;
    }
    return false;
  }

  public consumeFlickBuffer(): boolean {
    if (this.flickBufferTimer > 0) {
      this.flickBufferTimer = 0;
      return true;
    }
    return false;
  }

  public consumeMeleeBuffer(): boolean {
    if (this.meleeBufferTimer > 0) {
      this.meleeBufferTimer = 0;
      return true;
    }
    return false;
  }

  public consumeAbilityBuffer(): boolean {
    if (this.abilityBufferTimer > 0) {
      this.abilityBufferTimer = 0;
      return true;
    }
    return false;
  }

  public consumeClassSkillBuffer(): boolean {
    if (this.classSkillBufferTimer > 0) {
      this.classSkillBufferTimer = 0;
      return true;
    }
    return false;
  }

  public consumeReloadBuffer(): boolean {
    if (this.reloadBufferTimer > 0) {
      this.reloadBufferTimer = 0;
      return true;
    }
    return false;
  }

  public getSnapshot(): InputSnapshot {
    let moveX = 0;
    let moveY = 0;
    if (this.keysHeld.has('KeyA') || this.keysHeld.has('ArrowLeft')) moveX -= 1;
    if (this.keysHeld.has('KeyD') || this.keysHeld.has('ArrowRight')) moveX += 1;
    if (this.keysHeld.has('KeyW') || this.keysHeld.has('ArrowUp')) moveY -= 1;
    if (this.keysHeld.has('KeyS') || this.keysHeld.has('ArrowDown')) moveY += 1;

    if (moveX !== 0 && moveY !== 0) {
      const inv = 1 / Math.SQRT2;
      moveX *= inv;
      moveY *= inv;
    }

    if (Math.abs(this.virtualMoveX) > 0.05 || Math.abs(this.virtualMoveY) > 0.05) {
      moveX = this.virtualMoveX;
      moveY = this.virtualMoveY;
    }

    const secondaryActive =
      this.virtualSecondaryHeld ||
      this.keysHeld.has('ShiftLeft') ||
      this.keysHeld.has('ShiftRight') ||
      this.keysHeld.has('KeyK');

    return {
      moveX,
      moveY,
      dashBuffered: this.dashBufferTimer > 0,
      meleeBuffered: this.meleeBufferTimer > 0,
      abilityBuffered: this.abilityBufferTimer > 0,
      classSkillBuffered: this.classSkillBufferTimer > 0,
      reloadBuffered: this.reloadBufferTimer > 0,
      interactHeld: this.virtualInteractHeld || this.keysHeld.has('KeyE'),
      medkitHeld: this.virtualMedkitHeld || this.keysHeld.has('KeyH'),
      meleeFromInteract: this.meleeFromInteract,
      primaryHeld: this.primaryHeld || this.virtualPrimaryHeld || this.keysHeld.has('KeyJ'),
      primaryJustPressed: this.primaryJustPressed || this.flickBufferTimer > 0,
      secondaryHeld: secondaryActive,
      virtualAimActive: this.virtualAimActive,
      virtualAimAngle: this.virtualAimAngle,
      pointer: this.pointer,
    };
  }

  public endFixedStep(): void {
    this.keysJustPressed.clear();
    this.primaryJustPressed = false;
  }

  private readonly handleKeyDown = (e: KeyboardEvent): void => {
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
      return;
    }

    // The keyboard repeats a held key: after a menu cleared the state, that is not a new press.
    const isFresh = !e.repeat && !this.keysHeld.has(e.code);
    this.keysHeld.add(e.code);

    if (isFresh) {
      this.keysJustPressed.add(e.code);
      if (e.code === 'Space') {
        this.dashBufferTimer = 0.13;
      }
      if (e.code === 'KeyJ') {
        this.flickBufferTimer = 0.12;
      }
      if (e.code === 'KeyE' || e.code === 'KeyF') {
        this.meleeBufferTimer = 0.15;
        this.meleeFromInteract = e.code === 'KeyE';
      }
      if (e.code === 'KeyC' || e.code === 'KeyX') {
        this.abilityBufferTimer = 0.18;
      }
      if (e.code === 'KeyQ') {
        this.classSkillBufferTimer = 0.18;
      }
      if (e.code === 'KeyR') {
        this.reloadBufferTimer = 0.16;
      }
      if (this.onKeyShortcut) {
        this.onKeyShortcut(e.code);
      }
    }

    if (
      e.code === 'Space' ||
      e.code === 'Tab' ||
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight'
    ) {
      e.preventDefault();
    }
  };

  private readonly handleKeyUp = (e: KeyboardEvent): void => {
    this.keysHeld.delete(e.code);
  };

  private readonly handleWindowBlur = (): void => {
    this.clearAll();
  };

  private readonly handleVisibilityChange = (): void => {
    if (document.hidden) {
      this.clearAll();
    }
  };

  private readonly handlePointerMove = (e: PointerEvent): void => {
    const rect = this.canvasRect ?? this.canvas?.getBoundingClientRect();
    if (!rect) return;
    this.pointer.screenX = e.clientX - rect.left;
    this.pointer.screenY = e.clientY - rect.top;
    this.pointer.inside = true;
  };

  private readonly handlePointerDown = (e: PointerEvent): void => {
    this.handlePointerMove(e);
    if (e.button === 0) {
      this.primaryHeld = true;
      this.primaryJustPressed = true;
      this.flickBufferTimer = 0.12;
      this.pointer.primaryHeld = true;
    } else if (e.button === 2) {
      // Right Click triggers Melee Sword Slash!
      this.meleeBufferTimer = 0.16;
      this.meleeFromInteract = false;
      this.secondaryHeld = true;
      this.pointer.secondaryHeld = true;
    }
  };

  private readonly handlePointerUp = (e: PointerEvent): void => {
    if (e.button === 0) {
      this.primaryHeld = false;
      this.pointer.primaryHeld = false;
    } else if (e.button === 2) {
      this.secondaryHeld = false;
      this.pointer.secondaryHeld = false;
    }
  };

  private readonly handlePointerLeave = (): void => {
    this.pointer.inside = false;
  };

  private readonly handleContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private readonly handleWheel = (e: WheelEvent): void => {
    if (!this.onWheel || Math.abs(e.deltaY) < 4) return;
    this.onWheel(e.deltaY > 0 ? 1 : -1);
  };
}
