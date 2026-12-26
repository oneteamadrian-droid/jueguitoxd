/** Noise of Act 1 that no longer looks like a post: hands on a wheel, a hump, a ring, a rhombus, a spindle, a pack. */
import { FIGURE_HEX } from '../../data/visualPalette';
import { FIGURE_HEAVY_CELL, type Figure } from '../atlas/figureBodies';
import type { Pen } from './figureKit';
import { arm, boot, farSide, leg, pouch, ragged } from './figureParts';
import type { Motion } from './figurePose';
import { hollow, lens, NOISE, NOISE_GLOW, NOISE_PEN, slit, stutter, tape, unspool } from './noiseKit';

const base = { pen: NOISE_PEN, glow: NOISE_GLOW } as const;
const sway = (m: Motion): number => m.breath * 0.8 + Math.sin(m.step) * 2.2 * m.stride;

/** Glove used as a foot: palm and four fingers. */
function claw(pen: Pen, x: number, y: number, dir: 1 | -1, near: boolean): void {
  const glove = near ? NOISE.bone : farSide(NOISE.bone);
  for (const [dx, dy] of [[8.6, 0.6], [7.4, -2.8], [4.8, 2.4]] as const) pen.limb(glove, [x, y - 1.6, x + dir * dx * 0.6, y - 2.6 + dy * 0.3, x + dir * dx, y + dy], 3, 2, 0.9);
  pen.oval(glove, x, y - 2, 4, 3.4);
}

/** The hands that pushed the wheel together: arms for legs and the wheel still on top. */
export const SWARMER: Figure<null> = {
  ...base,
  id: 'swarmer',
  height: 43,
  radius: 14,
  body(pen, m) {
    const s = sway(m);
    const over = m.fall;
    const down = m.crouch * 0.9 - m.bob - m.strike * 5 + over * 6;
    const arms = [[-9, -24, 1.2, 1], [9, 24, 2.6, 1], [-6, -15, 0, 0], [7, 14, 3.8, 0], [0, 2, 5.2, 0]] as const;
    for (const [from, to, phase, far] of arms) {
      if (m.hurt > 0 && phase === 3.8) continue;
      const walk = m.step + phase;
      const dir = to < 0 ? -1 : 1;
      const spread = 1 + m.wind * 0.16 - over * 0.45;
      const fx = to * spread + Math.cos(walk) * 5 * m.stride;
      const fy = (far ? -5 : 0) - Math.max(0, Math.sin(walk)) * 6 * m.stride - over * 14 - (m.twitch && far ? 3 : 0);
      const ey = -25 + down * 0.6 + over * 16;
      pen.limb(far ? farSide(NOISE.olive) : NOISE.olive, [from, -16 + down, (from + fx) * 0.62, ey + Math.abs(from) * 0.2, fx, fy - 4], 7.4, 4.8);
      pen.line(FIGURE_HEX.noiseRustDark, 1.6, [fx - 2.6, fy - 6, fx + 2.4, fy - 6]);
      claw(pen, fx, fy, dir, !far);
    }
    pen.at(0, -17 + down, m.lean * 0.5 + over * 2.7, () => {
      // Knot of sleeves and shoulder straps.
      pen.shape(NOISE.brown, [-14, -2, -12, -10, -3, -13, 9, -12, 14.6, -4, 11, 5, 0, 7, -11, 5], { round: 4 });
      pen.line(FIGURE_HEX.ink, 1, [-10, 2, -4, -9], 0.6);
      pen.line(FIGURE_HEX.ink, 1, [10, 2, 4, -10], 0.6);
      pen.strap(FIGURE_HEX.noiseRustDark, 2.4, [-12, -1, 12, 1]);
      pen.occlude(0, -8, 14, 6, 0.6);
      // The wheel, tilted, with two spokes gone.
      pen.at(0, -14 - m.wind * 3, -0.16 + s * 0.06 + m.wind * 0.5, () => {
        for (let i = 0; i < 6; i++) {
          if (i === 4 || (m.hurt > 0 && i === 1)) continue;
          const a = i * 1.047 + 0.3;
          pen.limb(NOISE.rust, [0, 0, Math.cos(a) * 20, Math.sin(a) * 9.6], 3.2, 2.6, 0.9);
        }
        for (let i = 0; i < 9; i++) {
          if (i === 6 || (m.hurt > 0 && i > 6)) continue;
          const a = i * 0.698 + 0.1;
          const b = a + 0.75;
          pen.limb(NOISE.steel, [Math.cos(a) * 16, Math.sin(a) * 8, Math.cos((a + b) / 2) * 16.6, Math.sin((a + b) / 2) * 8.3, Math.cos(b) * 16, Math.sin(b) * 8], 4, 4, 1);
        }
        lens(pen, m, 0, -0.6, 4.6);
      });
    });
    stutter(pen, m, 40, 7);
  },
};

/** A gun server who kept loading when nobody fired: a hump of shells with a tube. */
export const CINDER_MORTAR: Figure<null> = {
  ...base,
  id: 'cinder_mortar',
  height: 54,
  radius: 19,
  cell: FIGURE_HEAVY_CELL,
  body(pen, m) {
    const s = sway(m);
    const drop = m.fall;
    const down = m.crouch - m.bob + drop * 12;
    if (drop < 0.5) {
      leg(pen, m, 1, NOISE.brown, NOISE.dark, { hipX: -2, hipY: -15 + down, footX: -6, width: 9, reach: 6, bootSize: 1.15 });
      leg(pen, m, 0, NOISE.brown, NOISE.dark, { hipX: 6, hipY: -14 + down, footX: 12, width: 9.4, reach: 6, bootSize: 1.2 });
    }
    pen.at(0, -14 + down, m.lean * 0.6 + drop * 0.5, () => {
      // Hump: an ammunition boiler riveted to what was a back.
      pen.shape(NOISE.rust, [-25, -5, -27, -18, -19, -31, -4, -35, 9, -29, 14, -14, 8, 2, -8, 6, -20, 4], { round: 7 });
      pen.line(FIGURE_HEX.ink, 1, [-26, -13, -8, -10, 12, -14], 0.65);
      pen.line(FIGURE_HEX.ink, 1, [-13, -33, -9, -12, -11, 5], 0.65);
      pen.rivets(FIGURE_HEX.noiseBone, [-22, -15.6, -16, -14.4, -5, -13, 2, -14.4, 8, -16], 0.8);
      if (m.hurt > 0) hollow(pen, [-22, -10, -14, -9, -15, 0, -21, -1]);
      else {
        // Firebox door.
        pen.shape(NOISE.dark, [-22, -9, -13, -7.6, -13.4, 1, -20.6, 0], { round: 1.4 });
        if (drop < 0.6) for (const y of [-6, -3.4]) pen.flat(FIGURE_HEX.noiseSlit, [-20, y, -15, y + 0.7, -15, y + 1.9 + m.wind, -20, y + 1.2 + m.wind], 1);
      }
      // Shells in the belt, one short.
      for (let i = 0; i < 4; i++) {
        const x = -7 + i * 5.4;
        pen.shape(i === 2 ? NOISE.dark : NOISE.bone, [x, -6 + i * 0.5, x + 1.8, -10 + i * 0.5, x + 3.8, -6 + i * 0.5, x + 3.8, 3.4, x, 3.4], { round: 0.8, ink: 0.9 });
      }
      pen.strap(FIGURE_HEX.noiseRustDark, 2.4, [-10, 0.4, 14, 1.6]);
      // Low hood in front, lower than the hump.
      pen.at(13 + m.lean * 4, -15 + s * 0.2, 0.2, () => {
        hollow(pen, [-4, -3, 7, -1, 5, 7, -4, 6]);
        pen.shape(NOISE.steel, [-7, 1, -6.4, -7, 1, -10, 8, -5.6, 11.4, 1.6, 3, 2.6], { round: 2.4 });
        slit(pen, m, 4.6, -1.2, 7.4, 1.6, 0.14);
      });
      arm(pen, NOISE.brown, NOISE.dark, 6, -6, 17, 3 + m.wind * -4, 1, 7);
      if (drop < 0.4) pen.shape(NOISE.bone, [15, -4 - m.wind * 4, 18, -9 - m.wind * 4, 21, -4 - m.wind * 4, 21, 5 - m.wind * 4, 15, 5 - m.wind * 4], { round: 1 });
    });
    stutter(pen, m, 48, 8);
    // Shells roll out of it.
    if (drop > 0.2) {
      for (const [x, r] of [[24, 0.4], [-27, 2.4], [31, 1.3]] as const) {
        pen.at(x * (0.6 + drop * 0.4), -2.6, r, () => pen.shape(NOISE.bone, [-5, -2, 3, -2, 7, 0, 3, 2, -5, 2], { round: 0.8 }));
      }
    }
  },
  parts: [{
    id: 'tube',
    facings: 12,
    turns: true,
    at: (m) => [-7 + m.strike * -3, -38 + m.crouch - m.bob + m.wind * 2 + m.strike * 4],
    behind: (facing) => Math.sin(facing) < 0.2,
    paint(pen, m) {
      const x = -m.wind * 3 - m.strike * 6;
      pen.shape(NOISE.dark, [-9 + x, -6, 3 + x, -7, 3 + x, 7, -9 + x, 6], { round: 2 });
      pen.shape(NOISE.steel, [1 + x, -5.2, 22 + x, -5.8, 22 + x, 5.8, 1 + x, 5.2], { round: 1 });
      pen.shape(NOISE.pale, [19 + x, -7.6, 26 + x, -8, 26 + x, 8, 19 + x, 7.6], { round: 1.4 });
      pen.oval(NOISE.hollow, 26 + x, 0, 2.4, 6);
      if (m.wind > 0.5) pen.dot(FIGURE_HEX.noiseSlit, 26 + x, 0, 1.4, 3.6);
      pen.strap(FIGURE_HEX.noiseRust, 2.6, [8 + x, -5, 8 + x, 5]);
      pen.strap(FIGURE_HEX.noiseRust, 2.6, [14 + x, -5.4, 14 + x, 5.4]);
    },
  }],
};

/** The order of radio silence: an eye in a ring, on a gown with no one in it. */
export const NULL_SENTINEL: Figure<null> = {
  ...base,
  id: 'null_sentinel',
  height: 58,
  radius: 20,
  cell: FIGURE_HEAVY_CELL,
  body(pen, m) {
    const s = sway(m);
    const loose = m.fall;
    const down = m.crouch * 0.8 - m.bob * 0.7;
    const sink = 1 - loose * 0.72;
    // Gown over a tripod.
    for (const x of [-13, 13, 1]) {
      const step = Math.cos(m.step + x) * 4 * m.stride;
      pen.limb(NOISE.dark, [x * 0.2, -14, x * 0.7 + step, -7, x * (1 + loose * 0.5) + step, -1], 4.4, 3);
      pen.shape(NOISE.steel, [x + step - 4, -2.6, x + step + 4, -2.6, x + step + 5, 0.7, x + step - 5, 0.7], { round: 1 });
    }
    pen.at(0, -5 * sink, 0, () => {
      pen.shape(NOISE.coat, [-4, -26 + down, 5, -26 + down, 9, -12, ...ragged(15 + m.wind * 5, -15 - m.wind * 5, -2, 7, 5, s * 1.5), -9, -12], { round: 1.4 });
      for (const [a, b] of [[-2, -8], [1, 1], [3, 9]]) pen.line(FIGURE_HEX.ink, 0.9, [a, -23 + down, b + s * 0.4, -1], 0.6);
      pen.strap(FIGURE_HEX.noiseRustDark, 2.6, [-6, -16 + down * 0.6, 7, -16 + down * 0.6]);
      if (m.hurt === 0) pouch(pen, NOISE.rust, -3, -15 + down * 0.6, 6, 6.4);
      pen.occlude(0, -25 + down, 9, 5, 0.75);
    }, false, sink);
    // Ring: the aerial that drinks every signal. It comes off and lies down.
    pen.at(loose * 21, (-39 + down) * (1 - loose) - 5 * loose, m.lean + m.wind * 0.35 + loose * 1.2 + s * 0.03, () => {
      const r = 14.6 + m.wind * 2.4;
      for (let i = 0; i < 8; i++) {
        if (m.hurt > 0 && (i === 1 || i === 6)) continue;
        const a = i * 0.785 + 0.39;
        const c = Math.cos(a);
        const v = Math.sin(a);
        const far = r + 6 + (i % 2) * 2.4 + m.wind * 3;
        pen.shape(NOISE.steel, [c * (r - 1) - v * 2.6, v * (r - 1) + c * 2.6, c * far, v * far, c * (r - 1) + v * 2.6, v * (r - 1) - c * 2.6], { round: 0.5 });
      }
      for (let i = 0; i < 10; i++) {
        if (m.hurt > 0 && i === 8) continue;
        const a = i * 0.628;
        const mid = a + 0.34;
        const b = a + 0.68;
        pen.limb(i % 3 ? NOISE.pale : NOISE.rust, [Math.cos(a) * r, Math.sin(a) * r, Math.cos(mid) * r * 1.03, Math.sin(mid) * r * 1.03, Math.cos(b) * r, Math.sin(b) * r], 6, 6, 1);
      }
      for (const a of [0.2, 1.75, 3.3, 4.85]) pen.wire(FIGURE_HEX.noiseSteel, 1, [Math.cos(a) * 12, Math.sin(a) * 12, Math.cos(a) * 5, Math.sin(a) * 5]);
      lens(pen, m, 0, 0, 5.4);
    }, false, 1 - loose * 0.6);
    stutter(pen, m, 58, 9);
  },
};

export interface StalkerLook {
  /** Out of phase: hardly there. */
  readonly faded: boolean;
}

/** The night patrol that did not want to be seen: a rhombus of grass that goes out. */
export const PHASE_STALKER: Figure<StalkerLook> = {
  ...base,
  id: 'phase_stalker',
  height: 55,
  radius: 17,
  body(pen, m, look) {
    const s = sway(m);
    const down = m.crouch * 1.2 - m.bob;
    const wide = 1 + m.wind * 0.2 + m.strike * 0.25;
    for (const [x, side] of [[-7, 1], [6, 0]] as const) {
      const step = Math.cos(m.step + side * Math.PI) * 7 * m.stride;
      pen.limb(side ? farSide(NOISE.dark) : NOISE.dark, [x * 0.4, -16 + down, x + step * 0.5 + 3, -9, x + step, -1], 4.6, 3);
      boot(pen, NOISE.dark, x + step, 0, 0.8);
    }
    // Two hooks, low, held away from the body.
    for (const dir of [-1, 1] as const) {
      const hx = dir * (17 + m.wind * 4) + (dir > 0 ? m.strike * 9 : 0);
      const hy = -17 + down + m.wind * -7;
      pen.limb(NOISE.dark, [dir * 8, -27 + down, dir * 15, -25 + down, hx, hy], 5, 3.4);
      pen.shape(NOISE.pale, [hx - dir * 1.4, hy - 1, hx + dir * 4, hy + 1, hx + dir * 7, hy + 8, hx + dir * 3, hy + 14, hx + dir * 3.4, hy + 7, hx - dir, hy + 3], { round: 0.6 });
    }
    pen.at(0, -26 + down, m.lean, () => {
      pen.shape(NOISE.olive, [1, -29, 10 * wide, -15, 20 * wide, -1, 11, 11, ...ragged(6, -6, 14, 7, 2, s * 1.6), -11, 11, -20 * wide, 0, -9 * wide, -15], { round: 1 });
      // Strips of grass and net, three layers.
      const strip = (x: number, y: number, len: number, i: number): void => {
        const lean = x * 0.12 + s * 0.5 * (i % 2 ? 1 : -0.6);
        const stuff = i % 4 === 0 ? NOISE.bone : i % 3 === 0 ? NOISE.coat : i % 2 ? NOISE.olive : NOISE.brown;
        pen.shape(stuff, [x - 2.2, y, x + 2, y - 0.6, x + lean + 1.4, y + len, x + lean - 0.8, y + len + 2.6], { round: 0.4, ink: 0.7 });
      };
      const rows = [[-1, 12, 17, 6], [-10, 9, 13, 5], [-19, 5, 11, 3]] as const;
      rows.forEach(([y, half, len, count], r) => {
        for (let i = 0; i < count; i++) {
          if (m.hurt > 0 && (i + r) % 3 === 0) continue;
          const x = (-half + (i * 2 * half) / (count - 1)) * wide;
          strip(x, y + Math.abs(x) * 0.22, len - Math.abs(x) * 0.2, i + r * 2);
        }
      });
      // Pointed hood with the slit under it.
      hollow(pen, [-4, -19, 6, -19, 7, -11, 1, -8, -5, -11]);
      pen.shape(NOISE.olive, [1, -30, 9.4, -17, 8, -13.6, 5, -18.6, -3, -18.6, -7, -12.6, -8, -16.6], { round: 0.8 });
      slit(pen, m, 2.4, -14.6, 7, 1.6);
      pen.shape(NOISE.bone, [-5, -24, -11, -28 - s * 0.3, -4, -20], { round: 0.4, ink: 0.8 });
      pen.shape(NOISE.brown, [5, -23, 10, -27 + s * 0.3, 7, -18], { round: 0.4, ink: 0.8 });
    });
    if (!pen.painting) return;
    // It goes out from the floor up, in lines.
    const gone = look.faded ? 1 : m.fall > 0 ? 0.35 + m.fall : m.hurt > 0 ? 0.42 : 0.24;
    for (let y = 0; y < 60; y += 3) {
      const level = 1 - y / (60 * gone);
      if (level <= 0) break;
      pen.ctx.clearRect(-80, -y - 1 - level * 1.1, 160, 0.5 + level * (look.faded || m.fall > 0 ? 1.5 : 0.9));
    }
    stutter(pen, m, 54, 10);
    unspool(pen, m.fall * 0.6, 54, 11, 9);
  },
};

/** The operator who kept two lines open: a spindle between two reels. */
export const RIFT_SIPHON: Figure<null> = {
  ...base,
  id: 'rift_siphon',
  height: 58,
  radius: 18,
  cell: FIGURE_HEAVY_CELL,
  body(pen, m) {
    const s = sway(m);
    const snap = m.fall;
    const down = m.crouch * 0.8 - m.bob * 0.8;
    const spin = m.t * Math.PI * 2 * (m.wind > 0 ? 0.6 : 0.25);
    for (const x of [-9, 9, 0]) pen.limb(NOISE.dark, [0, -11 + down * 0.4, x * 0.8, -6, x + Math.cos(m.step + x) * 4 * m.stride, -0.6], 4, 2.6);
    const reel = (dir: 1 | -1): void => {
      const lost = m.hurt > 0 && dir < 0;
      const x = dir * (19 + m.wind * 5 + snap * 4);
      const y = -36 + down + dir * s * 0.7 - m.wind * 5 + snap * 29 + (lost ? 14 : 0);
      if (snap < 0.4) pen.limb(NOISE.steel, [dir * 4, -30 + down, dir * 12, -33 + down, x, y], 4.4, 3.4);
      // The line it keeps open.
      if (snap < 0.4) pen.wire(FIGURE_HEX.noiseRust, 1.3, [x - dir * 5, y - 7, dir * 6, -47 + down]);
      if (snap < 0.4 && !lost) pen.wire(FIGURE_HEX.noiseRust, 1.3, [x, y + 9, dir * 12, -16 + down + s, dir * 4, -14 + down]);
      pen.oval(NOISE.steel, x, y, 10, 10 * (1 - snap * 0.55));
      pen.dot(NOISE.rust.mid, x, y, 7.4, 7.4 * (1 - snap * 0.55));
      pen.dot(NOISE.rustDark.dark, x, y, 5.6, 5.6 * (1 - snap * 0.55), 0.8);
      for (let i = 0; i < 3; i++) {
        const a = spin * dir + i * 2.094;
        pen.line(FIGURE_HEX.noiseBone, 2, [x, y, x + Math.cos(a) * 8, y + Math.sin(a) * 8 * (1 - snap * 0.55)]);
      }
      pen.dot(FIGURE_HEX.hollow, x, y, 2.2);
    };
    reel(-1);
    const half = (top: boolean): void => {
      if (top) {
        pen.shape(NOISE.blue, [0, -58, 5, -50, 10, -37, 9, -27, -9, -27, -10, -37, -5, -50], { round: 3 });
        pen.line(FIGURE_HEX.ink, 0.9, [-3, -52, -5, -28], 0.6);
        // Headphones on a head that is only a valve.
        pen.shape(NOISE.steel, [-7.6, -46, -5, -53.6, 5, -53.6, 7.6, -46, 5, -48.6, -5, -48.6], { round: 1.4 });
        pen.oval(NOISE.rust, -8, -43.6, 3.2, 4.4);
        pen.oval(NOISE.rust, 8, -43.6, 3.2, 4.4);
        slit(pen, m, 1.4, -43, 8, 1.7);
        pen.strap(FIGURE_HEX.noiseRustDark, 2.4, [-10, -33, 10, -33]);
      } else {
        pen.shape(NOISE.blue, [-9, -28, 9, -28, 6.4, -14, 1, -5, -1, -5, -6.4, -14], { round: 2 });
        pen.line(FIGURE_HEX.ink, 0.9, [-4, -27, -1, -8], 0.6);
        pen.line(NOISE.blue.light, 0.8, [-7, -26, -4.6, -15], 0.6);
        pen.shape(NOISE.steel, [-6, -25, 6, -25, 5, -16, -5, -16], { round: 1 });
        for (const x of [-3, 0, 3]) pen.dot(FIGURE_HEX.noiseBone, x, -22.4, 1);
        pen.line(FIGURE_HEX.ink, 0.8, [-3.6, -19, 3.6, -19], 0.8);
      }
    };
    pen.at(0, down + snap * 4, -snap * 0.3, () => half(false));
    pen.at(snap * 12, down + snap * 25, m.lean * 0.5 + snap * 1.3, () => half(true));
    pen.occlude(0, -27 + down, 9, 3.4, 0.6 - snap * 0.6);
    reel(1);
    if (snap > 0.2) {
      tape(pen, -8, -14, 18, 8 * snap, 6);
      tape(pen, 24, -14, 16, -9 * snap, 6);
    }
    stutter(pen, m, 56, 11);
  },
};

/** Whoever ran with the charge on: a pack with legs. */
export const VOLATILE_HUSK: Figure<null> = {
  ...base,
  id: 'volatile_husk',
  height: 46,
  radius: 17,
  body(pen, m) {
    const s = sway(m);
    const burst = m.fall;
    const swell = 1 + m.wind * 0.18 + m.breath * 0.012;
    const down = m.crouch * 0.7 - m.bob * 1.2;
    const split = burst * 13;
    leg(pen, m, 1, NOISE.brown, NOISE.dark, { hipX: -5 - split * 0.5, hipY: -13 + down + burst * 8, footX: -9 - split, width: 8, reach: 10, bootSize: 1.15 });
    leg(pen, m, 0, NOISE.brown, NOISE.dark, { hipX: 5 + split * 0.5, hipY: -13 + down + burst * 8, footX: 9 + split, width: 8.6, reach: 10, bootSize: 1.2 });
    pen.at(0, -13 + down + burst * 5, m.lean * 1.1 + s * 0.02, () => {
      // Fuse and canisters.
      const spark = [19 + s, -36] as const;
      pen.wire(FIGURE_HEX.noiseBone, 1.3, [6, -29, 9, -35, 14 + s * 0.6, -33, ...spark]);
      if (burst < 0.6) {
        pen.dot(FIGURE_HEX.noiseSlit, spark[0], spark[1], 2 + m.wind * 1.2);
        for (const a of [0.4, 1.7, 3.4, 5]) pen.line(FIGURE_HEX.noiseSlit, 0.8, [spark[0] + Math.cos(a + m.t * 9) * 3, spark[1] + Math.sin(a + m.t * 9) * 3, spark[0] + Math.cos(a + m.t * 9) * 5, spark[1] + Math.sin(a + m.t * 9) * 5]);
      }
      [-14, -3, 8].forEach((x, i) => {
        const up = burst * (8 + i * 6);
        pen.at(x + (i - 1) * burst * 13, -27 - up, (i - 1) * (0.1 + burst * 1.2), () => {
          pen.shape(i === 1 ? NOISE.pale : NOISE.steel, [-4.6, 8, -4.6, -3, -2.6, -6, 2.6, -6, 4.6, -3, 4.6, 8], { round: 1.6 });
          pen.strap(FIGURE_HEX.noiseRust, 2, [-4.4, 1, 4.4, 1]);
        });
      });
      // The pack swells until the straps creak.
      pen.at(burst * -3, 0, burst * -0.4, () => {
        pen.shape(NOISE.brown, [-23 * swell, -4, -24 * swell, -18, -17, -27, 4, -29, 17 * swell, -24, 20 * swell, -9, 13, 2, -14, 3], { round: 5 });
        pen.shape(NOISE.olive, [-21 * swell, -17, -14, -26, 3, -28, 15 * swell, -23, 17 * swell, -14, -2, -10.6], { round: 4 });
        pen.occlude(0, 1, 18, 5, 0.6);
        pen.strap(FIGURE_HEX.noiseRustDark, 3.2, [-12, -26, -11, -10, -13, 2]);
        pen.strap(FIGURE_HEX.noiseRustDark, 3.2, [8, -27, 8.4, -10, 7, 2]);
        for (const x of [-11.4, 8.2]) pen.shape(NOISE.bone, [x - 2.8, -9, x + 2.8, -9, x + 2.8, -4, x - 2.8, -4], { round: 0.8, ink: 0.9 });
        if (m.hurt > 0) hollow(pen, [-6, -9, 2, -10, 1, -3, -5, -2]);
        // Seam that glows when it is about to give.
        slit(pen, m, -1.6, -13.6, 11, 1.5, -0.06);
        pouch(pen, NOISE.coat, 11.6 * swell, -12, 6, 7.4);
      });
      // Harness with no chest in it.
      if (burst < 0.4) {
        pen.wire(FIGURE_HEX.noiseRustDark, 2.2, [16, -20, 23, -13 + s * 0.4, 18, -3]);
        pen.wire(FIGURE_HEX.noiseRustDark, 2.2, [15, -11, 22.4, -12 + s * 0.4]);
      }
    });
    stutter(pen, m, 44, 12);
  },
};
