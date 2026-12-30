/**
 * What the Rift adds to a body, one act after another (`src/data/infection.ts`): an arm that is not his and ribs out
 * of place, then two or three people in one, then a whole squad that walks together. The uniform stays: they were
 * people of somebody. No light of its own. Units of the figure: feet at y = 0, up is negative, looking right.
 */
import type { InfectionPhase } from '../../data/infection';
import { BLOOD_DARK_HEX, BLOOD_DEEP_HEX, BLOOD_MID_HEX, FIGURE_HEX } from '../../data/visualPalette';
import type { BodyCell } from '../atlas/bakedBody';
import { mixHex } from './figureColor';
import { material, type Material, type Pen } from './figureKit';
import type { Motion } from './figurePose';

export interface InfectedLook {
  readonly phase: InfectionPhase;
  /** Reduced violence: the same shape, with bandage where there would be meat. */
  readonly covered: boolean;
  readonly sleeve: string;
  readonly skin: string;
}

type PaintBody = (pen: Pen, m: Motion) => void;

/** Room for five people side by side. */
export const SQUAD_CELL: BodyCell = { width: 252, height: 190, originX: 126, originY: 134 };

/** What joins one body to the next. */
export const FLESH_HEX = mixHex(BLOOD_DARK_HEX, FIGURE_HEX.sahriSkin, 0.2);
const FLESH = material(FLESH_HEX, null, 1.1);
const BONE = material(FIGURE_HEX.noiseBone, null, 0.8);
const WRAP = material(FIGURE_HEX.bandage, 'cloth', 0.8);

const greyed = (hex: string, by: number): string => mixHex(hex, FIGURE_HEX.noiseRim, by);

/** Four long fingers, open. */
function fingers(pen: Pen, m: Material, x: number, y: number, angle: number, size = 1): void {
  pen.at(x, y, angle, () => {
    for (const [spread, reach] of [[-0.55, 5.4], [-0.16, 7.4], [0.2, 7], [0.6, 5]] as const) {
      const kx = Math.cos(spread) * reach * 0.55 * size;
      const ky = Math.sin(spread) * reach * 0.62 * size;
      pen.limb(m, [0, spread * 3 * size, kx, ky, Math.cos(spread * 1.5) * reach * size, Math.sin(spread * 1.2) * reach * size + size], 1.9 * size, 1.1 * size, 0.7);
    }
    pen.oval(m, 0, 0, 2.7 * size, 2.5 * size);
  });
}

/** Soaks what is already painted there, and nothing outside it. */
function soak(pen: Pen, look: InfectedLook, spots: readonly (readonly [number, number, number, number])[]): void {
  if (!pen.painting || look.covered) return;
  const { ctx } = pen;
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  for (const [x, y, rx, ry] of spots) {
    for (let i = 0; i < 6; i++) {
      const a = i * 2.4 + x;
      ctx.globalAlpha = 0.42;
      ctx.fillStyle = i % 2 ? BLOOD_DARK_HEX : BLOOD_MID_HEX;
      ctx.beginPath();
      ctx.ellipse(x + Math.cos(a) * rx * 0.45, y + Math.sin(a) * ry * 0.45, rx * (0.5 + (i % 3) * 0.16), ry * (0.5 + (i % 2) * 0.26), a, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/** Those behind are further into the dark, and longer dead. */
function sink(pen: Pen, by: number): void {
  if (pen.painting) pen.tint(mixHex(FIGURE_HEX.hollow, FIGURE_HEX.bloodOld, 0.3), by);
}

/** An arm with one joint too many. `pts` goes shoulder, elbow, elbow, wrist. */
function strayArm(pen: Pen, look: InfectedLook, pts: readonly number[], hand: number, size = 1): void {
  const sleeve = material(greyed(look.sleeve, 0.22), 'cloth', 0.8);
  const skin = material(mixHex(greyed(look.skin, 0.12), FIGURE_HEX.bloodOld, 0.24), null, 1);
  const [ax, ay, bx, by, cx, cy, dx, dy] = pts;
  if (!look.covered) pen.limb(BONE, [cx + (cx - dx) * 0.05, cy, cx + Math.sign(cx - ax) * 5 * size, cy - 4 * size], 2.4 * size, 0.8 * size, 0.8);
  pen.limb(skin, [bx, by, cx, cy], 5 * size, 3.6 * size);
  pen.limb(skin, [cx, cy, dx, dy], 4.4 * size, 2.6 * size);
  pen.line(look.covered ? FIGURE_HEX.bandage : BLOOD_DARK_HEX, 1.3 * size, [cx - 1.8, cy + 1, cx + 1.8, cy - 1.4], 0.9);
  pen.line(BLOOD_DEEP_HEX, 0.7, [(cx + dx) / 2 - 0.6, (cy + dy) / 2 - 4, (cx + dx) / 2 + 0.7, (cy + dy) / 2 + 4], 0.6);
  pen.limb(sleeve, [ax, ay, bx, by], 6.6 * size, 5.4 * size);
  // Torn cuff, and the seam where it was put on.
  pen.line(look.covered ? FIGURE_HEX.bandage : BLOOD_DARK_HEX, 1.6 * size, [bx - 2.4, by + 0.6, bx + 2.4, by - 0.6], 0.9);
  fingers(pen, skin, dx, dy, hand, size);
}

/** Ribs that grew outwards through the coat. Covered, they only lift the bandage. */
function ribs(pen: Pen, look: InfectedLook, x: number, y: number, count: number, size = 1): void {
  if (!look.covered) pen.dot(BLOOD_DEEP_HEX, x + 1, y + 1, 4.8 * size, 7 * size, 0.92);
  else pen.soft(WRAP, [x - 5 * size, y - 7 * size, x + 5 * size, y - 6 * size, x + 6 * size, y + 6 * size, x - 4 * size, y + 8 * size]);
  for (let i = 0; i < count; i++) {
    const ry = y + (i - (count - 1) / 2) * 3.9 * size;
    const reach = (9.5 - Math.abs(i - 1) * 1.6) * size;
    pen.limb(look.covered ? WRAP : BONE, [x - 1, ry, x + reach * 0.62, ry - 3.4 * size, x + reach, ry + 0.6 * size], 2.3 * size, 1 * size, 0.8);
  }
}

/** Skin and cloth pulled from one body to the next, with whoever put it together leaving the thread in. */
function join(pen: Pen, look: InfectedLook, pts: readonly number[], from: number, to: number): void {
  const n = pts.length;
  if (look.covered) pen.limb(WRAP, pts, from, to);
  else {
    // Strands, not a strip: each one sags its own way.
    for (const [lift, w] of [[-0.4, 0.42], [0.42, 0.36], [0.02, 0.6]] as const) {
      const strand = pts.map((v, i) => (i % 2 && i > 1 && i < n - 1 ? v + from * (0.5 + lift) : i % 2 ? v + from * lift : v));
      pen.limb(FLESH, strand, from * w, to * w, 0.9);
    }
  }
  if (!pen.painting) return;
  for (let i = 0; i + 3 < pts.length; i += 2) {
    const mx = (pts[i] + pts[i + 2]) / 2;
    const my = (pts[i + 1] + pts[i + 3]) / 2;
    const len = Math.hypot(pts[i + 2] - pts[i], pts[i + 3] - pts[i + 1]) || 1;
    const nx = (-(pts[i + 3] - pts[i + 1]) / len) * from * 0.42;
    const ny = ((pts[i + 2] - pts[i]) / len) * from * 0.42;
    pen.line(FIGURE_HEX.noiseBone, 0.8, [mx - nx, my - ny, mx + nx, my + ny], 0.75);
  }
}

const later = (m: Motion, by: number, lean = 0): Motion => ({ ...m, step: m.step + by, bob: m.bob * 0.6, lean: m.lean + lean });

/** Phase 2: he got up with one arm of somebody else, and it is the one that looks for a pulse. */
function paintBadlyAssembled(pen: Pen, m: Motion, look: InfectedLook, h: number, body: PaintBody): void {
  const reach = Math.sin(m.t * Math.PI * 2) * 2.2 + m.strike * 7;
  const top = -h * 0.68 + m.crouch;
  strayArm(pen, look, [-7, top + 2, -19, top - 9, -25, top + 9, -17 + reach, top + 27], 1.2);
  body(pen, m);
  soak(pen, look, [[4, -h * 0.4 + m.crouch, 9, 13], [-8, top + 6, 5, 6], [3, -h * 0.88 + m.crouch, 4, 5]]);
  ribs(pen, look, 5.5, -h * 0.47 + m.crouch, 4);
}

/** Phase 3: two people from the hip up on the legs of both, and the arms of a third. */
function paintFused(pen: Pen, m: Motion, look: InfectedLook, h: number, body: PaintBody): void {
  const hip = -h * 0.36;
  const sway = Math.sin(m.t * Math.PI * 2) * 0.05;
  strayArm(pen, look, [-13, -h * 0.6, -27, -h * 0.74, -35, -h * 0.4, -30, -h * 0.14 + m.stride * 2], 1.9);
  // Whoever was beside him, growing out of his back.
  pen.at(-9, hip + 1, -0.52 + sway, () => pen.at(0, -hip, 0, () => body(pen, later(m, Math.PI * 0.7, -0.1))));
  soak(pen, look, [[-22, -h * 0.8, 7, 6], [-16, -h * 0.5, 9, 9]]);
  sink(pen, 0.26);
  join(pen, look, [-14, -h * 0.55, -6, -h * 0.5, 2, -h * 0.54], 11, 8);
  body(pen, m);
  soak(pen, look, [[2, -h * 0.36, 13, 12], [5, -h * 0.84 + m.crouch, 4, 7]]);
  join(pen, look, [-11, hip - 3, -3, hip + 2, 5, hip - 1], 9, 6);
  ribs(pen, look, 6, -h * 0.47 + m.crouch, 4, 1.1);
  strayArm(pen, look, [3, -h * 0.4, 15, -h * 0.34, 17, -h * 0.17, 25 + m.strike * 6, -h * 0.2], 0.4, 0.86);
}

/** Phase 4: a squad that was holding on to each other. It walks as one, each with the step he had. */
function paintSquad(pen: Pen, m: Motion, look: InfectedLook, h: number, body: PaintBody): void {
  const at = (x: number, y: number, rot: number, step: number, lean: number, mirror = false): void =>
    pen.at(x, y, rot, () => body(pen, later(m, step, lean)), mirror);
  const roll = Math.sin(m.t * Math.PI * 2) * 0.03;
  // The two at the back look the other way: they were covering it.
  at(-14, -13, -0.08 + roll, 1.1, 0, true);
  at(21, -12, 0.1 - roll, 3.9, 0.05);
  join(pen, look, [-16, -13 - h * 0.62, 3, -9 - h * 0.7, 22, -12 - h * 0.62], 8, 7);
  soak(pen, look, [[-14, -h * 0.98, 6, 7], [22, -h * 0.7, 9, 12]]);
  sink(pen, 0.42);
  at(-34, -3, -0.22 + roll, 2.4, 0.1);
  strayArm(pen, look, [-38, -h * 0.62, -52, -h * 0.72, -60, -h * 0.4, -55, -h * 0.1], 1.7, 1.05);
  join(pen, look, [-35, -h * 0.58, -18, -h * 0.5, 0, -h * 0.58], 12, 9);
  at(36, -2, 0.24 - roll, 5.2, 0.14);
  join(pen, look, [1, -h * 0.52, 19, -h * 0.45, 35, -h * 0.55], 11, 8);
  soak(pen, look, [[-33, -h * 0.4, 9, 13], [37, -h * 0.76, 6, 8], [30, -h * 0.35, 9, 9]]);
  sink(pen, 0.2);
  // The one nobody let go of: he is carried, head down.
  pen.at(-15, -h * 0.34, 2.05 + roll * 2, () => pen.at(0, h * 0.5, 0, () => body(pen, { ...later(m, 0), stride: 0 })));
  join(pen, look, [-24, -h * 0.42, -10, -h * 0.3, 4, -h * 0.4], 10, 8);
  soak(pen, look, [[-15, -h * 0.4, 13, 12]]);
  body(pen, m);
  soak(pen, look, [[3, -h * 0.36, 10, 12], [4, -h * 0.82 + m.crouch, 5, 6]]);
  ribs(pen, look, 5.5, -h * 0.47 + m.crouch, 4, 1.05);
  strayArm(pen, look, [40, -h * 0.5, 53, -h * 0.55, 58, -h * 0.3, 66 + m.strike * 5, -h * 0.34], 0.2);
  strayArm(pen, look, [-26, -h * 0.3, -33, -h * 0.16, -25, -h * 0.06, -17, -h * 0.03], 0.3, 0.9);
}

/** Paints `body` as the phase leaves it. A body going down is the same people on the floor. */
export function paintInfected(pen: Pen, m: Motion, look: InfectedLook, height: number, body: PaintBody): void {
  if (look.phase === 1) return body(pen, m);
  if (m.pose === 'fall') {
    if (look.phase === 4) for (const [x, y, mirror] of [[-30, -9, true], [26, -8, false], [-8, 5, true]] as const) pen.at(x, y, 0, () => body(pen, m), mirror);
    else if (look.phase === 3) pen.at(-9, -6, 0, () => body(pen, m), true);
    body(pen, m);
    return soak(pen, look, [[8, -8, 12, 7], [-16, -9, 6, 5]]);
  }
  if (look.phase === 2) paintBadlyAssembled(pen, m, look, height, body);
  else if (look.phase === 3) paintFused(pen, m, look, height, body);
  else paintSquad(pen, m, look, height, body);
}
