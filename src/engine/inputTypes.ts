/** What a player's hands say, whoever reads it. */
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
  /** Interact ([E], pad A or the touch button) is being held. */
  interactHeld?: boolean;
  /** Manual medkit key ([H] or virtual touch button) is being held. */
  medkitHeld?: boolean;
  /** The radio ([T], pad D-Left or the touch button) is being held. */
  radioHeld?: boolean;
  /** Pad RB is being held: the heavy cut, without the tracking beam or the recognition of the other keys. */
  corpseCutHeld?: boolean;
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
 * InputManager (keyboard/touch/pad), LocalPadInput (second pad on this machine) and RemoteInput (network) implement it,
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

/** Seconds a tap waits for the simulation to take it, whatever local hand made it. */
export const TAP_BUFFER_SEC = { dash: 0.14, fire: 0.12, melee: 0.16, ability: 0.18, classSkill: 0.18, reload: 0.16 } as const;

/** What `GamepadAdapter` writes into: InputManager for player 1, LocalPadInput for a second player on this machine. */
export interface PadInputSink {
  setVirtualMove(x: number, y: number): void;
  /** Aims at `angle` and stays there after the stick is released. */
  setPadAim(angle: number): void;
  setPadFire(held: boolean): void;
  setVirtualTrack(held: boolean): void;
  setCorpseCut(held: boolean): void;
  setVirtualInteract(held: boolean): void;
  setVirtualMedkit(held: boolean): void;
  setVirtualRadio(held: boolean): void;
  triggerVirtualDash(): void;
  triggerVirtualMelee(): void;
  triggerVirtualAbility(): void;
  triggerVirtualClassSkill(): void;
  triggerVirtualReload(): void;
  /** Forgets every buffered tap. */
  clearTaps(): void;
}
