/**
 * What the infection does to a place, phase by phase (`src/data/infection.ts`): a sheet with a heartbeat under it, a
 * body joined to its bed or to its rifle, hands that come out of walls and pipes, and at last walls made of people.
 * All of them are of somebody. Painted with the same hand as the remains of a fight (`remainsArt.ts`). Feet at y = 0,
 * up is negative. Reduced violence keeps every shape under bandage and dust.
 */
import { evaluateRiftDoubleBeat } from '../../../systems/activeReload';
import { BLOOD_DARK_HEX, BLOOD_DEEP_HEX, BLOOD_MID_HEX, FIGURE_HEX, PROP_HEX } from '../../../data/visualPalette';
import type { Figure } from '../../atlas/figureBodies';
import { mixHex } from '../figureColor';
import type { Motion } from '../figurePose';
import { REMAINS_CLOTH_HEX, hand, head, legs, lump, openWound, seeded, straps, stump, torso, tube, type Rand, type RemainsCloth } from '../remainsArt';
import { INK, prop } from './propKit';

export interface InfectedPropLook {
  readonly covered: boolean;
  readonly variant: number;
}

type Ctx = CanvasRenderingContext2D;
type Draw = (g: Ctx, m: Motion, look: InfectedPropLook, r: Rand) => void;

const CLOTHS: readonly RemainsCloth[] = ['sahri', 'pact', 'olive', 'foundry'];
const SKINS = [mixHex(FIGURE_HEX.sahriSkin, FIGURE_HEX.bloodOld, 0.45), mixHex(FIGURE_HEX.skinPale, FIGURE_HEX.noiseCoat, 0.55), mixHex(FIGURE_HEX.sahriSkin, FIGURE_HEX.noiseCoatOlive, 0.5)] as const;
const RAW = { deep: '#2c0f0e', mid: '#4d1b19', wet: '#602c28', bone: '#a89b84' } as const;
const DRY = { deep: mixHex(FIGURE_HEX.bandage, INK, 0.78), mid: mixHex(FIGURE_HEX.bandage, INK, 0.58), wet: mixHex(FIGURE_HEX.bandage, INK, 0.34), bone: FIGURE_HEX.bandage } as const;

const clothOf = (i: number): RemainsCloth => CLOTHS[((i % 4) + 4) % 4];
const skinOf = (i: number): string => SKINS[((i % 3) + 3) % 3];
const toneOf = (look: InfectedPropLook): typeof RAW | typeof DRY => (look.covered ? DRY : RAW);

/** Its own outline is ink, so the pale contour of the kit stays out. */
function sculpt(id: string, height: number, seed: number, draw: Draw): Figure<InfectedPropLook> {
  return prop<InfectedPropLook>(id, height, [], (pen, m, look) => {
    if (!pen.painting) return;
    const { ctx } = pen;
    ctx.save();
    draw(ctx, m, look, seeded(seed + look.variant * 97));
    ctx.restore();
  });
}

function put(g: Ctx, x: number, y: number, angle: number, size: number, paint: () => void): void {
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  g.scale(size, size);
  paint();
  g.restore();
}

/** Raw meat over an area: folds, sinew stretched across and wet edges. `spots` are the lumps it is made of. */
function mass(g: Ctx, look: InfectedPropLook, r: Rand, spots: readonly (readonly [number, number, number, number])[]): void {
  const t = toneOf(look);
  for (const [x, y, rx, ry] of spots) lump(g, x, y, rx, ry, t.deep, r, 0.28);
  for (const [x, y, rx, ry] of spots) {
    for (let i = 0; i < 7; i++) {
      const a = r() * 6.28;
      const d = Math.sqrt(r()) * 0.72;
      lump(g, x + Math.cos(a) * rx * d, y + Math.sin(a) * ry * d, 3 + r() * rx * 0.28, 2 + r() * ry * 0.24, mixHex(t.mid, t.deep, r() * 0.7), r, 0.3);
    }
    for (let i = 0; i < 4; i++) {
      const a = r() * 6.28;
      const ex = x + Math.cos(a) * rx * 0.9;
      const ey = y + Math.sin(a) * ry * 0.9;
      tube(g, [x + (r() - 0.5) * rx, y + (r() - 0.5) * ry, (x + ex) / 2 + (r() - 0.5) * 9, (y + ey) / 2 + 4, ex, ey], 1 + r() * 1.9, i % 2 ? t.wet : t.mid, 0.6);
    }
    g.fillStyle = mixHex(t.wet, '#ffffff', 0.3);
    for (let i = 0; i < 6; i++) {
      g.globalAlpha = 0.12 + r() * 0.2;
      g.beginPath();
      g.ellipse(x + (r() - 0.5) * rx * 1.3, y - ry * r() * 0.7, 1 + r() * 3, 0.7, r(), 0, 6.3);
      g.fill();
    }
    g.globalAlpha = 1;
  }
}

/** Cords that hang or stretch from one place to another. */
function strands(g: Ctx, look: InfectedPropLook, r: Rand, x0: number, y0: number, x1: number, y1: number, count: number, sag: number, width = 2.4): void {
  const t = toneOf(look);
  for (let i = 0; i < count; i++) {
    const dx = (r() - 0.5) * 9;
    const dy = (r() - 0.5) * 9;
    tube(g, [x0 + dx, y0 + dy, (x0 * 2 + x1) / 3 + dy, (y0 * 2 + y1) / 3 + sag * r(), (x0 + x1 * 2) / 3 - dx, (y0 + y1 * 2) / 3 + sag * r(), x1 + dy, y1 - dx], width * (0.5 + r()), [t.mid, t.wet, t.deep][i % 3], 0.7);
  }
}

function drip(g: Ctx, look: InfectedPropLook, r: Rand, x: number, y: number, wide: number, long: number): void {
  if (look.covered) return;
  for (let i = 0; i < 6; i++) {
    const at = x + (r() - 0.5) * wide;
    g.strokeStyle = i % 2 ? BLOOD_DARK_HEX : BLOOD_DEEP_HEX;
    g.globalAlpha = 0.75;
    g.lineWidth = 0.8 + r() * 1.7;
    g.beginPath();
    g.moveTo(at, y);
    g.lineTo(at + (r() - 0.5) * 2, y + long * (0.4 + r() * 0.6));
    g.stroke();
  }
  g.globalAlpha = 1;
}

/** Soaked cloth. */
function soak(g: Ctx, look: InfectedPropLook, r: Rand, x: number, y: number, rx: number, ry: number): void {
  if (look.covered) return;
  for (let i = 0; i < 7; i++) {
    g.globalAlpha = 0.5;
    g.fillStyle = [BLOOD_DARK_HEX, BLOOD_DEEP_HEX, BLOOD_MID_HEX][i % 3];
    g.beginPath();
    g.ellipse(x + (r() - 0.5) * rx, y + (r() - 0.5) * ry, rx * (0.3 + r() * 0.5), ry * (0.4 + r() * 0.5), (r() - 0.5) * 0.5, 0, 6.3);
    g.fill();
  }
  g.globalAlpha = 1;
}

/** Arm that ends in an open hand, through its elbow. */
function reach(g: Ctx, i: number, pts: readonly number[], size: number, sleeve = false): void {
  const skin = skinOf(i);
  const n = pts.length;
  const angle = Math.atan2(pts[n - 1] - pts[n - 3], pts[n - 2] - pts[n - 4]);
  tube(g, pts, 4.4 * size, skin, 0.9);
  if (sleeve) tube(g, [pts[0], pts[1], (pts[0] + pts[2]) / 2, (pts[1] + pts[3]) / 2], 6 * size, REMAINS_CLOTH_HEX[clothOf(i)], 0.9);
  put(g, pts[n - 2] + Math.cos(angle) * 2 * size, pts[n - 1] + Math.sin(angle) * 2 * size, angle, size * 0.94, () => hand(g, 0, 0, 0, skin));
}

/** From the chest up, head towards +x, with whatever opened him. */
function bust(g: Ctx, look: InfectedPropLook, r: Rand, i: number, isOpen: boolean, helmet: boolean): void {
  const color = mixHex(REMAINS_CLOTH_HEX[clothOf(i)], INK, 0.2);
  torso(g, -12, 11, color);
  straps(g);
  if (look.covered) for (const x of [-5, -1.6, 1.8]) tube(g, [x, -7, x + 1, 7], 3, DRY.wet, 0.5);
  else if (isOpen) openWound(g, 0, r);
  else soak(g, look, r, 0, 0, 11, 8);
  head(g, 16.4, 0, color, skinOf(i), r, helmet);
  soak(g, look, r, 14, 1.4, 4, 4);
}

/** Phase 1. Somebody covered him, and under the sheet it beats twice. */
export const BEATING_SHEET = sculpt('inf_sheet', 26, 11, (g, m, look, r) => {
  const up = evaluateRiftDoubleBeat(m.t) * 3.6;
  const boot = mixHex(FIGURE_HEX.leather, INK, 0.5);
  tube(g, [-24, -5, -35, -6], 6.4, boot);
  tube(g, [-24, 3, -34, 5], 6.4, boot);
  reach(g, look.variant, [8, 6, 15, 13, 24, 13], 0.95);
  const linen = mixHex(PROP_HEX.linen, FIGURE_HEX.noiseCoat, 0.42);
  g.beginPath();
  g.moveTo(-30, -8);
  g.bezierCurveTo(-20, -14, -10, -13, -4, -14 - up);
  g.bezierCurveTo(4, -17 - up, 10, -14 - up, 15, -12);
  g.bezierCurveTo(20, -17, 31, -16, 33, -7);
  g.bezierCurveTo(37, 1, 31, 9, 22, 8);
  g.lineTo(13, 11);
  g.lineTo(4, 9);
  g.lineTo(-7, 13);
  g.lineTo(-17, 9);
  g.lineTo(-29, 11);
  g.bezierCurveTo(-34, 4, -33, -3, -30, -8);
  g.closePath();
  const light = g.createLinearGradient(-6, -18, 6, 12);
  light.addColorStop(0, mixHex(linen, '#ffffff', 0.16));
  light.addColorStop(0.5, linen);
  light.addColorStop(1, mixHex(linen, INK, 0.62));
  g.fillStyle = light;
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = 1.2;
  g.stroke();
  g.clip();
  for (let i = 0; i < 15; i++) {
    const x = -30 + i * 4.4 + r() * 3;
    g.strokeStyle = i % 2 ? mixHex(linen, INK, 0.5) : mixHex(linen, '#ffffff', 0.18);
    g.globalAlpha = 0.5;
    g.lineWidth = 0.8 + r() * 1.4;
    g.beginPath();
    g.moveTo(x, -16);
    g.quadraticCurveTo(x + 4 - r() * 8, -2 - up * 0.5, x + (r() - 0.5) * 12, 13);
    g.stroke();
  }
  g.globalAlpha = 1;
  soak(g, look, r, 2, -4 - up * 0.5, 13, 9);
  soak(g, look, r, 24, -4, 6, 5);
});

function ironBed(g: Ctx): void {
  const iron = PROP_HEX.iron;
  for (const y of [-46, -36, -26]) tube(g, [-33, y, 33, y], 2.2, mixHex(iron, INK, 0.3), 0.8);
  for (const x of [-34, 34]) tube(g, [x, 3, x, -52], 4, iron);
  lump(g, 0, -10, 33, 9, mixHex(PROP_HEX.linen, FIGURE_HEX.noiseCoat, 0.5), seeded(5), 0.07);
  tube(g, [-35, -2, 35, -2], 4, mixHex(iron, INK, 0.25));
}

/** Phase 2. The bed got up with him, or he never left it. */
export const BED_BODY = sculpt('inf_bed', 78, 23, (g, m, look, r) => {
  const up = evaluateRiftDoubleBeat(m.t) * 2.2;
  const v = look.variant;
  ironBed(g);
  soak(g, look, r, 0, -10, 24, 8);
  drip(g, look, r, 0, -4, 44, 13);
  mass(g, look, r, [[-7, -14, 17, 7], [10, -13, 15, 7]]);
  // Half of him is above the mattress and the rest is inside.
  put(g, 1, -31 - up, -1.45 - (v - 1) * 0.16, 1.25, () => bust(g, look, r, v, true, false));
  strands(g, look, r, -11, -38, -34, -46, 5, 9);
  strands(g, look, r, 12, -36, 34, -30, 5, 11);
  strands(g, look, r, 10, -18, 34, -12, 3, 7);
  reach(g, v, [-10, -42, -24, -38, -30, -23, -40, -14], 1.1, true);
  reach(g, v + 1, [11, -40, 23, -44, 32, -34, 41, -23], 1.1, true);
});

/** Phase 2. He was told not to let go of it. */
export const RIFLE_BODY = sculpt('inf_rifle', 56, 37, (g, m, look, r) => {
  const up = evaluateRiftDoubleBeat(m.t) * 1.6;
  const v = look.variant;
  const color = mixHex(REMAINS_CLOTH_HEX[clothOf(v + 1)], INK, 0.2);
  soak(g, look, r, 6, 3, 26, 8);
  put(g, 2, -7, Math.PI + 0.16, 1.15, () => legs(g, -2, color, v === 2));
  put(g, -3, -22 - up, -1.42, 1.25, () => bust(g, look, r, v + 1, v === 1, true));
  // The rifle goes in by one hand and out by the shoulder.
  tube(g, [-19, -39, -6, -28], 5, PROP_HEX.woodDark);
  tube(g, [-7, -29, 14, -20], 4.2, mixHex(PROP_HEX.iron, INK, 0.25));
  tube(g, [13, -20, 31, -13], 2.4, PROP_HEX.iron);
  mass(g, look, r, [[-12, -33, 7, 6], [9, -22, 7, 5]]);
  strands(g, look, r, -16, -36, -3, -14, 4, 5, 1.9);
  strands(g, look, r, 6, -24, 27, -15, 4, 6, 1.7);
  reach(g, v + 1, [7, -30, 17, -29, 19, -19], 1.05, true);
});

/** Plaster and brick that gave way from inside. */
function crackedWall(g: Ctx, r: Rand, x: number, y: number, reachPx: number): void {
  g.strokeStyle = INK;
  for (let i = 0; i < 9; i++) {
    const a = r() * 6.28;
    let px = x + Math.cos(a) * reachPx * 0.6;
    let py = y + Math.sin(a) * reachPx * 0.5;
    g.globalAlpha = 0.75;
    g.lineWidth = 1 + r();
    g.beginPath();
    g.moveTo(px, py);
    for (let s = 0; s < 3; s++) {
      px += Math.cos(a + (r() - 0.5) * 1.3) * reachPx * 0.24;
      py += Math.sin(a + (r() - 0.5) * 1.3) * reachPx * 0.2;
      g.lineTo(px, py);
    }
    g.stroke();
  }
  g.globalAlpha = 1;
}

/** Phase 3, on a wall. They were pushing from the other side. */
export const WALL_HANDS = sculpt('inf_wall_hands', 66, 51, (g, m, look, r) => {
  const pull = Math.sin(m.t * Math.PI * 2) * 2;
  const v = look.variant;
  crackedWall(g, r, 0, -36, 36);
  mass(g, look, r, [[-9, -46, 13, 10], [9, -38, 14, 12], [-4, -24, 13, 9]]);
  drip(g, look, r, 0, -20, 34, 20);
  if (v !== 0) put(g, v === 1 ? 5 : -8, -47, 1.5, 1.05, () => head(g, 0, 0, INK, skinOf(v), r, false));
  reach(g, v, [-9, -44, -19, -42 + pull, -26, -30], 1.05);
  reach(g, v + 1, [12, -46, 23, -48, 30, -39 - pull], 1);
  reach(g, v + 2, [8, -33, 17, -26, 16 + pull, -12], 1.15, true);
  reach(g, v, [-6, -26, -13, -17, -9 - pull, -5], 1.05);
  strands(g, look, r, -14, -50, 18, -28, 4, 9, 1.8);
});

/** Phase 3, on a wall. The pipe carries something that is not water. */
export const PIPE_HANDS = sculpt('inf_pipe', 66, 67, (g, m, look, r) => {
  const swell = evaluateRiftDoubleBeat(m.t) * 2.4;
  for (const y of [-46, -22]) {
    tube(g, [-32, y, 32, y], 10, mixHex(PROP_HEX.iron, FIGURE_HEX.noiseRustDark, 0.4));
    for (const x of [-25, 24]) tube(g, [x, y - 6, x, y + 6], 4.6, mixHex(PROP_HEX.iron, INK, 0.3));
  }
  mass(g, look, r, [[-1, -45, 14 + swell, 10 + swell], [2, -31, 9, 9], [-3, -21, 12 + swell, 9]]);
  drip(g, look, r, 0, -16, 24, 17);
  strands(g, look, r, -10, -46, -28, -22, 4, 6, 2);
  strands(g, look, r, 9, -44, 27, -22, 3, 5, 1.8);
  reach(g, look.variant, [6, -44, 17, -51, 25, -45], 0.98);
  reach(g, look.variant + 1, [-6, -24, -17, -29, -24, -20], 0.98);
  reach(g, look.variant + 2, [2, -18, 5, -8, 1, 1], 0.94);
});

/** Phase 4, on a wall: the squad of the last watch is still in line. */
export const WALL_PEOPLE = sculpt('inf_wall_people', 74, 83, (g, m, look, r) => {
  const up = evaluateRiftDoubleBeat(m.t) * 1.6;
  const v = look.variant;
  crackedWall(g, r, 0, -38, 42);
  mass(g, look, r, [[-20, -50, 14, 13], [17, -52, 16, 13], [-2, -36, 20, 15], [-20, -18, 14, 12], [18, -17, 15, 13], [0, -8, 19, 9]]);
  put(g, -17, -36, -1.75, 1.18, () => bust(g, look, r, v, v === 0, false));
  put(g, 18, -34, -1.28, 1.18, () => bust(g, look, r, v + 1, v === 1, true));
  // This one is upside down.
  put(g, 1, -24 + up, v === 2 ? -1.5 : 1.62, 1.22, () => bust(g, look, r, v + 2, true, false));
  mass(g, look, r, [[-9, -50, 8, 6], [9, -42, 7, 7], [-10, -10, 10, 6], [14, -9, 10, 7]]);
  strands(g, look, r, -30, -56, 26, -40, 5, 14, 2.2);
  strands(g, look, r, -28, -22, 29, -12, 5, 10, 2.2);
  reach(g, v, [-24, -44, -33, -34, -31, -20], 1.05, true);
  reach(g, v + 1, [25, -42, 34, -33, 31, -19 + up], 1.05, true);
  reach(g, v + 2, [6, -18, 12, -8, 8, 3], 1.05);
  drip(g, look, r, 0, -4, 58, 11);
});

/** Phase 4, against a wall: whoever was carried here and did not finish getting up. */
export const HEAP = sculpt('inf_heap', 58, 101, (g, m, look, r) => {
  const up = evaluateRiftDoubleBeat(m.t) * 2;
  const v = look.variant;
  soak(g, look, r, 0, 5, 50, 12);
  mass(g, look, r, [[-26, -8, 20, 12], [22, -8, 22, 12], [-2, -18, 24, 15], [2, -2, 32, 10]]);
  const body = (x: number, y: number, a: number, i: number, isOpen: boolean, withLegs: boolean): void => put(g, x, y, a, 1.14, () => {
    if (withLegs) legs(g, -9, mixHex(REMAINS_CLOTH_HEX[clothOf(i)], INK, 0.2), i % 3 === 0);
    bust(g, look, r, i, isOpen, i % 2 === 0);
  });
  body(20, -22, -0.35, v, false, true);
  body(-19, -19, 3.5, v + 1, true, true);
  body(3, -31 - up, -1.1, v + 2, v !== 1, false);
  body(16, -4, 0.22, v + 3, false, true);
  body(-14, -2, 2.9, v + 1, v === 1, false);
  mass(g, look, r, [[1, -12, 11, 7], [-24, -8, 9, 6], [28, -12, 8, 6]]);
  strands(g, look, r, -36, -6, 8, -34, 5, 9);
  strands(g, look, r, 6, -28, 40, -5, 5, 9);
  reach(g, v, [-6, -34, -17, -45, -12, -56 - up], 1.15, true);
  reach(g, v + 1, [34, -14, 45, -17, 51, -8], 1.1, true);
  reach(g, v + 2, [-32, -10, -44, -8, -49, 3], 1.1);
  if (!look.covered) put(g, 31, -20, -0.6, 1, () => stump(g, 0, 0, 3.4));
});

/** Phases 3 and 4, on one side of a door: it does not close because somebody is holding it. */
export const DOOR_FLESH = sculpt('inf_door', 86, 127, (g, m, look, r) => {
  const pull = Math.sin(m.t * Math.PI * 2) * 1.6;
  const v = look.variant;
  mass(g, look, r, [[-6, -74, 11, 12], [-8, -54, 10, 13], [-5, -34, 10, 13], [-8, -12, 12, 14]]);
  put(g, -6, -50, -1.45, 1.05, () => bust(g, look, r, v, v === 0, false));
  mass(g, look, r, [[-9, -38, 8, 6]]);
  strands(g, look, r, -4, -82, 17, -58, 4, -5, 2);
  strands(g, look, r, -2, -30, 18, -20, 3, 8, 2);
  reach(g, v, [-1, -56, 11, -58, 20 + pull, -50], 1.12, true);
  reach(g, v + 1, [-2, -76, 9, -74, 16, -66 + pull], 1);
  reach(g, v + 2, [-3, -16, 8, -20, 17 - pull, -10], 1.1);
  drip(g, look, r, -5, -8, 16, 12);
});

/** Hands that come up between the flagstones. */
export const FLOOR_HANDS = sculpt('inf_floor_hands', 30, 149, (g, m, look, r) => {
  const sway = Math.sin(m.t * Math.PI * 2) * 1.6;
  const v = look.variant;
  crackedWall(g, r, 0, 3, 30);
  soak(g, look, r, 0, 4, 22, 9);
  g.fillStyle = FIGURE_HEX.hollow;
  g.beginPath();
  g.ellipse(0, 3, 16, 6.4, 0, 0, 6.3);
  g.fill();
  mass(g, look, r, [[-12, 5, 7, 4], [11, 4, 7, 4]]);
  reach(g, v, [-6, 3, -9, -8, -4 + sway, -19], 1.12, true);
  reach(g, v + 1, [6, 4, 13, -4, 12 - sway, -14], 1.06);
  reach(g, v + 2, [1, 6, 10, 9, 20, 7], 1);
  strands(g, look, r, -14, 4, 13, 5, 3, -4, 1.6);
});
