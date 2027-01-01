/**
 * The rain of Salinar and the floor that stays dry (`systems/corrosiveRain.ts`). It is information before it is weather:
 * it falls only where it burns, and the sheds are drawn whatever the quality. Where each drop lands follows from the
 * clock and its number, so there is nothing to keep between frames.
 * `GpuPen` runs the same calls: keep to fills, strokes, gradients and text.
 */
import type { World } from '../../core/World';
import type { WorldSectorIR } from '../../core/worldRegion/worldRegionTypes';
import { SALINAR_HEX } from '../../data/visualPalette';
import { getRoofGrid } from '../../systems/corrosiveRain';
import { WALKABLE } from '../../systems/regionPaths';
import { getActiveSectorLookup } from '../../systems/worldRegionCollision';

interface Shed { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
/**
 * Eaves and ribs as [x1, y1, x2, y2], and the corners where a post holds them. Only the rim of each roof is drawn, as if
 * it had been cut open to look inside: whoever is under it is always seen.
 */
interface RoofArt {
  readonly sheds: readonly Shed[];
  readonly open: readonly Shed[];
  readonly rim: readonly Shed[];
  readonly ribs: readonly number[];
  readonly eaves: readonly number[];
  readonly posts: readonly number[];
}
const RIM_PX = 24;
const RIB_EVERY_PX = 16;

const arts = new WeakMap<WorldSectorIR, RoofArt>();

/** Joins the cells that pass into as few rectangles as a greedy pass gives. */
function joinCells(cols: number, rows: number, ts: number, wants: (i: number) => boolean): Shed[] {
  const used = new Uint8Array(cols * rows);
  const free = (c: number, r: number): boolean => c < cols && r < rows && !used[r * cols + c] && wants(r * cols + c);
  const out: Shed[] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    if (!free(c, r)) continue;
    let w = 1;
    while (free(c + w, r)) w++;
    let h = 1;
    while (Array.from({ length: w }, (_, k) => free(c + k, r + h)).every(Boolean)) h++;
    for (let y = r; y < r + h; y++) used.fill(1, y * cols + c, y * cols + c + w);
    out.push({ x: c * ts, y: r * ts, w: w * ts, h: h * ts });
  }
  return out;
}

function roofArtOf(sector: WorldSectorIR, roof: Uint8Array): RoofArt {
  const known = arts.get(sector);
  if (known) return known;
  const { cols, rows, tileSize: ts, collisionGrid } = sector;
  const isFloor = (c: number, r: number): boolean => c >= 0 && r >= 0 && c < cols && r < rows && WALKABLE.has(collisionGrid[r * cols + c]);
  const isRoof = (c: number, r: number): boolean => c >= 0 && r >= 0 && c < cols && r < rows && roof[r * cols + c] === 1;
  const eaves: number[] = [];
  const rim: Shed[] = [];
  const ribs: number[] = [];
  const corners = new Map<string, number>();
  const edge = (x1: number, y1: number, x2: number, y2: number): void => {
    eaves.push(x1, y1, x2, y2);
    for (const key of [`${x1},${y1}`, `${x2},${y2}`]) corners.set(key, (corners.get(key) ?? 0) + (x1 === x2 ? 1 : 10));
  };
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    if (!isRoof(c, r)) continue;
    const x = c * ts;
    const y = r * ts;
    const meetsSky = (dc: number, dr: number): boolean => !isRoof(c + dc, r + dr) && (isFloor(c, r) || isFloor(c + dc, r + dr));
    const up = meetsSky(0, -1);
    const down = meetsSky(0, 1);
    if (up) edge(x, y, x + ts, y);
    if (down) edge(x, y + ts, x + ts, y + ts);
    if (meetsSky(-1, 0)) edge(x, y, x, y + ts);
    if (meetsSky(1, 0)) edge(x + ts, y, x + ts, y + ts);
    for (const top of [...(up ? [y] : []), ...(down ? [y + ts - RIM_PX] : [])]) {
      rim.push({ x, y: top, w: ts, h: RIM_PX });
      for (let d = RIB_EVERY_PX / 2; d < ts; d += RIB_EVERY_PX) ribs.push(x + d, top, x + d, top + RIM_PX);
    }
    for (const left of [...(meetsSky(-1, 0) ? [x] : []), ...(meetsSky(1, 0) ? [x + ts - RIM_PX] : [])]) {
      const from = y + (up ? RIM_PX : 0);
      const to = y + ts - (down ? RIM_PX : 0);
      rim.push({ x: left, y: from, w: RIM_PX, h: to - from });
      for (let d = RIB_EVERY_PX / 2; d < RIM_PX; d += RIB_EVERY_PX / 2) ribs.push(left + d, from, left + d, to);
    }
  }
  // A post stands where the eaves turn.
  const posts: number[] = [];
  for (const [key, sides] of corners) if (sides === 11) posts.push(...key.split(',').map(Number));
  const art = {
    sheds: joinCells(cols, rows, ts, (i) => roof[i] === 1),
    open: joinCells(cols, rows, ts, (i) => roof[i] === 0 && WALKABLE.has(collisionGrid[i])),
    rim, ribs, eaves, posts,
  };
  arts.set(sector, art);
  return art;
}

interface View { readonly left: number; readonly top: number; readonly right: number; readonly bottom: number }

const isSeen = (v: View, x: number, y: number): boolean => x > v.left - 70 && x < v.right + 70 && y > v.top - 70 && y < v.bottom + 70;

function strokeLines(ctx: CanvasRenderingContext2D, lines: readonly number[], dy: number, view: View): void {
  ctx.beginPath();
  for (let i = 0; i < lines.length; i += 4) {
    if (!isSeen(view, lines[i], lines[i + 1])) continue;
    ctx.moveTo(lines[i], lines[i + 1] + dy);
    ctx.lineTo(lines[i + 2], lines[i + 3] + dy);
  }
  ctx.stroke();
}

/** Shade under each shed, its eaves dripping and the posts that hold it, and a sheen over the floor that gets wet. */
export function drawRainFloor(ctx: CanvasRenderingContext2D, world: World, view: View, clock: number): void {
  const active = getActiveSectorLookup(world);
  const roof = active && getRoofGrid(active.sector);
  if (!active || !roof) return;
  const { sheds, open, rim, ribs, eaves, posts } = roofArtOf(active.sector, roof);
  ctx.save();
  ctx.fillStyle = SALINAR_HEX.wet;
  ctx.globalAlpha = 0.24;
  for (const s of open) ctx.fillRect(s.x, s.y, s.w, s.h);
  ctx.fillStyle = SALINAR_HEX.shade;
  ctx.globalAlpha = 0.46;
  for (const s of sheds) ctx.fillRect(s.x, s.y, s.w, s.h);
  ctx.fillStyle = SALINAR_HEX.sheet;
  ctx.globalAlpha = 0.72;
  for (const s of rim) ctx.fillRect(s.x, s.y, s.w, s.h);
  ctx.strokeStyle = SALINAR_HEX.rib;
  ctx.lineWidth = 3;
  ctx.globalAlpha = 0.5;
  strokeLines(ctx, ribs, 0, view);

  ctx.lineCap = 'square';
  for (const [color, width, dy, alpha] of [[SALINAR_HEX.shade, 9, 3, 0.55], [SALINAR_HEX.beam, 5, 0, 0.9]] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.globalAlpha = alpha;
    strokeLines(ctx, eaves, dy, view);
  }
  // Water running off the edge: this line is where it starts.
  ctx.strokeStyle = SALINAR_HEX.drop;
  ctx.lineWidth = 1.4;
  ctx.globalAlpha = 0.55;
  ctx.beginPath();
  for (let i = 0; i < eaves.length; i += 4) {
    if (!isSeen(view, eaves[i], eaves[i + 1])) continue;
    for (let k = 0; k < 3; k++) {
      const t = (k + 0.5) / 3;
      const x = eaves[i] + (eaves[i + 2] - eaves[i]) * t;
      const y = eaves[i + 1] + (eaves[i + 3] - eaves[i + 1]) * t;
      const fall = (clock * 1.6 + i * 0.37 + k * 0.31) % 1;
      ctx.moveTo(x, y + 3 + fall * 9);
      ctx.lineTo(x, y + 7 + fall * 9);
    }
  }
  ctx.stroke();
  ctx.globalAlpha = 1;
  for (let i = 0; i < posts.length; i += 2) {
    ctx.fillStyle = SALINAR_HEX.shade;
    ctx.fillRect(posts[i] - 7, posts[i + 1] - 6, 14, 15);
    ctx.fillStyle = SALINAR_HEX.post;
    ctx.fillRect(posts[i] - 6, posts[i + 1] - 7, 12, 12);
    ctx.fillStyle = SALINAR_HEX.beam;
    ctx.fillRect(posts[i] - 6, posts[i + 1] - 7, 12, 4);
  }
  ctx.restore();
}

/** 0 to 1 from two whole numbers. Only for what is seen. */
function scatter(a: number, b: number): number {
  let x = Math.imul(a + 1, 0x9e3779b1) ^ Math.imul(b + 7, 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 15), 0xc2b2ae35);
  return ((x ^ (x >>> 13)) >>> 0) / 4294967296;
}

const DROPS = 320;
const DROPS_LIGHT = 110;
const FALL_PX = 230;
const STREAK_PX = 34;
/** Share of each turn in the air; the rest is the mark it leaves. */
const AIR = 0.74;
const SLANT = 0.16;

export function drawCorrosiveRain(
  ctx: CanvasRenderingContext2D, world: World, view: View, clock: number, opts: { readonly reduceMotion: boolean; readonly isLight: boolean },
): void {
  const active = getActiveSectorLookup(world);
  const roof = active && getRoofGrid(active.sector);
  if (!active || !roof) return;
  const { cols, rows, tileSize: ts } = active.sector;
  const w = Math.max(320, view.right - view.left) + 120;
  const h = Math.max(240, view.bottom - view.top) + 120;
  const count = opts.isLight ? DROPS_LIGHT : DROPS;
  const turnSec = opts.reduceMotion ? 3.2 : 0.62;
  const streaks: number[] = [];
  const marks: number[] = [];
  for (let i = 0; i < count; i++) {
    const at = clock / turnSec + scatter(i, 991);
    const turn = Math.floor(at);
    const t = at - turn;
    // Fixed to the floor: moving the camera does not drag the rain with it.
    const x = view.left - 60 + ((((scatter(i, turn) * w - view.left) % w) + w) % w);
    const y = view.top - 60 + ((((scatter(i + 4001, turn) * h - view.top) % h) + h) % h);
    const c = Math.floor(x / ts);
    const r = Math.floor(y / ts);
    if (c < 0 || r < 0 || c >= cols || r >= rows || roof[r * cols + c] === 1) continue;
    if (opts.reduceMotion || t >= AIR) {
      const age = opts.reduceMotion ? t : (t - AIR) / (1 - AIR);
      marks.push(x, y, 2 + age * 5);
      continue;
    }
    const high = (1 - t / AIR) * FALL_PX;
    // On its way down it may cross a shed on the screen: there it is not drawn, so a dry floor always looks dry.
    const over = Math.floor((y - high) / ts) * cols + Math.floor((x + high * SLANT) / ts);
    if (roof[over] !== 1) streaks.push(x + high * SLANT, y - high);
  }
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = SALINAR_HEX.drop;
  ctx.lineWidth = 1.7;
  ctx.globalAlpha = 0.58;
  ctx.beginPath();
  for (let i = 0; i < streaks.length; i += 2) {
    ctx.moveTo(streaks[i], streaks[i + 1]);
    ctx.lineTo(streaks[i] + STREAK_PX * SLANT, streaks[i + 1] - STREAK_PX);
  }
  ctx.stroke();
  ctx.strokeStyle = SALINAR_HEX.splash;
  ctx.lineWidth = 1.3;
  ctx.globalAlpha = opts.reduceMotion ? 0.4 : 0.6;
  ctx.beginPath();
  for (let i = 0; i < marks.length; i += 3) {
    const [x, y, size] = [marks[i], marks[i + 1], marks[i + 2]];
    ctx.moveTo(x - size, y - size * 0.3);
    ctx.lineTo(x - size * 0.4, y);
    ctx.moveTo(x + size, y - size * 0.3);
    ctx.lineTo(x + size * 0.4, y);
  }
  ctx.stroke();
  ctx.restore();
}
