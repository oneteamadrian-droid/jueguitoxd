/**
 * Painted props, tabletop details, live prop overlays and shared layout anchors for Mara's table (640 x 360 stage).
 * Every material and colour derives solely from `visualPalette.ts`.
 */
import {
  ACT1_LAMP_AMBER_HEX, ACT1_LAMP_HOT_HEX, FIGURE_HEX, PROP_GLOW_HEX, PROP_HEX, TILE_HEX,
} from '../../data/visualPalette';
import type { Figure } from '../atlas/figureBodies';
import { flicker, glow, grain, PLATE_W, poly, put, shadow, stroke } from '../epilogue/plateKit';
import { mixHex } from '../figures/figureColor';
import { material } from '../figures/figureKit';
import {
  box, BRASS, HOLE, INK, IRON, IRON_DARK, lighter, PAPER, prop, RUST, SAND, slab, WOOD, WOOD_DARK,
} from '../figures/props/propKit';

// Shared stage anchors (640 x 360 logical coordinates) so `still` and `live` never drift apart.
export const TITLE_LAYOUT = {
  porthole: { cx: 360, cy: 105, outerR: 65, glassR: 51 },
  lamp: { x: 440, shadeY: 102, bulbY: 101 },
  tableY: 216,
  coatChair: { x: 468, footY: 236 },
  coopChair: { x: 294, footY: 236 },
  mug: { x: 282, footY: 294, steamX: 282, steamY: 254 },
  coopMug: { x: 326, footY: 248 },
  notebook: { x: 404, footY: 306 },
  pencilRest: { x: 470, y: 298, angle: -0.48 },
  pencilOnPage: { x: 426, y: 277, angle: -0.22 },
  radio: {
    x: 548, footY: 288,
    antennaBaseX: 576, antennaBaseY: 204, antennaTipX: 598, antennaTipY: 42,
    dial: { x: 557, y: 226, w: 38, h: 22 },
    knobLeft: { x: 566, y: 264, r: 7.4 },
    knobRight: { x: 587, y: 264, r: 7.4 },
    pilot: { x: 508, y: 278 },
  },
} as const;

export const RED_PENCIL_HEX = mixHex(FIGURE_HEX.reyesPencil, PROP_HEX.drum, 0.35);
const DIAL_WARM_HEX = mixHex(ACT1_LAMP_AMBER_HEX, PROP_HEX.straw, 0.25);
const ENAMEL = material(mixHex(FIGURE_HEX.noiseSteelDark, PROP_HEX.iron, 0.32), 'metal', 0.9, 0.75);
const COFFEE = material(mixHex(PROP_HEX.woodDark, FIGURE_HEX.hollow, 0.68), null, 0.5);
const COAT_WOOL = material(mixHex(FIGURE_HEX.noiseCoatOlive, FIGURE_HEX.reyesCoat, 0.45), 'cloth', 0.8, 0.85);
const COAT_TRIM = material(mixHex(FIGURE_HEX.noiseCoatBrown, PROP_HEX.leather, 0.4), 'cloth', 0.75, 0.7);
const LEATHER_DARK = material(mixHex(PROP_HEX.leather, FIGURE_HEX.ink, 0.48), 'cloth', 0.75, 0.7);
const RADIO_CASING = material(mixHex(PROP_HEX.olive, PROP_HEX.ironDark, 0.46), 'metal', 0.9, 0.85);
const RADIO_PANEL = material(mixHex(PROP_HEX.ironDark, FIGURE_HEX.noiseSteelDark, 0.35), 'metal', 0.85, 0.7);
const RED_WOOD = material(RED_PENCIL_HEX, 'rust', 0.85, 0.5);
const PARCHMENT = material(PROP_HEX.paper, 'cloth', 0.55, 0.32);
const PARCHMENT_SHADE = material(mixHex(PROP_HEX.paper, PROP_HEX.sand, 0.32), 'cloth', 0.55, 0.35);
const SHADE_METAL = material(mixHex(PROP_HEX.ironDark, TILE_HEX.ironwall, 0.45), 'metal', 0.95, 0.85);
const BRASS_DARK = mixHex(PROP_HEX.shell, FIGURE_HEX.ink, 0.55);
const BRASS_LIGHT = mixHex(PROP_HEX.shell, ACT1_LAMP_HOT_HEX, 0.35);
const TAG_STEEL = mixHex(FIGURE_HEX.noiseSteelPale, PROP_HEX.rim, 0.35);
const TAG_STEEL_LIGHT = mixHex(TAG_STEEL, PROP_HEX.linen, 0.35);
const TAG_STEEL_DARK = mixHex(FIGURE_HEX.noiseSteelDark, FIGURE_HEX.ink, 0.4);
const PAGE_LIGHT = mixHex(PROP_HEX.paper, PROP_HEX.linen, 0.32);
const PAGE_MID = mixHex(PROP_HEX.paper, PROP_HEX.sand, 0.28);

export function dot(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, alpha = 1): void {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function paintSteam(ctx: CanvasRenderingContext2D, x: number, y: number, clock: number, size: number, alpha: number): void {
  ctx.save();
  ctx.fillStyle = PROP_HEX.linen;
  for (let i = 0; i < 6; i++) {
    const t = (clock * 0.19 + i / 6) % 1;
    ctx.globalAlpha = alpha * Math.sin(t * Math.PI);
    ctx.beginPath();
    ctx.ellipse(x + Math.sin(t * 4.5 + i * 1.3) * 6.5 * size, y - t * 52 * size, (3.5 + t * 9.5) * size, (2.4 + t * 6.5) * size, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** Hanging enamelled metal shade with warm inner bowl and glowing bulb. */
export const TITLE_HANGING_LAMP = prop<null>('title_hanging_lamp', 44, [ACT1_LAMP_AMBER_HEX, ACT1_LAMP_HOT_HEX], (pen) => {
  slab(pen, BRASS, -5.5, -24, 11, 10, 1.2);
  pen.shape(SHADE_METAL, [-10, -25, 10, -25, 38, -4, 41, 0, -41, 0, -38, -4], { round: 2 });
  pen.line(PROP_HEX.rim, 1.1, [-34, -5, 34, -5], 0.45);
  pen.oval(HOLE, 0, 0, 39, 6.2, 1.1);
  pen.flat(mixHex(ACT1_LAMP_AMBER_HEX, PROP_HEX.copper, 0.28), [-35, 0, -22, -4, 22, -4, 35, 0, 22, 4.2, -22, 4.2], 0.92);
  pen.dot(ACT1_LAMP_AMBER_HEX, 0, 0.4, 22, 4.2, 0.95);
  pen.dot(ACT1_LAMP_HOT_HEX, 0, 0.8, 7.2, 4.2, 0.98);
  pen.line(PROP_HEX.rim, 0.9, [-36, -1.2, 36, -1.2], 0.5);
}, { width: 100, height: 60, originX: 50, originY: 44 });

/** Empty wooden chair behind the table with Mara's field coat draped over the backrest. */
export const TITLE_COAT_CHAIR = prop<null>('title_coat_chair', 96, [], (pen) => {
  for (const x of [-31, 25]) slab(pen, WOOD_DARK, x, 4, 6.4, 90, 1);
  for (const y of [-72, -46]) slab(pen, WOOD, -27, y + 6, 54, 7.5, 1);
  pen.soft(COAT_WOOL, [-36, -82, -16, -91, 16, -91, 36, -82, 41, -48, 34, -10, -34, -10, -41, -48]);
  pen.limb(COAT_WOOL, [-34, -76, -44, -46, -40, -14], 15, 11);
  pen.limb(COAT_WOOL, [34, -76, 44, -46, 40, -14], 15, 11);
  pen.shape(COAT_TRIM, [-21, -88, -11, -92, -1, -62, -9, -58, -14, -66, -21, -68], { round: 1.5 });
  pen.shape(COAT_TRIM, [21, -88, 11, -92, 1, -62, 9, -58, 14, -66, 21, -68], { round: 1.5 });
  pen.line(INK, 1.3, [0, -61, -2, -12], 0.72);
  pen.line(INK, 1.1, [-18, -58, -22, -22], 0.45);
  pen.line(INK, 1.1, [18, -58, 21, -22], 0.45);
  for (const y of [-52, -38, -24]) pen.dot(PROP_HEX.shell, 4.5, y, 2, 2, 0.75);
  pen.line(PROP_HEX.linenShade, 1.1, [-26, -87, 0, -90, 26, -86], 0.34);
}, { width: 120, height: 112, originX: 60, originY: 100 });

/** Second empty wooden chair pulled up at a slight angle (fades in on `coop`). */
export const TITLE_COOP_CHAIR = prop<null>('title_coop_chair', 84, [], (pen) => {
  pen.shape(WOOD_DARK, [-26, 2, -24, -76, -18, -78, -20, 2], { round: 1 });
  pen.shape(WOOD_DARK, [16, 2, 22, -72, 27, -74, 21, 2], { round: 1 });
  for (const y of [-64, -44, -24]) pen.shape(WOOD, [-21, y - 5, 22, y - 2, 22, y + 4, -21, y + 1], { round: 1 });
  pen.line(PROP_HEX.paper, 0.9, [-22, -76, 24, -72], 0.38);
}, { width: 80, height: 96, originX: 40, originY: 84 });

/** Chipped enamel mug filled with dark coffee, catching lamp light on its upper-right rim. */
export const TITLE_ENAMEL_MUG = prop<null>('title_enamel_mug', 48, [], (pen) => {
  pen.wire(PROP_HEX.iron, 5, [-17, -33, -27, -31, -28, -16, -16, -12]);
  pen.line(PROP_HEX.rim, 1.2, [-25, -30, -26, -18], 0.55);
  pen.shape(ENAMEL, [-19, -38, 19, -38, 16.5, -2, 8, 2, -8, 2, -16.5, -2], { round: 3 });
  pen.line(IRON_DARK.dark, 2.2, [-17.5, -13, 17.5, -13], 0.55);
  pen.oval(RUST, -9, -19, 3.2, 2.1, 0.5);
  pen.line(PROP_HEX.linen, 2.2, [11, -33, 9.5, -6], 0.32);
  pen.oval(IRON_DARK, 0, -38, 19.2, 6.2, 1.2);
  pen.oval(COFFEE, 0, -37.2, 15.8, 4.6, 0.6);
  pen.line(ACT1_LAMP_AMBER_HEX, 1.3, [4, -35.8, 11.5, -36.6, 13.5, -38.4], 0.62);
  pen.line(ACT1_LAMP_HOT_HEX, 1.2, [2, -43.2, 14, -41.4, 18.4, -38.6], 0.55);
}, { width: 76, height: 64, originX: 40, originY: 50 });

const NOTEBOOK_CORRECTIONS: readonly (readonly number[])[] = [
  [-44, -45, -14, -47], [-42, -26, -10, -30], [12, -43, 39, -45], [14, -27, 43, -29], [38, -19, 44, -13, 52, -25],
];

/** Open field notebook in table perspective with handwritten ink lines and 0..5 red pencil corrections. */
export const TITLE_NOTEBOOK = prop<{ readonly corrections: number }>('title_notebook', 72, [], (pen, _m, { corrections }) => {
  pen.shape(LEATHER_DARK, [-61, -56, 0, -52, 61, -56, 68, 2, 0, 5, -68, 2], { round: 2 });
  pen.shape(PARCHMENT_SHADE, [-64, -2, 0, 2, 64, -2, 62, -9, 0, -5, -62, -9], { round: 1 });
  pen.shape(PARCHMENT_SHADE, [-56, -55, -1, -51, -1, -5, -62, -8], { round: 1.4 });
  pen.shape(lighter(PARCHMENT, 0.12), [1, -51, 56, -55, 62, -8, 1, -5], { round: 1.4 });
  pen.line(INK, 2.2, [0, -52, 0, -4], 0.85);
  pen.line(PROP_HEX.woodDark, 3.6, [-2.2, -50, -2.2, -6], 0.28);
  pen.line(ACT1_LAMP_HOT_HEX, 1.1, [5, -51.4, 52, -54.6], 0.45);
  const leftWidths = [38, 43, 30, 41, 36, 26];
  const rightWidths = [41, 34, 44, 29, 39, 31];
  for (let i = 0; i < leftWidths.length; i++) {
    const yl = -46 + i * 7.1;
    const xl = -50 - i * 0.7;
    const wl = leftWidths[i];
    pen.line(INK, 1.1, [xl, yl, xl + wl * 0.35, yl - 0.8, xl + wl * 0.72, yl + 0.5, xl + wl, yl - 0.4], 0.65);
    const yr = -45 + i * 7.1;
    const xr = 9 + i * 0.3;
    const wr = rightWidths[i];
    pen.line(INK, 1.1, [xr, yr, xr + wr * 0.38, yr + 0.6, xr + wr * 0.7, yr - 0.7, xr + wr, yr + 0.2], 0.68);
  }
  const count = Math.max(0, Math.min(NOTEBOOK_CORRECTIONS.length, Math.floor(corrections)));
  for (let i = 0; i < count; i++) pen.line(RED_PENCIL_HEX, 2.0, NOTEBOOK_CORRECTIONS[i], 0.92);
}, { width: 154, height: 84, originX: 77, originY: 66 });

/** Wooden red pencil laid flat along X so `live` can ease it onto the blank page. */
export const TITLE_RED_PENCIL = prop<null>('title_red_pencil', 16, [], (pen) => {
  slab(pen, BRASS, -30, 2.6, 6, 5.2, 0.8);
  pen.shape(RED_WOOD, [-24, -2.8, 19, -2.8, 19, 2.8, -24, 2.8], { round: 0.6 });
  pen.line(ACT1_LAMP_HOT_HEX, 0.9, [-22, -1.5, 17, -1.5], 0.45);
  pen.shape(SAND, [19, -2.8, 30, 0, 19, 2.8], { round: 0.4, ink: 0.8 });
  pen.dot(RED_PENCIL_HEX, 28.5, 0, 2, 1.2, 0.95);
}, { width: 76, height: 28, originX: 38, originY: 16 });

/** Heavy field transceiver on the right (~110 px wide). Dial glow, needle and rotating knobs animate in `live`. */
export const TITLE_FIELD_RADIO = prop<null>('title_field_radio', 94, [ACT1_LAMP_AMBER_HEX, PROP_GLOW_HEX.flame], (pen) => {
  box(pen, RADIO_CASING, -55, 0, 110, 74, 14);
  pen.wire(PROP_HEX.iron, 2.6, [-55, -56, -61, -50, -61, -24, -55, -18]);
  pen.rivets(FIGURE_HEX.noiseBone, [-50, -68, 50, -68, -50, -6, 50, -6], 1.2);
  pen.line(ACT1_LAMP_HOT_HEX, 1.3, [-50, -86.6, 50, -86.6], 0.42);
  pen.line(PROP_HEX.rim, 1.1, [-53, -73.4, 53, -73.4], 0.55);
  slab(pen, IRON, 23, -82, 10, 7, 1);
  slab(pen, RADIO_PANEL, -49, -6, 98, 62, 1.6);
  slab(pen, HOLE, -45, -15, 48, 48, 2);
  for (let i = 0; i < 7; i++) {
    const y = -58 + i * 6.5;
    pen.line(PROP_HEX.iron, 2.2, [-42, y, 0, y], 0.82);
    pen.line(PROP_HEX.rim, 0.7, [-42, y - 0.9, 0, y - 0.9], 0.3);
  }
  slab(pen, BRASS, 7, -38, 42, 26, 1.4);
  pen.flat(mixHex(DIAL_WARM_HEX, PROP_HEX.woodDark, 0.32), [9, -62, 47, -62, 47, -40, 9, -40], 0.95);
  pen.line(INK, 1, [12, -46, 44, -46], 0.72);
  for (let i = 0; i <= 6; i++) pen.line(INK, 0.9, [13 + i * 5, -46, 13 + i * 5, i % 2 === 0 ? -54 : -50], 0.72);
  pen.oval(HOLE, 18, -24, 8.6, 8.6, 0.9);
  pen.oval(HOLE, 39, -24, 8.6, 8.6, 0.9);
  pen.oval(BRASS, -40, -10, 4.4, 4.4, 0.9);
  pen.dot(PROP_GLOW_HEX.flame, -40, -10, 2.6, 2.6, 0.95);
}, { width: 150, height: 118, originX: 75, originY: 100 });

/** Cast brass porthole bezel (~130 px wide) with mounting bolts, left hinge and two right toggle clamps. */
export function paintPortholeFrame(ctx: CanvasRenderingContext2D): void {
  const { cx, cy, outerR, glassR } = TITLE_LAYOUT.porthole;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
  ctx.arc(cx, cy, glassR, 0, Math.PI * 2, true);
  const grad = ctx.createLinearGradient(cx - outerR, cy - outerR, cx + outerR, cy + outerR);
  grad.addColorStop(0, BRASS_DARK);
  grad.addColorStop(0.45, PROP_HEX.shell);
  grad.addColorStop(0.82, BRASS_LIGHT);
  grad.addColorStop(1, BRASS_DARK);
  ctx.fillStyle = grad;
  ctx.fill('evenodd');
  ctx.clip('evenodd');
  grain(ctx, 'metal', cx - outerR, cy - outerR, outerR * 2, outerR * 2, 0.45);
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = FIGURE_HEX.ink;
  ctx.lineWidth = 1.8;
  for (const r of [outerR, glassR]) { ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke(); }
  ctx.globalAlpha = 0.5;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(cx, cy, (outerR + glassR) / 2, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = ACT1_LAMP_HOT_HEX;
  ctx.globalAlpha = 0.45;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(cx, cy, outerR - 2, -0.75, 0.85);
  ctx.stroke();
  ctx.restore();

  const boltR = (outerR + glassR) / 2;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.25;
    const bx = cx + Math.cos(a) * boltR;
    const by = cy + Math.sin(a) * boltR;
    dot(ctx, bx + 0.8, by + 1, 2.7, FIGURE_HEX.ink);
    dot(ctx, bx, by, 2.2, i <= 1 || i === 7 ? BRASS_LIGHT : PROP_HEX.shell);
  }
  poly(ctx, BRASS_DARK, [cx - outerR - 6, cy - 11, cx - outerR + 3, cy - 11, cx - outerR + 3, cy + 11, cx - outerR - 6, cy + 11]);
  stroke(ctx, FIGURE_HEX.ink, 1.3, [cx - outerR - 6, cy - 11, cx - outerR + 3, cy - 11, cx - outerR + 3, cy + 11, cx - outerR - 6, cy + 11, cx - outerR - 6, cy - 11]);
  for (const a of [-0.55, 0.55]) {
    const pts = [cx + Math.cos(a) * (outerR - 3), cy + Math.sin(a) * (outerR - 3), cx + Math.cos(a) * (outerR + 8), cy + Math.sin(a) * (outerR + 8)];
    stroke(ctx, FIGURE_HEX.ink, 5.2, pts);
    stroke(ctx, PROP_HEX.shell, 2.8, pts);
  }
}

/** Long telescoping whip antenna emerging from the field radio's upper-right mount. */
export function paintRadioAntenna(ctx: CanvasRenderingContext2D): void {
  const { antennaBaseX: bx, antennaBaseY: by, antennaTipX: tx, antennaTipY: ty } = TITLE_LAYOUT.radio;
  stroke(ctx, FIGURE_HEX.ink, 3.6, [bx, by, tx, ty], 0.92);
  stroke(ctx, FIGURE_HEX.noiseSteelPale, 1.8, [bx, by, tx, ty], 0.9);
  stroke(ctx, ACT1_LAMP_HOT_HEX, 0.8, [bx - 0.8, by, tx - 0.8, ty], 0.32);
  for (const t of [0.35, 0.68]) dot(ctx, bx + (tx - bx) * t, by + (ty - by) * t, 2.2, FIGURE_HEX.ink);
  dot(ctx, tx, ty, 3.4, FIGURE_HEX.ink);
  dot(ctx, tx - 0.5, ty - 0.5, 2.1, PROP_HEX.rim);
}

function drawSingleTag(ctx: CanvasRenderingContext2D, cx: number, cy: number, angle: number, chainDir: number, chainLen: number): void {
  const holeX = cx + Math.cos(angle) * -7;
  const holeY = cy + Math.sin(angle) * -7;
  const beads = Math.max(5, Math.round(chainLen / 3.4));
  for (let b = 1; b <= beads; b++) {
    const t = b / beads;
    const bx = holeX + Math.cos(angle + Math.PI + chainDir * 0.45) * chainLen * t + Math.sin(t * 3.6 + chainDir) * 3.2;
    const by = holeY + Math.sin(angle + Math.PI + chainDir * 0.45) * chainLen * t * 0.55 + Math.cos(t * 2.8) * 1.6;
    dot(ctx, bx + 0.6, by + 1.1, 1.35, FIGURE_HEX.hollow, 0.55);
    dot(ctx, bx, by, 1.1, TAG_STEEL, 0.88);
  }
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.globalAlpha = 0.52;
  ctx.fillStyle = FIGURE_HEX.hollow;
  ctx.beginPath();
  ctx.ellipse(-1.2, 2.2, 9.6, 5.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  const g = ctx.createLinearGradient(0, -5, 0, 5);
  g.addColorStop(0, TAG_STEEL_LIGHT);
  g.addColorStop(0.5, TAG_STEEL);
  g.addColorStop(1, TAG_STEEL_DARK);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.roundRect(-9, -4.6, 18, 9.2, 4.2);
  ctx.fill();
  ctx.strokeStyle = FIGURE_HEX.ink;
  ctx.lineWidth = 1.1;
  ctx.stroke();
  stroke(ctx, ACT1_LAMP_HOT_HEX, 0.8, [-5.5, -3.5, 5.5, -3.5], 0.42);
  dot(ctx, -6, 0, 1.4, FIGURE_HEX.hollow, 0.9);
  stroke(ctx, FIGURE_HEX.ink, 0.8, [-2.5, -1.4, 5.8, -1.4], 0.52);
  stroke(ctx, FIGURE_HEX.ink, 0.8, [-2.5, 1.3, 3.8, 1.3], 0.52);
  ctx.restore();
}

const PILE_OFFSETS: readonly (readonly [number, number, number, number])[] = [
  [-24, 6, -0.35, -0.8], [22, 7, 0.28, 0.7], [-12, 9, 0.14, -0.4], [10, 8, -0.22, 0.9],
  [-28, -2, 0.42, -1.1], [26, -1, -0.38, 1.0], [-16, -3, -0.18, -0.6], [14, -4, 0.24, 0.5],
  [-2, 4, 0.08, -0.2], [-8, -7, 0.31, -0.9], [7, -8, -0.29, 0.8], [0, -1, -0.11, 0.3],
  [-18, 2, 0.19, -0.5], [17, 1, -0.16, 0.6], [-4, -10, 0.06, -0.3], [3, -4, 0.21, 0.4],
];

/** Draws soldier's dog tags along the near edge: 1..9 in a row, 10+ heaped into a small pile. */
export function drawDogTags(ctx: CanvasRenderingContext2D, plates: number): void {
  const count = Math.max(0, Math.floor(plates));
  if (count === 0) return;
  if (count <= 9) {
    for (let i = 0; i < count; i++) {
      drawSingleTag(ctx, 256 + i * 30, 340 + ((i % 3) - 1) * 2.2, ((i * 37) % 11 - 5) * 0.045, i % 2 === 0 ? -0.6 : 0.6, 18 + (i % 3) * 4);
    }
    return;
  }
  const cx = 480;
  const cy = 338;
  shadow(ctx, cx, cy + 5, 42, 13, 0.55);
  const visible = Math.min(count, PILE_OFFSETS.length);
  for (let i = 0; i < visible; i++) {
    const [dx, dy, angle, dir] = PILE_OFFSETS[i];
    drawSingleTag(ctx, cx + dx, cy + dy, angle, dir, 16 + (i % 4) * 4);
  }
}

// ---------------------------------------------------------------- cached live sprites & focus reactions

interface CachedSprite { readonly canvas: HTMLCanvasElement; readonly halfW: number; readonly halfH: number; readonly footOffsetY: number }
const spriteCache = new Map<string, CachedSprite>();

function getCachedSprite(key: string, figure: Figure<null>, w: number, h: number, footY: number): CachedSprite | null {
  if (typeof document === 'undefined') return null;
  const existing = spriteCache.get(key);
  if (existing) return existing;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w * 2);
  canvas.height = Math.ceil(h * 2);
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.setTransform(2, 0, 0, 2, 0, 0);
  put(ctx, figure, null, w / 2, footY, { scale: 1 });
  const sprite: CachedSprite = { canvas, halfW: w / 2, halfH: h / 2, footOffsetY: footY };
  spriteCache.set(key, sprite);
  return sprite;
}

/** Fades in the second chair behind the table and second mug on `coop`. */
export function paintCoopLive(ctx: CanvasRenderingContext2D, weight: number, clock: number, hotCoffee: boolean): void {
  if (weight <= 0.005) return;
  const chair = getCachedSprite('coop_chair', TITLE_COOP_CHAIR, 92, 108, 94);
  const mug = getCachedSprite('enamel_mug', TITLE_ENAMEL_MUG, 84, 72, 58);
  if (chair) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, PLATE_W, TITLE_LAYOUT.tableY + 1);
    ctx.clip();
    ctx.globalAlpha = weight * 0.84;
    ctx.drawImage(chair.canvas, TITLE_LAYOUT.coopChair.x - chair.halfW, TITLE_LAYOUT.coopChair.footY - chair.footOffsetY, chair.halfW * 2, chair.halfH * 2);
    ctx.restore();
  }
  if (mug) {
    ctx.save();
    ctx.globalAlpha = weight;
    shadow(ctx, TITLE_LAYOUT.coopMug.x - 4, TITLE_LAYOUT.coopMug.footY + 1, 18, 5.5, 0.52);
    ctx.translate(TITLE_LAYOUT.coopMug.x, TITLE_LAYOUT.coopMug.footY);
    ctx.scale(-0.72, 0.72);
    ctx.drawImage(mug.canvas, -mug.halfW, -mug.footOffsetY, mug.halfW * 2, mug.halfH * 2);
    ctx.restore();
    if (hotCoffee) paintSteam(ctx, TITLE_LAYOUT.coopMug.x, TITLE_LAYOUT.coopMug.footY - 28, clock + 1.6, 0.65, weight * 0.14);
  }
}

/** Turns a blank notebook page and slides the red pencil onto it on `new_campaign`. */
export function paintNotebookTurnAndPencil(ctx: CanvasRenderingContext2D, weight: number): void {
  const nx = TITLE_LAYOUT.notebook.x;
  const ny = TITLE_LAYOUT.notebook.footY;
  if (weight > 0.005) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, weight * 1.35);
    poly(ctx, PAGE_LIGHT, [nx + 1, ny - 51, nx + 56, ny - 55, nx + 62, ny - 8, nx + 1, ny - 5]);
    stroke(ctx, FIGURE_HEX.ink, 1.1, [nx + 1, ny - 51, nx + 56, ny - 55, nx + 62, ny - 8, nx + 1, ny - 5], 0.75);
    stroke(ctx, ACT1_LAMP_HOT_HEX, 1, [nx + 5, ny - 51.5, nx + 52, ny - 54.5], 0.45);
    const arc = Math.sin(weight * Math.PI);
    const sweep = 1 - weight * 2;
    const tipTopX = nx + sweep * 56;
    const lift = arc * 15;
    poly(ctx, FIGURE_HEX.hollow, [nx, ny - 51, nx + Math.max(0, sweep) * 44 + arc * 14, ny - 53, nx + Math.max(0, sweep) * 48 + arc * 16, ny - 7, nx, ny - 5], 0.24 * (0.3 + arc));
    ctx.beginPath();
    ctx.moveTo(nx, ny - 51);
    ctx.quadraticCurveTo(nx + sweep * 28, ny - 53 - lift, tipTopX, ny - 55 - lift * 0.45);
    ctx.lineTo(nx + sweep * 62, ny - 8 - lift * 0.35);
    ctx.quadraticCurveTo(nx + sweep * 31, ny - 6 - lift * 0.85, nx, ny - 5);
    ctx.closePath();
    const leafGrad = ctx.createLinearGradient(nx, ny - 30, tipTopX, ny - 30);
    leafGrad.addColorStop(0, PAGE_MID);
    leafGrad.addColorStop(0.55, PAGE_LIGHT);
    leafGrad.addColorStop(1, weight > 0.5 ? PAGE_MID : PAGE_LIGHT);
    ctx.fillStyle = leafGrad;
    ctx.fill();
    ctx.strokeStyle = FIGURE_HEX.ink;
    ctx.lineWidth = 1.1;
    ctx.stroke();
    stroke(ctx, FIGURE_HEX.ink, 1.8, [nx, ny - 51, nx, ny - 5], 0.8);
    ctx.restore();
  }
  const px = TITLE_LAYOUT.pencilRest.x + (TITLE_LAYOUT.pencilOnPage.x - TITLE_LAYOUT.pencilRest.x) * weight;
  const py = TITLE_LAYOUT.pencilRest.y + (TITLE_LAYOUT.pencilOnPage.y - TITLE_LAYOUT.pencilRest.y) * weight;
  const angle = TITLE_LAYOUT.pencilRest.angle + (TITLE_LAYOUT.pencilOnPage.angle - TITLE_LAYOUT.pencilRest.angle) * weight;
  const pencil = getCachedSprite('red_pencil', TITLE_RED_PENCIL, 84, 34, 17);
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(angle);
  shadow(ctx, -1, 3.6, 29, 3.2, 0.48);
  if (pencil) ctx.drawImage(pencil.canvas, -pencil.halfW, -pencil.footOffsetY, pencil.halfW * 2, pencil.halfH * 2);
  ctx.restore();
}

/** Paints radio dial glow & searching needle (`continue`) and turning knobs (`settings`). */
export function paintRadioLive(ctx: CanvasRenderingContext2D, clock: number, continueWeight: number, settingsWeight: number): void {
  const { dial, knobLeft, knobRight, pilot } = TITLE_LAYOUT.radio;
  const pulse = flicker(clock, 1.4);
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.globalAlpha = (0.18 + continueWeight * 0.58) * pulse;
  const dg = ctx.createLinearGradient(dial.x, dial.y, dial.x, dial.y + dial.h);
  dg.addColorStop(0, ACT1_LAMP_HOT_HEX);
  dg.addColorStop(0.55, DIAL_WARM_HEX);
  dg.addColorStop(1, ACT1_LAMP_AMBER_HEX);
  ctx.fillStyle = dg;
  ctx.fillRect(dial.x, dial.y, dial.w, dial.h);
  ctx.restore();
  if (continueWeight > 0.01) glow(ctx, dial.x + dial.w / 2, dial.y + dial.h / 2, 42, ACT1_LAMP_AMBER_HEX, 0.34 * continueWeight * pulse);
  const sweep = 2.4 + continueWeight * 12.2;
  const needleX = dial.x + dial.w * 0.5 + (Math.sin(clock * 2.3) * 0.62 + Math.sin(clock * 3.9 + 0.8) * 0.38) * sweep;
  stroke(ctx, FIGURE_HEX.ink, 2.4, [needleX, dial.y + 2, needleX, dial.y + dial.h - 2], 0.55);
  stroke(ctx, RED_PENCIL_HEX, 1.6, [needleX, dial.y + 2, needleX, dial.y + dial.h - 2], 0.96);
  glow(ctx, pilot.x, pilot.y, 16, PROP_GLOW_HEX.flame, (0.28 + continueWeight * 0.2) * flicker(clock, 2.9));
  for (const [kx, ky, kr, rot] of [[knobLeft.x, knobLeft.y, knobLeft.r, -0.55 + settingsWeight * 1.05], [knobRight.x, knobRight.y, knobRight.r, 0.45 - settingsWeight * 0.85]] as const) {
    ctx.save();
    ctx.translate(kx, ky);
    const kg = ctx.createLinearGradient(-kr, -kr, kr, kr);
    kg.addColorStop(0, FIGURE_HEX.noiseSteelPale);
    kg.addColorStop(0.55, PROP_HEX.iron);
    kg.addColorStop(1, FIGURE_HEX.ink);
    ctx.fillStyle = kg;
    ctx.beginPath();
    ctx.arc(0, 0, kr, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = FIGURE_HEX.ink;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.rotate(rot);
    stroke(ctx, ACT1_LAMP_HOT_HEX, 1.5, [0, -1.2, 0, -kr + 1.6], 0.85);
    ctx.restore();
  }
}
