import type { PlayerInputCommand } from '../core/types';
import type { InputSnapshot, PlayerInputSource } from './InputManager';

const BUFFER_SECONDS = 0.14;
const MAX_QUEUED_INPUTS = 6;

/**
 * Input source for a squad member controlled over the network.
 * Ordered sequenced commands (`cmd.seq`) are queued and consumed one per fixed host tick so the host
 * advances `lastProcessedSeq` deterministically for guest-side reconciliation.
 * Unsequenced commands apply immediately for backward compatibility with headless tests.
 */
export class RemoteInput implements PlayerInputSource {
  private moveX = 0;
  private moveY = 0;
  private aimAngle = 0;
  private hasAim = false;
  private pointerWorldX = 0;
  private pointerWorldY = 0;
  private pointerInside = false;
  private primaryHeld = false;
  private secondaryHeld = false;
  private dashBuffer = 0;
  private flickBuffer = 0;
  private meleeBuffer = 0;
  private abilityBuffer = 0;
  private classSkillBuffer = 0;
  private reloadBuffer = 0;
  private interactLatched = false;
  private interactHeld = false;
  private medkitHeld = false;
  private meleeFromInteract = false;
  /** Seconds in which the blade of an [E] that already did something is not drawn. */
  private interactSpent = 0;
  private weaponSwitchSlot: 0 | 1 | null = null;
  private cycleDelta: 1 | -1 | null = null;
  private highestReceivedSeq = 0;
  private lastProcessedSeq = 0;
  private readonly queue: PlayerInputCommand[] = [];
  /** Seconds since the last command arrived (used to neutralise stuck inputs on lag/disconnect). */
  public silenceSeconds = 0;

  public ingest(cmd: PlayerInputCommand): void {
    this.silenceSeconds = 0;
    const seq = typeof cmd.seq === 'number' && Number.isFinite(cmd.seq) && cmd.seq > 0 ? Math.floor(cmd.seq) : 0;
    if (seq > 0) {
      if (seq <= this.highestReceivedSeq) return; // Drop stale / out-of-order frames
      this.highestReceivedSeq = seq;
      this.queue.push({ ...cmd, seq });
      // Bound queue depth so burst jitter never turns into persistent input lag.
      while (this.queue.length > MAX_QUEUED_INPUTS) {
        const dropped = this.queue.shift();
        if (dropped) this.absorbDroppedOneShots(dropped);
      }
      return;
    }
    this.applyCommand(cmd);
  }

  /** Consumes the next ordered sequenced input for the current 60 Hz host tick. */
  public advanceQueuedInput(): boolean {
    if (this.queue.length === 0) return false;
    // If a jitter burst queued >3 packets, coalesce excess while keeping one-shot triggers.
    while (this.queue.length > 3) {
      const skipped = this.queue.shift();
      if (skipped) {
        this.absorbDroppedOneShots(skipped);
        if (skipped.seq && skipped.seq > this.lastProcessedSeq) {
          this.lastProcessedSeq = skipped.seq;
        }
      }
    }
    const next = this.queue.shift();
    if (!next) return false;
    this.applyCommand(next);
    if (next.seq && next.seq > this.lastProcessedSeq) {
      this.lastProcessedSeq = next.seq;
    }
    return true;
  }

  public getLastProcessedSeq(): number {
    return this.lastProcessedSeq;
  }

  public getQueuedCount(): number {
    return this.queue.length;
  }

  /** A melee press that arrives together with a fresh Interact press comes from the same [E] key. */
  private trackInteract(cmd: PlayerInputCommand): void {
    const held = Boolean(cmd.interactHeld);
    if (cmd.meleePressed) this.meleeFromInteract = held && !this.interactHeld;
    this.interactHeld = held;
  }

  private absorbDroppedOneShots(cmd: PlayerInputCommand): void {
    this.trackInteract(cmd);
    if (cmd.primaryJustPressed) this.flickBuffer = BUFFER_SECONDS;
    if (cmd.dashPressed) this.dashBuffer = BUFFER_SECONDS;
    if (cmd.meleePressed && !(this.meleeFromInteract && this.interactSpent > 0)) this.meleeBuffer = BUFFER_SECONDS;
    if (cmd.abilityPressed) this.abilityBuffer = BUFFER_SECONDS;
    if (cmd.classSkillPressed) this.classSkillBuffer = BUFFER_SECONDS;
    if (cmd.reloadPressed) this.reloadBuffer = BUFFER_SECONDS;
    if (cmd.interactPressed) this.interactLatched = true;
    if (cmd.weaponSwitchSlot === 0 || cmd.weaponSwitchSlot === 1) this.weaponSwitchSlot = cmd.weaponSwitchSlot;
    if (cmd.cycleWeaponDelta === 1 || cmd.cycleWeaponDelta === -1) this.cycleDelta = cmd.cycleWeaponDelta;
  }

  private applyCommand(cmd: PlayerInputCommand): void {
    this.moveX = clampUnit(cmd.moveX);
    this.moveY = clampUnit(cmd.moveY);
    const len = Math.hypot(this.moveX, this.moveY);
    if (len > 1) {
      this.moveX /= len;
      this.moveY /= len;
    }
    this.hasAim = Boolean(cmd.hasExplicitAim) && Number.isFinite(cmd.aimAngle);
    if (this.hasAim) this.aimAngle = cmd.aimAngle;
    const hasAimWorld =
      Boolean(cmd.hasAimWorld ?? (typeof cmd.aimWorldX === 'number' && typeof cmd.aimWorldY === 'number')) &&
      typeof cmd.aimWorldX === 'number' &&
      Number.isFinite(cmd.aimWorldX) &&
      typeof cmd.aimWorldY === 'number' &&
      Number.isFinite(cmd.aimWorldY);
    this.pointerInside = hasAimWorld;
    if (hasAimWorld) {
      this.pointerWorldX = cmd.aimWorldX!;
      this.pointerWorldY = cmd.aimWorldY!;
    }
    this.trackInteract(cmd);
    this.medkitHeld = Boolean(cmd.medkitHeld);
    this.primaryHeld = Boolean(cmd.primaryHeld);
    this.secondaryHeld = Boolean(cmd.secondaryHeld);
    if (cmd.primaryJustPressed) this.flickBuffer = BUFFER_SECONDS;
    if (cmd.dashPressed) this.dashBuffer = BUFFER_SECONDS;
    if (cmd.meleePressed && !(this.meleeFromInteract && this.interactSpent > 0)) this.meleeBuffer = BUFFER_SECONDS;
    if (cmd.abilityPressed) this.abilityBuffer = BUFFER_SECONDS;
    if (cmd.classSkillPressed) this.classSkillBuffer = BUFFER_SECONDS;
    if (cmd.reloadPressed) this.reloadBuffer = BUFFER_SECONDS;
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
      this.interactHeld = false;
      this.medkitHeld = false;
    }
    this.interactSpent = Math.max(0, this.interactSpent - dt);
    if (this.dashBuffer > 0) this.dashBuffer = Math.max(0, this.dashBuffer - dt);
    if (this.flickBuffer > 0) this.flickBuffer = Math.max(0, this.flickBuffer - dt);
    if (this.meleeBuffer > 0) this.meleeBuffer = Math.max(0, this.meleeBuffer - dt);
    if (this.abilityBuffer > 0) this.abilityBuffer = Math.max(0, this.abilityBuffer - dt);
    if (this.classSkillBuffer > 0) this.classSkillBuffer = Math.max(0, this.classSkillBuffer - dt);
    if (this.reloadBuffer > 0) this.reloadBuffer = Math.max(0, this.reloadBuffer - dt);
  }

  /** [E] was for what they had in front. The key reaches the host before the frame it was pressed in. */
  public spendInteract(): void {
    this.interactSpent = BUFFER_SECONDS * 2;
    if (this.meleeFromInteract) this.meleeBuffer = 0;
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

  public consumeReloadBuffer(): boolean {
    if (this.reloadBuffer > 0) {
      this.reloadBuffer = 0;
      return true;
    }
    return false;
  }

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
    this.pointerWorldX = 0;
    this.pointerWorldY = 0;
    this.pointerInside = false;
    this.primaryHeld = false;
    this.secondaryHeld = false;
    this.dashBuffer = 0;
    this.flickBuffer = 0;
    this.meleeBuffer = 0;
    this.abilityBuffer = 0;
    this.classSkillBuffer = 0;
    this.reloadBuffer = 0;
    this.interactLatched = false;
    this.interactHeld = false;
    this.medkitHeld = false;
    this.meleeFromInteract = false;
    this.weaponSwitchSlot = null;
    this.cycleDelta = null;
    this.queue.length = 0;
    this.highestReceivedSeq = 0;
    this.lastProcessedSeq = 0;
  }

  public getSnapshot(): InputSnapshot {
    return {
      moveX: this.moveX,
      moveY: this.moveY,
      dashBuffered: this.dashBuffer > 0,
      meleeBuffered: this.meleeBuffer > 0,
      abilityBuffered: this.abilityBuffer > 0,
      classSkillBuffered: this.classSkillBuffer > 0,
      interactHeld: this.interactHeld,
      medkitHeld: this.medkitHeld,
      meleeFromInteract: this.meleeFromInteract,
      primaryHeld: this.primaryHeld,
      primaryJustPressed: this.flickBuffer > 0,
      secondaryHeld: this.secondaryHeld,
      virtualAimActive: this.hasAim && !this.pointerInside,
      virtualAimAngle: this.aimAngle,
      pointer: {
        screenX: 0,
        screenY: 0,
        worldX: this.pointerWorldX,
        worldY: this.pointerWorldY,
        inside: this.pointerInside,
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
