/**
 * Somebody who plays the shaft of the furnace with the weapon he starts with: shoots what he sees, cuts what beats near
 * him, dodges what is about to hit him and holds his breath in the line. Steady hands, no imagination. Only for tests.
 */
import { DESCENT_BELL, DESCENT_BRAKES, DESCENT_MARKS, DESCENT_RULES } from '../data/descent';
import type { Vec2 } from '../core/types';
import { hasRegionMark } from '../core/worldRegion/regionMarks';
import type { WorldSectorIR } from '../core/worldRegion/worldRegionTypes';
import { floorOf, getBreath, getDescentDoor, hearingPx, isAgainstYou, isDescentDoorHeld, isDoorCrowded } from './descentState';
import { hasClearLineOfSight } from './enemyAI/tacticalGeometry';
import { getRoomSolids } from './enemyAI/squadTacticsBrain';
import { canStand, cellOf, centreOf, reachFrom } from './regionPaths';
import { DT, region, tickRaw, type Rig } from './story/storySceneRig.testkit';

const cell = (s: WorldSectorIR, [c, r]: readonly [number, number]): Vec2 => ({ x: (c + 0.5) * s.tileSize, y: (r + 0.5) * s.tileSize });
const far = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.y - b.y);

/** Nobody decides sixty times a second: this is how often he looks again. */
const REACTION_TICKS = 12;

export interface DescentRun {
  /** Floor he fell on, or 5 when he reached the bottom. */
  floor: number;
  readonly secondsByFloor: number[];
  readonly hitsByFloor: number[];
  readonly awake: number;
}

/** Steps from where he is to `to`, giving every cell near a sleeper a price. */
function route(rig: Rig, to: Vec2, avoid: readonly Vec2[], reachPx: number): Vec2 {
  const { sector, state } = region(rig);
  const me = rig.world.player;
  if (avoid.length === 0) {
    const reach = reachFrom(sector, state, cellOf(sector, to));
    const step = reach.from[cellOf(sector, me)];
    return step >= 0 && far(me, to) > 70 ? centreOf(sector, step) : to;
  }
  const { cols, rows } = sector;
  const free = reachFrom(sector, state, cellOf(sector, me)).px;
  const cost = new Float64Array(cols * rows).fill(Infinity);
  const from = new Int32Array(cols * rows).fill(-1);
  const start = cellOf(sector, to);
  cost[start] = 0;
  const open = [start];
  while (open.length > 0) {
    open.sort((a, b) => cost[b] - cost[a]);
    const at = open.pop()!;
    if (at === cellOf(sector, me)) break;
    for (const d of [1, -1, cols, -cols]) {
      const next = at + d;
      if (next < 0 || next >= cols * rows || free[next] === Infinity) continue;
      const near = avoid.reduce((m, z) => Math.min(m, far(z, centreOf(sector, next))), Infinity);
      const price = cost[at] + 1 + (near < reachPx ? 40 * (1 - near / reachPx) : 0);
      if (price >= cost[next] - 1e-6) continue;
      cost[next] = price;
      from[next] = at;
      open.push(next);
    }
  }
  const step = from[cellOf(sector, me)];
  return step >= 0 ? centreOf(sector, step) : to;
}

function goalOf(rig: Rig): Vec2 {
  const { world } = rig;
  const { sector, state } = region(rig);
  const floor = floorOf(world);
  if (floor === 2) for (const [i, at] of DESCENT_BRAKES.entries()) if (!hasRegionMark(state, DESCENT_MARKS.brakes[i])) return cell(sector, at);
  if (floor === 3 && (world.runtime.descent?.cageIn ?? -1) < 0) return cell(sector, DESCENT_BELL);
  return getDescentDoor(sector);
}

type Foe = Rig['world']['enemies'][number];

/** Looks a third of a second ahead in sixteen directions: shots, whoever is close and how many can see him there. */
function safestStep(rig: Rig, awake: readonly Foe[], solids: ReturnType<typeof getRoomSolids>, wantX: number, wantY: number, busy: boolean): [number, number] {
  const { world } = rig;
  const { sector, state } = region(rig);
  const p = world.player;
  const speed = p.stats.moveSpeed;
  const shots: { x: number; y: number; vx: number; vy: number; r: number }[] = [];
  world.projectiles.forEachActive((b) => {
    if (b.owner === 'enemy' && far(b, p) < 420) shots.push({ x: b.x, y: b.y, vx: b.vx, vy: b.vy, r: b.radius });
  });
  const blasts = [...world.mortarTelegraphs, ...(world.runtime.fallenEcho?.pendingCharges ?? []).map((c) => ({ x: c.targetX, y: c.targetY, radius: c.radius }))];
  let best = -Infinity;
  let out: [number, number] = [0, 0];
  for (let i = -1; i < 16; i++) {
    const dx = i < 0 ? 0 : Math.cos((i * Math.PI) / 8);
    const dy = i < 0 ? 0 : Math.sin((i * Math.PI) / 8);
    if (i >= 0 && !canStand(world, sector, state, p.x + dx * 26, p.y + dy * 26)) continue;
    let danger = 0;
    for (const b of shots) for (let t = 0.05; t <= 0.45; t += 0.05) {
      if (Math.hypot(b.x + b.vx * t - p.x - dx * speed * t, b.y + b.vy * t - p.y - dy * speed * t) < p.radius + b.r + 9) { danger += 900 * (0.55 - t); break; }
    }
    const q = { x: p.x + dx * 90, y: p.y + dy * 90 };
    for (const m of blasts) if (far(q, m) < m.radius + 26) danger += far(p, m) < m.radius + 26 ? 260 - far(q, m) : 160;
    for (const z of world.statusZones) if (z.ownerSlot === undefined && far(q, z) < z.radius + 14) danger += 260 - far(q, z);
    for (const e of awake) {
      const d = far(q, e);
      if (d < 250) danger += (250 - d) * 1.5;
      if (d < 560 && hasClearLineOfSight(solids, q.x, q.y, e.x, e.y, 4)) danger += 34;
    }
    const score = (dx * wantX + dy * wantY) * (busy ? 400 : 60) - danger - (canStand(world, sector, state, q.x, q.y) ? 0 : 30);
    if (score > best) { best = score; out = [dx, dy]; }
  }
  return busy && best > -200 ? [wantX, wantY] : out;
}

function step(rig: Rig, careless = false, hold?: Vec2): void {
  const { world, ctrl } = rig;
  const { input } = ctrl;
  const { sector, state } = region(rig);
  const p = world.player;
  const floor = floorOf(world);
  const awake = world.enemies.filter((e) => isAgainstYou(e) || (floor !== 4 && !e.dying && e.levantadoLoop?.interrupted === false));
  const asleep = world.enemies.filter((e) => !e.dying && e.levantadoLoop?.interrupted === false);
  const solids = getRoomSolids(world);
  const seen = awake.filter((e) => hasClearLineOfSight(solids, p.x, p.y, e.x, e.y, 6)).sort((a, b) => far(p, a) - far(p, b));
  const goal = hold ?? goalOf(rig);
  const bodies = [...world.runtime.risingCorpses].sort((a, b) => far(p, a) - far(p, b));
  const nearest = awake.reduce((m, e) => Math.min(m, far(p, e)), Infinity);

  let to: Vec2 = goal;
  const doorShut = isDescentDoorHeld(world);
  const working = far(p, goal) < 60 && (floor === 2 || floor === 3) && goal !== null && far(goal, getDescentDoor(sector)) > 10;
  const body = bodies[0];
  // A body gets up beside the door, or close by: that one is worth the walk.
  const worth = body && (floor !== 3 || far(body, getDescentDoor(sector)) < DESCENT_RULES.doorClearPx + 60 || far(body, p) < 150) ? body : null;
  if (worth && nearest > 130 && far(p, worth) < 420 && far(p, worth) > 52) to = worth;
  else if (floor === 1 && doorShut && awake.length > 0 && seen.length === 0) to = [...world.enemies].filter((e) => !e.dying).sort((a, b) => far(p, a) - far(p, b))[0];
  else if (doorShut && !working && far(p, getDescentDoor(sector)) < (floor === 4 ? 40 : 170) && !isDoorCrowded(world, sector) && far(goal, getDescentDoor(sector)) < 10) to = p;

  let mx = 0;
  let my = 0;
  if (to !== p) {
    const next = route(rig, to, floor === 4 && awake.length === 0 && !careless ? asleep : [], 190);
    const d = Math.max(1, far(p, next));
    mx = (next.x - p.x) / d;
    my = (next.y - p.y) / d;
    if (far(p, to) < 24) mx = my = 0;
  }
  const burning = world.mortarTelegraphs.length > 0 || world.statusZones.length > 0;
  if (to === p && floor !== 4) {
    // Waiting is not standing still.
    const side = world.roomElapsedTime % 6 < 3 ? -190 : 190;
    const at = { x: getDescentDoor(sector).x + side, y: getDescentDoor(sector).y - 170 };
    const d = Math.max(1, far(p, at));
    if (d > 30) { mx = (at.x - p.x) / d; my = (at.y - p.y) / d; }
  }
  if (awake.length > 0 || burning) [mx, my] = safestStep(rig, awake, solids, mx, my, working);
  if (floor === 4 && awake.length === 0 && !careless) {
    // Holds still until it is quiet again, unless somebody is already turning round.
    const heard = asleep.some((e) => far(p, e) < hearingPx(getBreath(world, p.slot)) + 26);
    const next = { x: p.x + mx * 96, y: p.y + my * 96 };
    const tight = asleep.some((e) => far(next, e) < 175);
    if (heard ? getBreath(world, p.slot) > 0.02 && !asleep.some((e) => far(p, e) < 92) : tight && getBreath(world, p.slot) > 0.05) mx = my = 0;
  }
  input.setVirtualMove(mx, my);

  const target = seen[0];
  const cut = body && far(p, body) < 84;
  if (cut) {
    input.setVirtualAim(body.x - p.x, body.y - p.y, false);
    input.triggerVirtualMelee();
  } else if (target && far(p, target) < 640) {
    const lead = far(p, target) / 1080;
    // In bursts: held down, this weapon costs more and more.
    input.setVirtualAim(target.x + target.vx * lead - p.x, target.y + target.vy * lead - p.y, world.roomElapsedTime % 1.5 < 1.05);
    if (far(p, target) < 78) input.triggerVirtualMelee();
  } else input.setVirtualAim(mx || 1, my, false);
  input.setVirtualInteract(working && far(p, goal) < 60);
  input.setVirtualMedkit(p.hp <= p.maxHp - 2 && nearest > 260);

  let hit = false;
  world.projectiles.forEachActive((b) => {
    if (hit || b.owner !== 'enemy') return;
    const rx = p.x - b.x;
    const ry = p.y - b.y;
    const v2 = b.vx * b.vx + b.vy * b.vy;
    const t = v2 > 0 ? (rx * b.vx + ry * b.vy) / v2 : -1;
    if (t > 0 && t < 0.16 && Math.hypot(rx - b.vx * t, ry - b.vy * t) < p.radius + b.radius + 5) hit = true;
  });
  if ((hit || (nearest < 62 && awake.length > 0)) && p.dashCooldownTimer <= 0 && !working) input.triggerVirtualDash();
}

/** The same hands in any other room that shuts its doors, to know what this shaft is being compared with. `hold`: a place they keep coming back to. `until`: what they are there for, when it is not the room. */
export function playRoomFight(rig: Rig, limitSec = 180, hold?: Vec2 | (() => Vec2 | undefined), until?: () => boolean): { readonly won: boolean; readonly hits: number; readonly seconds: number } {
  const { world } = rig;
  const room = region(rig).sector.id;
  let frame = 0;
  let last = world.player.hp;
  let hits = 0;
  for (let t = 0; t < limitSec; t += DT) {
    if (frame++ % REACTION_TICKS === 0) step(rig, false, typeof hold === 'function' ? hold() : hold);
    tickRaw(rig);
    const active = world.runtime.worldRegion;
    if (active?.activeSectorId !== room) return { won: false, hits: hits + last, seconds: t };
    if (world.player.hp < last) hits += last - world.player.hp;
    last = world.player.hp;
    if (until ? until() : active.clearedZoneIds.length > 0) return { won: true, hits, seconds: t };
  }
  return { won: false, hits, seconds: limitSec };
}

/** From the first floor until he falls or gets to the bottom. */
export function playDescent(rig: Rig, limitSec = 420, onlyThis = false, careless = false): DescentRun {
  const { world } = rig;
  const firstFloor = floorOf(world) ?? 1;
  const run = { floor: 1, secondsByFloor: [0, 0, 0, 0, 0], hitsByFloor: [0, 0, 0, 0, 0], awake: 0 };
  let last = world.player.hp;
  let most = 0;
  let frame = 0;
  for (let t = 0; t < limitSec; t += DT) {
    const floor = floorOf(world);
    if (floor === null) break;
    if (onlyThis && floor > firstFloor) return { ...run, floor, awake: most };
    run.floor = floor;
    if (floor === 5) break;
    if (frame++ % REACTION_TICKS === 0) step(rig, careless);
    tickRaw(rig);
    if (floorOf(world) === null) break;
    run.secondsByFloor[floor - 1] += DT;
    if (world.player.hp < last) run.hitsByFloor[floor - 1] += last - world.player.hp;
    last = world.player.hp;
    if (floor === 4) most = Math.max(most, world.enemies.filter((e) => !e.dying && e.levantadoLoop?.interrupted).length);
  }
  rig.ctrl.input.clearAll();
  return { ...run, awake: most };
}
