/** Noise of Act 1 that was a post of the wall: fencer, watchman, gate lancer, shield wall, runner and door. */
import { FIGURE_HEX } from '../../data/visualPalette';
import { FIGURE_HEAVY_CELL, PART_LONG_CELL, type Figure } from '../atlas/figureBodies';
import type { Material, Pen } from './figureKit';
import { arm, boot, farSide, leg, orbitOf, pouch, ragged, slabCorners, type Orbit } from './figureParts';
import type { Motion } from './figurePose';
import { hollow, lens, NOISE, NOISE_GLOW, NOISE_PEN, slit, stutter, tape, unspool } from './noiseKit';

const base = { pen: NOISE_PEN, glow: NOISE_GLOW } as const;
const upwards = (facing: number): boolean => Math.sin(facing) < -0.45;
const sway = (m: Motion): number => m.breath * 0.8 + Math.sin(m.step) * 2.2 * m.stride;

/** Fencing drill of the yard: a low wedge behind one padded shoulder. */
export const FEINTER: Figure<null> = {
  ...base,
  id: 'feinter',
  height: 53,
  radius: 19,
  body(pen, m) {
    const s = sway(m);
    // The coat empties out and the helmet lands on top of it.
    const flat = m.fall;
    const down = m.crouch + flat * 13 - m.bob;
    if (flat < 0.35) {
      leg(pen, m, 1, NOISE.coat, NOISE.dark, { hipX: -5, hipY: -19 + down, footX: -16, width: 8, reach: 8, bootSize: 1.1 });
      leg(pen, m, 0, NOISE.coat, NOISE.dark, { hipX: 4, hipY: -18 + down, footX: 12, width: 9, reach: 8, bootSize: 1.15, knee: NOISE.steel });
    }
    pen.at(-1, -18 + down, 0.3 + m.lean - m.wind * 0.35, () => {
      // Coat tails, torn by the same lunge a thousand times.
      pen.shape(NOISE.coat, [-9, -16, 8, -8, ...ragged(12, -23, 5 + flat * 8, 9, 5, -4 - s * 1.4), -17 - s, -6], { round: 1 });
      pen.line(FIGURE_HEX.ink, 0.9, [-9, -4, -15 - s, 10], 0.6);
      pen.line(FIGURE_HEX.ink, 0.9, [0, -4, -3 - s, 10], 0.6);
      pen.shape(NOISE.olive, [-13, -21, 3, -25, 13, -16, 11, 1, -9, 3], { round: 3 });
      pen.occlude(-2, 2, 15, 6, 0.7);
      pen.strap(FIGURE_HEX.noiseRustDark, 2.8, [-9.6, -1, 11, -2]);
      pouch(pen, NOISE.brown, -8.6, 0, 5.4, 6);
      if (m.hurt === 0) tape(pen, -11, -9, 17, 3 + s);
    }, false, 1 - flat * 0.55);
    // Helmet: a wedge with nobody under it.
    pen.at(9 + m.lean * 14 - m.wind * 9 + flat * 4, -41 + down * 1.35 + flat * 13, 0.12 + m.lean * 0.6 - flat * 0.9, () => {
      hollow(pen, [-8, -1, 6, 0, 5, 7, -7, 7]);
      pen.shape(NOISE.pale, [-10.5, -1, -8.5, -8.5, -1, -12, 7, -8.8, 18, 0.6, 7.6, 3.6, -8, 4], { round: 2 });
      pen.shape(NOISE.steel, [-9.4, -7, -1.4, -12.6, 5, -10.4, -2, -8, -8, -3.6], { round: 1 });
      pen.line(FIGURE_HEX.ink, 0.9, [8, -7.4, 8.4, 3], 0.7);
      slit(pen, m, 5.6, -2, 9, 1.8, 0.16);
      pen.rivets(FIGURE_HEX.noiseBone, [-6.6, 1.2, -3, 1.6]);
    });
    // The padded shoulder that goes first, with the mark where the instructor hits.
    pen.at(3 + m.lean * 6 - m.wind * 7, -30 + down * 1.2 + flat * 9, 0.2 + m.lean + flat * 0.6, () => {
      if (m.hurt > 0) pen.shape(NOISE.rustDark, [-8, -7, 4, -9, 9, 0, 3, 7, -7, 6], { round: 2.4 });
      else {
        pen.shape(NOISE.bone, [-10, -7, 2, -12, 12, -5, 12, 6, 2, 10, -9, 7], { round: 4 });
        for (const x of [-5, 0.5, 6]) pen.line(FIGURE_HEX.ink, 0.7, [x, -9 + Math.abs(x) * 0.2, x + 1.2, 8 - Math.abs(x) * 0.2], 0.5);
        pen.line(FIGURE_HEX.noiseRustDark, 1.7, [-2.6, -4, 5, 4], 0.9);
        pen.line(FIGURE_HEX.noiseRustDark, 1.7, [5, -4.6, -2.4, 4.4], 0.9);
      }
    });
    stutter(pen, m, 53, 1);
    if (flat > 0.3) {
      pen.at(22, 0, -1.15, () => sabre(pen));
      unspool(pen, flat * 0.25, 50, 9, 8);
    }
  },
  parts: [{
    id: 'sabre',
    facings: 12,
    turns: true,
    at: (m) => [6 + m.lean * 8 - m.wind * 9 + m.strike * 7, -29 + m.crouch * 1.1 - m.bob],
    behind: upwards,
    paint(pen, m) {
      pen.at(0, 0, -m.wind * 0.95 + m.strike * 0.1, () => {
        arm(pen, NOISE.olive, NOISE.brown, -2, 0, 14, 3, 1, 8);
        pen.at(14, 3, 0, () => sabre(pen));
      });
    },
  }],
};

function sabre(pen: Pen): void {
  pen.shape(NOISE.pale, [1, -1.7, 13, -2.6, 23, -1.2, 28, 2.4, 20, 1.6, 11, 1.4, 1, 1.7], { round: 0.6 });
  pen.line('#ffffff', 0.6, [4, -1, 14, -1.6, 23, -0.2], 0.35);
  pen.soft(NOISE.rust, [-2, -4.6, 3, -4, 4.2, 0, 3, 4.4, -2, 4.6, 0, 0]);
}

/** Tower marksman: a thin sentry box on stilts and an arm that is all rifle. */
export const SNIPER: Figure<null> = {
  ...base,
  id: 'sniper',
  height: 60,
  radius: 17,
  cell: FIGURE_HEAVY_CELL,
  body(pen, m) {
    const s = sway(m);
    const down = m.crouch * 1.4 - m.bob;
    pen.at(0, 0, -m.fall * 1.42, () => {
      for (const [side, hip, foot] of [[1, 3, 9], [0, -3, -8]] as const) {
        const step = Math.cos(m.step + side * Math.PI) * 6 * m.stride;
        const lift = Math.max(0, Math.sin(m.step + side * Math.PI)) * 5 * m.stride;
        const metal = side ? farSide(NOISE.steel) : NOISE.steel;
        pen.limb(metal, [hip, -24 + down, foot * 0.4 + step * 0.4 - 3, -12 + down * 0.5 - lift, foot + step, -1.5 - lift], 4.6, 3);
        pen.shape(metal, [foot + step - 4.4, -lift - 2.4, foot + step + 5, -lift - 1.6, foot + step + 6.4, 0.8 - lift, foot + step - 5, 0.8 - lift], { round: 1 });
      }
      pen.at(0, -22 + down, m.lean * 0.6 - m.wind * 0.05, () => {
        // Watch cloak hung on nothing.
        const flare = m.wind * 4;
        pen.shape(NOISE.blue, [-7, -27, 6, -28, 9.6, -14, 10 + flare, 3, ...ragged(12 + flare, -13 - flare, 4, 8, 4, s * 1.4), -10, -12], { round: 1.4 });
        pen.line(FIGURE_HEX.ink, 0.9, [-3, -24, -5, 6], 0.65);
        pen.line(FIGURE_HEX.ink, 0.9, [3, -24, 4.6 + s * 0.4, 7], 0.65);
        pen.line(NOISE.blue.light, 0.8, [-5.4, -22, -8.6, 2], 0.5);
        if (m.hurt > 0) hollow(pen, [-4, -14, 4, -16, 5, -6, -2, -4]);
        else for (const [x, y] of [[-8, -6], [6, -2], [-6, -18]] as const) pen.shape(NOISE.olive, [x - 3, y, x + 3.4, y - 1, x + 2, y + 6 + s * 0.4, x - 1.6, y + 5], { round: 0.6, ink: 0.7 });
        // Battlement for a collar: he became the tower.
        pen.shape(NOISE.rust, [-9.5, -34, -5.4, -34, -5.4, -31, -1.6, -31, -1.6, -34.6, 2.6, -34.6, 2.6, -31.4, 6, -31.4, 6, -34.6, 10, -34.6, 9, -24, -8, -23.4], { round: 0.7 });
        pen.occlude(1, -22, 10, 4, 0.6);
        // Lens box.
        pen.shape(NOISE.steel, [-5, -42.4, 7, -43.4, 8.4, -33.4, -4, -32], { round: 1.6 });
        pen.shape(NOISE.dark, [-7.4, -44, 6, -46, 9.6, -43, -5, -41], { round: 0.8 });
        lens(pen, m, 4.6, -37.4, 3.9);
        tape(pen, -7, -28, 20, 2 + s);
      });
      stutter(pen, m, 58, 2);
      if (m.fall > 0.2) pen.at(4, -36, 0.5, () => longRifle(pen, m));
    });
  },
  parts: [{
    id: 'rifle',
    facings: 12,
    turns: true,
    cell: PART_LONG_CELL,
    at: (m) => [2 - m.strike * 7 + m.wind * 3, -37 + m.crouch * 1.4 - m.bob],
    behind: upwards,
    paint(pen, m) {
      const shake = m.wind > 0.8 ? 0.012 : 0;
      pen.at(0, 0, shake, () => {
        longRifle(pen, m);
        arm(pen, NOISE.blue, NOISE.brown, 0, 0, 20 + m.wind * 4, 2.4, 1, 6.4);
      });
    },
  }],
};

function longRifle(pen: Pen, m: Motion): void {
  const reach = 41 + m.wind * 6;
  pen.shape(NOISE.brown, [-13, -1, -4, -3, 8, -2.4, 8, 2.6, -3, 3, -13, 6], { round: 1.4 });
  pen.shape(NOISE.steel, [6, -2.6, 24, -2.4, 24, 2, 6, 2.6], { round: 0.8 });
  pen.shape(NOISE.pale, [22, -1.5, reach, -1.3, reach, 1.1, 22, 1.4], { round: 0.4 });
  pen.shape(NOISE.dark, [reach - 1, -2.6, reach + 7, -2.4, reach + 7, 2.2, reach - 1, 2.4], { round: 0.6 });
  pen.shape(NOISE.dark, [9, -6.4, 19, -6.2, 19, -3, 9, -3], { round: 1 });
  pen.dot(FIGURE_HEX.noiseSlit, 18.6, -4.6, 0.9 + m.wind * 0.7);
  pen.strap(FIGURE_HEX.noiseBone, 1.8, [13, -2.4, 14, 2.4]);
}

/** The charge that cleared the gate: an arrow lying down. It does not know how to turn. */
export const LANCER: Figure<null> = {
  ...base,
  id: 'lancer',
  height: 50,
  radius: 19,
  body(pen, m) {
    const s = sway(m);
    const nose = m.fall;
    const down = m.crouch + nose * 12 - m.bob;
    if (nose < 0.6) {
      leg(pen, m, 1, NOISE.dark, NOISE.rustDark, { hipX: -7, hipY: -17 + down, footX: -20 + m.wind * 4, width: 9, reach: 10, bootSize: 1.15 });
      leg(pen, m, 0, NOISE.dark, NOISE.rustDark, { hipX: 1, hipY: -17 + down, footX: 4, width: 10, reach: 10, bootSize: 1.2, knee: NOISE.rust });
    }
    pen.at(0, -20 + down, m.lean * 0.5 - m.wind * 0.32 + nose * 0.42, () => {
      // Gate plates bolted on the back, like the feathers of a dart.
      const fins = [[-30, -9, 4], [-29, -17, 3], [-23, -25, 1]] as const;
      fins.forEach(([x, y, lift], i) => {
        if (m.hurt > 0 && i === 1) return;
        const w = m.wind * 3 * (i - 0.4);
        pen.shape(i % 2 ? NOISE.rust : NOISE.steel, [-3, -14 - lift, 2, -6, -14, y + 11 - w * 0.4, x, y - w, x + 9, y - 1.6 - w], { round: 0.8 });
        pen.rivets(FIGURE_HEX.noiseBone, [x + 9, y + 1.4 - w], 0.8);
      });
      pen.wire(FIGURE_HEX.noiseSteel, 1.6, [-10, 2, -17 - s, 7, -24 - s * 1.6, 12]);
      pen.shape(NOISE.brown, [-14, -13, 0, -22, 13, -16, 14, -3, 2, 4, -12, 4], { round: 3.4 });
      pen.occlude(-2, 4, 14, 6, 0.7);
      pen.strap(FIGURE_HEX.noiseRustDark, 3, [-12, 0, 12, -4]);
      pen.shape(NOISE.steel, [-7, -19, 4, -26, 15, -20, 14, -10, 3, -7, -6, -10], { round: 2.6 });
      pen.line(FIGURE_HEX.ink, 0.9, [-4, -14, 14, -15], 0.6);
      // Plough helmet, sunk between the shoulders.
      pen.at(12, -17, m.lean * 0.4, () => {
        hollow(pen, [-6, -4, 6, -2, 4, 8, -5, 7]);
        pen.shape(NOISE.pale, [-9, -3, -5, -12, 4, -13, 15, -2, 22, 7, 8, 8, -4, 7], { round: 1.4 });
        pen.shape(NOISE.rust, [-4, -12.6, 3, -16.6, 18, 2, 22.4, 7.4, 15, 3.6, 4, -8], { round: 0.8 });
        slit(pen, m, 5.6, 1.4, 10, 1.7, 0.42);
      });
      tape(pen, -12, -4, 15, 4 + s);
    });
    stutter(pen, m, 48, 3);
    if (nose > 0.15) {
      pen.at(6, -7 + nose * 3, 0.12, () => lance(pen, -20, 16));
      pen.at(33 + nose * 6, -3, 0.5, () => lance(pen, -6, 12, true));
    }
  },
  parts: [{
    id: 'lance',
    facings: 12,
    turns: true,
    cell: PART_LONG_CELL,
    at: (m) => [3 - m.wind * 11 + m.strike * 8, -21 + m.crouch - m.bob],
    behind: upwards,
    paint(pen) {
      lance(pen, -18, 38, true);
      arm(pen, NOISE.steel, NOISE.brown, -5, -5, 9, 1, 1, 8.4);
      pen.shape(NOISE.rust, [10, -6, 15, -8.6, 18, 0, 15, 8.6, 10, 6], { round: 1.6 });
    },
  }],
};

/** Bolt of the gate used as a lance. */
function lance(pen: Pen, from: number, to: number, tip = false): void {
  pen.shape(NOISE.rustDark, [from, -2.1, to - 8, -2.1, to - 8, 2.1, from, 2.1], { round: 0.8 });
  for (let x = from + 6; x < to - 12; x += 11) pen.strap(FIGURE_HEX.noiseSteelPale, 1.8, [x, -2, x, 2]);
  if (!tip) return;
  pen.shape(NOISE.pale, [to - 12, -4.4, to - 7, -5.6, to + 8, 0, to - 7, 5.6, to - 12, 4.4], { round: 0.8 });
  pen.line(FIGURE_HEX.ink, 0.8, [to - 11, 0, to + 4, 0], 0.6);
}

/** Point of a slab by its own coordinates: u across, v down. */
function onSlab(c: readonly number[]): (u: number, v: number) => readonly [number, number] {
  return (u, v) => {
    const top = c[1] + (c[3] - c[1]) * u;
    const bottom = c[7] + (c[5] - c[7]) * u;
    return [c[0] + (c[2] - c[0]) * u, top + (bottom - top) * v];
  };
}

function slabSide(pen: Pen, m: Material, o: Orbit, c: readonly number[], depth: number): void {
  const side = Math.sign(o.x || 1) * (1 - o.open) * depth;
  if (Math.abs(side) > 0.6) pen.shape(farSide(m), [c[0] - side, c[1] + 1, c[2] - side, c[3] + 1, c[4] - side, c[5] - 1, c[6] - side, c[7] - 1], { round: 2 });
}

/** Three soldiers taking turns behind one shield: a block with six feet. */
export const BULWARK: Figure<null> = {
  ...base,
  id: 'bulwark',
  height: 70,
  radius: 25,
  cell: FIGURE_HEAVY_CELL,
  body(pen, m) {
    const s = sway(m);
    const down = m.crouch * 0.8 - m.bob * 0.7;
    const three = [[-21, -1, NOISE.blue], [20, 1.5, NOISE.brown], [-1, -6, NOISE.olive]] as const;
    for (let i = 0; i < 6; i++) {
      const x = -27 + i * 10.4;
      const phase = m.step + (i % 2) * Math.PI + (i > 2 ? 0.8 : 0);
      const fx = x + Math.cos(phase) * 4.5 * m.stride + m.fall * (i - 2.5) * 3;
      const fy = -Math.max(0, Math.sin(phase)) * 4 * m.stride;
      pen.limb(NOISE.coat, [x * 0.86, -20 + down + m.fall * 14, fx, fy - 5], 9, 7);
      boot(pen, i % 2 ? NOISE.rustDark : NOISE.dark, fx, fy, 1.05);
    }
    three.forEach(([x, dy, cloth], i) => {
      // They fall one to each side; the one in the middle just sits.
      const out = m.fall * (i === 0 ? -1.1 : i === 1 ? 1.1 : 0);
      const y = -18 + down + dy + m.fall * (i === 2 ? 16 : 13);
      pen.at(x + out * 9 + m.lean * 9, y, out + m.lean * 0.6, () => {
        const jolt = m.pose === 'idle' && i === 1 ? m.twitch * 1.5 : 0;
        pen.shape(cloth, [-14, -22, -6, -33, 7, -33, 15, -22, 14, 4, -13, 4], { round: 4 });
        pen.strap(FIGURE_HEX.noiseRustDark, 2.8, [-9, -30, 9, -4]);
        pen.shape(NOISE.steel, [-17, -21, -11, -31, -2, -30, -5, -19, -14, -15], { round: 3 });
        if (!(m.hurt > 0 && i === 0)) pen.shape(NOISE.steel, [17, -21, 11, -31, 2, -30, 5, -19, 14, -15], { round: 3 });
        pen.rivets(FIGURE_HEX.noiseBone, [-12, -24, 12, -24]);
        hollow(pen, [-7, -38 + jolt, 8, -38 + jolt, 6, -27, -5, -27]);
        // Kettle helmets, one per man, none of them full.
        pen.shape(i === 2 ? NOISE.pale : NOISE.rust, [-12.6, -36 + jolt, -8, -39 + jolt, -6.4, -45 + jolt, 1, -48 + jolt, 8, -44.6 + jolt, 10, -39 + jolt, 14.4, -36 + jolt, 1, -33.6 + jolt], { round: 1.8 });
        slit(pen, m, 2.4, -34.4 + jolt, 8, 1.5);
        pen.occlude(0, -27, 12, 5, 0.6);
      });
    });
    if (m.hurt === 0 && m.fall < 0.3) pen.at(-31, -34 + down, -1.68, () => lance(pen, -24, 32, true));
    tape(pen, -30, -26 + down, 20, 3 + s);
    stutter(pen, m, 68, 4);
    // The shield they shared lies on top of them.
    if (m.fall > 0) pen.at(6 + m.fall * 6, -2, 0.12 * m.fall, () => wallShield(pen, m, 1.2, 1 - m.fall * 0.62));
  },
  parts: [{
    id: 'wall',
    facings: 8,
    cell: PART_LONG_CELL,
    at: (m, facing) => {
      const o = orbitOf(facing, 21, 7);
      return [Math.abs(o.x) + m.strike * 7 - m.wind * 3, o.y + 1 - m.bob * 0.4 - m.wind * 7];
    },
    behind: (facing) => Math.sin(facing) < -0.3,
    paint: (pen, m, _look, facing) => wallShield(pen, m, facing, 1),
  }],
};

function wallShield(pen: Pen, m: Motion, facing: number, tall: number): void {
  const o = orbitOf(facing, 1, 1, 0.52);
  const c = slabCorners(o, 68, 47 * tall);
  const at = onSlab(c);
  slabSide(pen, NOISE.steel, o, c, 8);
  // Teeth to bite the floor.
  for (const u of [0.12, 0.37, 0.63, 0.88]) {
    const [x, y] = at(u, 1);
    pen.shape(NOISE.rustDark, [x - 4, y - 5, x + 4, y - 5, x, y + 4], { round: 0.6 });
  }
  pen.shape(o.inside ? NOISE.dark : NOISE.steel, c, { round: 2.6 });
  if (o.inside) {
    for (const v of [0.3, 0.62]) pen.strap(FIGURE_HEX.noiseRust, 3.4, [...at(0.12, v), ...at(0.88, v)]);
    return;
  }
  // Plates of three different shields, riveted together.
  const quad = (u0: number, v0: number, u1: number, v1: number): number[] => [...at(u0, v0), ...at(u1, v0), ...at(u1, v1), ...at(u0, v1)];
  pen.shape(NOISE.rust, quad(0.03, 0.05, 0.33, 0.93), { round: 1.4 });
  pen.shape(NOISE.pale, quad(0.35, -0.05, 0.66, 0.72), { round: 1.4 });
  if (m.hurt > 0) hollow(pen, quad(0.7, 0.05, 1, 0.42));
  else pen.shape(NOISE.steel, quad(0.68, 0.05, 0.97, 0.6), { round: 1.4 });
  pen.shape(NOISE.rustDark, quad(0.5, 0.64, 0.97, 0.93), { round: 1.4 });
  pen.flat(FIGURE_HEX.noiseBone, quad(0.4, 0.3, 0.61, 0.37), 0.75);
  pen.flat(FIGURE_HEX.noiseBone, quad(0.4, 0.44, 0.55, 0.51), 0.6);
  slit(pen, m, ...at(0.505, 0.12), 13 * o.open, 1.6, o.slope * -0.08);
  const r: number[] = [];
  for (const u of [0.07, 0.29, 0.4, 0.62, 0.72, 0.93]) r.push(...at(u, 0.1), ...at(u, 0.88));
  pen.rivets(FIGURE_HEX.noiseBone, r, 0.95);
  for (const [u, v] of [[0.17, 0.4], [0.8, 0.77], [0.24, 0.7]] as const) {
    const [x, y] = at(u, v);
    pen.dot(FIGURE_HEX.hollow, x, y, 2.2 * o.open, 2, 0.9);
    pen.line(NOISE.steel.edge, 0.7, [x - 2.4, y - 1.6, x + 0.4, y - 2.6], 0.8);
  }
}

/** The runner who crossed the yard under fire: a broken line with a satchel. */
export const ZIGZAG: Figure<null> = {
  ...base,
  id: 'zigzag',
  height: 45,
  radius: 16,
  body(pen, m) {
    const s = sway(m);
    const down = m.crouch * 0.8 - m.bob * 1.2;
    const cut = m.fall;
    const back = m.wind * 6;
    leg(pen, m, 1, NOISE.blue, NOISE.dark, { hipX: -9, hipY: -16 + down, footX: -21, width: 6.6, reach: 11, bootSize: 0.95 });
    leg(pen, m, 0, NOISE.blue, NOISE.dark, { hipX: -7, hipY: -16 + down, footX: 12 - back, width: 7.4, reach: 11, bootSize: 1, knee: NOISE.steel });
    // Papers that never arrive.
    [[-15, -23, 0.2], [-23, -30, -0.5], [-27, -17, 0.7]].forEach(([x, y, r], i) => {
      if (m.hurt > 0 && i === 1) return;
      const fly = s * (0.8 + i * 0.4) + cut * (i + 1) * 5;
      pen.at(x - fly, y - i + down * 0.6 - cut * 7, r + s * 0.1, () => {
        pen.shape(NOISE.paper, [-5, -3, 4, -4, 5, 2.6, -4, 3.6], { round: 0.5, ink: 0.8 });
        pen.line(FIGURE_HEX.noiseSteelDark, 0.6, [-3, -1, 3, -1.6], 0.8);
        pen.line(FIGURE_HEX.noiseSteelDark, 0.6, [-3, 1.2, 2, 0.8], 0.8);
      });
    });
    pen.at(-9, -15 + down, m.lean * 1.2 - m.wind * 0.4, () => {
      // Hip, chest and helmet go each to a different side.
      pen.shape(NOISE.blue, [-6, 3, -7, -6, 8, -20, 19, -21, 20, -11, 8, -1, 5, 4], { round: 2.4 });
      pen.strap(FIGURE_HEX.noiseRust, 2.4, [-3, -5, 17, -11]);
      pen.occlude(3, -5, 9, 6, 0.55);
      arm(pen, NOISE.blue, NOISE.brown, 15, -16, 29 + m.strike * 4, -9 + s * 0.8, -1, 6);
      pen.at(29 + m.strike * 4, -9 + s * 0.8, -0.3, () => {
        pen.shape(NOISE.rust, [-4, -2.6, 9, -2.6, 9, 2.6, -4, 2.6], { round: 1.4 });
        pen.shape(NOISE.steel, [7, -3.4, 10.4, -3.4, 10.4, 3.4, 7, 3.4], { round: 0.8 });
      });
      pen.shape(NOISE.steel, [7, -19, 14, -26, 22, -21, 18, -13, 10, -13], { round: 2 });
      // Winged helmet, blown back.
      pen.at(8 - m.lean * 6, -25, -0.18, () => {
        hollow(pen, [-3, -2, 7, -1, 7, 4, 0, 4]);
        pen.shape(NOISE.rust, [-5, -5, -13, -13 - s * 0.4, -21 - s, -11, -13, -5, -19 - s, -3, -8, 0], { round: 0.7 });
        pen.shape(NOISE.pale, [-7, 1, -6, -6, 1, -10, 9, -5, 14, 2, 4, 2.6], { round: 1.6 });
        slit(pen, m, 6.2, -1.4, 7.4, 1.6, 0.2);
      });
      pen.at(-3, -2, 0.3 + s * 0.06, () => {
        pen.shape(NOISE.brown, [-9, -2, 5, -4, 6, 7, -8, 8], { round: 2 });
        pen.shape(NOISE.paper, [-6, -4.6, 1, -5.8, 2, -2, -5, -1], { round: 0.5, ink: 0.7 });
        pen.shape(NOISE.brown, [-9.4, -2.4, 5.4, -4.4, 4.6, 1.8, -8, 3.4], { round: 1.6 });
        pen.dot(FIGURE_HEX.noiseBone, -1.6, 1, 1.2);
      });
    });
    stutter(pen, m, 42, 5);
    unspool(pen, cut, 44, 5, 15);
  },
};

function aegisBody(pen: Pen, m: Motion, hasDoor: boolean): void {
  const s = sway(m);
  const back = m.fall;
  const down = m.crouch - m.bob + back * 11;
  if (back < 0.5) {
    leg(pen, m, 1, NOISE.dark, NOISE.rustDark, { hipX: -7, hipY: -19 + down, footX: -13, width: 10, reach: 6, bootSize: 1.3 });
    leg(pen, m, 0, NOISE.dark, NOISE.rustDark, { hipX: 5, hipY: -19 + down, footX: 7, width: 11, reach: 6, bootSize: 1.35, knee: NOISE.rust });
  }
  pen.at(-2, -18 + down, m.lean - back * 0.5, () => {
    // Hinges and the piece of wall that came with the door.
    if (m.hurt === 0) pen.shape(NOISE.bone, [-27, -29, -14, -33, -9, -20, -13, -5, -25, -9, -22, -18], { round: 1 });
    pen.line(FIGURE_HEX.ink, 0.9, [-24, -19, -11, -21], 0.6);
    pen.line(FIGURE_HEX.ink, 0.9, [-18, -31, -16, -20, -19, -8], 0.6);
    pen.shape(NOISE.brown, [-14, -24, -5, -29, 9, -28, 15, -21, 13, 3, -12, 4], { round: 4 });
    pen.occlude(0, 3, 15, 6, 0.65);
    pen.strap(FIGURE_HEX.noiseRustDark, 3, [-12, -2, 13, -3]);
    pen.shape(NOISE.steel, [-18, -20, -13, -29, -4, -28, -6, -18, -14, -14], { round: 3 });
    hollow(pen, [-6, -33, 9, -33, 7, -24, -4, -24]);
    // Flat helmet, like the head of a bolt.
    pen.at(1 + m.wind * 2, -30 - m.breath * 0, 0, () => {
      pen.shape(NOISE.steel, [-9, 0, -9.6, -7.4, -4, -9.6, 8, -9.4, 12, -6, 12, 0.6, 2, 2], { round: 1.6 });
      pen.shape(NOISE.rust, [-11, -6, -4, -11, 9, -11, 14, -5.4, 2, -3.8], { round: 1 });
      slit(pen, m, 4.6, -1.4, 9.6, 1.5);
    });
    tape(pen, -13, -12, 18, 3 + s);
  });
  stutter(pen, m, 54, 6);
  // The door slams flat on whoever is under it.
  if (hasDoor && back > 0) pen.at(5 + back * 4, -1, back * 0.1, () => doorLeaf(pen, m, 1.2, 1 - back * 0.66));
}

/** First one out when the gate opened: a door with legs. */
export const AEGIS_LANCER: Figure<null> = {
  ...base,
  id: 'aegis_lancer',
  height: 56,
  radius: 21,
  body: (pen, m) => aegisBody(pen, m, true),
  parts: [{
    id: 'door',
    facings: 8,
    at: (m, facing) => {
      const o = orbitOf(facing, 17, 6);
      return [Math.abs(o.x) + m.strike * 7 - m.wind * 4, o.y - 1 - m.bob * 0.5 - m.wind * 4];
    },
    behind: (facing) => Math.sin(facing) < -0.3,
    paint: (pen, m, _look, facing) => doorLeaf(pen, m, facing, 1),
  }],
};

/** Same Baluarte after letting go of his door for good. */
export const AEGIS_LANCER_BARE: Figure<null> = {
  ...base,
  id: 'aegis_lancer_bare',
  height: 56,
  radius: 21,
  body: (pen, m) => aegisBody(pen, m, false),
};

function doorLeaf(pen: Pen, m: Motion, facing: number, tall: number): void {
  const o = orbitOf(facing, 1, 1, 0.56);
  const c = slabCorners(o, 37, 45 * tall);
  const at = onSlab(c);
  const arch = (grow: number): number[] => {
    const g = grow;
    return [...at(0 - g, 0.16), ...at(0.2, 0 - g), ...at(0.8, 0 - g), ...at(1 + g, 0.16), ...at(1 + g, 1), ...at(0 - g, 1)];
  };
  slabSide(pen, NOISE.pale, o, c, 9);
  pen.shape(o.inside ? NOISE.dark : NOISE.rust, arch(0), { round: 3 });
  if (o.inside) {
    pen.strap(FIGURE_HEX.noiseSteel, 3, [...at(0.15, 0.35), ...at(0.85, 0.35)]);
    pen.strap(FIGURE_HEX.noiseSteel, 3, [...at(0.15, 0.7), ...at(0.85, 0.7)]);
    return;
  }
  pen.shape(NOISE.pale, [...at(0.12, 0.2), ...at(0.28, 0.08), ...at(0.72, 0.08), ...at(0.88, 0.2), ...at(0.88, 0.92), ...at(0.12, 0.92)], { round: 2 });
  for (const v of [0.34, 0.8]) pen.strap(FIGURE_HEX.noiseRust, 3, [...at(0.04, v), ...at(0.96, v)]);
  // Wheel lock.
  const [wx, wy] = at(0.5, 0.57);
  const rx = 7.4 * o.open;
  pen.oval(NOISE.dark, wx, wy, rx, 7 * tall);
  pen.dot(NOISE.pale.dark, wx, wy, rx * 0.62, 4.4 * tall);
  pen.line(FIGURE_HEX.noiseBone, 1.5, [wx - rx * 0.8, wy, wx + rx * 0.8, wy]);
  pen.line(FIGURE_HEX.noiseBone, 1.5, [wx, wy - 5.6 * tall, wx, wy + 5.6 * tall]);
  slit(pen, m, ...at(0.5, 0.2), 14 * o.open, 1.8, o.slope * -0.1);
  const r: number[] = [];
  for (const v of [0.34, 0.8]) for (const u of [0.1, 0.9]) r.push(...at(u, v));
  pen.rivets(FIGURE_HEX.noiseBone, r, 1);
}
