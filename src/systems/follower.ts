/**
 * What follows you. Solo only: with somebody next to you there are always other steps. It is not an enemy, takes no
 * shots and does no damage; it lives in `world.runtime.follower` and is gone when the room changes or a fight starts.
 * That it was heard and seen is kept with the outing. Pure headless TypeScript.
 */
import { recordStoryFact } from '../core/narrative/storyFacts';
import { getWorldCampaignContext } from '../core/rpg/campaignAndContracts';
import type { PlayerEntity, Vec2, WeaponId } from '../core/types';
import type { World } from '../core/World';
import { REGION_CELL, type SectorGateEntityIR, type WorldRegionRuntimeState, type WorldSectorIR } from '../core/worldRegion/worldRegionTypes';
import { FOLLOWER_ACTS, FOLLOWER_LINES, FOLLOWER_RULES as RULES, type FollowerShow } from '../data/follower';
import { SeededRng } from '../engine/SeededRng';
import { isStoryTalking, queueStoryLines } from './story/storyLinePlayer';
import { getEffectiveCollisionCell } from './worldRegionCollision';
import { normalizeAngleDiff } from './weapons/weaponBallistics';

export interface FollowerPrint extends Vec2 {
  readonly angle: number;
  readonly left: boolean;
}

export type FollowerPhase = 'quiet' | 'steps' | 'prints' | 'waiting' | 'there' | 'leaving';

export interface FollowerState {
  readonly sectorId: string;
  phase: FollowerPhase;
  timer: number;
  /** Seconds each weapon has been in your hands during fights: it carries the one you use most. */
  readonly weaponSec: Partial<Record<WeaponId, number>>;
  walkedPx: number;
  idleSec: number;
  echoes: number[];
  heard: number;
  route: readonly Vec2[];
  prints: FollowerPrint[];
  printsTotal: number;
  x: number;
  y: number;
  facing: number;
  vx: number;
  vy: number;
  walkDistance: number;
  /** 0 to 1 while it appears in front of somebody who does not look away. */
  shown: number;
  lookedSec: number;
  dashSec: number;
  wasShot: boolean;
  past: { t: number; vx: number; vy: number }[];
  clock: number;
}

export const FOLLOWER_HEARD_MARK = 'sigue:oido';
export const FOLLOWER_SEEN_MARK = 'sigue:visto';

function createState(sectorId: string, before: FollowerState | null): FollowerState {
  return {
    sectorId, phase: 'quiet', timer: 0, weaponSec: before?.weaponSec ?? {}, walkedPx: 0, idleSec: 0, echoes: [], heard: 0,
    route: [], prints: [], printsTotal: 0, x: 0, y: 0, facing: 0, vx: 0, vy: 0, walkDistance: 0, shown: 0, lookedSec: 0,
    dashSec: 0, wasShot: false, past: [], clock: 0,
  };
}

/** The show of this act, or null where nobody follows. */
export function getFollowerShow(world: World): FollowerShow | null {
  const state = world.runtime.worldRegion;
  if (!state || world.netRole !== 'solo' || world.players.length !== 1 || !getWorldCampaignContext(world).inCampaignExpedition) return null;
  return FOLLOWER_ACTS[state.regionId]?.show ?? null;
}

export const isFollowerVisible = (st: FollowerState | null): st is FollowerState => st !== null && (st.phase === 'there' || st.phase === 'leaving');

export function getFollowerWeapon(st: FollowerState, fallback: WeaponId): WeaponId {
  let best = fallback;
  let most = 0;
  for (const [id, sec] of Object.entries(st.weaponSec) as [WeaponId, number][]) {
    if (sec > most) { most = sec; best = id; }
  }
  return best;
}

// ---------------------------------------------------------------- floor

const FLOOR: ReadonlySet<number> = new Set([REGION_CELL.EMPTY, REGION_CELL.BRIDGE, REGION_CELL.VOLTAIC_CONDUIT]);
const AROUND = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const;

interface Reach { readonly from: Int32Array; readonly px: Float32Array }

/** Shortest way to every cell of the floor from one of them, without cutting corners. */
function reachFrom(sector: WorldSectorIR, state: WorldRegionRuntimeState, start: number): Reach {
  const { cols, rows, tileSize: ts } = sector;
  const floor = (c: number, r: number): boolean => FLOOR.has(getEffectiveCollisionCell(sector, state, c, r));
  const from = new Int32Array(cols * rows).fill(-1);
  const px = new Float32Array(cols * rows).fill(Infinity);
  px[start] = 0;
  const queue = [start];
  for (let head = 0; head < queue.length; head++) {
    const at = queue[head];
    const c = at % cols;
    const r = Math.floor(at / cols);
    for (const [dc, dr] of AROUND) {
      if (!floor(c + dc, r + dr) || (dc !== 0 && dr !== 0 && (!floor(c + dc, r) || !floor(c, r + dr)))) continue;
      const next = (r + dr) * cols + c + dc;
      const cost = px[at] + ts * Math.hypot(dc, dr);
      if (cost >= px[next] - 0.01) continue;
      px[next] = cost;
      from[next] = at;
      queue.push(next);
    }
  }
  return { from, px };
}

const cellOf = (s: WorldSectorIR, p: Vec2): number => Math.floor(p.y / s.tileSize) * s.cols + Math.floor(p.x / s.tileSize);
const centreOf = (s: WorldSectorIR, i: number): Vec2 => ({ x: ((i % s.cols) + 0.5) * s.tileSize, y: (Math.floor(i / s.cols) + 0.5) * s.tileSize });

/** The floor cell where one stands after coming through a gate. */
function gateCell(sector: WorldSectorIR, state: WorldRegionRuntimeState, gate: SectorGateEntityIR): number | null {
  const gx = gate.x + gate.width / 2;
  const gy = gate.y + gate.height / 2;
  let best: number | null = null;
  let bestD = 170;
  for (let row = 0; row < sector.rows; row++) {
    for (let col = 0; col < sector.cols; col++) {
      if (!FLOOR.has(getEffectiveCollisionCell(sector, state, col, row))) continue;
      const d = Math.hypot((col + 0.5) * sector.tileSize - gx, (row + 0.5) * sector.tileSize - gy);
      if (d < bestD) { bestD = d; best = row * sector.cols + col; }
    }
  }
  return best;
}

/** From a gate to the place where it stops, or null when this room has no good place now. */
export function planFollowerRoute(sector: WorldSectorIR, state: WorldRegionRuntimeState, player: Vec2): Vec2[] | null {
  let best: Vec2[] | null = null;
  let bestScore = Infinity;
  for (const gate of sector.gates) {
    const start = gateCell(sector, state, gate);
    if (start === null) continue;
    const reach = reachFrom(sector, state, start);
    // It never comes from a room with no way to you: you have to be able to walk up to it.
    if (!Number.isFinite(reach.px[cellOf(sector, player)])) continue;
    for (let i = 0; i < reach.px.length; i++) {
      const length = reach.px[i];
      if (length < RULES.printsFromPx || length > RULES.printsToPx) continue;
      const at = centreOf(sector, i);
      const d = Math.hypot(at.x - player.x, at.y - player.y);
      if (d < RULES.nearestPx || d > RULES.farthestPx || Math.abs(at.y - player.y) > RULES.sameScreenYPx) continue;
      const score = Math.abs(d - RULES.idealPx) + Math.abs(length - 420) * 0.4;
      if (score >= bestScore) continue;
      const route: Vec2[] = [];
      for (let c = i; c >= 0; c = reach.from[c]) route.unshift(centreOf(sector, c));
      bestScore = score;
      best = route;
    }
  }
  return best;
}

function printsAlong(route: readonly Vec2[]): FollowerPrint[] {
  const out: FollowerPrint[] = [];
  let carry = 0;
  for (let i = 1; i < route.length; i++) {
    const a = route[i - 1];
    const b = route[i];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const angle = Math.atan2(b.y - a.y, b.x - a.x);
    for (; carry < len; carry += RULES.printEveryPx) {
      const left = out.length % 2 === 0;
      const side = left ? -6 : 6;
      out.push({ x: a.x + Math.cos(angle) * carry - Math.sin(angle) * side, y: a.y + Math.sin(angle) * carry + Math.cos(angle) * side, angle, left });
    }
    carry -= len;
  }
  return out;
}

// ---------------------------------------------------------------- scene

function isRoomQuiet(world: World, sector: WorldSectorIR, state: WorldRegionRuntimeState): boolean {
  return (
    !state.activeEncounterZoneId && !state.gateTransition && sector.encounterZones.length > 0 &&
    sector.encounterZones.every((z) => state.clearedZoneIds.includes(z.zoneId)) &&
    !world.enemies.some((e) => !e.dying) && !isStoryTalking(world)
  );
}

const lookingAt = (p: PlayerEntity, at: Vec2): boolean =>
  Math.abs(normalizeAngleDiff(Math.atan2(at.y - p.y, at.x - p.x), p.aimAngle)) <= RULES.coneHalfRad;

function stepSound(world: World, x: number): void {
  world.bus.emit('followerStep', { x });
}

/** Your steps, late and from behind. When you stop, one more. */
function tickEchoes(world: World, st: FollowerState, p: PlayerEntity, dt: number): void {
  const speed = Math.hypot(p.vx, p.vy);
  const behind = p.x - (speed > 30 ? (p.vx / speed) * RULES.echoBehindPx : Math.cos(p.aimAngle) * RULES.echoBehindPx);
  if (speed > 30) {
    st.idleSec = 0;
    st.walkedPx += speed * dt;
    if (st.walkedPx >= RULES.stridePx) {
      st.walkedPx -= RULES.stridePx;
      st.echoes.push(RULES.echoDelaySec);
    }
  } else if (st.heard > 0) {
    const before = st.idleSec;
    st.idleSec += dt;
    if (before < RULES.extraStepSec && st.idleSec >= RULES.extraStepSec) stepSound(world, behind);
  }
  for (let i = st.echoes.length - 1; i >= 0; i--) {
    st.echoes[i] -= dt;
    if (st.echoes[i] > 0) continue;
    st.echoes.splice(i, 1);
    st.heard += 1;
    stepSound(world, behind);
    if (st.heard === 3) queueStoryLines(world, [{ speaker: 'narrator', text: FOLLOWER_LINES.heard }]);
  }
}

function canStand(world: World, sector: WorldSectorIR, state: WorldRegionRuntimeState, x: number, y: number): boolean {
  const r = world.player.radius;
  return [[-r, 0], [r, 0], [0, -r], [0, r]].every(([dx, dy]) =>
    FLOOR.has(getEffectiveCollisionCell(sector, state, Math.floor((x + dx) / sector.tileSize), Math.floor((y + dy) / sector.tileSize))));
}

/** Does what you did a moment ago, the other way round. */
function mirrorPlayer(world: World, sector: WorldSectorIR, state: WorldRegionRuntimeState, st: FollowerState, p: PlayerEntity, dt: number): void {
  st.past.push({ t: st.clock, vx: p.vx, vy: p.vy });
  let then = { vx: 0, vy: 0 };
  while (st.past.length > 0 && st.past[0].t <= st.clock - RULES.mirrorDelaySec) then = st.past.shift()!;
  st.vx = -then.vx * RULES.mirrorSpeed;
  st.vy = then.vy * RULES.mirrorSpeed;
  if (canStand(world, sector, state, st.x + st.vx * dt, st.y)) st.x += st.vx * dt;
  else st.vx = 0;
  if (canStand(world, sector, state, st.x, st.y + st.vy * dt)) st.y += st.vy * dt;
  else st.vy = 0;
  st.walkDistance += Math.hypot(st.vx, st.vy) * dt;
}

function wasShotAt(world: World, st: FollowerState, dt: number): boolean {
  let hit = false;
  world.projectiles.forEachActive((b) => {
    if (hit || b.owner !== 'player') return;
    const len = Math.hypot(b.vx, b.vy) * dt;
    const t = len > 0 ? Math.max(0, Math.min(1, ((st.x - b.x) * b.vx + (st.y - b.y) * b.vy) / (len * Math.hypot(b.vx, b.vy)))) : 0;
    hit = Math.hypot(b.x + b.vx * dt * t - st.x, b.y + b.vy * dt * t - st.y) <= RULES.shotPx;
  });
  return hit;
}

function startLeaving(sector: WorldSectorIR, state: WorldRegionRuntimeState, st: FollowerState): void {
  const door = st.route[0];
  const reach = reachFrom(sector, state, cellOf(sector, door));
  const back: Vec2[] = [];
  for (let c = cellOf(sector, st); c >= 0; c = reach.from[c]) back.push(centreOf(sector, c));
  st.route = back.length > 1 ? back : [door];
  st.phase = 'leaving';
  st.timer = 0;
  st.dashSec = 0;
}

/** Your dash, once and again, back to the door it came from. */
function tickLeaving(st: FollowerState, dt: number): boolean {
  const cycle = RULES.dashSec + RULES.dashPauseSec;
  st.dashSec = st.timer % cycle < RULES.dashSec ? 1 : 0;
  st.timer += dt;
  st.vx = 0;
  st.vy = 0;
  let left = st.dashSec > 0 ? RULES.dashSpeedPx * dt : 0;
  while (left > 0 && st.route.length > 0) {
    const to = st.route[0];
    const d = Math.hypot(to.x - st.x, to.y - st.y);
    if (d > 0.01) {
      st.facing = Math.atan2(to.y - st.y, to.x - st.x);
      st.vx = Math.cos(st.facing) * RULES.dashSpeedPx;
      st.vy = Math.sin(st.facing) * RULES.dashSpeedPx;
    }
    const step = Math.min(left, d);
    st.x += Math.cos(st.facing) * step;
    st.y += Math.sin(st.facing) * step;
    left -= step;
    if (d <= step + 0.01) st.route = st.route.slice(1);
  }
  return st.route.length === 0;
}

function remember(world: World, state: WorldRegionRuntimeState, st: FollowerState): void {
  if (!state.usedInteractableIds.includes(FOLLOWER_SEEN_MARK)) state.usedInteractableIds.push(FOLLOWER_SEEN_MARK);
  recordStoryFact(world, st.wasShot ? 'follower.shot' : 'follower.seen');
}

/** Host/solo tick, once per frame of a connected act. */
export function tickFollower(world: World, sector: WorldSectorIR, state: WorldRegionRuntimeState, dt: number): void {
  const show = getFollowerShow(world);
  if (!show || dt <= 0) {
    if (!show) world.runtime.follower = null;
    return;
  }
  let st = world.runtime.follower;
  if (!st || st.sectorId !== sector.id) {
    // Whoever walked out on it has seen it.
    if (st && st.phase === 'there' && st.lookedSec > 0) remember(world, state, st);
    st = world.runtime.follower = createState(sector.id, st ?? null);
  }
  const p = world.player;
  const fighting = Boolean(state.activeEncounterZoneId) || world.enemies.some((e) => !e.dying);
  if (fighting) {
    st.weaponSec[p.activeWeapon] = (st.weaponSec[p.activeWeapon] ?? 0) + dt;
    if (st.phase !== 'quiet') world.runtime.follower = createState(sector.id, st);
    return;
  }
  if (p.hp <= 0) return;
  st.clock += dt;
  const used = state.usedInteractableIds;

  if (st.phase === 'quiet') {
    if (used.includes(FOLLOWER_SEEN_MARK) || !isRoomQuiet(world, sector, state)) {
      st.timer = 0;
      return;
    }
    st.timer += dt;
    if (st.timer < RULES.quietSec) return;
    st.timer = 0;
    if (!used.includes(FOLLOWER_HEARD_MARK)) {
      const after = new SeededRng(`${state.layoutSeed ?? world.seed}:sigue`).pick(FOLLOWER_ACTS[state.regionId].heardAfterZones);
      if (state.clearedZoneIds.length >= after) st.phase = 'steps';
      return;
    }
    // Heard in one room, seen in another.
    if (used.includes(`${FOLLOWER_HEARD_MARK}:${sector.id}`)) return;
    const route = planFollowerRoute(sector, state, p);
    if (!route) return;
    st.route = route;
    st.printsTotal = printsAlong(route).length;
    st.phase = 'prints';
    return;
  }

  if (st.phase === 'steps') {
    tickEchoes(world, st, p, dt);
    if (st.heard >= RULES.echoesToRemember && !used.includes(FOLLOWER_HEARD_MARK)) used.push(FOLLOWER_HEARD_MARK, `${FOLLOWER_HEARD_MARK}:${sector.id}`);
    return;
  }

  st.timer += dt;
  if (st.phase === 'prints') {
    const due = Math.min(st.printsTotal, Math.floor(st.timer / RULES.printEverySec) + 1);
    if (due > st.prints.length) {
      st.prints = printsAlong(st.route).slice(0, due);
      stepSound(world, st.prints[due - 1].x);
      if (due === 5) queueStoryLines(world, [{ speaker: 'narrator', text: FOLLOWER_LINES.prints }]);
    }
    if (due < st.printsTotal) return;
    st.phase = 'waiting';
    st.timer = 0;
    st.x = st.route[st.route.length - 1].x;
    st.y = st.route[st.route.length - 1].y;
    return;
  }
  if (st.phase === 'waiting') {
    const unseen = !lookingAt(p, st);
    if (!unseen && st.timer < RULES.appearSec) return;
    st.phase = 'there';
    st.timer = 0;
    st.shown = unseen ? 1 : 0;
    st.facing = Math.atan2(p.y - st.y, p.x - st.x);
    return;
  }
  if (st.phase === 'there') {
    st.shown = Math.min(1, st.shown + dt / 0.7);
    st.facing = Math.atan2(p.y - st.y, p.x - st.x);
    if (show === 'mirror') mirrorPlayer(world, sector, state, st, p, dt);
    if (lookingAt(p, st)) st.lookedSec += dt;
    st.wasShot = wasShotAt(world, st, dt);
    if (st.wasShot || Math.hypot(p.x - st.x, p.y - st.y) < RULES.tooClosePx || st.lookedSec >= RULES.lookedSec[show]) startLeaving(sector, state, st);
    return;
  }
  if (!tickLeaving(st, dt)) return;
  remember(world, state, st);
  stepSound(world, st.x);
  queueStoryLines(world, [{ speaker: 'narrator', text: FOLLOWER_LINES.left[show] }]);
  // The prints stay for whoever wants to look at them.
  const { prints } = st;
  world.runtime.follower = { ...createState(sector.id, st), prints };
}
