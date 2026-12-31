/**
 * What the shaft of the furnace is doing now (`descent.ts` moves it). Everything hangs from the room and the marks of the
 * outing, so a guest, a loaded run and the renderer read the same. Pure headless TypeScript, without the systems it touches.
 */
import type { EnemyEntity, PlayerEntity, Vec2 } from '../core/types';
import type { World } from '../core/World';
import { hasRegionMark } from '../core/worldRegion/regionMarks';
import type { NetWorldRegionSnapshot, WorldSectorIR } from '../core/worldRegion/worldRegionTypes';
import { CORPSE_RULES } from '../data/levantados';
import { DESCENT_LINES, DESCENT_MARKS, DESCENT_RULES as RULES, getDescentFloor, type DescentFloor, type DescentRoomId } from '../data/descent';

export interface DescentState {
  readonly sectorId: DescentRoomId;
  readonly floor: DescentFloor;
  /** Seconds in the room. */
  clock: number;
  /** Seconds until the cage of the third floor gets here, or -1 before anybody calls it. */
  cageIn: number;
  /** Seconds with nobody of theirs beside the door. */
  doorClear: number;
  /** Bodies the chute has not let go yet, and seconds to the next. */
  pool: number;
  chuteIn: number;
  /** 0 calm, 1 out of breath, by slot. */
  breath: Record<number, number>;
  /** Seconds each sleeper has been hearing somebody, by enemy. */
  heard: Map<number, number>;
  /** Who was in the line when somebody came. */
  line: Set<number>;
  /** Seconds on his feet of whoever woke, and where they knocked from. */
  up: Map<number, number>;
  knocks: Vec2[];
  /** Slots still against the wall, and how far each one is into getting up. */
  seated: Set<number>;
  standing: Record<number, number>;
  /** Slots that have let go of everything since they sat: until then, what they hold is still the walk that brought them. */
  rested: Set<number>;
  /** Ilsa is not coming: who sits beside him is decided by the campaign of the host. */
  alone: boolean;
  /** Lines of the room already said. */
  said: number;
}

export const createDescentState = (sectorId: DescentRoomId): DescentState => ({
  sectorId, floor: getDescentFloor(sectorId)!, clock: 0, cageIn: -1, doorClear: 0, pool: 0, chuteIn: 0, breath: {}, line: new Set(), heard: new Map(), up: new Map(), knocks: [], seated: new Set(), standing: {}, rested: new Set(), alone: false, said: 0,
});

/** The floor somebody stands on, or null anywhere else. */
export const floorOf = (world: World): DescentFloor | null => getDescentFloor(world.runtime.worldRegion?.activeSectorId);

export const areBrakesLoose = (world: World): boolean => DESCENT_MARKS.brakes.every((m) => hasRegionMark(world.runtime.worldRegion, m));

export function getDescentDoor(sector: WorldSectorIR): Vec2 {
  const g = sector.gates[0];
  return { x: g.x + g.width / 2, y: g.y + g.height / 2 };
}

/** On his feet and after you: not waiting in the line, and not with his hands up. */
export const isAgainstYou = (e: EnemyEntity): boolean => !e.dying && e.hp > 0 && e.levantadoLoop?.interrupted !== false && e.mareaMorale?.phase !== 'surrendered';

/** Somebody waiting in the line does not see the door: only whoever came after you holds it. */
export function isDoorCrowded(world: World, sector: WorldSectorIR): boolean {
  const door = getDescentDoor(sector);
  return world.enemies.some((e) => isAgainstYou(e) && Math.hypot(e.x - door.x, e.y - door.y) < RULES.doorClearPx);
}

/** The door of a floor from the second on. The first is an ordinary fight, and the last is never held. */
export function isDescentDoorHeld(world: World): boolean {
  const st = world.runtime.descent;
  if (!st || st.floor === 1 || st.floor === 5 || st.sectorId !== world.runtime.worldRegion?.activeSectorId) return false;
  if (st.floor === 2 && !areBrakesLoose(world)) return true;
  if (st.floor === 3 && st.cageIn !== 0) return true;
  return st.doorClear < RULES.doorClearSec[st.floor];
}

/** Why it does not open, for whoever stands at it. Null where the shaft has nothing to say. */
export function describeHeldDoor(world: World, sector: WorldSectorIR): string | null {
  const st = world.runtime.descent;
  if (!st || st.floor === 1 || !isDescentDoorHeld(world)) return null;
  const { door } = DESCENT_LINES;
  if (st.floor === 2 && !areBrakesLoose(world)) return door.brakes;
  if (st.floor === 3 && st.cageIn !== 0) return st.cageIn < 0 ? door.bell : door.cage;
  return st.floor === 4 && !isDoorCrowded(world, sector) ? door.stone : door.crowded;
}

export const getDescentRiseRate = (world: World): number => RULES.riseRate[floorOf(world) ?? 1];
/** More bodies beat at once down there than anywhere else: a fallen one never just disappears. */
export const getMaxBeating = (world: World): number => (doTheFallenComeBack(world) ? RULES.maxBeating : CORPSE_RULES.maxBeating);
export const getRisenSpeedMult = (world: World): number => (floorOf(world) === 3 ? RULES.scaleSpeedMult : 1);
export const getDescentAmmoMult = (world: World): number => RULES.ammoMult[floorOf(world) ?? 1];
/** From the scale down, whoever is shot gets up again. Only a cut keeps them there. */
export const doTheFallenComeBack = (world: World): boolean => floorOf(world) === 3 || floorOf(world) === 4;
/** Nobody at the other end of the radio, and no music. */
export const isDescentSilent = (world: World): boolean => (floorOf(world) ?? 0) >= 4;
export const isDescentRadioDead = (world: World): boolean => floorOf(world) === 4;
/** They wait in line and only hear: seeing you go by does not wake them. */
export const isQueueRoom = (world: World): boolean => floorOf(world) === 4;

/** Nobody is looking: standing still down here is not hiding. */
export const isLineAsleep = (world: World): boolean => isQueueRoom(world) && !world.enemies.some(isAgainstYou);

export const getBreath = (world: World, slot: number): number => world.runtime.descent?.breath[slot] ?? 0;
/** Out of breath the legs weigh: from half way up he walks slower, and a dash takes longer to come back. The aim is never touched. */
const tired = (world: World, slot: number): number => (isQueueRoom(world) ? Math.max(0, getBreath(world, slot) - RULES.breath.tiredFrom) / (1 - RULES.breath.tiredFrom) : 0);
export const getTiredSpeedMult = (world: World, slot: number): number => 1 - RULES.breath.tiredSlow * tired(world, slot);
export const getTiredDashMult = (world: World, slot: number): number => 1 + RULES.breath.tiredDash * tired(world, slot);
export const hearingPx = (breath: number): number => RULES.breath.calmPx + (RULES.breath.pantPx - RULES.breath.calmPx) * breath;

export const isSeatedInDescent = (world: World, slot: number): boolean => world.runtime.descent?.seated.has(slot) ?? false;
/** 0 against the wall, 1 on his feet. */
export function getStandUp(world: World, slot: number): number {
  return Math.min(1, Math.max(0, (world.runtime.descent?.standing[slot] ?? 0) - RULES.standIntentSec) / RULES.standUpSec);
}

export function seatOf(sector: WorldSectorIR, index: number): Vec2 {
  return { x: RULES.seatCol * sector.tileSize, y: (RULES.seatFirstRow + index * RULES.seatGapRows) * sector.tileSize };
}

/** Keeps whoever is sitting where he is until he asks to get up. True while the legs are not his yet. */
export function stepSeated(world: World, player: PlayerEntity, wantsUp: boolean, dt: number): boolean {
  const st = world.runtime.descent;
  if (!st?.seated.has(player.slot)) return false;
  if (!wantsUp) st.rested.add(player.slot);
  const before = st.standing[player.slot] ?? 0;
  // Once he has begun, he finishes.
  const now = (wantsUp && st.rested.has(player.slot)) || before >= RULES.standIntentSec ? before + dt : 0;
  st.standing[player.slot] = now;
  if (now >= RULES.standIntentSec + RULES.standUpSec) st.seated.delete(player.slot);
  player.vx = 0;
  player.vy = 0;
  player.dashTimer = 0;
  return true;
}

/** From the second floor to the fourth the room fills again when it is loaded: a save made in it is always the one of its door. */
export const isDescentFloorUnderway = (world: World): boolean => {
  const floor = floorOf(world);
  return floor !== null && floor > 1 && floor < 5;
};

/** Power of the lamp on the weapon: it fails from the second floor on, and there is none on the fourth. */
export function getDescentLampPower(world: World, reducedMotion: boolean): number {
  const floor = floorOf(world);
  const clock = world.runtime.descent?.clock ?? 0;
  if (floor === null || floor === 1) return 1;
  if (floor >= 4) return 0;
  const weak = floor === 2 ? 0.82 : 0.66;
  if (reducedMotion) return weak;
  // Short failures far apart: never a strobe.
  const beat = clock % (floor === 2 ? 7.3 : 4.9);
  return beat < 0.12 || (beat > 0.3 && beat < 0.62) ? 0.18 : weak;
}

const MAX_SLOTS = 4;

export function packDescent(st: DescentState): NonNullable<NetWorldRegionSnapshot['descent']> {
  let seated = 0;
  for (const slot of st.seated) seated |= 1 << slot;
  const slots = Array.from({ length: MAX_SLOTS }, (_, i) => i);
  return [
    Math.round(st.clock * 10) / 10, Math.round(st.cageIn * 10) / 10, Math.round(st.doorClear * 10) / 10, seated, st.alone ? 1 : 0,
    ...slots.map((i) => Math.round((st.breath[i] ?? 0) * 100) / 100), ...slots.map((i) => Math.round((st.standing[i] ?? 0) * 10) / 10),
  ];
}

export function unpackDescent(sectorId: string, wire: NonNullable<NetWorldRegionSnapshot['descent']>, before: DescentState | null): DescentState | null {
  if (getDescentFloor(sectorId) === null) return null;
  const st = before?.sectorId === sectorId ? before : createDescentState(sectorId as DescentRoomId);
  const [clock, cageIn, doorClear, seated, alone, ...rest] = wire;
  Object.assign(st, { clock, cageIn, doorClear, alone: alone === 1 });
  st.seated = new Set(Array.from({ length: MAX_SLOTS }, (_, i) => i).filter((i) => seated & (1 << i)));
  for (let i = 0; i < MAX_SLOTS; i++) {
    st.breath[i] = rest[i] ?? 0;
    st.standing[i] = rest[MAX_SLOTS + i] ?? 0;
  }
  return st;
}
