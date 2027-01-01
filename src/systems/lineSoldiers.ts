/**
 * The soldiers of the line on the floor (`data/lineSoldiers.ts`): how they walk to their post, look, shoot and leave.
 * Who stands there and why belongs to each scene (`furnaceQueue.ts`, `sahriDebt.ts`). Their wounds are the ones of Ilsa
 * and Teo (`squadAllyWounds.ts`). Host/solo simulates; a guest mirrors the snapshot. Who misses follows from the seed.
 * Pure headless TypeScript.
 */
import type { Vec2 } from '../core/types';
import type { World } from '../core/World';
import type { WorldSectorIR } from '../core/worldRegion/worldRegionTypes';
import { LINE_KIND_MAP, LINE_RULES as RULES, type LineKind } from '../data/lineSoldiers';
import { SeededRng } from '../engine/SeededRng';
import { forgetWay, walkFloor, type Floor } from './allyWalk';
import { isFairTarget, pickTarget } from './companions';
import { createLineSoldier, getLine, type LineProp, type LineRunState, type LineSoldier } from './lineSoldierTypes';
import { isShotNear } from './regionPaths';
import { createSquadAllyWound } from './squadAllyTypes';
import { findWalkableSectorPosition, getActiveSectorLookup } from './worldRegionCollision';

const WALK = { speedPx: RULES.walkPx, pathEverySec: RULES.pathEverySec, lostSec: RULES.lostSec } as const;
const RUN = { ...WALK, speedPx: RULES.runPx } as const;

// ---------------------------------------------------------------- who is there

export function openLine(world: World, sectorId: string): LineRunState {
  const here = getLine(world);
  return here ?? (world.runtime.line = { sectorId, soldiers: [], props: [] });
}

export const closeLine = (world: World): void => void (world.runtime.line = null);

export interface LinePlace extends Partial<Pick<LineSoldier, 'armed' | 'fights' | 'look' | 'hurries' | 'gesture'>> {
  /** Where they come in. Left out, they already stand at their post. */
  readonly from?: Readonly<Vec2>;
}

/** Puts somebody at a post, on floor they can stand on. */
export function addToLine(world: World, floor: Floor, line: LineRunState, id: string, kind: LineKind, post: Readonly<Vec2>, place: LinePlace = {}): LineSoldier {
  const { from, ...rest } = place;
  const to = findWalkableSectorPosition(floor.sector, floor.state, post.x, post.y);
  const s = createLineSoldier(id, kind, from ? findWalkableSectorPosition(floor.sector, floor.state, from.x, from.y) : to);
  Object.assign(s, rest);
  s.post = { x: to.x, y: to.y };
  // Nobody shoots at the same time as the one beside, unless somebody orders it.
  s.shotTimer = 0.4 + (line.soldiers.length % 5) * 0.45;
  if (s.look) s.facing = Math.atan2(s.look.y - s.y, s.look.x - s.x);
  line.soldiers.push(s);
  return s;
}

export function setLineProp(line: LineRunState, prop: LineProp): LineProp {
  const i = line.props.findIndex((p) => p.id === prop.id);
  if (i >= 0) line.props[i] = prop;
  else line.props.push(prop);
  return prop;
}

export const dropLineProp = (line: LineRunState, id: string): void => void (line.props = line.props.filter((p) => p.id !== id));

export const standingInLine = (line: LineRunState): readonly LineSoldier[] => line.soldiers.filter((s) => s.wound.state === 'active' && !s.leaves);

/** Turns somebody towards the way out. They are gone when they get there. */
export function sendAway(s: LineSoldier, to: Readonly<Vec2>, hurries = false): void {
  Object.assign(s, { leaves: true, fights: false, hurries, gesture: 'still', look: null, post: { x: to.x, y: to.y } });
  // Whoever goes out on their own feet is nobody the enemy has on the floor any more.
  if (s.wound.state !== 'active') s.wound = { ...createSquadAllyWound(), aguante: 1 };
  forgetWay(s);
}

/** The middle of every door, a step into the room. */
function doorsOf(sector: WorldSectorIR): Vec2[] {
  const ts = sector.tileSize;
  return sector.gates.map((g) => {
    const x = g.x + g.width / 2;
    const y = g.y + g.height / 2;
    const isSide = g.width < g.height;
    return { x: x + (isSide ? Math.sign(sector.widthPx / 2 - x) * ts : 0), y: y + (isSide ? 0 : Math.sign(sector.heightPx / 2 - y) * ts) };
  });
}

/** The door farthest from somebody: the way out of whoever leaves. */
export function farthestDoor(sector: WorldSectorIR, from: Readonly<Vec2>): Vec2 {
  const far = (d: Vec2): number => Math.hypot(d.x - from.x, d.y - from.y);
  return doorsOf(sector).sort((a, b) => far(b) - far(a))[0] ?? { ...from };
}

/** The nearest door that is at least this far: whoever comes in by it is seen coming, and does not take all day. */
export function doorPast(sector: WorldSectorIR, from: Readonly<Vec2>, minPx: number): Vec2 {
  const far = (d: Vec2): number => Math.hypot(d.x - from.x, d.y - from.y);
  return doorsOf(sector).filter((d) => far(d) >= minPx).sort((a, b) => far(a) - far(b))[0] ?? farthestDoor(sector, from);
}

/** A player's round goes through somebody of the line this step. It does them nothing: what it means is for the scene. */
export function findStruck(world: World, line: LineRunState, dt: number): LineSoldier | null {
  return line.soldiers.find((s) => !s.leaves && isShotNear(world, s, s.radius + RULES.struckPx, dt)) ?? null;
}

// ---------------------------------------------------------------- each step

function nearestPatron(world: World, s: Vec2): typeof world.player {
  let best = world.livingPlayers()[0] ?? world.player;
  for (const p of world.livingPlayers()) if (Math.hypot(p.x - s.x, p.y - s.y) < Math.hypot(best.x - s.x, best.y - s.y)) best = p;
  return best;
}

/** One round, credited to the nearest player. One of every three hits, always the same ones for the same seed. */
export function shootFromLine(world: World, s: LineSoldier, hitsOneOf: number = RULES.hitsOneOf, isHeard = true): boolean {
  const target = pickTarget(world, s, RULES.shotRangePx, (e) => Math.hypot(e.x - s.x, e.y - s.y));
  if (!target) return false;
  const angle = Math.atan2(target.y - s.y, target.x - s.x);
  const odd = new SeededRng(`${world.seed}:line:${s.id}`).int(0, hitsOneOf - 1);
  const hits = s.shots % hitsOneOf === odd;
  const side = s.shots % 2 === 0 ? 1 : -1;
  s.facing = angle;
  s.shots += 1;
  s.tracer = {
    toX: hits ? target.x : target.x + Math.cos(angle) * 80 - Math.sin(angle) * 32 * side,
    toY: hits ? target.y : target.y + Math.sin(angle) * 80 + Math.cos(angle) * 32 * side,
    timer: RULES.tracerSec,
  };
  if (hits) world.withPlayer(nearestPatron(world, s), () => world.damageEnemy(target, RULES.shotDamage, Math.cos(angle) * 40, Math.sin(angle) * 40, false));
  if (isHeard) world.bus.emit('truceShot', { x: s.x });
  return true;
}

function tickSoldier(world: World, floor: Floor, s: LineSoldier, hasFoes: boolean, dt: number): void {
  s.prevX = s.x;
  s.prevY = s.y;
  if (s.tracer && (s.tracer.timer -= dt) <= 0) s.tracer = null;
  s.shotTimer = Math.max(0, s.shotTimer - dt);
  if (s.wound.state === 'retired') return;
  if (s.wound.state === 'wounded') return;
  walkFloor(world, floor, s, s.post, s.post, s.hurries ? RUN : WALK, dt, 6);
  const isThere = Math.hypot(s.post.x - s.x, s.post.y - s.y) <= 30;
  if (s.leaves) {
    if (isThere) s.fade = Math.max(0, s.fade - dt / RULES.fadeSec);
    return;
  }
  if (isThere && s.look && !s.tracer) s.facing = Math.atan2(s.look.y - s.y, s.look.x - s.x);
  if (s.fights && s.armed && hasFoes && s.shotTimer <= 0) s.shotTimer = shootFromLine(world, s) ? RULES.shotEverySec : 0.3;
}

/** Host/solo tick, once per step. */
export function updateLineSoldiers(world: World, dt: number): void {
  if (world.netRole === 'client' || dt <= 0 || !world.runtime.line) return;
  const line = getLine(world);
  const floor = getActiveSectorLookup(world);
  if (!line || !floor) {
    closeLine(world);
    return;
  }
  const hasFoes = world.enemies.some(isFairTarget);
  for (const s of line.soldiers) tickSoldier(world, floor, s, hasFoes, dt);
  // Whoever could not be held up goes out on the arm of somebody: for the scene, they are no longer standing there.
  for (const s of line.soldiers) if (s.wound.state === 'retired' && !s.leaves) sendAway(s, farthestDoor(floor.sector, floor.sector.spawns[0] ?? s));
  if (line.soldiers.some((s) => s.fade <= 0)) line.soldiers = line.soldiers.filter((s) => s.fade > 0);
}

export const lineSideOf = (s: LineSoldier) => LINE_KIND_MAP[s.kind].side;
