import type { GamepadActions } from './GamepadAdapter';
import { TAP_BUFFER_SEC, type InputSnapshot, type PadInputSink, type PlayerInputSource, type PointerState } from './inputTypes';

type TapId = keyof typeof TAP_BUFFER_SEC;

/** One-shots that whoever runs the match takes once per press. */
export type PadRequest = 'interact' | 'pause' | 'radioKnock' | 'strike' | 'map' | 'build' | 'glance' | 'ping';

const noTaps = (): Record<TapId, number> => ({ dash: 0, fire: 0, melee: 0, ability: 0, classSkill: 0, reload: 0 });

/**
 * The hands of a second player with a pad on this machine. No DOM, no mouse and nothing shared with InputManager:
 * the same `GamepadAdapter` writes here (`adapter.poll(input, input)`) and the same systems read it.
 */
export class LocalPadInput implements PlayerInputSource, PadInputSink, GamepadActions {
  private readonly held = { fire: false, track: false, cut: false, interact: false, medkit: false, radio: false };
  private taps = noTaps();
  private readonly requests = new Set<PadRequest>();
  private weaponStep: 1 | -1 | null = null;
  private moveX = 0;
  private moveY = 0;
  private aimActive = false;
  private aimAngle = 0;
  /** It never points anywhere: the aim is always the angle. */
  private readonly pointer: PointerState = {
    screenX: 0, screenY: 0, worldX: 0, worldY: 0, inside: false, primaryHeld: false, secondaryHeld: false,
  };

  // ---- written by the pad ----
  public setVirtualMove(x: number, y: number): void {
    const scale = 1 / Math.max(1, Math.hypot(x, y));
    this.moveX = x * scale;
    this.moveY = y * scale;
  }

  public setPadAim(angle: number): void {
    this.aimActive = true;
    this.aimAngle = angle;
  }

  public setPadFire(held: boolean): void {
    if (held && !this.held.fire) this.tap('fire');
    this.held.fire = held;
  }

  public setVirtualTrack(held: boolean): void { this.held.track = held; }
  public setCorpseCut(held: boolean): void { this.held.cut = held; }
  public setVirtualInteract(held: boolean): void { this.held.interact = held; }
  public setVirtualMedkit(held: boolean): void { this.held.medkit = held; }
  public setVirtualRadio(held: boolean): void { this.held.radio = held; }
  public triggerVirtualDash(): void { this.tap('dash'); }
  public triggerVirtualMelee(): void { this.tap('melee'); }
  public triggerVirtualAbility(): void { this.tap('ability'); }
  public triggerVirtualClassSkill(): void { this.tap('classSkill'); }
  public triggerVirtualReload(): void { this.tap('reload'); }

  public interact(): void { this.requests.add('interact'); }
  public togglePause(): void { this.requests.add('pause'); }
  public radioKnock(): void { this.requests.add('radioKnock'); }
  public strike(): void { this.requests.add('strike'); }
  public toggleMap(): void { this.requests.add('map'); }
  public toggleBuild(): void { this.requests.add('build'); }
  public glance(): void { this.requests.add('glance'); }
  public ping(): void { this.requests.add('ping'); }
  public cycleWeapon(dir: 1 | -1): void { this.weaponStep = dir; }

  // ---- taken by whoever runs the match ----
  public takeRequest(id: PadRequest): boolean {
    return this.requests.delete(id);
  }

  public takeCycleDelta(): 1 | -1 | null {
    const step = this.weaponStep;
    this.weaponStep = null;
    return step;
  }

  // ---- read by the simulation ----
  public tickBuffers(dt: number): void {
    for (const id of Object.keys(this.taps) as TapId[]) this.taps[id] = Math.max(0, this.taps[id] - dt);
  }

  public consumeDashBuffer(): boolean { return this.consume('dash'); }
  public consumeFlickBuffer(): boolean { return this.consume('fire'); }
  public consumeMeleeBuffer(): boolean { return this.consume('melee'); }
  public consumeAbilityBuffer(): boolean { return this.consume('ability'); }
  public consumeClassSkillBuffer(): boolean { return this.consume('classSkill'); }
  public consumeReloadBuffer(): boolean { return this.consume('reload'); }

  public getSnapshot(): InputSnapshot {
    return {
      moveX: this.moveX,
      moveY: this.moveY,
      dashBuffered: this.taps.dash > 0,
      meleeBuffered: this.taps.melee > 0,
      abilityBuffered: this.taps.ability > 0,
      classSkillBuffered: this.taps.classSkill > 0,
      reloadBuffered: this.taps.reload > 0,
      interactHeld: this.held.interact,
      medkitHeld: this.held.medkit,
      radioHeld: this.held.radio,
      corpseCutHeld: this.held.cut,
      meleeFromInteract: false,
      primaryHeld: this.held.fire,
      primaryJustPressed: this.taps.fire > 0,
      secondaryHeld: this.held.track,
      virtualAimActive: this.aimActive,
      virtualAimAngle: this.aimAngle,
      pointer: this.pointer,
    };
  }

  /** For a door: forgets the taps and keeps what is held. */
  public clearTaps(): void {
    this.taps = noTaps();
    this.requests.clear();
    this.weaponStep = null;
  }

  /** Empty hands. They keep looking where they were looking. */
  public clearAll(): void {
    this.clearTaps();
    this.setVirtualMove(0, 0);
    for (const id of Object.keys(this.held) as Array<keyof typeof this.held>) this.held[id] = false;
  }

  private tap(id: TapId): void {
    this.taps[id] = TAP_BUFFER_SEC[id];
  }

  private consume(id: TapId): boolean {
    const waiting = this.taps[id] > 0;
    this.taps[id] = 0;
    return waiting;
  }
}
