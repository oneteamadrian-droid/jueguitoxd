/**
 * Two people on one machine: who decides, what the one camera shows and how far they may walk from each other.
 * It is still a solo game for everything that asks about the network (`netRole === 'solo'`). Pure rules, no input
 * and no DOM: the pads live in `core/controller/localCoop.ts`.
 */
import { FEEL } from '../data/feel';
import type { MultiplayerMode, PlayerEntity, Vec2 } from '../core/types';
import type { World } from '../core/World';

/** The seat of whoever joins on the same machine. Player 1 is always `world.localSlot`. */
export const PARTNER_SLOT = 1;

type ModeOf = Pick<World, 'netRole' | 'multiplayerMode'>;

/** There are other machines: nothing stops for one person, windows have a clock and doors are voted. */
export const isOnlineCoop = (world: Pick<World, 'netRole'>): boolean => world.netRole !== 'solo';
/** The same question for who only has the HUD. */
export const isOnlineMode = (mode: MultiplayerMode): boolean => mode === 'lan' || mode === 'online';
/** The same with somebody else in the room: whoever is left alone waits for nobody and votes with nobody. */
export const isOnlineSquad = (world: Pick<World, 'netRole' | 'players'>): boolean => isOnlineCoop(world) && world.players.length > 1;
/** Both are in front of the same screen: it really pauses, and player 1 owns every window. */
export const isLocalCoop = (world: ModeOf): boolean => world.netRole === 'solo' && world.multiplayerMode === 'local';

/** Everybody who gets what player 1 chooses. Online and alone, only the one who chose. */
export function sharersOf(world: World, chooser: PlayerEntity): readonly PlayerEntity[] {
  return isLocalCoop(world) ? world.players : [chooser];
}

// ---------------------------------------------------------------- doors

/** How long the door waits for the other one once player 1 is in it. */
export const LOCAL_GATE_PULL_SEC = 1.5;

/** Whoever can open a way on. On one machine it is player 1, or the one left standing. */
export function doorOpeners(world: World, living: PlayerEntity[]): PlayerEntity[] {
  if (!isLocalCoop(world)) return living;
  const lead = living.find((p) => p.slot === world.localSlot) ?? living[0];
  return lead ? [lead] : [];
}

interface LocalCoopRuntime {
  gate: { id: string; heldSec: number } | null;
  apartSec: number;
}

const runtimes = new WeakMap<World, LocalCoopRuntime>();
function runtimeOf(world: World): LocalCoopRuntime {
  let rt = runtimes.get(world);
  if (!rt) runtimes.set(world, (rt = { gate: null, apartSec: 0 }));
  return rt;
}

/** Nobody is at a door: the next one starts counting from zero. */
export function forgetLocalGate(world: World): void {
  const rt = runtimes.get(world);
  if (rt) rt.gate = null;
}

/** Player 1 is at the door. True when both are, or when it has waited enough and takes the other one along. */
export function holdLocalGate(world: World, gateId: string, everybodyIn: boolean, dt: number): boolean {
  if (everybodyIn) {
    forgetLocalGate(world);
    return true;
  }
  const rt = runtimeOf(world);
  if (rt.gate?.id !== gateId) {
    rt.gate = { id: gateId, heldSec: 0 };
    const late = world.livingPlayers().find((p) => p.slot !== world.localSlot);
    if (late) world.spawnFloatingText(late.x, late.y - 40, 'NOS VAMOS', '#34d399', 'callout', 1.05);
  }
  rt.gate.heldSec += dt;
  if (rt.gate.heldSec < LOCAL_GATE_PULL_SEC) return false;
  rt.gate = null;
  return true;
}

// ---------------------------------------------------------------- camera

export interface Viewport {
  readonly width: number;
  readonly height: number;
}

export const LOCAL_CAMERA = {
  /** The widest the shot gets. Further than this the two of them would be ants. */
  minZoom: 0.78,
  /** Free floor between a player and the edge of the screen while the shot can still open. */
  marginX: 170,
  marginY: 130,
  /** The same at the very limit, where the shot does not open any more. */
  edge: 64,
  livingWeight: 0.75,
  rescueReach: 260,
  aimFadeFrom: 220,
  aimFadeTo: 640,
} as const;

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

const pairOf = (world: World): readonly [PlayerEntity, PlayerEntity] | null => {
  if (!isLocalCoop(world) || world.players.length < 2) return null;
  const lead = world.getLocalPlayer();
  const other = world.players.find((p) => p !== lead);
  return other ? [lead, other] : null;
};

export interface SharedFrame extends Vec2 {
  /** The closest the camera may be for both to fit. */
  readonly maxZoom: number;
}

/** What the camera looks at with two on the screen. Null when it follows one person, as always. */
export function frameLocalPair(world: World, view: Viewport, baseZoom: number): SharedFrame | null {
  const pair = pairOf(world);
  if (!pair) return null;
  const [a, b] = pair;
  const dx = Math.abs(a.x - b.x);
  const dy = Math.abs(a.y - b.y);
  let towardsB = 0.5;
  const oneDown = a.hp > 0 !== b.hp > 0;
  const rescuing = Math.hypot(dx, dy) <= LOCAL_CAMERA.rescueReach;
  if (oneDown && !rescuing) towardsB = b.hp > 0 ? LOCAL_CAMERA.livingWeight : 1 - LOCAL_CAMERA.livingWeight;
  // Off the middle, the far one needs more room on their side.
  const lean = Math.max(towardsB, 1 - towardsB) * 2;
  const fit = Math.min(view.width / (dx * lean + LOCAL_CAMERA.marginX * 2), view.height / (dy * lean + LOCAL_CAMERA.marginY * 2));
  const floor = Math.max(FEEL.camera.minZoom, Math.min(LOCAL_CAMERA.minZoom, baseZoom));
  return {
    x: a.x + (b.x - a.x) * towardsB,
    y: a.y + (b.y - a.y) * towardsB,
    maxZoom: Math.max(floor, Math.min(baseZoom, fit)),
  };
}

/** The camera leans towards the aim of player 1 only while the other one is near: 1 together, 0 far apart. */
export function localAimWeight(world: World): number {
  const pair = pairOf(world);
  if (!pair) return 1;
  const apart = Math.hypot(pair[0].x - pair[1].x, pair[0].y - pair[1].y);
  return 1 - clamp01((apart - LOCAL_CAMERA.aimFadeFrom) / (LOCAL_CAMERA.aimFadeTo - LOCAL_CAMERA.aimFadeFrom));
}

// ---------------------------------------------------------------- leash

export const LOCAL_TETHER = {
  /** Past the limit every step away costs more, until at this many times the limit nobody moves further. */
  hardMult: 1.25,
  stuckMult: 1.15,
  stuckSec: 1.5,
  invulnSec: 0.8,
  minReach: 160,
} as const;

/** How far from each other they can walk freely, on each axis, so that both stay on the screen. */
export function localReach(view: Viewport, baseZoom: number): Vec2 {
  const zoom = Math.max(FEEL.camera.minZoom, Math.min(LOCAL_CAMERA.minZoom, baseZoom));
  const reach = (px: number): number =>
    Math.max(LOCAL_TETHER.minReach, (px / zoom - LOCAL_CAMERA.edge * 2) / LOCAL_TETHER.hardMult);
  return { x: reach(view.width), y: reach(view.height) };
}

function holdAxis(a: PlayerEntity, b: PlayerEntity, axis: 'x' | 'y', reach: number): void {
  const prev = axis === 'x' ? 'prevX' : 'prevY';
  const side = a[axis] >= b[axis] ? 1 : -1;
  const apart = (a[axis] - b[axis]) * side;
  if (apart <= reach) return;
  const hard = reach * LOCAL_TETHER.hardMult;
  const give = clamp01((hard - apart) / (hard - reach));
  for (const [p, away] of [[a, side], [b, -side]] as const) {
    const step = (p[axis] - p[prev]) * away;
    if (step > 0) p[axis] -= step * (1 - give) * away;
  }
}

/**
 * After both have moved, and before anything reads where they are. Steps away from each other shrink at the limit;
 * nobody is ever dragged. If the second one stays behind something, they appear beside player 1.
 */
export function stepLocalTether(world: World, dt: number, reach: Vec2, findSpot: (x: number, y: number) => Vec2): boolean {
  const pair = pairOf(world);
  const rt = runtimeOf(world);
  if (!pair || pair[0].hp <= 0 || pair[1].hp <= 0) {
    rt.apartSec = 0;
    return false;
  }
  const [lead, other] = pair;
  holdAxis(lead, other, 'x', reach.x);
  holdAxis(lead, other, 'y', reach.y);
  const lost = Math.abs(lead.x - other.x) > reach.x * LOCAL_TETHER.stuckMult || Math.abs(lead.y - other.y) > reach.y * LOCAL_TETHER.stuckMult;
  rt.apartSec = lost ? rt.apartSec + dt : 0;
  if (rt.apartSec <= LOCAL_TETHER.stuckSec) return false;
  rt.apartSec = 0;
  const spot = findSpot(lead.x + Math.sign(other.x - lead.x || 1) * 44, lead.y);
  Object.assign(other, { x: spot.x, y: spot.y, prevX: spot.x, prevY: spot.y, vx: 0, vy: 0 });
  other.invulnTimer = Math.max(other.invulnTimer, LOCAL_TETHER.invulnSec);
  return true;
}
