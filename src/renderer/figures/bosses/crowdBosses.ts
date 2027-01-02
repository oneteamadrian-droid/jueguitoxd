/**
 * Bosses made of many: the ward with its beds in a circle, the woman of taut ropes, the wings of lamps of those who did
 * not come back and the bell full of voices. Pieces: `src/data/bossParts.ts`.
 */
import { FIGURE_HEX } from '../../../data/visualPalette';
import type { Material, Pen } from '../figureKit';
import { face, farSide, ragged } from '../figureParts';
import type { Motion } from '../figurePose';
import {
  bossFigure, bossLegs, bossPen, EMBER_HEX, gone, hangOf, hipOf, LAMP_HEX, LAMP_HOT_HEX, lantern, MAT, openHand,
  reaching, ripped, swayOf, toppled, trunkOf, type BossLook,
} from './bossRig';

// ---------------------------------------------------------------- La Colmena Necrótica

/** An iron cot on end, its mattress towards us and somebody still tucked in. */
function cot(pen: Pen, x: number, y: number, rot: number, m: Motion, far: boolean): void {
  const iron = far ? farSide(MAT.ironPale) : MAT.ironPale;
  const cloth = far ? farSide(MAT.sheet) : MAT.sheet;
  pen.at(x, y, rot, () => {
    pen.shape(iron, [-18, 2, -14, 2, -14, -72, -18, -72], { round: 1 });
    pen.shape(iron, [14, 2, 18, 2, 18, -72, 14, -72], { round: 1 });
    for (const by of [-68, -6]) pen.shape(iron, [-18, by, 18, by, 18, by + 4, -18, by + 4], { round: 1 });
    pen.soft(cloth, [-14, -2, -15, -34, -13, -60, 0, -63, 13, -60, 15, -34, 14, -2, 0, 1]);
    pen.oval(MAT.linen, 0, -53, 9, 6);
    pen.oval(MAT.dead, 0, -51, 5, 6);
    pen.line(FIGURE_HEX.personLine, 0.9, [-2.6, -51.4, -0.6, -51], 0.9);
    pen.line(FIGURE_HEX.personLine, 0.9, [1.2, -51, 3.2, -51.4], 0.9);
    pen.shape(cloth, [-14, -42, 14, -42, 14 + m.breath * 0.6, -4, -14 - m.breath * 0.6, -4], { round: 3 });
    for (const sy of [-32, -16]) pen.strap(FIGURE_HEX.leather, 3, [-14, sy, 14, sy]);
  });
}

function hiveArm(pen: Pen, x0: number, y0: number, x1: number, y1: number, m: Motion, i: number, sleeve: Material = MAT.sheet): void {
  const w = Math.sin(m.t * Math.PI * 2 + i * 1.9);
  const reach = m.wind * 7 + m.strike * -5;
  reaching(pen, sleeve, MAT.dead, x0, y0, x1 + w * 2.4 + Math.sign(x0) * reach, y1 + w * 2 - reach * 0.5, 7, i % 2 ? 1 : -1, 0.2 + m.wind * 0.5);
}

function paintHive(pen: Pen, m: Motion, look: BossLook): void {
  const drop = m.crouch * 0.8 + m.hurt * 4 + m.fall * 24;
  const rock = Math.sin(m.step) * 0.05 * m.stride;
  pen.at(0, drop * 0.2, m.fall * 0.18 + rock + (gone(look, 0) ? -0.1 : 0) + (gone(look, 1) ? 0.1 : 0), () => {
    const open = m.fall * 0.55 + m.strike * 0.1 - m.wind * 0.1;
    // The circle: the beds behind lean back, the ones at the sides close it.
    // Without the bed of a side, the one behind goes with it and the circle stays open.
    if (!gone(look, 1)) cot(pen, -21, -12 + drop, -0.16 - open * 0.5, m, true);
    if (!gone(look, 0)) cot(pen, 21, -12 + drop, 0.16 + open * 0.5, m, true);
    if (gone(look, 2)) pen.wire(FIGURE_HEX.noiseSteelPale, 2.2, [4, -62 + drop, 5, -84 + drop, 14, -80 + drop]);
    else {
      pen.wire(FIGURE_HEX.noiseSteelPale, 2.4, [4, -50 + drop, 5, -116 + drop]);
      pen.wire(FIGURE_HEX.noiseSteelPale, 2, [-9, -114 + drop, 19, -114 + drop]);
      for (const [x, s] of [[-8, 1], [6, 1.15], [18, 0.9]] as const) {
        pen.soft(MAT.leather, [x - 5 * s, -112 + drop, x + 5 * s, -112 + drop, x + 6 * s, -98 + drop, x, -93 + drop, x - 6 * s, -98 + drop]);
        pen.flat(FIGURE_HEX.noiseBone, [x - 3 * s, -109 + drop, x + 3 * s, -109 + drop, x + 3 * s, -105 + drop, x - 3 * s, -105 + drop], 0.6);
        pen.wire(FIGURE_HEX.noiseRust, 1.3, [x, -92 + drop, x * 0.7 + 1, -74 + drop, x * 1.5, -52 + drop]);
      }
    }
    // What is in the middle nobody has seen whole.
    pen.oval(MAT.hollow, 0, -40 + drop, 29, 24);
    if (m.fall < 0.7) for (const [x, y] of [[-6, -44], [5, -45], [-1, -34]] as const) if (look.phase > (y > -40 ? 2 : 1) || x > 0) pen.dot(LAMP_HEX, x, y + drop, 1.7, 1.4, 0.85);
    hiveArm(pen, -25, -66 + drop, -9, -46 + drop, m, 0);
    hiveArm(pen, 26, -68 + drop, 10, -49 + drop, m, 1);
    for (const [i, s] of [[1, -1], [0, 1]] as const) {
      if (gone(look, i)) {
        pen.shape(MAT.ironPale, [s * 34, -8, s * 38, -8, s * 41, -28, s * 37, -30], { round: 0.8 });
        pen.shape(MAT.hollow, [s * 14, -60 + drop, s * 33, -52 + drop, s * 30, -40 + drop, s * 42, -30 + drop, s * 30, -14 + drop, s * 12, -18 + drop], { round: 3 });
        // What was inside looks for the way out.
        hiveArm(pen, s * 14, -50 + drop, s * 44, -46 + drop, m, i + 6, MAT.dead);
        hiveArm(pen, s * 16, -32 + drop, s * 47, -16 + drop * 0.6, m, i + 8, MAT.dead);
        continue;
      }
      cot(pen, s * 45, 0, s * (0.12 + open), m, false);
      hiveArm(pen, s * 39, -42 + drop, s * 13, -36 + drop, m, i + 2, MAT.linen);
      hiveArm(pen, s * 40, -24, s * 12, -25 + drop, m, i + 4, MAT.linen);
    }
    // The sheet that ties them, wet at the hem.
    pen.shape(MAT.linen, [-33, -20 + drop * 0.6, 0, -15 + drop * 0.6, 33, -20 + drop * 0.6, 38, -3, ...ragged(36, -36, -2, 5, 8, 0), -38, -3], { round: 2 });
    for (const [x, y, r] of [[-20, -8, 5], [8, -7, 6], [25, -10, 3.4]] as const) pen.dot(FIGURE_HEX.noiseRustDark, x, y, r, r * 0.6, 0.6);
    pen.line(FIGURE_HEX.ink, 1, [-12, -14, -15, -3], 0.5);
    pen.line(FIGURE_HEX.ink, 1, [14, -14, 18, -3], 0.5);
  });
}

export const NECROTIC_HIVE_FIGURE = bossFigure({ id: 'necrotic_hive', tall: 118, size: 1.24, pen: bossPen(FIGURE_HEX.bandage, 0.25), body: paintHive });

// ---------------------------------------------------------------- La Tejedora de Mareas

const ROPE_KNOTS = [[0, -118], [-22, -106], [23, -106], [-11, -84], [12, -84], [0, -66], [-15, -46], [16, -46], [-26, -22], [27, -22], [0, -30]] as const;
const ROPES = [[0, 1], [0, 2], [1, 3], [2, 4], [1, 4], [2, 3], [3, 5], [4, 5], [5, 6], [5, 7], [6, 8], [7, 9], [6, 10], [7, 10], [8, 10], [9, 10], [3, 6], [4, 7]] as const;

function paintWeaver(pen: Pen, m: Motion, look: BossLook): void {
  const drop = m.crouch * 0.8 + m.hurt * 5 + m.fall * 40;
  const pull = m.wind * 5 - m.strike * 6 + m.breath * 1.2;
  const loose = gone(look, 2);
  const at = (i: number): readonly [number, number] => {
    const [x, y] = ROPE_KNOTS[i];
    const high = -y / 118;
    return [x * (1 + m.fall * 0.5) + Math.sin(m.step + high) * 3 * m.stride * high + m.lean * high * 26, y + drop * high];
  };
  pen.at(0, 0, m.fall * 0.35, () => {
    // Moorings: they come out of the floor and she is what is tied between them.
    for (const [i, s] of [[1, -1], [0, 1]] as const) {
      const [sx, sy] = at(i === 0 ? 2 : 1);
      if (gone(look, i)) {
        pen.wire(FIGURE_HEX.noiseBone, 3.4, [sx, sy, sx + s * 9, sy + 16 + hangOf(m) * 8, sx + s * 6, sy + 34]);
        pen.wire(FIGURE_HEX.noiseBone, 3.4, [s * 62, 0, s * 54, -9, s * 46, -3]);
        continue;
      }
      pen.wire(FIGURE_HEX.noiseBone, 4.2, [sx, sy, s * (49 + pull), -78, s * 66, 0]);
      pen.wire(FIGURE_HEX.noiseCoatBrown, 3, [sx, sy + 5, s * (43 + pull), -56, s * 56, 1]);
      openHand(pen, MAT.dead, s * (49 + pull), -80, s > 0 ? 2.2 : 0.9, 1.4, 0.85);
      openHand(pen, MAT.dead, s * (43 + pull), -57, s > 0 ? 2.6 : 0.5, 1.2, 0.9);
      pen.shape(MAT.ironDark, [s * 58, 2, s * 60, -9, s * 72, -9, s * 74, 2], { round: 1.4 });
    }
    // Skirt of loose ends that drags.
    for (let i = 0; i < 9; i++) {
      const x = -28 + i * 7;
      const [hx, hy] = at(10);
      pen.wire(i % 2 ? FIGURE_HEX.noiseBone : FIGURE_HEX.noiseCoatBrown, 2.8, [hx + x * 0.4, hy, x * 0.9 + swayOf(m), -12, x * 1.3 + swayOf(m) * 1.6, 0]);
    }
    // There is nobody inside: only the hollow with the shape of a woman.
    const [cx, cy] = at(0);
    const [lx, ly] = at(1);
    const [rx, ry] = at(2);
    const [bx, by] = at(10);
    pen.soft(MAT.hollow, [lx, ly, cx - 6, cy + 2, cx + 6, cy + 2, rx, ry, rx * 0.62, ry + 34, bx + 26, by + 4, bx, by + 12, bx - 26, by + 4, lx * 0.62, ly + 34]);
    for (const [a, b] of ROPES) {
      if (loose && (a === 5 || b === 5)) continue;
      const [ax, ay] = at(a);
      const [ex, ey] = at(b);
      pen.wire((a + b) % 3 ? FIGURE_HEX.noiseBone : FIGURE_HEX.noiseCoatBrown, 3.6, [ax, ay, ex, ey]);
    }
    if (loose) {
      const [kx, ky] = at(5);
      for (const [dx, dy] of [[-9, 14], [6, 18], [12, 9]] as const) pen.wire(FIGURE_HEX.noiseBone, 2.4, [kx + dx * 0.3, ky - 12, kx + dx, ky + dy + hangOf(m) * 6]);
    }
    // A hand on every knot. All are different.
    ROPE_KNOTS.forEach((_, i) => {
      if (i === 0 || (loose && i === 5)) return;
      const [x, y] = at(i);
      openHand(pen, i % 3 ? MAT.dead : MAT.skin, x, y, i * 1.7 + m.wind * 0.5, i === 5 ? 1.7 : 0.9 + (i % 4) * 0.13, 0.75);
    });
    // Head: a coil, with the end hanging where a face would be.
    pen.oval(MAT.brown, cx + 2, cy - 13, 13, 14);
    for (const r of [10, 7, 4]) pen.line(FIGURE_HEX.noiseBone, 1.6, Array.from({ length: 18 }, (_, i) => (i % 2 ? cy - 13 + Math.sin(((i - 1) / 16) * Math.PI * 2) * r : cx + 2 + Math.cos((i / 16) * Math.PI * 2) * r)), 0.75);
    pen.dot(FIGURE_HEX.hollow, cx + 5, cy - 12, 3.4 + look.phase * 0.7, 4.4 + look.phase * 0.7);
    if (look.phase === 3 && m.fall < 0.6) pen.dot(LAMP_HEX, cx + 5.4, cy - 12, 1.5, 2);
    pen.wire(FIGURE_HEX.noiseBone, 2.6, [cx - 8, cy - 8, cx - 15 + hangOf(m) * 6, cy + 8, cx - 13 + hangOf(m) * 12, cy + 24]);
  });
}

export const RIFT_WEAVER_BOSS_FIGURE = bossFigure({ id: 'rift_weaver', tall: 146, size: 1.24, pen: bossPen(FIGURE_HEX.noiseBone, 0.35), body: paintWeaver });

// ---------------------------------------------------------------- La Serafín de Ceniza

const WING = [[14, -34, 0.75], [28, -40, 0.95], [44, -34, 1.1], [58, -20, 1], [66, 0, 0.85]] as const;

function wing(pen: Pen, m: Motion, look: BossLook, s: 1 | -1, broken: boolean, back: number): void {
  const flap = (Math.sin(m.step) * 0.1 * m.stride + m.breath * 0.05 + m.wind * 0.42 - m.strike * 0.4 - m.fall * 0.75) * -s;
  const iron = s < 0 ? farSide(MAT.ironDark) : MAT.ironDark;
  pen.at(s * 9 + m.kneel * 14, back, flap, () => {
    if (broken) {
      pen.shape(iron, [0, -4, s * 17, -20, s * 21, -15, s * 14, -9, s * 16, -4, s * 3, 5], { round: 0.8 });
      pen.wire(FIGURE_HEX.noiseSteelPale, 1.8, [s * 15, -14, s * 22, 0, s * 18, 12]);
      return;
    }
    // Poles of a street, folded like the bones of a wing.
    pen.shape(iron, [0, -3, s * 16, -40, s * 21, -39, s * 6, 3], { round: 1.4 });
    pen.shape(iron, [s * 15, -41, s * 48, -45, s * 49, -40, s * 17, -35], { round: 1.4 });
    pen.shape(iron, [s * 46, -46, s * 51, -44, s * 73, -8, s * 68, -7], { round: 1.4 });
    pen.wire(FIGURE_HEX.noiseSteelPale, 1.3, [s * 4, 0, s * 30, -14, s * 68, -8]);
    WING.forEach(([x, y, k], i) => lantern(pen, s * x, y, k, m.fall < 0.65 && (s > 0 || i % 2 === 0 || look.phase === 3) && (s > 0 ? i : i + WING.length) >= (look.dark ?? 0), hangOf(m) * 1.4 - flap));
  });
}

function flare(pen: Pen, m: Motion): void {
  const push = m.strike * 8 - m.wind * 7;
  reaching(pen, MAT.brown, MAT.leather, -7, 0, 15 + push, 0, 8, 1, 0.9);
  pen.shape(MAT.ember, [17 + push, -3, 32 + push, -3, 32 + push, 3, 17 + push, 3], { round: 1 });
  pen.shape(MAT.bone, [30 + push, -3.6, 35 + push, -3.6, 35 + push, 3.6, 30 + push, 3.6], { round: 0.8 });
  if (m.wind > 0) pen.dot(LAMP_HOT_HEX, 37 + push, 0, 2 + m.wind * 1.6);
}

function paintSeraph(pen: Pen, m: Motion, look: BossLook): void {
  const hipY = hipOf(m, -32);
  const sway = swayOf(m);
  toppled(pen, m, -0.78, () => {
    wing(pen, m, look, -1, gone(look, 1), m.kneel ? hipY - 50 : -86);
    bossLegs(pen, m, { hipY, spread: 7, width: 10, boots: 1.35, cloth: MAT.brown, shoe: MAT.leather });
    pen.at(0, hipY, trunkOf(m), () => {
      // A watchman's coat, scorched from below, and the harness that holds the street up.
      pen.shape(MAT.olive, [-15, -48, 15, -48, 15, -14, 21 + sway, 15, ...ragged(19 + sway, -17 + sway, 17, 7, 6, sway), -20 + sway, 14, -15, -14], { round: 3 });
      pen.line(FIGURE_HEX.ink, 1.2, [3, -46, 4, -8, 6 + sway * 0.6, 17], 0.65);
      for (const [x, y] of [[-12, 13], [11, 9], [0, 17]] as const) pen.dot(FIGURE_HEX.hollow, x + sway, y, 3.4, 4.4, 0.75);
      pen.strap(FIGURE_HEX.leather, 4, [-13, -46, 12, -14]);
      pen.strap(FIGURE_HEX.leather, 4, [14, -46, -11, -14]);
      pen.strap(FIGURE_HEX.leather, 4.4, [-15, -12, 15, -12]);
      pen.oval(MAT.brass, 0.6, -30, 4, 4);
      // Names on tin tags, one for each lamp.
      for (let i = 0; i < 5; i++) pen.shape(MAT.ironPale, [-11 + i * 5, -9 + (i % 2), -8 + i * 5, -9 + (i % 2), -8 + i * 5, -3 + (i % 2), -11 + i * 5, -3 + (i % 2)], { round: 0.6 });
      if (look.phase >= 2) pen.line(EMBER_HEX, 1.8, [-13, 8, -8, 0, -10, -6], 0.9);
      if (look.phase === 3) pen.line(EMBER_HEX, 1.8, [14, 10, 10, 1, 13, -8], 0.9);
      reaching(pen, farSide(MAT.brown), MAT.leather, -12, -42, -18, -10, 8, 1, 0.8);
      pen.shape(MAT.olive, [-12, -46, 12, -46, 9, -55, -9, -55], { round: 2.4 });
      face(pen, 2 + m.lean * 5, -63, 8.4, { skin: MAT.skin, line: FIGURE_HEX.personLine, pain: Math.max(m.hurt, m.recoil), eyes: m.fall > 0.6 ? 'closed' : 'open' });
      pen.soft(MAT.leather, [-8, -56, -10, -68, -4, -76, 7, -76, 13, -70, 12, -67, 2, -69, -4, -64, -4, -56]);
      pen.strap(FIGURE_HEX.bloodOld, 2, [-7, -58, 9, -55]);
      if (gone(look, 2)) reaching(pen, MAT.brown, MAT.dead, 9, -42, 5, -20, 8, 1, 1);
      else if (m.fall > 0.35) pen.at(9, -36, 0.8, () => flare(pen, m));
    });
    wing(pen, m, look, 1, gone(look, 0), m.kneel ? hipY - 50 : -86);
  });
}

export const CINDER_SERAPH_FIGURE = bossFigure({
  id: 'cinder_seraph', hip: -32, tall: 134, size: 1.2, pen: bossPen(FIGURE_HEX.hairAsh, 0.3), body: paintSeraph,
  arm: { at: (m) => [9 + m.lean * 10, -71 + m.crouch * 1.1 + m.hurt * 4], paint: (pen, m, look) => { if (!gone(look, 2)) flare(pen, m); } },
});

// ---------------------------------------------------------------- La Matriarca de la Plaga

/** Mouth of a horn that opens towards +x, `r` is its radius. */
function horn(pen: Pen, x0: number, x1: number, r: number, metal: Material, deep: boolean): void {
  pen.shape(metal, [x0, -r * 0.28, x1 - r * 0.5, -r * 0.42, x1, -r, x1, r, x1 - r * 0.5, r * 0.42, x0, r * 0.28], { round: 2 });
  pen.oval(metal, x1, 0, r * 0.36, r);
  pen.oval(MAT.hollow, x1 + 0.6, 0, r * 0.22, r * 0.78, 0.8);
  // Teeth where the sound comes out.
  if (deep) for (const y of [-0.5, -0.17, 0.17, 0.5]) pen.shape(MAT.bone, [x1 - 1, y * r - 1.6, x1 + 2.4, y * r - 1.4, x1 + 2.4, y * r + 1.4, x1 - 1, y * r + 1.6], { round: 0.6 });
}

function bigHorn(pen: Pen, m: Motion): void {
  const push = m.strike * 12 - m.wind * 8;
  pen.shape(MAT.bronze, [-11, -7, 14, -6, 14, 6, -11, 7], { round: 3 });
  horn(pen, 8, 44 + push, 19 + m.wind * 3 + m.strike * 4, MAT.brass, true);
  pen.strap(FIGURE_HEX.noiseRustDark, 3, [16, -7, 16, 7]);
}

function paintMatriarch(pen: Pen, m: Motion, look: BossLook): void {
  const lift = m.crouch * 0.8 + m.hurt * 4 - m.bob * 0.7;
  const swell = m.breath * 1.6 + m.wind * 5 - m.strike * 3;
  toppled(pen, m, 0.95, () => {
    // It comes on its hands: the ones that carried it to the square.
    for (const [x, turn] of [[-32, 0], [-16, 2.2], [2, 4.1], [19, 1.2], [34, 3.1]] as const) {
      const dx = Math.cos(m.step + turn) * 5 * m.stride;
      const dy = -Math.max(0, Math.sin(m.step + turn)) * 5 * m.stride;
      reaching(pen, MAT.coat, MAT.dead, x * 0.9, -20 + lift, x + dx, -4 + dy, 8, x < 0 ? 1 : -1, 0.1);
    }
    pen.at(0, lift, trunkOf(m) * 0.6 + Math.sin(m.step) * 0.03 * m.stride, () => {
      // Organ of pipes on the crown, each one with its mouth.
      if (gone(look, 1)) for (const x of [-15, -3, 9]) ripped(pen, x, -96, 5, 6);
      else for (const [x, len, r, lean] of [[-20, 24, 6, -0.5], [-10, 36, 7, -0.22], [1, 44, 8, 0], [12, 33, 7, 0.24], [20, 22, 6, 0.52]] as const) {
        pen.at(x * 0.8, -90, lean - Math.PI / 2, () => horn(pen, 0, len + swell * 0.5, r, x % 2 ? farSide(MAT.brass) : MAT.brass, false));
      }
      // The bell.
      pen.shape(MAT.bronze, [-20, -96, 18, -96, 27 + swell * 0.4, -72, 32 + swell, -36, 45 + swell, -14, -45 - swell, -14, -33 - swell, -36, -28 - swell * 0.4, -72], { round: 6 });
      for (const [y, w] of [[-82, 24], [-26, 38]] as const) pen.strap(FIGURE_HEX.brass, 3.4, [-w - swell * 0.6, y, w + swell * 0.6, y]);
      for (const x of [-34, -17, 0, 17, 34]) pen.dot(FIGURE_HEX.noiseRustDark, x, -18, 3, 2.2, 0.8);
      // Faces pressed from the inside.
      for (const [x, y, k, on] of [[-15, -62, 1, 1], [9, -68, 0.9, 1], [-22, -42, 0.8, 2], [21, -52, 0.85, 3]] as const) {
        if (look.phase < on) continue;
        pen.dot(MAT.bronze.light, x, y, 7 * k, 9 * k, 0.55);
        pen.dot(FIGURE_HEX.hollow, x - 2.4 * k, y - 2 * k, 1.5 * k, 2 * k, 0.9);
        pen.dot(FIGURE_HEX.hollow, x + 2.6 * k, y - 2 * k, 1.5 * k, 2 * k, 0.9);
        pen.dot(FIGURE_HEX.hollow, x, y + 4 * k, 2 * k, (2.4 + m.strike * 2 + m.wind * 1.6) * k, 0.9);
      }
      if (gone(look, 2)) {
        pen.shape(MAT.hollow, [-12, -51, 13, -51, 15, -30, -14, -30], { round: 2 });
        reaching(pen, MAT.coat, MAT.dead, -3, -34, -15, -20, 6, -1);
        reaching(pen, MAT.coat, MAT.dead, 5, -34, 18, -18, 6, 1);
      } else {
        pen.shape(MAT.black, [-13, -53, 14, -53, 16, -29, -15, -29], { round: 3 });
        for (const y of [-49, -44, -39, -34]) pen.line(FIGURE_HEX.brass, 1.6, [-11, y, 12, y], 0.85);
      }
      if (gone(look, 0)) ripped(pen, 25, -58, 8, 9);
      else if (m.fall > 0.35) pen.at(24, -56, 0.8, () => bigHorn(pen, m));
    });
  });
}

export const BLIGHT_MATRIARCH_FIGURE = bossFigure({
  id: 'blight_matriarch', tall: 138, size: 1.2, pen: bossPen(FIGURE_HEX.brass, 0.22), body: paintMatriarch,
  arm: { at: (m) => [23 + m.lean * 8, -64 + m.crouch * 0.8 + m.hurt * 4], paint: (pen, m, look) => { if (!gone(look, 0)) bigHorn(pen, m); } },
});
