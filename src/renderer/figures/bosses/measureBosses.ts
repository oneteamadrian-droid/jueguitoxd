/**
 * Bosses that measure: the one who sits among her rules, the balance with a single plate, the blade between two empty
 * benches and the one who waits on a bench for two. Pieces: `src/data/bossParts.ts`.
 */
import { FIGURE_HEX } from '../../../data/visualPalette';
import type { Pen } from '../figureKit';
import { boot, face, farSide } from '../figureParts';
import type { Motion } from '../figurePose';
import {
  bossFigure, bossPen, chain, gone, hangOf, LAMP_HEX, LAMP_HOT_HEX, MAT, reaching, ripped, toppled, trunkOf,
  type BossLook,
} from './bossRig';

/** Step of a leg made of one stiff bar: the tip lifts and lands. */
const tipOf = (m: Motion, turn: number): readonly [number, number] => [
  Math.cos(m.step + turn) * 7 * m.stride, -Math.max(0, Math.sin(m.step + turn)) * 6 * m.stride,
];

// ---------------------------------------------------------------- La Oráculo del Sigilo

function oracleLamp(pen: Pen, m: Motion, look: BossLook): void {
  const push = m.strike * 9 - m.wind * 7;
  pen.wire(FIGURE_HEX.brass, 3, [0, 0, 14, -9, 27 + push, -4]);
  pen.oval(MAT.brass, 14, -9, 3.4, 3.4);
  pen.shape(MAT.black, [25 + push, -8, 33 + push, -13, 41 + push, -13, 41 + push, 7, 33 + push, 7, 25 + push, 1], { round: 2 });
  pen.shape(MAT.ember, [39 + push, -12, 44 + push, -14, 44 + push, 8, 39 + push, 6], { round: 1.2 });
  if (look.phase > 1 || m.wind > 0.3) pen.flat(LAMP_HOT_HEX, [41 + push, -9, 43 + push, -10, 43 + push, 4, 41 + push, 3], 0.95);
}

function slideRule(pen: Pen, x: number, y: number, rot: number, len: number, slid: number): void {
  pen.at(x, y, rot, () => {
    pen.shape(MAT.bone, [-3.4, 0, 3.4, 0, 3.4, -len, -3.4, -len], { round: 0.6 });
    pen.shape(MAT.wood, [-1.3, -4 - slid, 1.3, -4 - slid, 1.3, -len - slid, -1.3, -len - slid], { round: 0.3, edge: false });
    for (let i = 1; i * 5 < len; i++) pen.line(FIGURE_HEX.ink, 0.7, [-3, -i * 5, i % 2 ? -1.6 : -0.6, -i * 5], 0.8);
    pen.shape(MAT.brass, [-4.8, -len * 0.45 - slid * 0.5, 4.8, -len * 0.45 - slid * 0.5, 4.8, -len * 0.45 - 7 - slid * 0.5, -4.8, -len * 0.45 - 7 - slid * 0.5], { round: 0.8 });
  });
}

function paintOracle(pen: Pen, m: Motion, look: BossLook): void {
  const lame = gone(look, 1);
  const seat = (lame ? -30 : -44) + m.crouch + m.hurt * 4 + m.fall * 22 - m.bob * 0.6;
  toppled(pen, m, 0.72, () => {
    // She does not walk: the compasses do it for her.
    const tips = lame ? [[-26, 0.4]] as const : [[-32, 0], [30, Math.PI], [4, Math.PI * 0.5]] as const;
    for (const [x, turn] of tips) {
      const [dx, dy] = tipOf(m, turn);
      pen.limb(x < 0 ? farSide(MAT.brass) : MAT.brass, [x * 0.2, seat, x * 0.75, seat * 0.45], 7, 5);
      pen.shape(MAT.ironPale, [x * 0.68 - 2.4, seat * 0.5, x * 0.8 + 2.4, seat * 0.5, x + dx + 0.8, dy + 1, x + dx - 0.8, dy + 1], { round: 0.4 });
      pen.oval(MAT.ironDark, x * 0.74, seat * 0.47, 3.6, 3.6);
    }
    if (lame) {
      pen.shape(MAT.brass, [2, seat, 8, seat, 20, -4, 14, -1], { round: 1 });
      pen.limb(MAT.brown, [6, seat - 4, 22, seat + 8, 26, -5], 9, 7);
      boot(pen, MAT.leather, 26, 0, 1.2);
    }
    pen.at(0, seat, trunkOf(m) * 0.6, () => {
      const turn = m.breath * 0.03 + m.wind * 0.2 - m.recoil * 0.12;
      if (gone(look, 0)) for (const r of [-0.8, 0.5]) slideRule(pen, 0, -40, r, 14, 0);
      else for (const [r, l] of [[-1.18, 48], [-0.72, 56], [-0.26, 62], [0.24, 58], [0.72, 48]] as const) slideRule(pen, -4, -34, r * (1 + turn), l, m.wind * 9);
      // The stool and who sits on it.
      pen.shape(MAT.wood, [-20, -2, 18, -2, 15, 6, -17, 6], { round: 1.6 });
      pen.shape(MAT.brown, [-16, -44, 12, -44, 17, -14, 24, -4, 22, 3, -19, 3, -20, -16], { round: 5 });
      pen.line(FIGURE_HEX.ink, 1.2, [0, -42, 3, -16, 18, -4], 0.65);
      if (!lame) {
        pen.limb(MAT.brown, [8, -5, 25, -4, 26, 14], 11, 7.4);
        boot(pen, MAT.leather, 26, 22, 1.2);
      }
      // Paper on her knees: she keeps writing.
      pen.shape(MAT.sheet, [2, -13, 24, -17, 27, -8, 5, -5], { round: 0.6 });
      for (const y of [-12.6, -10.6, -8.6]) pen.line(FIGURE_HEX.ink, 0.7, [7, y, 22, y - 3], 0.6);
      reaching(pen, MAT.brown, MAT.dead, -11, -38, 13 + m.breath, -15, 8, -1, 0.8);
      pen.shape(MAT.linen, [-12, -45, 9, -45, 6, -52, -8, -52], { round: 2 });
      face(pen, 2, -60, 8.4, { skin: MAT.dead, line: FIGURE_HEX.personLine, pain: Math.max(m.hurt, m.recoil, m.fall) });
      pen.soft(MAT.ironDark, [-8, -54, -10, -66, -2, -74, 8, -71, 9, -67, 0, -67, -5, -61, -5, -54]);
      pen.oval(MAT.ironDark, -10, -66, 5, 4.6);
      // Two lenses, one over the other, on each eye.
      for (const x of [3.6, 9]) { pen.oval(MAT.brass, x, -60, 3.4, 3.4, 0.8); pen.dot(look.phase === 3 ? LAMP_HEX : FIGURE_HEX.hollow, x, -60, 1.9, 1.9); }
      if (gone(look, 2)) pen.wire(FIGURE_HEX.brass, 2.4, [10, -38, 20, -46, 24, -38]);
      else if (m.fall > 0.35) pen.at(12, -34, 0.7, () => oracleLamp(pen, m, look));
    });
  });
}

export const SIGIL_ORACLE_FIGURE = bossFigure({
  id: 'sigil_oracle', tall: 142, size: 1.2, pen: bossPen(FIGURE_HEX.noisePaper), body: paintOracle,
  arm: { at: (m, facing) => [10 + m.lean * 8, -80 + m.crouch + m.hurt * 4 + Math.sin(facing) * 3], paint: (pen, m, look) => { if (!gone(look, 2)) oracleLamp(pen, m, look); } },
});

// ---------------------------------------------------------------- El Juez Voltaico

function paintJudge(pen: Pen, m: Motion, look: BossLook): void {
  const noPlate = gone(look, 0);
  const noWeight = gone(look, 1);
  const base = m.crouch + m.hurt * 4 - m.bob * 0.6;
  // The beam looks for its level and cannot find it: one side has nothing to hold.
  const tilt = (noPlate ? -0.3 : 0) + (noWeight ? 0.26 : 0) + m.breath * 0.025 + m.wind * -0.22 + m.strike * 0.3 + m.recoil * 0.12;
  toppled(pen, m, -0.85, () => {
    for (const [x, turn] of [[-24, 0], [25, Math.PI]] as const) {
      const [dx, dy] = tipOf(m, turn);
      pen.limb(x < 0 ? farSide(MAT.black) : MAT.black, [x * 0.15, -46 + base, x * 0.9, -22 + base * 0.5, x + dx, dy - 4], 9, 6);
      pen.shape(x < 0 ? farSide(MAT.brass) : MAT.brass, [x + dx - 8, dy - 6, x + dx + 9, dy - 6, x + dx + 12, dy + 1, x + dx - 11, dy + 1], { round: 1.6 });
    }
    pen.at(0, base, trunkOf(m) * 0.5, () => {
      // A column in a robe. The hands are folded and never open.
      pen.shape(MAT.black, [-9, -44, 9, -44, 7, -122, -7, -122], { round: 1.4 });
      pen.shape(MAT.coat, [-17, -96, 17, -96, 22, -52, 18, -30, 6, -36, -5, -30, -19, -35, -21, -56], { round: 4 });
      pen.line(FIGURE_HEX.ink, 1.3, [0, -94, 1, -60, -3, -34], 0.7);
      pen.strap(FIGURE_HEX.brass, 3.6, [-16, -91, 0, -80, 16, -91]);
      pen.limb(MAT.coat, [-17, -90, -21, -72, -4, -65], 10, 7);
      pen.limb(MAT.coat, [17, -90, 22, -72, 5, -64], 10, 7);
      pen.oval(MAT.dead, -1.5, -64.5, 4.4, 3.4);
      pen.oval(MAT.dead, 3.4, -63.6, 4.4, 3.4);
      for (const y of [-54, -46]) pen.line(FIGURE_HEX.noiseSteelPale, 1.1, [-13, y, 13, y], 0.5);
      pen.at(0, -112, tilt, () => {
        pen.shape(MAT.brass, [-56, -3, -6, -6, 6, -6, 60, -3, 60, 3, 6, 6, -6, 6, -56, 3], { round: 1.6 });
        for (const x of [-44, -30, 30, 44]) pen.line(FIGURE_HEX.ink, 1, [x, -3.6, x, 3.6], 0.7);
        pen.oval(MAT.ironPale, 0, 0, 7.4, 7.4);
        pen.at(-52, 3, -tilt, () => {
          if (noWeight) chain(pen, 0, 0, hangOf(m) * 10, 9);
          else {
            pen.wire(FIGURE_HEX.noiseSteelPale, 2, [0, 0, 0, 7]);
            pen.shape(MAT.ironDark, [-8, 7, 8, 7, 13, 27, -13, 27], { round: 2 });
            for (const y of [13, 20]) pen.line(FIGURE_HEX.noiseSteelPale, 1.2, [-8, y, 8, y], 0.8);
          }
        });
        pen.at(55, 3, -tilt + hangOf(m), () => {
          if (noPlate) { chain(pen, 0, 0, 3, 20); return; }
          for (const x of [-21, 0, 21]) chain(pen, 0, 0, x, 47);
          pen.shape(MAT.brass, [-29, 46, 29, 46, 21, 56, -21, 56], { round: 4 });
          pen.shape(MAT.hollow, [-25, 45, 25, 45, 22, 49, -22, 49], { round: 1, edge: false });
          // On the plate, a single boot.
          boot(pen, MAT.leather, -2, 46, 1.25);
        });
      });
      if (gone(look, 2)) ripped(pen, 1, -128, 8, 9);
      else {
        pen.shape(MAT.black, [-12, -120, 12, -120, 14, -137, 6, -145, -7, -145, -14, -137], { round: 4 });
        pen.oval(MAT.brass, 3, -132, 8.6, 8.6);
        pen.dot(FIGURE_HEX.hollow, 3, -132, 6, 6);
        if (m.fall < 0.65) pen.dot(look.phase === 3 || m.wind > 0.35 ? LAMP_HOT_HEX : LAMP_HEX, 4, -132, 3 + m.wind * 1.4, 3 + m.wind * 1.4);
      }
      if (look.phase >= 2) pen.line(FIGURE_HEX.hollow, 1.8, [-13, -88, -8, -78, -12, -70], 0.9);
      if (look.phase === 3) pen.line(FIGURE_HEX.hollow, 1.8, [14, -60, 8, -52, 13, -42], 0.9);
    });
  });
}

export const VOLTAIC_JUDGE_FIGURE = bossFigure({ id: 'voltaic_judge', tall: 148, size: 1.2, pen: bossPen(FIGURE_HEX.brass, 0.2), body: paintJudge });

// ---------------------------------------------------------------- El Péndulo de Obsidiana

function bench(pen: Pen, x: number, y: number, m: Motion, turn: number, far: boolean): void {
  const wood = far ? farSide(MAT.wood) : MAT.wood;
  const [dx, dy] = tipOf(m, turn);
  pen.at(x + dx * 0.7, y + dy, 0, () => {
    for (const lx of [-17, 13]) pen.shape(MAT.ironDark, [lx, -19, lx + 4, -19, lx + 5, 1, lx - 1, 1], { round: 0.8 });
    pen.shape(wood, [-22, -42, 22, -42, 22, -35, -22, -35], { round: 1 });
    pen.shape(wood, [-22, -32, 22, -32, 22, -26, -22, -26], { round: 1 });
    pen.shape(wood, [-25, -22, 25, -22, 27, -15, -27, -15], { round: 1.2 });
  });
}

function paintPendulum(pen: Pen, m: Motion, look: BossLook): void {
  const drop = m.crouch + m.hurt * 5 + m.fall * 34;
  const lost = (gone(look, 1) ? -1 : 0) + (gone(look, 2) ? 1 : 0);
  pen.at(0, 0, m.fall * 0.3 + lost * 0.1, () => {
    for (const [i, x, turn] of [[1, -58, 0], [2, 58, Math.PI]] as const) {
      if (!gone(look, i)) { bench(pen, x, 0, m, turn, i === 1); continue; }
      pen.shape(MAT.wood, [x - 14, 1, x - 6, -8, x + 2, -4, x + 12, -11, x + 15, 1], { round: 0.5 });
      pen.shape(MAT.ironDark, [x - 3, 0, x + 1, -16, x + 5, -15, x + 3, 0], { round: 0.6 });
    }
    // Two beams rest on the benches and meet over the blade.
    for (const s of [-1, 1] as const) {
      pen.shape(s < 0 ? farSide(MAT.black) : MAT.black, [s * 56, -22, s * 47, -22, s * 4, -112 + drop, s * 13, -118 + drop], { round: 1.6 });
      pen.rivets(FIGURE_HEX.noiseSteelPale, [s * 45, -30, s * 14, -100 + drop], 1.6);
    }
    pen.shape(MAT.brass, [-20, -108 + drop, 20, -108 + drop, 15, -128 + drop, -15, -128 + drop], { round: 5 });
    // The clock face has no hands. In every phase it opens a little more.
    pen.oval(MAT.linen, 0, -118 + drop, 10, 9);
    for (let i = 0; i < 12; i++) pen.dot(FIGURE_HEX.ink, Math.cos(i * 0.5236) * 7.4, -118 + drop + Math.sin(i * 0.5236) * 6.6, 0.9);
    pen.dot(look.phase === 3 ? LAMP_HEX : FIGURE_HEX.hollow, 0, -118 + drop, 1 + look.phase * 1.2, 1 + look.phase * 1.2);
    const swing = m.fall > 0 ? m.fall * 0.9 : m.wind > 0 ? 0.75 * m.wind : m.strike > 0 ? -0.72 : Math.sin(m.t * Math.PI * 2) * (0.1 + m.stride * 0.26) + m.recoil * 0.4;
    pen.at(0, -110 + drop, swing, () => {
      pen.shape(MAT.ironPale, [-2.6, 0, 2.6, 0, 2.6, 46, -2.6, 46], { round: 0.8 });
      if (gone(look, 0)) { pen.shape(MAT.black, [-12, 44, 11, 44, 8, 53, 2, 50, -3, 58, -8, 51], { round: 0.4 }); return; }
      pen.oval(MAT.brass, 0, 46, 6, 6);
      // Obsidian: no worn steel, one clean edge that takes all the light.
      pen.shape(MAT.black, [-9, 48, 9, 48, 31, 68, 34, 80, 16, 95, 0, 100, -16, 95, -34, 80, -31, 68], { round: 3 });
      pen.line(MAT.ironPale.edge, 2, [-33, 81, -16, 94.4, 0, 99, 16, 94.4, 33, 81], 0.95);
      for (const pts of [[-18, 68, -4, 74, 4, 88], [12, 60, 18, 72, 26, 76]] as const) pen.line(MAT.ironPale.mid, 1.1, pts, 0.7);
    });
  });
}

export const OBSIDIAN_PENDULUM_FIGURE = bossFigure({ id: 'obsidian_pendulum', tall: 130, size: 1.2, pen: bossPen(FIGURE_HEX.noiseSteelPale, 0.3), body: paintPendulum });

// ---------------------------------------------------------------- El Soberano del Éter

function etherHand(pen: Pen, m: Motion): void {
  const push = m.strike * 14 - m.wind * 9;
  reaching(pen, MAT.linen, MAT.dead, -8, 0, 30 + push, 0, 11, 1, m.wind * 0.6);
  // Thumb and finger with a tape between them: it measures who arrives.
  pen.wire(FIGURE_HEX.brass, 2.2, [36 + push, -5, 52 + push, -3, 58 + push, 6, 52 + push, 14]);
  for (const [x, y] of [[43, -4.4], [51, -3], [57, 4]] as const) pen.dot(FIGURE_HEX.ink, x + push, y, 1);
}

const ETHER_DROP = 17;

function paintEther(pen: Pen, m: Motion, look: BossLook): void {
  const half = gone(look, 1);
  // Without the other end the bench goes down, and it stays sitting on the wreck.
  const seat = -36 + (half ? ETHER_DROP - m.hurt * 6 : 0) + m.crouch * 0.8 + m.hurt * 3 + m.fall * (half ? 4 : 16);
  const [ldx, ldy] = tipOf(m, 0);
  const [rdx, rdy] = tipOf(m, Math.PI);
  toppled(pen, m, half ? 0.9 : -0.8, () => {
    // Bench for two, and it is on the right end.
    const from = -66;
    if (half) {
      pen.shape(farSide(MAT.wood), [-34, -20, 30, seat - 13, 32, seat - 6, -32, -12], { round: 1 });
      pen.shape(MAT.ironDark, [-30, -7, -8, -9, -8, -4, -30, -2], { round: 0.8 });
      pen.shape(MAT.wood, [-38, -8, -20, -13, 34, seat - 4, 38, seat + 5, 30, 0, -30, 0, -40, -3], { round: 0.8 });
    } else pen.shape(farSide(MAT.wood), [from + 3, seat - 22, 34, seat - 22, 34, seat - 15, from + 3, seat - 14], { round: 1 });
    for (const x of half ? [] : [-60, -16, 28]) pen.shape(MAT.ironDark, [x, seat, x + 5, seat, x + 6 + rdx * 0.4, 1 + rdy, x - 1 + rdx * 0.4, 1 + rdy], { round: 0.8 });
    if (!half) {
      pen.shape(MAT.wood, [from, seat - 4, 38, seat - 4, 40, seat + 4, from - 2, seat + 4], { round: 1.2 });
      // The other place is kept with a folded blanket.
      pen.shape(MAT.sheet, [-56, seat - 15, -30, seat - 16, -28, seat - 4, -58, seat - 4], { round: 3 });
      pen.line(FIGURE_HEX.ink, 1, [-56, seat - 10, -29, seat - 10], 0.6);
    }
    pen.at(6, seat, trunkOf(m) * 0.6, () => {
      // Knees too high: the bench was made for somebody smaller.
      pen.limb(farSide(MAT.sheet), [-4, -6, 20, -20, 22 + ldx, -seat - 6 + ldy], 13, 8);
      boot(pen, farSide(MAT.dead), 22 + ldx, -seat + ldy, 1.3);
      pen.shape(MAT.linen, [-15, -76, 12, -78, 17, -40, 16, -4, -17, -4, -19, -42], { round: 5 });
      pen.limb(MAT.linen, [2, -6, 28, -18, 33 + rdx, -seat - 6 + rdy], 14.5, 8.4);
      boot(pen, MAT.dead, 33 + rdx, -seat + rdy, 1.35);
      for (const pts of [[-6, -74, -9, -40, -4, -8], [6, -70, 8, -38, 4, -14]] as const) pen.line(FIGURE_HEX.ink, 1.1, pts, 0.45);
      for (let i = 0; i < look.phase * 2; i++) pen.line(FIGURE_HEX.hollow, 1.4, [-13 + i * 5, -58 + (i % 3) * 13, -8 + i * 4, -52 + (i % 3) * 13], 0.8);
      reaching(pen, farSide(MAT.linen), MAT.dead, -13, -70, half ? -4 : -34, half ? -14 : -12, 10, 1, 0.2);
      // Long neck, veiled face and the needles that hold the veil.
      pen.limb(MAT.dead, [-2, -76, 1 + m.lean * 6, -92], 9, 7);
      const hx = 2 + m.lean * 9;
      if (gone(look, 2)) {
        face(pen, hx, -101, 9, { skin: MAT.dead, line: FIGURE_HEX.personLine, pain: 1, eyes: 'closed' });
        pen.dot(FIGURE_HEX.hollow, hx + 2, -101, 1.6, 2.6);
      } else {
        for (const r of [-1.0, -0.6, -0.2, 0.2, 0.6]) {
          const l = 27 + (r === -0.2 ? 6 : 0) + m.wind * 5;
          pen.wire(FIGURE_HEX.brass, 1.7, [hx + Math.sin(r) * 9, -103 - Math.cos(r) * 9, hx + Math.sin(r) * l, -103 - Math.cos(r) * l]);
          pen.oval(MAT.brass, hx + Math.sin(r) * l, -103 - Math.cos(r) * l, 2.2, 2.2, 0.7);
        }
        pen.soft(MAT.linen, [hx - 11, -98, hx - 8, -114, hx + 5, -116, hx + 12, -106, hx + 11, -90, hx + 5, -82, hx - 6, -83]);
        pen.dot(MAT.linen.dark, hx + 3.6, -102, 2.4, 3, 0.7);
        pen.dot(MAT.linen.dark, hx + 9, -102, 2, 3, 0.7);
        pen.line(MAT.linen.dark, 1.2, [hx + 3, -91, hx + 9, -91], 0.8);
      }
      if (gone(look, 0)) pen.shape(MAT.linen, [10, -74, 24, -66, 22, -58, 27, -52, 16, -54, 8, -62], { round: 1 });
      else if (m.fall > 0.35) pen.at(10, -66, 0.8, () => etherHand(pen, m));
    });
  });
}

export const AETHER_SOVEREIGN_FIGURE = bossFigure({
  id: 'aether_sovereign', tall: 172, size: 1.22, pen: bossPen(FIGURE_HEX.nameRim, 0.35), body: paintEther,
  arm: { at: (m, _facing, look) => [15 + m.lean * 10, -102 + (gone(look, 1) ? ETHER_DROP - m.hurt * 6 : 0) + m.crouch * 0.8 + m.hurt * 3], paint: (pen, m, look) => { if (!gone(look, 0)) etherHand(pen, m); } },
});
