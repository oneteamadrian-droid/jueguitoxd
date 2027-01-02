/** Shapes of the line (`data/lineSoldiers.ts`), shared by the simulation, the network and the renderers. Never saved: a loaded run sets the scene again. */
import type { FactionMember } from '../core/factionTypes';
import type { PlayerEntity, Vec2, WeaponId } from '../core/types';
import type { World } from '../core/World';
import { LINE_KIND_MAP, type LineCloth, type LineKind, type LinePropKind } from '../data/lineSoldiers';
import { createSquadAllyWound, type NetSquadAllyWound, type SquadAllyWound } from './squadAllyTypes';

/** `still` looks and waits, `work` leans over what is on the floor, `aim` points the weapon at whoever it faces. */
export type LineGesture = 'still' | 'work' | 'aim';

export interface LineSoldier extends FactionMember {
  /** One in the room: the scene that put them there gives it. */
  readonly id: string;
  readonly kind: LineKind;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  radius: number;
  facing: number;
  wound: SquadAllyWound;
  /** Where they stand, and what they look at while nothing else calls them. */
  post: Vec2;
  look: Vec2 | null;
  gesture: LineGesture;
  hurries: boolean;
  /** The weapon is in their hands. */
  armed: boolean;
  /** They shoot, and the enemy hunts them. Somebody who only waits in a queue is nobody's target. */
  fights: boolean;
  /** On their way out: gone when they get to their post. */
  leaves: boolean;
  fade: number;
  shotTimer: number;
  shots: number;
  tracer: { toX: number; toY: number; timer: number } | null;
}

export interface LineProp extends Vec2 {
  readonly id: string;
  readonly kind: LinePropKind;
  readonly cloth?: LineCloth;
  /** 0..1, whatever it means for each: how far the rubble is lifted, how deep a body is in the fire. */
  amount: number;
}

export interface LineRunState {
  readonly sectorId: string;
  soldiers: LineSoldier[];
  props: LineProp[];
  /** The weapon somebody of the line keeps until it is over: it is still yours, and it does not fire. */
  handedOver?: { readonly slot: number; readonly weapon: WeaponId } | null;
  /** The foot of the tower, once Nadir has a reason to go up. */
  tower?: Vec2 | null;
  /** That tower coming down with her on it (`towerBreak.ts`). */
  towerBreak?: { left: number; asked: boolean; relieved: boolean } | null;
}

/** What a guest needs to draw them. */
export type NetLineSoldier = Pick<LineSoldier, 'id' | 'kind' | 'x' | 'y' | 'facing' | 'gesture' | 'armed' | 'fights' | 'fade'> & {
  readonly wound: NetSquadAllyWound;
  readonly shot?: Vec2;
};
export interface NetLine { readonly soldiers: readonly NetLineSoldier[]; readonly props: readonly LineProp[] }

export const createLineSoldier = (id: string, kind: LineKind, at: Readonly<Vec2>): LineSoldier => ({
  id, kind, faction: LINE_KIND_MAP[kind].side === 'pacto' ? 'pacto' : 'marea',
  x: at.x, y: at.y, prevX: at.x, prevY: at.y, vx: 0, vy: 0, radius: LINE_KIND_MAP[kind].radius, facing: 0,
  wound: createSquadAllyWound(), post: { x: at.x, y: at.y }, look: null, gesture: 'still', hurries: false, armed: false, fights: false,
  leaves: false, fade: 1, shotTimer: 0.6, shots: 0, tracer: null,
});

/** The line of this room, or nobody. */
export function getLine(world: World): LineRunState | null {
  const { line, worldRegion } = world.runtime;
  return line && worldRegion?.activeSectorId === line.sectorId ? line : null;
}

/** Somebody else has it on their back. */
export function isWeaponHandedOver(world: World, player: PlayerEntity): boolean {
  const held = getLine(world)?.handedOver;
  return Boolean(held && held.slot === player.slot && held.weapon === player.activeWeapon);
}

export const isLineSoldier = (body: object): body is LineSoldier => 'gesture' in body && 'kind' in body;
