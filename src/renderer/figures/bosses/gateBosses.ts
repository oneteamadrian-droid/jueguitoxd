/**
 * Bosses that were part of a building: the watchtower with one human hand, the sluice that walks, the oven with a man
 * inside and the keeper whose keys are nailed to his back. Pieces: `src/data/bossParts.ts`.
 */
import { FIGURE_HEX } from '../../../data/visualPalette';
import type { Pen } from '../figureKit';
import { face, farSide, ragged } from '../figureParts';
import type { Motion } from '../figurePose';
import {
  bossFigure, bossLegs, bossPen, chain, EMBER_HEX, gone, hangOf, hipOf, LAMP_HEX, LAMP_HOT_HEX, lantern,
  MAT, openHand, reaching, ripped, slit, swayOf, toppled, trunkOf, type BossLook,
} from './bossRig';

// ---------------------------------------------------------------- El Centinela de Hierro

function wardenRam(pen: Pen, m: Motion): void {
  const push = m.strike * 16 - m.wind * 12 - m.recoil * 4;
  pen.shape(MAT.ironDark, [-10, -9, 12, -9, 12, 9, -10, 9], { round: 2 });
  pen.shape(MAT.brass, [10, -4.4, 34 + push, -4.4, 34 + push, 4.4, 10, 4.4], { round: 1 });
  pen.shape(MAT.iron, [12, -12, 22, -12, 22, 12, 12, 12], { round: 1.6 });
  pen.shape(MAT.concrete, [32 + push, -15, 50 + push, -17, 58 + push, -8, 58 + push, 9, 50 + push, 17, 32 + push, 15], { round: 2 });
  pen.shape(MAT.rust, [36 + push, -16.4, 42 + push, -17, 42 + push, 17, 36 + push, 16], { round: 0.8 });
  pen.line(FIGURE_HEX.hollow, 1.6, [49 + push, -15, 46 + push, -5, 52 + push, 2], 0.8);
  pen.rivets(FIGURE_HEX.noiseSteelPale, [39 + push, -12, 39 + push, 0, 39 + push, 12], 1.3);
}

function paintWarden(pen: Pen, m: Motion, look: BossLook): void {
  const lame = gone(look, 1);
  const open = gone(look, 2);
  const hipY = hipOf(m, lame ? -28 : -34);
  toppled(pen, m, -0.92, () => {
    bossLegs(pen, m, { hipY, spread: 15, width: 13, boots: 1.9, cloth: MAT.ironDark, shoe: MAT.rustDark, knee: lame ? undefined : MAT.concrete });
    if (lame) pen.wire(FIGURE_HEX.brass, 3, [13, hipY + 4, 24, -10, 34, -4]);
    else pen.shape(MAT.brass, [20, hipY - 4, 26, hipY - 4, 27, -12, 21, -12], { round: 1.4 });
    pen.at(0, hipY, trunkOf(m) + (lame ? 0.09 : 0), () => {
      // Side of the tower in shade, then the front: it narrows to the gallery.
      pen.shape(farSide(MAT.concrete), [-36, 4, -14, 6, -10, -78, -28, -80], { round: 1.6 });
      pen.shape(MAT.concrete, [-24, 7, 32, 7, 25, -80, -19, -80], { round: 2 });
      for (const y of [-14, -36, -58]) pen.line(FIGURE_HEX.ink, 1.2, [-23 + y * -0.05, y, 30 + y * 0.07, y], 0.5);
      for (const [x, y] of [[-14, -4], [20, -25], [-10, -67]] as const) pen.line(FIGURE_HEX.hollow, 1.4, [x, y, x + 4, y + 7, x + 1, y + 12], 0.7);
      pen.shape(MAT.rust, [-26, -2, 33, -2, 34, 9, -27, 9], { round: 1.2 });
      pen.rivets(FIGURE_HEX.noiseBone, [-19, 4, -4, 4, 11, 4, 26, 4], 1.4);
      if (open) {
        // What it was hiding: somebody holds the lever, and does not let go.
        pen.shape(MAT.hollow, [-12, -50, 16, -51, 18, -20, -10, -18], { round: 1 });
        pen.wire(FIGURE_HEX.noiseSteelPale, 3, [6, -20, 3, -40]);
        pen.oval(MAT.brass, 3, -41, 3, 3);
        pen.limb(MAT.linen, [-13, -26, -5, -31], 7, 6);
        openHand(pen, MAT.dead, -1, -35, -0.75, 1.2, 0.7);
        pen.line(MAT.ironPale.edge, 1, [-12, -50, 16, -51], 0.8);
      } else {
        pen.shape(MAT.iron, [-15, -55, 19, -56, 21, -17, -13, -15], { round: 2 });
        pen.rivets(FIGURE_HEX.noiseSteelPale, [-11, -51, 15, -52, 17, -21, -9, -19], 1.5);
        pen.line(FIGURE_HEX.ink, 1.4, [-8, -42, 14, -43], 0.7);
        pen.line(FIGURE_HEX.ink, 1.4, [-8, -34, 15, -35], 0.7);
        pen.line(FIGURE_HEX.ink, 1.4, [-7, -26, 16, -27], 0.7);
      }
      // Gallery and roof, with its lamp.
      pen.shape(MAT.ironDark, [-32, -78, 36, -78, 33, -86, -29, -86], { round: 1.2 });
      pen.shape(MAT.iron, [-23, -86, 27, -86, 25, -104, -21, -104], { round: 1.4 });
      slit(pen, m, look, -10, -99, 34, 8);
      for (const x of [-26, -14, 2, 18, 31]) pen.wire(FIGURE_HEX.noiseSteelPale, 1.3, [x, -86, x, -93]);
      pen.shape(MAT.rustDark, [-31, -103, 35, -103, 20, -117, -14, -117], { round: 1.4 });
      pen.wire(FIGURE_HEX.noiseSteelPale, 1.8, [-8, -116, -11, -130]);
      if (look.phase >= 2) for (const x of [-20, 24]) lantern(pen, x, -78, 0.75, m.fall < 0.6, hangOf(m));
      if (gone(look, 0)) ripped(pen, 27, -34, 10, 12);
      else if (m.fall > 0.35) pen.at(26, -28, 0.8, () => wardenRam(pen, m));
    });
  });
}

export const IRON_WARDEN_FIGURE = bossFigure({
  id: 'iron_warden', hip: -34, tall: 164, size: 1.2, pen: bossPen(FIGURE_HEX.noisePaper), body: paintWarden,
  arm: { at: (m) => [19 + m.lean * 8, -63 + m.crouch + m.hurt * 4], paint: (pen, m, look) => { if (!gone(look, 0)) wardenRam(pen, m); } },
});

// ---------------------------------------------------------------- El Capataz de la Brecha

function foremanRam(pen: Pen, m: Motion): void {
  const push = m.strike * 20 - m.wind * 12;
  for (const y of [-8, 8]) pen.shape(MAT.brass, [0, y - 3, 34 + push, y - 3, 34 + push, y + 3, 0, y + 3], { round: 1 });
  pen.shape(MAT.ironDark, [-12, -14, 14, -14, 14, 14, -12, 14], { round: 2 });
  pen.shape(MAT.iron, [30 + push, -24, 42 + push, -24, 46 + push, 0, 42 + push, 24, 30 + push, 24], { round: 1.6 });
  for (const y of [-16, -5, 6, 17]) pen.shape(MAT.rust, [42 + push, y - 4, 54 + push, y, 42 + push, y + 4], { round: 0.6 });
}

function paintForeman(pen: Pen, m: Motion, look: BossLook): void {
  const lame = gone(look, 1);
  const hipY = hipOf(m, lame ? -26 : -32);
  toppled(pen, m, 0.5, () => {
    bossLegs(pen, m, { hipY, spread: 20, width: 17, boots: 2.2, cloth: MAT.rustDark, shoe: MAT.ironDark, knee: lame ? undefined : MAT.iron });
    if (lame) ripped(pen, 20, -17, 7, 8);
    pen.at(0, hipY, 0.18 + trunkOf(m) * 0.8, () => {
      // Boiler on the back, with its chimney.
      if (gone(look, 2)) {
        ripped(pen, -34, -48, 12, 14);
        chain(pen, -38, -40, -48, -14);
      } else {
        pen.shape(MAT.rustDark, [-42, -76, -33, -77, -33, -100, -43, -99], { round: 1.4 });
        pen.shape(MAT.rust, [-60, -72, -52, -80, -20, -82, -14, -72, -16, -28, -56, -26], { round: 7 });
        for (const y of [-66, -40]) pen.strap(FIGURE_HEX.noiseSteelDark, 3.4, [-58, y, -15, y - 2]);
        pen.oval(MAT.ironPale, -38, -53, 7, 7);
        pen.dot(FIGURE_HEX.ink, -38, -53, 4.6, 4.6);
        pen.line(LAMP_HEX, 1.3, [-38, -53, -35, -56]);
      }
      // The sluice itself: a leaf with its ribs, wider than tall.
      pen.shape(MAT.iron, [-32, 6, 34, 10, 40, -48, 22, -64, -24, -62, -38, -40], { round: 3 });
      for (const y of [-6, -22, -38]) pen.shape(MAT.ironDark, [-34, y - 3, 37, y - 1, 37, y + 4, -34, y + 2], { round: 1 });
      pen.rivets(FIGURE_HEX.noiseSteelPale, [-28, 0, 28, 3, -30, -30, 34, -30, -20, -54, 20, -56], 1.6);
      pen.shape(MAT.brass, [-12, -56, 12, -56, 12, -51, -12, -51], { round: 0.8 });
      // Water line of the old floods.
      pen.line(FIGURE_HEX.noisePaper, 1.4, [-33, -12, -10, -13, 12, -11, 36, -11], 0.35);
      // The head is sunk between the shoulders.
      pen.shape(MAT.ironDark, [6, -62, 34, -60, 38, -72, 28, -84, 10, -83, 3, -74], { round: 3 });
      slit(pen, m, look, 13, -77, 22, 7);
      pen.shape(MAT.rust, [2, -80, 36, -79, 32, -88, 10, -90], { round: 2 });
      if (look.phase >= 2) pen.line(EMBER_HEX, 2, [-26, -46, -18, -34, -22, -20], 0.9);
      if (look.phase === 3) pen.line(EMBER_HEX, 2, [30, -46, 22, -34, 27, -18], 0.9);
      if (gone(look, 0)) ripped(pen, 30, -22, 11, 13);
      else if (m.fall > 0.35) pen.at(28, -16, 0.6, () => foremanRam(pen, m));
    });
  });
}

export const BREACH_FOREMAN_FIGURE = bossFigure({
  id: 'breach_foreman', hip: -32, tall: 132, size: 1.2, pen: bossPen(FIGURE_HEX.noiseRust, 0.25), body: paintForeman,
  arm: { at: (m) => [24 + m.lean * 10, -50 + m.crouch + m.hurt * 4], paint: (pen, m, look) => { if (!gone(look, 0)) foremanRam(pen, m); } },
});

// ---------------------------------------------------------------- El Maestro de Hornada

function ladle(pen: Pen, m: Motion, look: BossLook): void {
  const tip = m.strike * 9 - m.wind * 9;
  reaching(pen, MAT.brown, MAT.leather, -14, 2, 13, 3, 13, -1, 1);
  pen.wire(FIGURE_HEX.noiseSteelPale, 4, [-16, 8, 42 + tip, -2]);
  pen.shape(MAT.ironDark, [36 + tip, -14, 62 + tip, -14, 57 + tip, 10, 41 + tip, 10], { round: 4 });
  pen.shape(MAT.ember, [38 + tip, -13, 60 + tip, -13, 58 + tip, -7, 40 + tip, -7], { round: 1.4 });
  if (look.phase > 1 || m.wind > 0) pen.flat(LAMP_HOT_HEX, [43 + tip, -12, 56 + tip, -12, 54 + tip, -9.6, 45 + tip, -9.6], 0.9);
  reaching(pen, MAT.brown, MAT.leather, -12, -6, 0, 5, 13, 1, 1);
}

function paintCrucible(pen: Pen, m: Motion, look: BossLook): void {
  const open = gone(look, 2);
  const hipY = hipOf(m, -24);
  toppled(pen, m, -0.6, () => {
    bossLegs(pen, m, { hipY, spread: 17, width: 17, boots: 2, cloth: MAT.brown, shoe: MAT.black });
    pen.at(0, hipY, trunkOf(m) * 0.7, () => {
      const squeeze = m.breath * 4 + m.wind * 7;
      if (gone(look, 1)) {
        ripped(pen, -34, -58, 9, 10);
        pen.soft(MAT.leather, [-38, -56, -48, -44, -52, -22, -46, -18, -42, -36, -34, -48]);
      } else {
        // Bellows: two boards and the leather between them.
        pen.soft(MAT.leather, [-26, -78, -52 - squeeze, -92, -62 - squeeze, -66, -54 - squeeze, -34, -26, -40]);
        for (const k of [0.3, 0.55, 0.8]) pen.line(FIGURE_HEX.ink, 1.5, [-26 - k * 30, -80 - k * 8, -28 - k * 34, -60, -26 - k * 28, -40 + k * 4], 0.6);
        pen.shape(MAT.wood, [-58 - squeeze, -95, -51 - squeeze, -96, -56 - squeeze, -30, -63 - squeeze, -32], { round: 1.4 });
      }
      // The belly is the oven.
      pen.shape(MAT.rust, [-34, -4, -40, -34, -34, -66, -16, -82, 18, -82, 36, -66, 42, -34, 36, -4, 20, 8, -20, 8], { round: 10 });
      for (const [y, a, b] of [[-66, -33, 35], [-6, -34, 36]] as const) pen.strap(FIGURE_HEX.noiseSteelDark, 5, [a, y, b, y]);
      if (open) {
        pen.shape(MAT.hollow, [-17, -44, -8, -54, 14, -54, 23, -44, 24, -14, -18, -14], { round: 4 });
        if (m.fall < 0.7) {
          pen.shape(MAT.ember, [-14, -15, 20, -15, 16, -27, 9, -22, 3, -33, -4, -23, -11, -29], { round: 1.4 });
          pen.flat(LAMP_HOT_HEX, [-7, -16, 14, -16, 8, -21, 3, -26, -2, -20], 0.9);
        }
        pen.wire(FIGURE_HEX.noiseSteelPale, 2.6, [24, -40, 34, -34]);
      } else {
        // The apron is its door, with the peephole.
        pen.shape(MAT.black, [-21, -47, -10, -60, 16, -60, 27, -47, 28, -10, -22, -10], { round: 5 });
        for (const y of [-42, -18]) pen.shape(MAT.ironPale, [17, y - 3, 33, y - 3, 33, y + 3, 17, y + 3], { round: 1.2 });
        pen.shape(m.fall < 0.7 ? MAT.ember : MAT.hollow, [-10, -44, 13, -44, 13, -36, -10, -36], { round: 1.6 });
        for (const x of [-4, 2, 8]) pen.line(FIGURE_HEX.ink, 1.6, [x, -44, x, -36]);
        pen.wire(FIGURE_HEX.brass, 2.6, [-15, -30, -15, -20]);
      }
      if (look.phase >= 2) pen.line(EMBER_HEX, 2.2, [-32, -48, -25, -40, -29, -28, -24, -20], 0.95);
      if (look.phase === 3) pen.line(EMBER_HEX, 2.2, [31, -58, 34, -46, 31, -34], 0.95);
      // The man is what sticks out on top.
      pen.shape(MAT.leather, [-18, -80, 20, -80, 15, -90, -12, -90], { round: 3 });
      face(pen, 4, -97, 9.6, { skin: MAT.dead, line: FIGURE_HEX.personLine, pain: Math.max(m.hurt, m.recoil), eyes: m.fall > 0.6 ? 'closed' : 'open' });
      pen.soft(MAT.leather, [-9, -88, -13, -102, -6, -114, 6, -115, 15, -108, 12, -105, 2, -106, -4, -98, -4, -88]);
      if (gone(look, 0)) ripped(pen, 34, -44, 9, 10);
      else if (m.fall > 0.35) pen.at(32, -30, 0.9, () => ladle(pen, m, look));
    });
  });
}

export const CRUCIBLE_ARCHITECT_FIGURE = bossFigure({
  id: 'crucible_architect', hip: -24, tall: 141, size: 1.24, pen: bossPen(FIGURE_HEX.noiseRust, 0.3), body: paintCrucible,
  arm: { at: (m) => [27 + m.lean * 8, -66 + m.crouch + m.hurt * 4], paint: (pen, m, look) => { if (!gone(look, 0)) ladle(pen, m, look); } },
});

// ---------------------------------------------------------------- El Tirano de Ceniza

function bigKey(pen: Pen, x: number, y: number, rot: number, len: number): void {
  pen.at(x, y, rot, () => {
    pen.shape(MAT.ironPale, [-2, 0, 2, 0, 2, -len, -2, -len], { round: 0.8 });
    pen.shape(MAT.brass, [-8, -len - 14, 0, -len - 18, 8, -len - 14, 8, -len - 4, 0, -len, -8, -len - 4], { round: 4 });
    pen.dot(FIGURE_HEX.ink, 0, -len - 9, 3.6, 4.2);
    pen.shape(MAT.ironPale, [2, -9, 9, -9, 9, -5, 5, -5, 5, -2, 2, -2], { round: 0.4 });
  });
}

function tyrantArm(pen: Pen, m: Motion): void {
  const push = m.strike * 15 - m.wind * 11;
  reaching(pen, MAT.coat, MAT.dead, -6, 0, 18 + push, 0, 10, 1, 1);
  pen.at(12 + push, 0, Math.PI / 2, () => bigKey(pen, 0, -34, Math.PI, 30));
}

function paintTyrant(pen: Pen, m: Motion, look: BossLook): void {
  const free = gone(look, 1);
  const sway = swayOf(m);
  const top = m.crouch * 1.1 + m.hurt * 5;
  toppled(pen, m, -1.02, () => {
    // It drags what ran out of the oven and set around its feet.
    if (free) {
      bossLegs(pen, m, { hipY: -30, spread: 7, width: 9, boots: 1.1, cloth: MAT.coat, shoe: MAT.dead });
      pen.shape(MAT.black, [-24, 0, -20, -6, -12, -7, -9, 1], { round: 1 });
    } else {
      pen.shape(MAT.black, [-40, 1, -36, -9, -24, -12, -20, -24, 0, -28, 18, -24, 24, -12, 38, -8, 42, 1], { round: 3 });
      for (const pts of [[-30, -5, -18, -9, -10, -4], [4, -18, 12, -10, 26, -5], [-6, -10, 0, -4]] as const) pen.line(EMBER_HEX, 1.6, pts, look.phase === 1 ? 0.65 : 1);
    }
    pen.at(0, -20 + top, trunkOf(m) + 0.05, () => {
      if (gone(look, 0)) for (const [x, y] of [[-14, -80], [-17, -66], [-12, -54]] as const) ripped(pen, x, y, 4, 5);
      else for (const [x, y, r, l] of [[-9, -54, -1.12, 46], [-9, -64, -0.8, 50], [-6, -72, -0.46, 52], [0, -78, -0.14, 46]] as const) bigKey(pen, x, y, r + hangOf(m) * 0.2, l);
      // Long coat burnt from the hem up.
      pen.shape(farSide(MAT.coat), [-13, -76, 2, -80, 6, 6, -20 + sway, 8], { round: 2 });
      pen.shape(MAT.coat, [-14, -82, 14, -82, 17, -40, 23 + sway, 4, ...ragged(21 + sway, -19 + sway, 6, 9, 7, sway), -22 + sway, 2, -15, -42], { round: 2.4 });
      pen.line(FIGURE_HEX.ink, 1.3, [3, -78, 5, -30, 7 + sway * 0.6, 6], 0.7);
      for (const y of [-68, -56, -44]) pen.dot(FIGURE_HEX.brass, 0, y, 1.7);
      for (const [x, y] of [[-14, -6], [12, -12], [-5, 0]] as const) pen.dot(FIGURE_HEX.hollow, x + sway * 0.6, y, 3.6, 5, 0.8);
      pen.strap(FIGURE_HEX.leather, 4.4, [-15, -40, 17, -40]);
      // A ring for the keys that nobody asks for any more.
      pen.wire(FIGURE_HEX.brass, 1.6, [10, -38, 8, -29, 13, -26, 17, -31, 14, -38]);
      reaching(pen, farSide(MAT.coat), MAT.dead, -12, -74, -20 + sway * 0.4, -28, 9, 1, 0.5);
      pen.shape(MAT.coat, [-19, -76, -10, -87, 10, -87, 19, -76, 14, -70, -14, -70], { round: 4 });
      if (gone(look, 2)) {
        face(pen, 3, -98, 8.6, { skin: MAT.dead, line: FIGURE_HEX.personLine, pain: 1 });
        pen.dot(FIGURE_HEX.noiseRustDark, -1, -103, 5, 4, 0.75);
      } else {
        pen.shape(MAT.ironDark, [-10, -88, -11, -104, -4, -113, 8, -113, 15, -104, 13, -92, 5, -85], { round: 3 });
        slit(pen, m, look, 0, -103, 14, 4.4);
        for (const y of [-96, -92.6]) pen.line(FIGURE_HEX.ink, 1.1, [4, y, 12, y], 0.8);
        // The keyhole.
        pen.dot(FIGURE_HEX.hollow, -5, -102, 1.8, 2);
        pen.line(FIGURE_HEX.hollow, 1.6, [-5, -101, -5, -96]);
      }
      if (m.fall > 0.35) pen.at(10, -66, 1.1, () => tyrantArm(pen, m));
    });
  });
}

export const ASHEN_TYRANT_FIGURE = bossFigure({
  id: 'ashen_tyrant', tall: 160, size: 1.2, pen: bossPen(FIGURE_HEX.noiseBone), body: paintTyrant,
  arm: { at: (m) => [11 + m.lean * 14, -94 + m.crouch * 1.1 + m.hurt * 5], paint: (pen, m) => tyrantArm(pen, m) },
});
