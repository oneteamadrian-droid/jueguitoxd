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
  /** Interact ([E], pad Y or the touch button) is being held. */
  interactHeld?: boolean;
  /** Manual medkit key ([H] or virtual touch button) is being held. */
  medkitHeld?: boolean;
  /** The radio ([T], pad Select or the touch button) is being held. */
  radioHeld?: boolean;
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
