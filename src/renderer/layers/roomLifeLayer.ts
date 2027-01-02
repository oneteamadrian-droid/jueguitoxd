/**
 * What moves in a room when nobody is looking: rats by the wall, crows in the open, moths at a lamp, water that drips
 * and the dust of a shell that fell far away. Only drawing: it decides nothing and it is not saved nor sent.
 */
import type { World } from '../../core/World';
import type { Vec2 } from '../../core/types';
import { REGION_CELL, type WorldSectorIR } from '../../core/worldRegion/worldRegionTypes';
import type { TileKind } from '../../data/regionThemes';
import { FIGURE_HEX, PROP_HEX } from '../../data/visualPalette';
import { hashUnitFloat, SORT_SUBLAYER, type YSortableItem } from '../depth/depth25DMetrics';
import { resolveRoomLook } from '../regionArt/roomLook';
import { seedOf } from '../regionArt/yardPainter';

export type AnimalKind = 'rat' | 'crow';
export interface Animal {
  readonly kind: AnimalKind;
  x: number;
  y: number;
  /** Seconds since it was frightened. Below zero it is calm. */
  fled: number;
  dir: 1 | -1;
}
export interface RoomLife {
  readonly key: string;
  readonly animals: Animal[];
  readonly drips: readonly Vec2[];
  readonly dust: readonly Vec2[];
  clock: number;
}

const OPEN_AIR: ReadonlySet<TileKind> = new Set<TileKind>(['stalks', 'corrugated']);
const WET: ReadonlySet<TileKind> = new Set<TileKind>(['hull', 'ashlar', 'ironwall', 'tilewall', 'bulkhead']);
/** Stone that was never theirs, and glass: nothing lives there. */
const DEAD: ReadonlySet<TileKind> = new Set<TileKind>(['bone', 'shard']);
const FRIGHT_PX: Readonly<Record<AnimalKind, number>> = { rat: 130, crow: 200 };
const GONE_SEC: Readonly<Record<AnimalKind, number>> = { rat: 1.3, crow: 1.8 };
const DRIP_LAND_SEC = 0.22;
const SHELL_EVERY_SEC = 38;
const DUST_SEC = 2.4;
const DUST_TRIGGER_SEC = 0.15;
/** A little bigger than life, or nobody sees them. */
const SIZE = 1.45;

/** Period in seconds of drip `index` in a wet room. */
export function dripPeriodSec(index: number): number {
  return 3.1 + index * 0.6;
}

/** Cycle phase in seconds of drip `index` at `clock`. */
export function dripPhaseSec(clock: number, index: number): number {
  const period = dripPeriodSec(index);
  return ((clock + index * 1.7) % period + period) % period;
}

/** True on the frame a drop finishes falling and lands on the floor. */
export function didDripLand(prevClock: number, nextClock: number, index: number): boolean {
  if (nextClock <= prevClock) return false;
  const period = dripPeriodSec(index);
  if (nextClock - prevClock >= period) return true;
  const prev = dripPhaseSec(prevClock, index);
  const next = dripPhaseSec(nextClock, index);
  return prev <= next
    ? prev < DRIP_LAND_SEC && next >= DRIP_LAND_SEC
    : prev < DRIP_LAND_SEC || next >= DRIP_LAND_SEC;
}

/** True on the frame a distant shell shakes dust loose from the ceiling. */
export function didDustFall(prevClock: number, nextClock: number): boolean {
  if (nextClock <= prevClock) return false;
  if (nextClock - prevClock >= SHELL_EVERY_SEC) return true;
  const prev = ((prevClock % SHELL_EVERY_SEC) + SHELL_EVERY_SEC) % SHELL_EVERY_SEC;
  const next = ((nextClock % SHELL_EVERY_SEC) + SHELL_EVERY_SEC) % SHELL_EVERY_SEC;
  return prev <= next
    ? prev < DUST_TRIGGER_SEC && next >= DUST_TRIGGER_SEC
    : prev < DUST_TRIGGER_SEC || next >= DUST_TRIGGER_SEC;
}

let life: RoomLife | null = null;

function freeSpots(sector: WorldSectorIR, seed: number, wanted: number, byWall: boolean): Vec2[] {
  const { cols, rows, tileSize: ts, collisionGrid: grid } = sector;
  const out: Vec2[] = [];
  for (let i = 0; i < 140 && out.length < wanted; i++) {
    const c = 1 + Math.floor(hashUnitFloat(seed, i) * (cols - 2));
    const r = 1 + Math.floor(hashUnitFloat(seed + 1, i) * (rows - 2));
    if (grid[r * cols + c] !== REGION_CELL.EMPTY || (byWall && grid[(r - 1) * cols + c] !== REGION_CELL.WALL)) continue;
    const at = { x: (c + 0.3 + hashUnitFloat(seed + 2, i) * 0.4) * ts, y: (r + (byWall ? 0.28 : 0.5)) * ts };
    if (!out.some((o) => Math.hypot(o.x - at.x, o.y - at.y) < 90)) out.push(at);
  }
  return out;
}

/** What lives in this room of this outing. The same every time somebody comes in. */
export function planRoomLife(sector: WorldSectorIR): RoomLife {
  const key = `${sector.id}:${sector.layoutKey ?? ''}`;
  const seed = seedOf(key);
  const { face } = resolveRoomLook(sector);
  const open = OPEN_AIR.has(face);
  const kind: AnimalKind = open ? 'crow' : 'rat';
  const animals = DEAD.has(face) ? [] : freeSpots(sector, seed + 71, open ? 5 : 4, !open)
    .map((p, i): Animal => ({ ...p, kind, fled: -1, dir: hashUnitFloat(seed + 75, i) > 0.5 ? 1 : -1 }));
  return { key, animals, drips: WET.has(face) ? freeSpots(sector, seed + 81, 6, false) : [], dust: open ? [] : freeSpots(sector, seed + 91, 9, false), clock: -1 };
}

/** They run from whoever comes near, and crows from any shot. */
export function stepRoomLife(state: RoomLife, world: World, sector: WorldSectorIR, dt: number): void {
  let shots = false;
  const projs = world.projectiles.raw;
  for (let i = 0; i < projs.length; i++) {
    if (projs[i].active) { shots = true; break; }
  }
  const { cols, tileSize: ts, collisionGrid: grid } = sector;
  const players = world.players;
  for (let i = 0; i < state.animals.length; i++) {
    const a = state.animals[i];
    if (a.fled < 0) {
      const fright = FRIGHT_PX[a.kind];
      let near = null;
      for (let j = 0; j < players.length; j++) {
        const p = players[j];
        if (Math.hypot(p.x - a.x, p.y - a.y) < fright) { near = p; break; }
      }
      if (!near && !(shots && a.kind === 'crow')) continue;
      a.fled = 0;
      a.dir = (near ?? world.getLocalPlayer()).x < a.x ? 1 : -1;
    }
    a.fled += dt;
    if (a.fled > GONE_SEC[a.kind]) continue;
    const x = a.x + a.dir * (a.kind === 'rat' ? 210 : 150) * dt;
    if (a.kind === 'crow' || grid[Math.floor(a.y / ts) * cols + Math.floor(x / ts)] === REGION_CELL.EMPTY) a.x = x;
    else a.dir = a.dir === 1 ? -1 : 1;
  }
}

function drawRat(ctx: CanvasRenderingContext2D, a: Animal, clock: number): void {
  const calm = a.fled < 0;
  const nibble = calm ? Math.sin(clock * 9 + a.x) * 0.7 : Math.sin(a.fled * 42) * 1.4;
  ctx.globalAlpha = calm ? 1 : Math.min(1, (GONE_SEC.rat - a.fled) * 3);
  ctx.translate(a.x, a.y);
  ctx.scale(a.dir * SIZE, SIZE);
  ctx.lineCap = 'round';
  for (const [color, grow] of [[FIGURE_HEX.ink, 1.5], [PROP_HEX.canvasDark, 0]] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.4 + grow;
    ctx.beginPath();
    ctx.moveTo(-8, 0);
    ctx.quadraticCurveTo(-15, 3 - nibble, -21, -1 + nibble);
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(-2, -3, 8 + grow, 4.8 + grow, 0, 0, Math.PI * 2);
    ctx.ellipse(6, -3 + (calm ? nibble : 0), 4.4 + grow, 3.1 + grow, 0.3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = PROP_HEX.linen;
  ctx.fillRect(7, -5 + (calm ? nibble : 0), 1.4, 1.4);
}

function drawCrow(ctx: CanvasRenderingContext2D, a: Animal, clock: number): void {
  const flying = a.fled >= 0;
  const up = flying ? a.fled * a.fled * 95 + a.fled * 60 : 0;
  ctx.globalAlpha = flying ? Math.min(1, (GONE_SEC.crow - a.fled) * 2) : 1;
  ctx.translate(a.x, a.y - up);
  ctx.scale(a.dir * SIZE, SIZE);
  const peck = !flying && Math.sin(clock * 1.7 + a.x) > 0.55 ? 5 : 0;
  for (const [color, grow] of [[PROP_HEX.rim, 0.9], [FIGURE_HEX.ink, 0]] as const) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(0, -6, 9 + grow, 5 + grow, -0.25, 0, Math.PI * 2);
    ctx.ellipse(8, -11 + peck, 4 + grow, 3.6 + grow, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-7, -6 - grow);
    ctx.lineTo(-17 - grow, -1);
    ctx.lineTo(-7, -2 + grow);
    ctx.fill();
    if (!flying) continue;
    const beat = Math.sin(a.fled * 26) * 13;
    ctx.beginPath();
    ctx.moveTo(-6, -7);
    ctx.lineTo(-10 - grow, -10 - beat);
    ctx.lineTo(5 + grow, -8);
    ctx.fill();
  }
  ctx.fillStyle = PROP_HEX.shell;
  ctx.fillRect(11, -11 + peck, 5, 1.8);
}

function drawDrips(ctx: CanvasRenderingContext2D, drips: readonly Vec2[], clock: number): void {
  drips.forEach(({ x, y }, i) => {
    const t = dripPhaseSec(clock, i);
    if (t > 1.1) return;
    ctx.strokeStyle = PROP_HEX.glass;
    ctx.lineWidth = 1.6;
    if (t < DRIP_LAND_SEC) {
      ctx.globalAlpha = 0.8;
      const drop = y - 92 * (1 - t / DRIP_LAND_SEC);
      ctx.beginPath();
      ctx.moveTo(x, drop - 9);
      ctx.lineTo(x, drop);
      ctx.stroke();
      return;
    }
    const k = (t - DRIP_LAND_SEC) / 0.88;
    ctx.globalAlpha = 0.6 * (1 - k);
    ctx.beginPath();
    ctx.ellipse(x, y, 3 + k * 17, 1.4 + k * 7.5, 0, 0, Math.PI * 2);
    ctx.stroke();
  });
}

/** A shell fell a long way off, and the roof lets go of what it had. */
function drawShakenDust(ctx: CanvasRenderingContext2D, dust: readonly Vec2[], clock: number): void {
  const t = clock % SHELL_EVERY_SEC;
  if (t > DUST_SEC) return;
  ctx.fillStyle = PROP_HEX.sand;
  dust.forEach(({ x, y }, i) => {
    for (let n = 0; n < 9; n++) {
      const k = (t - hashUnitFloat(i + 3, n) * 0.9) / 1.1;
      if (k <= 0 || k >= 1) continue;
      ctx.globalAlpha = 0.55 * (1 - k);
      ctx.fillRect(x + (hashUnitFloat(i + 5, n) - 0.5) * 26, y - 110 * (1 - k * k), 1.6, 3 + k * 7);
    }
  });
}

function drawMoths(ctx: CanvasRenderingContext2D, sector: WorldSectorIR, clock: number): void {
  ctx.fillStyle = PROP_HEX.linen;
  sector.lights.forEach((l, i) => {
    for (let n = 0; n < 3; n++) {
      const a = clock * (1.6 + n * 0.5) + i * 2 + n * 2.1;
      const far = 13 + n * 5 + Math.sin(clock * 3.1 + n * 4 + i) * 5;
      const wing = 0.8 + Math.abs(Math.sin(clock * 19 + n)) * 1.6;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.ellipse(l.x + Math.cos(a) * far, l.y - 34 + Math.sin(a * 1.3) * far * 0.6, wing, 1.2, a, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

export function appendRoomLifeYSortItems(queue: YSortableItem[], world: World, sector: WorldSectorIR, clock: number): void {
  if (life?.key !== `${sector.id}:${sector.layoutKey ?? ''}`) life = planRoomLife(sector);
  const state = life;
  // The clock of the picture, never more than a frame that got stuck.
  stepRoomLife(state, world, sector, state.clock < 0 ? 0 : Math.max(0, Math.min(0.05, clock - state.clock)));
  state.clock = clock;
  queue.push({
    footY: 4, subLayer: SORT_SUBLAYER.rubble, stableId: 790,
    draw: (ctx) => { ctx.save(); drawDrips(ctx, state.drips, clock); ctx.restore(); },
  });
  queue.push({
    footY: sector.heightPx, subLayer: SORT_SUBLAYER.overhead, stableId: 791,
    draw: (ctx) => { ctx.save(); drawShakenDust(ctx, state.dust, clock); drawMoths(ctx, sector, clock); ctx.restore(); },
  });
  state.animals.forEach((a, i) => {
    if (a.fled > GONE_SEC[a.kind]) return;
    const flying = a.kind === 'crow' && a.fled >= 0;
    queue.push({
      footY: flying ? sector.heightPx : a.y, subLayer: flying ? SORT_SUBLAYER.overhead : SORT_SUBLAYER.rubble, stableId: 792 + i,
      draw: (ctx) => { ctx.save(); (a.kind === 'rat' ? drawRat : drawCrow)(ctx, a, clock); ctx.restore(); },
    });
  });
}
