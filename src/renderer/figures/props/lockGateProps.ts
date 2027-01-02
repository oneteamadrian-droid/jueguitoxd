/**
 * The sea lock of Amarra: two heavy riveted iron leaves in a timber frame, with a tide gauge,
 * salt stains, a left-hand chain winch and two storm lanterns. Slides open slightly as the player
 * approaches to reveal the dark night of the next act without magic or glow.
 */
import { BREATH_HEX, FIGURE_HEX, NIGHT_HEX, PROP_HEX } from '../../../data/visualPalette';
import { mixHex } from '../figureColor';
import { material, type Pen } from '../figureKit';
import {
  BRASS,
  FLAME_GLOW,
  HOLE,
  INK,
  IRON,
  IRON_DARK,
  RUST,
  STONE_DARK,
  WOOD,
  WOOD_DARK,
  box,
  lantern,
  prop,
  slab,
} from './propKit';

export const LOCK_GATE_FAR_PX = 190;
export const LOCK_GATE_NEAR_PX = 120;
export const LOCK_GATE_OPEN_SEC = 0.6;
export const LOCK_GATE_OPEN_STEPS = 8;

export interface LockGateLook {
  /** Quantised 0..1 opening amount across 8 steps. */
  readonly open: number;
  /** Dark base colour of the next act's sky, from visualPalette. */
  readonly skyHex: string;
}

const LEAF_W = 64;
const LEAF_H = 116;
const MAX_SLIDE_PX = 19;
const TIDE_Y = -44;
const LOCK_GATE_CELL = { width: 240, height: 170, originX: 120, originY: 146 } as const;

const LEAF_PLATE = material(mixHex(PROP_HEX.ironDark, PROP_HEX.iron, 0.35), 'metal', 0.85);
const LEAF_RIB = material(PROP_HEX.iron, 'metal', 0.9);
const SALT_WASH = mixHex(PROP_HEX.linen, PROP_HEX.stone, 0.45);
const TIDE_PAINT = mixHex(PROP_HEX.linen, PROP_HEX.paper, 0.4);
const RUST_STREAK = mixHex(FIGURE_HEX.noiseRust, PROP_HEX.ironDark, 0.3);

/** Smoothstep target opening from local player distance: 0 at >=190 px, 1 at <=120 px. */
export function lockGateTargetOpen(distPx: number): number {
  if (!Number.isFinite(distPx) || distPx >= LOCK_GATE_FAR_PX) return 0;
  if (distPx <= LOCK_GATE_NEAR_PX) return 1;
  const t = (LOCK_GATE_FAR_PX - distPx) / (LOCK_GATE_FAR_PX - LOCK_GATE_NEAR_PX);
  return t * t * (3 - 2 * t);
}

/** Quantises continuous openness into 8 discrete atlas steps (0..7). */
export function quantiseLockGateStep(open: number): number {
  const clamped = Number.isFinite(open) ? Math.max(0, Math.min(1, open)) : 0;
  return Math.round(clamped * (LOCK_GATE_OPEN_STEPS - 1));
}

/** Draws a single weathered stenciled digit with thin paint strokes so bakes stay crisp. */
function paintStencilDigit(pen: Pen, digit: number, x: number, y: number): void {
  const w = 3.2;
  const h = 5.4;
  const mid = y - h * 0.5;
  const top = y - h;
  const draw = (pts: readonly number[]): void => pen.line(TIDE_PAINT, 1.05, pts, 0.72);
  if (digit === 0) draw([x, top, x + w, top, x + w, y, x, y, x, top]);
  else if (digit === 1) draw([x + w * 0.6, top, x + w * 0.6, y]);
  else if (digit === 2) draw([x, top, x + w, top, x + w, mid, x, mid, x, y, x + w, y]);
  else if (digit === 4) {
    draw([x, top, x, mid, x + w, mid]);
    draw([x + w, top, x + w, y]);
  } else if (digit === 6) draw([x + w, top, x, top, x, y, x + w, y, x + w, mid, x, mid]);
  else if (digit === 8) {
    draw([x, top, x + w, top, x + w, y, x, y, x, top]);
    draw([x, mid, x + w, mid]);
  }
}

function paintStencilNumber(pen: Pen, value: number, x: number, y: number): void {
  if (value >= 10) {
    paintStencilDigit(pen, Math.floor(value / 10), x, y);
    paintStencilDigit(pen, value % 10, x + 4.8, y);
  } else {
    paintStencilDigit(pen, value, x + 2.2, y);
  }
}

function paintIronLeaf(pen: Pen, leftX: number, side: -1 | 1): void {
  const rightX = leftX + LEAF_W;
  const bottomY = -2;
  slab(pen, LEAF_PLATE, leftX, bottomY, LEAF_W, LEAF_H, 0.6);

  // Horizontal heavy steel girders and recessed seam panels
  for (const gy of [-12, -46, -80, -110]) {
    slab(pen, LEAF_RIB, leftX + 1, gy, LEAF_W - 2, 7, 0.4);
    const rivetPts: number[] = [];
    for (let rx = leftX + 6; rx <= rightX - 6; rx += 9) rivetPts.push(rx, gy - 3.5);
    pen.rivets(PROP_HEX.rim, rivetPts, 0.9);
  }

  // Vertical reinforcing stiles and bolt rows along the inner meeting edge
  const innerX = side < 0 ? rightX - 8 : leftX + 1;
  slab(pen, IRON_DARK, innerX, bottomY, 7, LEAF_H, 0.4);
  const edgeBolts: number[] = [];
  for (let by = -10; by >= -108; by -= 12) edgeBolts.push(innerX + 3.5, by);
  pen.rivets(PROP_HEX.rim, edgeBolts, 0.95);

  // Rust drips below girder joints
  for (const rx of [leftX + 12, leftX + 31, leftX + 49]) {
    pen.line(RUST_STREAK, 2.2, [rx, -80, rx + side * 0.8, -64], 0.48);
    pen.line(RUST_STREAK, 1.8, [rx + 3, -46, rx + 2, -26], 0.42);
  }

  // Salt stains near the dry harbour sill
  pen.flat(SALT_WASH, [leftX + 2, -2, leftX + 24, -2, leftX + 20, -24, leftX + 12, -19, leftX + 2, -27], 0.2);
  pen.flat(SALT_WASH, [leftX + 30, -2, rightX - 2, -2, rightX - 2, -21, leftX + 44, -28, leftX + 34, -16], 0.18);
  pen.line(SALT_WASH, 1.6, [leftX + 3, -18, leftX + 28, -19, leftX + 56, -16], 0.26);

  // Painted white tide line and old harbour depth numbers
  pen.line(TIDE_PAINT, 2.4, [leftX + 2, TIDE_Y, rightX - 2, TIDE_Y], 0.62);
  pen.line(SALT_WASH, 1.1, [leftX + 4, TIDE_Y + 2.4, rightX - 4, TIDE_Y + 2], 0.28);

  const gaugeX = side < 0 ? leftX + 11 : leftX + 16;
  for (const [val, y] of [[12, -88], [10, -70], [8, -52], [6, -34], [4, -16]] as const) {
    pen.line(TIDE_PAINT, 1.1, [gaugeX - 4, y - 2.5, gaugeX - 1, y - 2.5], 0.65);
    paintStencilNumber(pen, val, gaugeX + 1, y);
  }
}

function paintWinch(pen: Pen, open: number): void {
  // Left-hand hand winch bolted outside the timber jamb
  box(pen, IRON_DARK, -104, 3, 26, 7, 5);
  slab(pen, IRON_DARK, -101, -4, 5, 38, 0.8);
  slab(pen, IRON_DARK, -85, -4, 5, 38, 0.8);
  slab(pen, IRON, -98, -22, 16, 13, 2);

  // Coiled chain wraps around the winch drum
  for (let i = 0; i < 4; i++) {
    const cx = -96 + i * 3.6;
    pen.line(PROP_HEX.ironDark, 2.8, [cx, -22, cx, -35], 0.9);
    pen.line(PROP_HEX.rim, 0.9, [cx - 0.5, -23, cx - 0.5, -34], 0.5);
  }

  // Gear wheel and crank rotating slightly as the leaves slide
  const gx = -102;
  const gy = -29;
  pen.oval(RUST, gx, gy, 8.5, 8.5);
  pen.oval(IRON_DARK, gx, gy, 4.2, 4.2);
  const angle = -0.6 + open * Math.PI * 1.4;
  const hx = gx + Math.cos(angle) * 11;
  const hy = gy + Math.sin(angle) * 11;
  pen.line(PROP_HEX.iron, 2.4, [gx, gy, hx, hy]);
  pen.oval(BRASS, gx, gy, 2.1, 2.1);
  pen.oval(WOOD, hx, hy, 2.4, 2.4);

  // Heavy iron chain running up from the drum to the upper pulley and leaf bracket
  const slack = (1 - open) * 4;
  pen.wire(PROP_HEX.ironDark, 2.4, [-91, -35, -89 - slack * 0.4, -74, -79, -114, -63, -111]);
  for (let i = 0; i < 6; i++) {
    const t = i / 5;
    const lx = -90 + t * 11 - Math.sin(t * Math.PI) * slack * 0.35;
    const ly = -40 - t * 72;
    pen.dot(PROP_HEX.rim, lx, ly, 1.3, 1.9, 0.7);
  }
  pen.oval(IRON, -79, -114, 4.6, 4.6);
  pen.oval(BRASS, -79, -114, 1.8, 1.8);
}

/** Heavy harbour lock gate: replaces the old magic stone arch at the north edge of Amarra. */
export const LOCK_GATE = prop<LockGateLook>(
  'lock_gate',
  128,
  FLAME_GLOW,
  (pen, _m, { open, skyHex }) => {
    const slide = Math.max(0, Math.min(1, open)) * MAX_SLIDE_PX;
    const nightTop = mixHex(skyHex, NIGHT_HEX, 0.56);
    const nightLow = mixHex(skyHex, NIGHT_HEX, 0.28);
    const coldHorizon = mixHex(skyHex, BREATH_HEX, 0.22);

    // Base backing so outer contour pass covers the gate aperture cleanly
    box(pen, STONE_DARK, -78, 4, 156, 8, 6);
    slab(pen, IRON_DARK, -66, -2, 132, LEAF_H + 2, 0.8);

    // Recessed opening: dark night of the next act and the two sliding iron leaves
    pen.inside([-64, -118, 64, -118, 64, -2, -64, -2], 0.4, () => {
      pen.shape(HOLE, [-64, -118, 64, -118, 64, -2, -64, -2], { round: 0.4, edge: false, ink: 0 });
      if (slide > 0.2) {
        pen.flat(nightTop, [-26, -118, 26, -118, 26, -54, -26, -54], 1);
        pen.flat(nightLow, [-26, -54, 26, -54, 26, -16, -26, -16], 1);
        pen.flat(coldHorizon, [-26, -18, 26, -18, 26, -2, -26, -2], 0.22);
        pen.line(NIGHT_HEX, 3, [-26, -14, 26, -14], 0.72);
      }
      paintIronLeaf(pen, -LEAF_W - slide, -1);
      paintIronLeaf(pen, slide, 1);
      // Deep shadow along the meeting seam when closed
      if (slide < 0.5) pen.line(INK, 2.2, [0, -118, 0, -2], 0.9);
    });

    // Timber frame jambs and heavy lintel overlapping the leaf pockets
    for (const x of [-76, 64]) {
      slab(pen, WOOD_DARK, x, 0, 12, 124, 1);
      pen.line(INK, 1, [x + 4, -122, x + 4, -2], 0.5);
      pen.line(INK, 0.9, [x + 8.5, -122, x + 8.5, -2], 0.45);
      for (const strapY of [-22, -68, -112]) {
        slab(pen, IRON_DARK, x - 0.5, strapY, 13, 6, 0.4);
        pen.rivets(PROP_HEX.rim, [x + 3, strapY - 3, x + 9, strapY - 3], 0.85);
      }
    }
    box(pen, WOOD_DARK, -82, -118, 164, 13, 7);
    slab(pen, WOOD, -78, -120, 156, 7, 0.6);
    for (const bx of [-74, -4, 66]) {
      slab(pen, IRON_DARK, bx, -118, 8, 13, 0.4);
      pen.rivets(PROP_HEX.rim, [bx + 4, -121, bx + 4, -128], 0.9);
    }

    // Winch with chain on the left side
    paintWinch(pen, open);

    // Storm lantern hung on an iron bracket on each side
    for (const side of [-1, 1] as const) {
      const postX = side * 75;
      const hookX = side * 85;
      pen.wire(PROP_HEX.iron, 2.2, [postX, -76, hookX, -78, hookX, -71]);
      lantern(pen, hookX, -52, true, 1.05);
    }
  },
  LOCK_GATE_CELL,
);
