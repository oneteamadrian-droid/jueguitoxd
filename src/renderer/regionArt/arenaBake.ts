/**
 * Ground and walls of the rooms of a run, with the materials of the connected maps. Those rooms have no grid: walls and
 * cut corners are boxes of any size. Bodies in the middle of the room and what hangs on the walls are drawn apart.
 */
import { ARENA_CONFIG } from '../../core/config';
import type { ObstacleRect, RoomLayout } from '../../core/types';
import { resolveRoomVisualTheme } from '../../core/world/tacticalRoomProps';
import { ARENA_LOOKS } from '../../data/arenaLooks';
import type { LitterKind, RoomLook, WallDecorKind } from '../../data/regionThemes';
import { hashUnitFloat } from '../depth/depth25DMetrics';
import { paintFloorMarks } from './floorMarks';
import { paintGround } from './roomGround';
import { EDGE_STEP, paintWallEdge, type WallSide } from './wallEdges';
import { paintFace } from './wallFace';
import { INK, fillTile, seedOf, type Channel, type GroundPainter, type Rect } from './yardPainter';

const WALL = ARENA_CONFIG.wallThickness;
const TILE = 64;
const NO_TERRAIN = new Uint8Array(0);
/** Height of the walls that stand inside the room. */
export const BLOCK_FACE = 54;

export function getArenaLook(room: RoomLayout): RoomLook {
  return ARENA_LOOKS[resolveRoomVisualTheme(room)];
}

function doorsOf(room: RoomLayout): readonly { x: number; y: number; width: number; height: number }[] {
  return room.routeDoors && room.routeDoors.length > 0 ? room.routeDoors : [room.exitGate];
}

function arenaPainter(ctx: CanvasRenderingContext2D, room: RoomLayout, channel: Channel): GroundPainter {
  const id = `${resolveRoomVisualTheme(room)}:${room.roomNumber}`;
  const { width: w, height: h } = room;
  // The way in is a door too, on the side the player came from.
  const into = { x: room.playerSpawn.x - 40, y: room.playerSpawn.y - 40, width: 80, height: 80 };
  return {
    ctx, channel, look: getArenaLook(room), seed: seedOf(id), isWall: () => false,
    sector: { id, widthPx: w, heightPx: h, tileSize: TILE, cols: Math.ceil(w / TILE), rows: Math.ceil(h / TILE), terrainSurfaceGrid: NO_TERRAIN, gates: [...doorsOf(room), into] },
  };
}

interface WallBox {
  readonly rect: Rect;
  /** Sides that look at the room. */
  readonly open: Readonly<Record<WallSide, boolean>>;
  readonly face: number;
}

/** Four sides and the cut corners, which reach the edge of the room when they touch it. */
function wallBoxes(room: RoomLayout): readonly WallBox[] {
  const { width: w, height: h } = room;
  const no = { n: false, e: false, s: false, w: false };
  const boxes: WallBox[] = [
    { rect: [0, 0, w, WALL], open: { ...no, s: true }, face: WALL - 8 },
    { rect: [0, 0, WALL, h], open: { ...no, e: true }, face: 0 },
    { rect: [w - WALL, 0, WALL, h], open: { ...no, w: true }, face: 0 },
    { rect: [0, h - WALL, w, WALL], open: { ...no, n: true }, face: 0 },
  ];
  for (const b of room.wallBlocks) {
    const open = { n: b.y > WALL + 2, w: b.x > WALL + 2, e: b.x + b.w < w - WALL - 2, s: b.y + b.h < h - WALL - 2 };
    const x = open.w ? b.x : 0;
    const y = open.n ? b.y : 0;
    boxes.push({ rect: [x, y, (open.e ? b.x + b.w : w) - x, (open.s ? b.y + b.h : h) - y], open, face: open.s ? Math.min(BLOCK_FACE, b.h * 0.6) : 0 });
  }
  return boxes;
}

function castShade(ctx: CanvasRenderingContext2D, { rect: [x, y, w, h], open }: WallBox): void {
  const cast = (rect: Rect, x0: number, y0: number, x1: number, y1: number, alpha: string): void => {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, `${INK}${alpha}`);
    g.addColorStop(1, `${INK}00`);
    ctx.fillStyle = g;
    ctx.fillRect(...rect);
  };
  if (open.s) cast([x, y + h, w, 48], 0, y + h, 0, y + h + 48, 'd8');
  if (open.e) cast([x + w, y, 36, h], x + w, 0, x + w + 36, 0, 'a0');
  if (open.w) cast([x - 20, y, 20, h], x, 0, x - 20, 0, '80');
  if (open.n) cast([x, y - 16, w, 16], 0, y, 0, y - 16, '80');
}

/** Roof, sinking into the night away from the room, and what runs along its edges. */
function paintRoof(p: GroundPainter, box: WallBox, seed: number): void {
  const { ctx, look } = p;
  const { rect, open } = box;
  const [x, y, w, h] = rect;
  fillTile(p, look.top, rect);
  if (p.channel === 'normal') return;
  ctx.fillStyle = INK;
  ctx.globalAlpha = 0.34;
  ctx.fillRect(...rect);
  ctx.globalAlpha = 0.24;
  for (const inset of [40, 78, 116]) {
    const l = open.w ? inset : 0;
    const t = open.n ? inset : 0;
    const iw = w - l - (open.e ? inset : 0);
    const ih = h - t - (open.s ? inset + box.face * 0.5 : 0);
    if (iw > 0 && ih > 0) ctx.fillRect(x + l, y + t, iw, ih);
  }
  ctx.globalAlpha = 1;
}

function paintEdges(p: GroundPainter, box: WallBox, seed: number): void {
  const { ctx } = p;
  const [x, y, w, h] = box.rect;
  const top = h - box.face;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x - 14, y - 26, w + 28, top + 34);
  ctx.clip();
  if (box.open.n) for (let i = 0; i * EDGE_STEP < w; i++) paintWallEdge(p, 'n', x + i * EDGE_STEP, y, seed + i);
  for (const side of ['w', 'e'] as const) {
    if (!box.open[side]) continue;
    for (let i = 0; i * EDGE_STEP < top; i++) paintWallEdge(p, side, side === 'w' ? x : x + w - EDGE_STEP, y + i * EDGE_STEP, seed + 40 + i);
  }
  ctx.restore();
  if (box.face > 0) for (let i = 0; i * EDGE_STEP < w; i++) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y - 40, w, h + 60);
    ctx.clip();
    paintWallEdge(p, 's', x + i * EDGE_STEP, y + h - box.face, seed + 80 + i);
    ctx.restore();
  }
}

/** Big blocks are hollow: a light well in the roof that drops to whatever lies under the place. */
function paintWell(p: GroundPainter, { rect: [x, y, w, h], open, face }: WallBox, seeThrough: boolean): void {
  const { ctx } = p;
  const inset = 74;
  const l = open.w ? inset : 34;
  const t = open.n ? inset : 34;
  const [ww, wh] = [w - l - (open.e ? inset : 34), h - t - (open.s ? inset * 0.7 + face : 34)];
  if (ww < 90 || wh < 80) return;
  const [wx, wy] = [x + l, y + t];
  if (seeThrough) ctx.clearRect(wx, wy, ww, wh);
  else {
    ctx.fillStyle = INK;
    ctx.fillRect(wx, wy, ww, wh);
  }
  paintFace(p, wx, wy, ww, Math.min(46, wh * 0.5), 5);
  const g = ctx.createLinearGradient(0, wy, 0, wy + 60);
  g.addColorStop(0, `${INK}40`);
  g.addColorStop(1, `${INK}d0`);
  ctx.fillStyle = g;
  ctx.fillRect(wx, wy, ww, Math.min(46, wh * 0.5));
  ctx.strokeStyle = INK;
  ctx.lineWidth = 7;
  ctx.strokeRect(wx, wy, ww, wh);
  for (const rect of [[wx - 7, wy - 7, 7, wh + 14], [wx + ww, wy - 7, 7, wh + 14], [wx - 7, wy + wh, ww + 14, 9]] as const) fillTile(p, p.look.trim, rect);
}

export function paintArena(ctx: CanvasRenderingContext2D, room: RoomLayout, channel: Channel, seeThrough = false): void {
  const p = arenaPainter(ctx, room, channel);
  paintGround(p);
  if (channel !== 'glow') paintFloorMarks(p);
  const boxes = wallBoxes(room);
  if (channel === 'glow') {
    for (const b of boxes) ctx.clearRect(...b.rect);
    return;
  }
  if (channel === 'color') for (const b of boxes) castShade(ctx, b);
  boxes.forEach((b, i) => {
    paintRoof(p, b, p.seed + i * 9);
    const [x, y, w, h] = b.rect;
    if (b.face > 0) paintFace(p, x, y + h - b.face, w, b.face, i);
    if (channel !== 'color') return;
    if (i > 3) paintWell(p, b, seeThrough);
    paintEdges(p, b, p.seed + i * 131);
  });
}

/** One of every three bodies belongs to the building; the rest is what people left there. */
export function isMasonry(room: RoomLayout, index: number): boolean {
  return (room.roomNumber * 2 + index) % 3 === 0;
}

/** A block of the same work as the walls, standing in the middle of the room: `h` deep and `tall` high. */
export function paintArenaBlock(ctx: CanvasRenderingContext2D, look: RoomLook, channel: 'color' | 'normal', w: number, h: number, tall: number, seed: number): void {
  const p: GroundPainter = { ctx, channel, look, seed, isWall: () => false, sector: { id: '', widthPx: w, heightPx: h, tileSize: TILE, cols: 1, rows: 1, terrainSurfaceGrid: NO_TERRAIN, gates: [] } };
  const box: WallBox = { rect: [0, 0, w, h + tall], open: { n: true, e: true, s: true, w: true }, face: tall };
  paintRoof(p, box, seed);
  paintFace(p, 0, h, w, tall, seed);
  if (channel === 'normal') return;
  paintEdges(p, box, seed);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.globalAlpha = 0.9;
  ctx.strokeRect(0, h - 6, w, tall + 6);
  ctx.globalAlpha = 1;
}

export interface ArenaDecor {
  readonly kind: Exclude<WallDecorKind, 'sign'>;
  readonly x: number;
  readonly footY: number;
}
export interface ArenaLitter {
  readonly kind: LitterKind;
  readonly x: number;
  readonly y: number;
}
export interface ArenaDressing {
  readonly decor: readonly ArenaDecor[];
  readonly litter: readonly ArenaLitter[];
}

const DECOR_STEP = 78;
const hits = (b: ObstacleRect, x: number, y: number, pad: number): boolean => x > b.x - pad && x < b.x + b.w + pad && y > b.y - pad && y < b.y + b.h + pad;

/** What hangs on the walls and lies about, clear of doors, bodies and anything that can be used. */
export function planArenaDressing(room: RoomLayout): ArenaDressing {
  const look = getArenaLook(room);
  const seed = seedOf(`${room.roomNumber}:${look.ground}`);
  const doors = doorsOf(room).map((d) => ({ x: d.x, y: d.y, w: d.width, h: d.height }));
  if (room.secretWall) doors.push(room.secretWall);
  const decor: ArenaDecor[] = [];
  const kinds = look.decor.filter((k): k is ArenaDecor['kind'] => k !== 'sign');
  wallBoxes(room).forEach((b, n) => {
    if (b.face <= 0) return;
    const [x, y, w, h] = b.rect;
    const from = Math.max(x, WALL) + 44;
    const to = Math.min(x + w, room.width - WALL) - 36;
    for (let i = 0; from + i * DECOR_STEP <= to; i++) {
      const dx = from + i * DECOR_STEP;
      const taken = doors.some((d) => hits(d, dx, y + h, 56)) || (n === 0 && room.wallBlocks.some((o) => o.y <= WALL + 2 && dx > o.x - 40 && dx < o.x + o.w + 40));
      if (!taken && hashUnitFloat(seed + n, i) > 0.3) decor.push({ kind: kinds[Math.floor(hashUnitFloat(seed + 7 + n, i) * kinds.length)], x: dx, footY: y + h });
    }
  });
  const litter: ArenaLitter[] = [];
  const wanted = Math.round((room.width * room.height) / 110000);
  const solids = [...room.obstacles, ...room.wallBlocks];
  for (let i = 0; i < wanted * 4 && litter.length < wanted; i++) {
    const x = WALL + 50 + hashUnitFloat(seed + 21, i) * (room.width - WALL * 2 - 100);
    const y = WALL + 60 + hashUnitFloat(seed + 22, i) * (room.height - WALL * 2 - 110);
    const busy = solids.some((o) => hits(o, x, y, 48)) || doors.some((d) => hits(d, x, y, 90)) || litter.some((o) => Math.hypot(o.x - x, o.y - y) < 130)
      || (room.tacticalPropSpawns ?? []).some((t) => Math.hypot(t.x - x, t.y - y) < 90);
    if (!busy) litter.push({ kind: look.litter[Math.floor(hashUnitFloat(seed + 23, i) * look.litter.length)], x, y });
  }
  return { decor, litter };
}
