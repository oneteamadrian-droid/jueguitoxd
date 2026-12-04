import type { PlayerInputCommand } from '../core/types';
import type { InputSnapshot, PlayerInputSource } from './InputManager';

const BUFFER_SECONDS = 0.14;

/**
 * Input source for a squad member controlled over the network.
 * The host feeds it with the latest PlayerInputCommand received from that client.
 * Edge-triggered actions (dash, melee, ability, shot press) are latched into short buffers so that a
 * command arriving between two fixed ticks is never lost.
 */
export class RemoteInput implements PlayerInputSource {
  private moveX = 0;
  private moveY = 0;
  private aimAngle = 0;
  private hasAim = false;
  private primaryHeld = false;
  private secondaryHeld = false;
  private dashBuffer = 0;
  private flickBuffer = 0;
  private meleeBuffer = 0;
  private abilityBuffer = 0;
  private classSkillBuffer = 0;
  private interactLatched = false;
  private weaponSwitchSlot: 0 | 1 | null = null;
  private cycleDelta: 1 | -1 | null = null;
  /** Seconds since the last command arrived (used to neutralise stuck inputs on lag/disconnect). */
  public silenceSeconds = 0;

  public ingest(cmd: PlayerInputCommand): void {
    this.silenceSeconds = 0;
    this.moveX = clampUnit(cmd.moveX);
    this.moveY = clampUnit(cmd.moveY);
    const len = Math.hypot(this.moveX, this.moveY);
    if (len > 1) {
      this.moveX /= len;
      this.moveY /= len;
    }
    this.hasAim = Boolean(cmd.hasExplicitAim) && Number.isFinite(cmd.aimAngle);
    if (this.hasAim) this.aimAngle = cmd.aimAngle;
    this.primaryHeld = Boolean(cmd.primaryHeld);
    this.secondaryHeld = Boolean(cmd.secondaryHeld);
    if (cmd.primaryJustPressed) this.flickBuffer = BUFFER_SECONDS;
    if (cmd.dashPressed) this.dashBuffer = BUFFER_SECONDS;
    if (cmd.meleePressed) this.meleeBuffer = BUFFER_SECONDS;
    if (cmd.abilityPressed) this.abilityBuffer = BUFFER_SECONDS;
    if (cmd.classSkillPressed) this.classSkillBuffer = BUFFER_SECONDS;
    if (cmd.interactPressed) this.interactLatched = true;
    if (cmd.weaponSwitchSlot === 0 || cmd.weaponSwitchSlot === 1) this.weaponSwitchSlot = cmd.weaponSwitchSlot;
    if (cmd.cycleWeaponDelta === 1 || cmd.cycleWeaponDelta === -1) this.cycleDelta = cmd.cycleWeaponDelta;
  }

  public tickBuffers(dt: number): void {
    this.silenceSeconds += dt;
    // A client that stopped talking for >0.6s must not keep running/firing forever.
    if (this.silenceSeconds > 0.6) {
      this.moveX = 0;
      this.moveY = 0;
      this.primaryHeld = false;
      this.secondaryHeld = false;
    }
    if (this.dashBuffer > 0) this.dashBuffer = Math.max(0, this.dashBuffer - dt);
    if (this.flickBuffer > 0) this.flickBuffer = Math.max(0, this.flickBuffer - dt);
    if (this.meleeBuffer > 0) this.meleeBuffer = Math.max(0, this.meleeBuffer - dt);
    if (this.abilityBuffer > 0) this.abilityBuffer = Math.max(0, this.abilityBuffer - dt);
    if (this.classSkillBuffer > 0) this.classSkillBuffer = Math.max(0, this.classSkillBuffer - dt);
  }

  public consumeDashBuffer(): boolean {
    if (this.dashBuffer > 0) {
      this.dashBuffer = 0;
      return true;
    }
    return false;
  }

  public consumeFlickBuffer(): boolean {
    if (this.flickBuffer > 0) {
      this.flickBuffer = 0;
      return true;
    }
    return false;
  }

  public consumeMeleeBuffer(): boolean {
    if (this.meleeBuffer > 0) {
      this.meleeBuffer = 0;
      return true;
    }
    return false;
  }

  public consumeAbilityBuffer(): boolean {
    if (this.abilityBuffer > 0) {
      this.abilityBuffer = 0;
      return true;
    }
    return false;
  }

  public consumeClassSkillBuffer(): boolean {
    if (this.classSkillBuffer > 0) {
      this.classSkillBuffer = 0;
      return true;
    }
    return false;
  }

  /** One-shot flags handled by the host controller (not by the movement/weapon systems). */
  public takeInteract(): boolean {
    const v = this.interactLatched;
    this.interactLatched = false;
    return v;
  }

  public takeWeaponSwitch(): 0 | 1 | null {
    const v = this.weaponSwitchSlot;
    this.weaponSwitchSlot = null;
    return v;
  }

  public takeCycleDelta(): 1 | -1 | null {
    const v = this.cycleDelta;
    this.cycleDelta = null;
    return v;
  }

  public clear(): void {
    this.moveX = 0;
    this.moveY = 0;
    this.primaryHeld = false;
    this.secondaryHeld = false;
    this.dashBuffer = 0;
    this.flickBuffer = 0;
    this.meleeBuffer = 0;
    this.abilityBuffer = 0;
    this.classSkillBuffer = 0;
    this.interactLatched = false;
    this.weaponSwitchSlot = null;
    this.cycleDelta = null;
  }

  public getSnapshot(): InputSnapshot {
    return {
      moveX: this.moveX,
      moveY: this.moveY,
      dashBuffered: this.dashBuffer > 0,
      meleeBuffered: this.meleeBuffer > 0,
      abilityBuffered: this.abilityBuffer > 0,
      classSkillBuffered: this.classSkillBuffer > 0,
      primaryHeld: this.primaryHeld,
      primaryJustPressed: this.flickBuffer > 0,
      secondaryHeld: this.secondaryHeld,
      // The client computes the aim angle with its own camera, so the host always treats it as a virtual stick.
      virtualAimActive: this.hasAim,
      virtualAimAngle: this.aimAngle,
      pointer: {
        screenX: 0,
        screenY: 0,
        worldX: 0,
        worldY: 0,
        inside: false,
        primaryHeld: this.primaryHeld,
        secondaryHeld: this.secondaryHeld,
      },
    };
  }
}

function clampUnit(v: unknown): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : 0;
  return Math.max(-1, Math.min(1, n));
}
