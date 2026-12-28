/**
 * Yhara Dal, who commands the Tide. A tall bell: a pale cape from the shoulders to the shin, a bare head and fishing
 * boots. The blue cord with seven knots round her forearm is her only strong colour. She kneels with a drawing of her
 * own, and nobody else in the room has that shape.
 */
import { FIGURE_HEX } from '../../data/visualPalette';
import { PART_LONG_CELL, type Figure } from '../atlas/figureBodies';
import { LIVING_PEN, painOf } from './allyFigures';
import { material, type Material, type Pen } from './figureKit';
import { arm, boot, face, farSide } from './figureParts';
import { footOf, jointOf, type Motion } from './figurePose';

export interface YharaLook {
  readonly kneeling: boolean;
  /** The carbine is in her hands and not across her back. */
  readonly armed: boolean;
}

const CAPE = material(FIGURE_HEX.sahriCape, 'cloth', 0.8);
const CLOTH = material(FIGURE_HEX.sahriCloth, 'cloth', 0.8);
const SKIN = material(FIGURE_HEX.sahriSkin, null, 0.7);
const HAIR = material(FIGURE_HEX.sahriHair, null, 1);
const CORD = material(FIGURE_HEX.sahriCord, null, 1);
const LEATHER = material(FIGURE_HEX.leather, 'cloth', 0.9);
const STEEL = material(FIGURE_HEX.gunmetal, 'metal', 1);

const HIP_Y = -25;
const KNEELING_HIP_Y = -8;
const KNOTS = 7;
/** Over the cheek and the nose, from the middle of the face. */
const FRECKLES = [[-0.6, 2.4], [0.9, 1.7], [2, 3], [3.1, 1.5], [3.9, 2.8], [0.6, 3.7]] as const;

/** Long, thin and plain. The hand that holds it is at the origin. */
function carbine(pen: Pen): void {
  pen.shape(LEATHER, [-15, -0.4, -5, -2, 10, -1.8, 10, 1.8, -4, 2, -14, 4.6], { round: 1.2 });
  pen.shape(LEATHER, [9, -1.2, 25, -1, 25, 1.4, 9, 1.6], { round: 0.6 });
  pen.shape(STEEL, [10, -2.2, 40, -1.7, 40, -0.1, 10, -0.4], { round: 0.4 });
  pen.wire(STEEL.light, 1.1, [1, -2, -1.2, -4.8]);
  pen.strap(LEATHER.mid, 1.4, [17, -1.6, 17.4, 1.6]);
}

/** The near arm with the cord wound round the forearm, a knot at every turn. */
function cordedArm(pen: Pen, sx: number, sy: number, hx: number, hy: number, bend: 1 | -1): void {
  arm(pen, CLOTH, SKIN, sx, sy, hx, hy, bend, 6.2);
  const reach = Math.max(9, Math.hypot(hx - sx, hy - sy) * 0.56);
  const [ex, ey] = jointOf(sx, sy, hx, hy, reach, reach, bend);
  const long = Math.hypot(hx - ex, hy - ey) || 1;
  const turns: number[] = [];
  for (let i = 0; i < KNOTS; i++) {
    const along = 0.14 + i * 0.1;
    const side = (i % 2 ? 1.9 : -1.9) / long;
    turns.push(ex + (hx - ex) * along - (hy - ey) * side, ey + (hy - ey) * along + (hx - ex) * side);
  }
  pen.line(CORD.mid, 1.5, turns);
  for (let i = 0; i < turns.length; i += 2) pen.dot(CORD.light, turns[i], turns[i + 1], 0.95);
}

/** Bare head: a long narrow face and dark hair tied low at the neck. (x, y) is the middle of the face. */
function head(pen: Pen, m: Motion, x: number, y: number, isClosed: boolean): void {
  pen.limb(HAIR, [x - 5.4, y + 5, x - 7.4, y + 10, x - 6.8, y + 15.4], 4.4, 2.4);
  pen.limb(SKIN, [x - 2.4, y + 12, x - 1, y + 5], 5, 4.8);
  pen.at(x, y, 0, () => face(pen, 0, 0, 5.2, {
    skin: SKIN, line: FIGURE_HEX.personLine, pain: painOf(m), eyes: isClosed ? 'closed' : 'open',
  }), false, 1.25);
  for (const [fx, fy] of FRECKLES) pen.dot(FIGURE_HEX.sahriFreckle, x + fx, y + fy, 0.6);
  pen.soft(HAIR, [
    x - 5, y - 9, x, y - 10.8, x + 5.4, y - 9.4, x + 5.6, y - 5.8, x + 1, y - 7, x - 2.6, y - 4.4, x - 3.4, y + 2,
    x - 4.6, y + 7, x - 7.6, y + 5, x - 7.4, y - 4,
  ]);
  pen.strap(CLOTH.mid, 1.3, [x - 7.6, y + 6.6, x - 4.2, y + 6]);
}

/** Fishing boot up to the knee, with its cuff turned down. */
function wader(pen: Pen, leather: Material, kneeX: number, kneeY: number, footX: number, footY: number): void {
  pen.limb(leather, [kneeX, kneeY, footX - 0.6, footY - 5], 7.4, 6.2);
  boot(pen, leather, footX, footY);
  pen.limb(leather, [kneeX, kneeY - 1.4, kneeX - 0.1, kneeY + 1.8], 8.4, 8.4);
}

function walkingLeg(pen: Pen, m: Motion, side: 0 | 1, hipY: number): void {
  const hipX = side ? -3 : 3;
  const [dx, dy] = footOf(m, side, 7);
  const footX = (side ? -4.6 : 4.4) + dx;
  const bone = (-HIP_Y - 5) * 0.56;
  const [kx, ky] = jointOf(hipX, hipY, footX - 0.6, dy - 6, bone, bone, -1);
  pen.limb(side ? farSide(CLOTH) : CLOTH, [hipX, hipY, kx, ky], 7.4, 6.6);
  wader(pen, side ? farSide(LEATHER) : LEATHER, kx, ky, footX, dy);
}

/** From the shoulders to the middle of the shin, 18 wide above and 34 at the hem. Lying down it falls over her. */
function standingCape(pen: Pen, m: Motion, lying: number): void {
  const sway = m.breath * 0.9 + m.stride * Math.sin(m.step) * 2.4;
  const chest = 1 + m.breath * 0.02;
  const back = -19 + lying * 10;
  const front = 19 - lying * 5;
  pen.shape(CAPE, [
    -9 * chest, -16.6, -6, -21, 6, -21, 9 * chest, -16.6, 9.8, -6, 12.6 - lying, 5, front + sway, 15.4,
    front * 0.45 + sway, 17.4, sway, 16.2, back * 0.5 + sway, 17.6, back + sway, 15.6, -12.6 + lying * 4, 5, -9.8, -6,
  ], { round: 7 });
  pen.line(CAPE.dark, 1.1, [3, -18, 3.8, -4, 6.4 + sway, 15.6], 0.8);
  pen.line(CAPE.dark, 0.9, [-5.6, -14, -6.4, 0, -8.4 + sway, 15.8], 0.55);
  pen.line(CAPE.dark, 0.8, [8, -8, 9.4, 4, 12 + sway, 14.4], 0.45);
  pen.line(CAPE.light, 0.9, [-1.6, -16, -1.8, 0, -2.4 + sway, 14.6], 0.6);
  // Collar folded over the shoulders.
  pen.shape(CAPE, [-7.6, -18.6, -4, -22.4, 4.6, -22.4, 7.8, -18.4, 3, -15.4, -3.6, -15.6], { round: 2.4 });
}

function paintStanding(pen: Pen, m: Motion, armed: boolean): void {
  const lying = m.pose === 'fall' ? m.fall : 0;
  const isDown = lying > 0.3;
  pen.at(32 * lying, -9 * lying, -1.5 * lying, () => {
    const hipY = HIP_Y + m.crouch - m.bob;
    if (isDown) {
      // On her side: only the boots come out of the cape.
      wader(pen, farSide(LEATHER), 2, -13, 6, -1);
      wader(pen, LEATHER, -1, -12, 2, 0);
    } else {
      walkingLeg(pen, m, 1, hipY);
      walkingLeg(pen, m, 0, hipY);
    }
    pen.at(0, hipY, m.lean * 0.5, () => {
      if (!armed) pen.at(-4, 0, -1.08, () => carbine(pen));
      else if (!isDown) arm(pen, farSide(CLOTH), SKIN, 6, -16, 15 + (m.wind + m.strike) * 3, -12 - m.wind * 4, -1, 5.6);
      standingCape(pen, m, lying);
      pen.occlude(1, -18, 9, 4, 0.4);
      // With the carbine in her hands that arm belongs to it.
      if (!isDown && (!armed || m.pose === 'fall')) cordedArm(pen, -7, -13, 7, -3 - m.wind * 3, -1);
      head(pen, m, 1.6 + m.lean * 4 - m.recoil * 1.6, -30.6 + m.recoil * 1.4, lying > 0.6);
    });
  });
  if (isDown && armed) pen.at(-6, 3, 0.06, () => carbine(pen));
}

/** Far knee on the floor, near knee up, straight back and both hands open on the thigh. */
function paintKneeling(pen: Pen, m: Motion, armed: boolean): void {
  const rise = m.breath * 0.7;
  const spread = m.breath * 0.5;
  if (!armed) pen.at(-6, -14.5 - rise * 0.5, -0.9, () => carbine(pen));
  pen.limb(farSide(CLOTH), [1, KNEELING_HIP_Y, 7.4, -3.4], 7.4, 7);
  wader(pen, farSide(LEATHER), 5, -3.4, -9, 0);
  // The cape stays on the floor behind her.
  pen.shape(CAPE, [
    -8.6, -24 - rise, -5.6, -28.4 - rise, 5.6, -28.4 - rise, 8.6, -24 - rise, 8.8, -14, 6.4, -6, 3, 0.4, -10, 1.6,
    -22 - spread, 1.4, -31 - spread, -0.4, -25 - spread, -4.4, -15, -9, -10.6, -16,
  ], { round: 6 });
  pen.line(CAPE.dark, 1.1, [-4.6, -22, -7, -10, -17 - spread, -1.4], 0.8);
  pen.line(CAPE.dark, 0.9, [0.4, -20, -1.4, -9, -6, 0], 0.55);
  pen.line(CAPE.light, 0.9, [-7.4, -20, -10.4, -11, -21 - spread, -3], 0.6);
  arm(pen, farSide(CLOTH), SKIN, 6, -23 - rise, 12.6, -18.4, -1, 5.6);
  pen.limb(CLOTH, [-1, KNEELING_HIP_Y - 0.6, 13, -13.6], 8.6, 7.4);
  wader(pen, LEATHER, 13, -12, 12.6, 0);
  // Open hands: palms down and the fingers over the knee.
  pen.limb(SKIN, [10.4, -18.4, 15.6, -17.4], 3.4, 2.4);
  cordedArm(pen, -6.4, -22.6 - rise, 6.6, -15.6, -1);
  pen.limb(SKIN, [6.6, -15.8, 12, -15.6], 3.6, 2.6);
  pen.shape(CAPE, [
    -7.4, -25.8 - rise, -4, -29.6 - rise, 4.6, -29.6 - rise, 7.8, -25.6 - rise, 3, -22.8 - rise, -3.6, -23 - rise,
  ], { round: 2.4 });
  pen.occlude(1.4, -26 - rise, 9, 4, 0.4);
  pen.at(2.4, -28 - rise, 0.16, () => head(pen, m, 0.6, -8, false));
}

export const YHARA_FIGURE: Figure<YharaLook> = {
  id: 'yhara',
  kind: 'friendly',
  height: 66,
  radius: 14,
  pen: LIVING_PEN,
  glow: [],
  body(pen, m, { kneeling, armed }) {
    if (kneeling) paintKneeling(pen, m, armed);
    else paintStanding(pen, m, armed);
  },
  parts: [{
    id: 'carbine',
    facings: 8,
    turns: true,
    cell: PART_LONG_CELL,
    at: (m) => [5 + m.lean * 5 - m.strike * 5 + m.wind * 2, -38 + m.crouch - m.bob],
    behind: (facing) => Math.sin(facing) < -0.3,
    paint(pen, m) {
      carbine(pen);
      cordedArm(pen, -7, 2, 13 + m.wind * 2, 1.4, 1);
    },
  }],
};
