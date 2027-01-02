/** Ilsa and Teo, alive and as echoes: the same people in two materials. */
import { ELEMENTAL_LIGHT_HEX, FIGURE_HEX, PICKUP_ROLE_HEX } from '../../data/visualPalette';
import { cutSlice, dissolveUp } from './figureCuts';
import { mixHex } from './figureColor';
import { material, type Material, type Pen, type PenStyle } from './figureKit';
import { arm, boot, face, farSide, leg, orbitOf, pouch, slabCorners } from './figureParts';
import type { Motion } from './figurePose';

export interface PersonLook {
  readonly echo: boolean;
  readonly coat: Material;
  readonly second: Material;
  readonly trousers: Material;
  readonly metal: Material;
  readonly leather: Material;
  readonly skin: Material;
  readonly hair: Material;
  /** Own colour of the character: stripe, scarf, goggles. */
  readonly accent: string;
  readonly line: string;
}

export const LIVING_PEN: PenStyle = { rim: FIGURE_HEX.allyRim, ink: FIGURE_HEX.ink, rimWidth: 1.5, rimShade: 0.3 };
export const NAME_PEN: PenStyle = { rim: FIGURE_HEX.nameRim, ink: FIGURE_HEX.nameInk, rimWidth: 1.8, inkWidth: 0.9, rimShade: 0.16 };

/** Pale, low in contrast and with the scan lines of the tape. */
export function nameLook(accent: string): PersonLook {
  const pale = (hex: string): Material => material(hex, 'tape', 0.42, 0.55);
  return {
    echo: true,
    coat: pale(FIGURE_HEX.nameCloth),
    second: pale(mixHex(FIGURE_HEX.nameCloth, accent, 0.22)),
    trousers: pale(FIGURE_HEX.nameClothDark),
    metal: pale(FIGURE_HEX.nameMetal),
    leather: pale(FIGURE_HEX.nameClothDark),
    skin: material(FIGURE_HEX.nameSkin, null, 0.45),
    hair: pale(FIGURE_HEX.nameHair),
    accent: mixHex(accent, FIGURE_HEX.nameRim, 0.45),
    line: FIGURE_HEX.nameInk,
  };
}

const ILSA_ALIVE: PersonLook = {
  echo: false,
  coat: material(FIGURE_HEX.ilsaCoat, 'cloth', 0.9),
  second: material(FIGURE_HEX.ilsaApron, 'cloth', 0.8),
  trousers: material(FIGURE_HEX.ilsaTrousers, 'cloth', 0.8),
  metal: material(FIGURE_HEX.ilsaShield, 'metal', 1),
  leather: material(FIGURE_HEX.leather, 'cloth', 0.9),
  skin: material(FIGURE_HEX.skinPale, null, 0.8),
  hair: material(FIGURE_HEX.hairAsh, null, 1),
  accent: ELEMENTAL_LIGHT_HEX.frost,
  line: FIGURE_HEX.personLine,
};

const TEO_ALIVE: PersonLook = {
  echo: false,
  coat: material(FIGURE_HEX.teoJacket, 'cloth', 0.9),
  second: material(FIGURE_HEX.teoPack, 'cloth', 0.9),
  trousers: material(FIGURE_HEX.teoCloth, 'cloth', 0.8),
  metal: material(FIGURE_HEX.gunmetal, 'metal', 1),
  leather: material(FIGURE_HEX.leather, 'cloth', 0.9),
  skin: material(FIGURE_HEX.skinWarm, null, 0.8),
  hair: material(FIGURE_HEX.hairChestnut, null, 1),
  accent: PICKUP_ROLE_HEX,
  line: FIGURE_HEX.personLine,
};

export function personLook(id: 'ilsa' | 'teo', echo: boolean): PersonLook {
  if (echo) return nameLook(id === 'ilsa' ? ELEMENTAL_LIGHT_HEX.frost : PICKUP_ROLE_HEX);
  return id === 'ilsa' ? ILSA_ALIVE : TEO_ALIVE;
}

/** Pain on a face: hit, hurt or falling. */
export function painOf(m: Motion): number {
  return m.recoil > 0 || m.hurt > 0 || (m.pose === 'fall' && m.fall > 0) ? 1 : 0;
}

/** Marks every Name carries, over the finished body. */
export function markName(pen: Pen, m: Motion, height: number, top: number, bottom: number, shift: number): void {
  if (!pen.painting) return;
  const jump = m.pose === 'charge' ? 1 + m.wind * 1.4 : m.recoil > 0 ? 2 : 1 + m.breath * 0.18;
  cutSlice(pen.ctx, top, bottom, shift * jump, FIGURE_HEX.nameCut);
  if (m.pose === 'rest') dissolveUp(pen.ctx, m.t, height);
}

/** From the belt up, with the origin at the hip. Sitting, she is the same person. */
export function paintIlsaTorso(pen: Pen, m: Motion, k: PersonLook, kneel: number, pain: number): void {
  arm(pen, farSide(k.coat), k.second, 11, -19, 17 + m.wind * 3, -8 + m.wind * 2, -1, 8.5);
  // Coat skirt, then the wide chest.
  const sway = m.breath * 0.8 + m.stride * Math.sin(m.step) * 1.5;
  pen.shape(k.coat, [-12, -6, 12, -6, 15 + sway, 9, 6 + sway, 11, 3 + sway, 6, -3 + sway, 11.5, -14 + sway, 9], { round: 2 });
  pen.occlude(0, -2, 15, 6, 0.6);
  const chest = 1 + m.breath * 0.02;
  pen.shape(k.coat, [-15 * chest, -23, -8, -27, 8, -27, 15 * chest, -23, 13, -4, 9, 0, -10, 0, -13.5, -4], { round: 3 });
  // Apron plate with the flour still on it.
  pen.shape(k.second, [-6, -22, 8.5, -22, 11, -6, 9, 6, -7, 6, -8.5, -6], { round: 2.4 });
  pen.dot(mixHex(k.second.light, '#ffffff', 0.4), 3, -12, 3.4, 2.2, 0.35);
  pen.line(k.line, 0.7, [-5, -14, 9, -14], 0.45);
  pen.line(k.line, 0.7, [1.5, -6, 2, 5], 0.35);
  pen.strap(k.leather.mid, 2.6, [-13, -4.5, 12.6, -4.5]);
  pen.dot(k.metal.light, 2, -4.5, 1.8, 1.7);
  pouch(pen, k.leather, -12.5, -3.4, 5.4, 6);
  pen.strap(k.leather.mid, 2, [-10, -25, 9, -6]);
  // Near shoulder: a rounded iron plate with her colour.
  arm(pen, k.coat, k.second, -12, -20, -15 - m.wind * 2, -4 + m.recoil * 3, 1, 9);
  pen.shape(k.metal, [-20, -19, -17, -26, -9, -28, -5.5, -22, -8, -16, -17, -14.5], { round: 3 });
  pen.line(k.accent, 1.7, [-18, -18.6, -8.4, -20], 0.95);
  pen.rivets(k.metal.edge, [-14.5, -23.6, -9.4, -24]);
  pen.occlude(1, -26, 10, 4.5, 0.65);
  // Head: headscarf knotted behind, grey strand in front.
  const hx = 1.5 + m.lean * 5;
  const hy = -34.5 + kneel * 4 + m.recoil * 1.5;
  pen.limb(k.skin, [0, -25, hx, hy + 5], 6.5, 6);
  pen.soft(k.hair, [hx - 9, hy - 3, hx - 4, hy - 9, hx + 6, hy - 9, hx + 9, hy - 2, hx + 5, hy + 3, hx - 6, hy + 9, hx - 10, hy + 6]);
  face(pen, hx + 0.8, hy, 7, { skin: k.skin, line: k.line, pain });
  const scarf = material(k.echo ? k.second.mid : mixHex(k.accent, FIGURE_HEX.ilsaCoat, 0.35), 'cloth', 0.8, 0.7);
  pen.soft(scarf, [hx - 9.4, hy - 1, hx - 8.6, hy - 9, hx - 1, hy - 12.4, hx + 7.6, hy - 9.6, hx + 9.4, hy - 4.6, hx + 2, hy - 5.6, hx - 4, hy - 3.4]);
  pen.soft(scarf, [hx - 8, hy - 3, hx - 14 - sway, hy + 1, hx - 15 - sway, hy + 7, hx - 9.4, hy + 3]);
  pen.line(scarf.dark, 0.8, [hx - 6.8, hy - 5.8, hx + 0.5, hy - 9.4, hx + 7, hy - 7.4], 0.7);
  pen.line(k.hair.light, 1, [hx + 5.6, hy - 5, hx + 8, hy - 1.4], 0.9);
}

/** Ilsa, 38, shield bearer who was a baker: wide, planted, headscarf and apron over the armour. */
export function paintIlsa(pen: Pen, m: Motion, k: PersonLook): void {
  const kneel = m.pose === 'fall' ? m.fall : 0;
  const down = m.crouch + kneel * 15 - m.bob;
  const pain = painOf(m);
  // She falls to her knees and stays behind the shield.
  if (kneel > 0.3) {
    pen.limb(farSide(k.trousers), [-5, -22 + down, 6, -5, -8, -3], 9, 7);
    pen.limb(k.trousers, [4, -22 + down, 13, -5, -2, -2.5], 9.5, 7);
    boot(pen, k.leather, -9, 0, 0.9);
  } else {
    leg(pen, m, 1, k.trousers, k.leather, { hipX: -5, hipY: -22 + down, footX: -8, width: 9.5, bootSize: 1.1, reach: 6 });
    leg(pen, m, 0, k.trousers, k.leather, { hipX: 5, hipY: -22 + down, footX: 6, width: 10, bootSize: 1.1, reach: 6, knee: k.metal });
  }
  pen.at(0, -20 + down, m.lean * 0.7 + kneel * 0.3, () => paintIlsaTorso(pen, m, k, kneel, pain));
  pen.occlude(1, -20 + down, 15, 3.5, 0.35);
}

/** Her shield is as tall as she is: a door leaf with a slit. It stands on the side she looks at. */
export function paintIlsaShield(pen: Pen, m: Motion, k: PersonLook, facing: number): void {
  const o = orbitOf(facing, 1, 1, 0.62);
  const h = 53;
  const w = 27;
  const c = slabCorners(o, w, h);
  const push = m.strike * 3 + m.wind * 2;
  pen.at(o.x * push, o.y * push * 0.4 - m.bob * 0.6, 0, () => {
    const side = Math.sign(o.x || 1) * (1 - o.open) * 5;
    // Thickness of the board on the side away from us.
    if (Math.abs(side) > 0.6) pen.shape(farSide(k.metal), [c[0] - side, c[1] + 1, c[2] - side, c[3] + 1, c[4] - side, c[5] - 1, c[6] - side, c[7] - 1], { round: 3 });
    pen.shape(o.inside ? farSide(k.metal) : k.metal, c, { round: 3.6 });
    const at = (u: number, v: number): readonly [number, number] => {
      const x = c[0] + (c[2] - c[0]) * u;
      const top = c[1] + (c[3] - c[1]) * u;
      const bottom = c[7] + (c[5] - c[7]) * u;
      return [x, top + (bottom - top) * v];
    };
    const quad = (u0: number, v0: number, u1: number, v1: number): number[] => [...at(u0, v0), ...at(u1, v0), ...at(u1, v1), ...at(u0, v1)];
    if (o.inside) {
      pen.strap(k.leather.mid, 3, [...at(0.2, 0.42), ...at(0.8, 0.42)]);
      pen.strap(k.leather.mid, 3, [...at(0.2, 0.62), ...at(0.8, 0.62)]);
      return;
    }
    const frame = material(mixHex(k.metal.mid, '#ffffff', 0.18), 'metal', 0.9);
    pen.shape(frame, quad(0.1, 0.05, 0.9, 0.13), { round: 1 });
    pen.shape(frame, quad(0.1, 0.87, 0.9, 0.95), { round: 1 });
    pen.flat(FIGURE_HEX.ink, quad(0.2, 0.19, 0.8, 0.26));
    pen.flat(k.accent, quad(0.26, 0.215, 0.74, 0.24), 0.9);
    // Her colour across the middle, chipped by impacts.
    pen.flat(k.accent, quad(0.06, 0.44, 0.94, 0.56), k.echo ? 0.55 : 0.88);
    pen.flat(k.metal.dark, quad(0.3, 0.42, 0.42, 0.5), 0.9);
    pen.flat(k.metal.dark, quad(0.72, 0.52, 0.8, 0.58), 0.9);
    pen.line(k.metal.dark, 1.1, [...at(0.2, 0.7), ...at(0.45, 0.64), ...at(0.6, 0.74)], 0.9);
    pen.line(k.metal.edge, 0.6, [...at(0.2, 0.72), ...at(0.45, 0.66), ...at(0.6, 0.76)], 0.8);
    const r: number[] = [];
    for (const v of [0.09, 0.91]) for (const u of [0.2, 0.5, 0.8]) r.push(...at(u, v));
    pen.rivets(k.metal.edge, r, 0.8);
  });
  if (k.echo && pen.painting) cutSlice(pen.ctx, -37, -30, -4, FIGURE_HEX.nameCut);
}

/** Teo, 22, sapper: thin, tilted by a pack that is too big, always about to say something. */
export function paintTeo(pen: Pen, m: Motion, k: PersonLook): void {
  const sit = m.pose === 'fall' ? m.fall : 0;
  const down = m.crouch + sit * 14 - m.bob * 1.2;
  if (sit > 0.3) {
    // The pack wins at last and he ends up sitting.
    pen.limb(farSide(k.trousers), [-3, -19 + down, 7, -12, 14, -3], 7, 5);
    boot(pen, farSide(k.leather), 16, 0, 0.9);
    pen.limb(k.trousers, [-1, -18 + down, 11, -8, 19, -2], 7.4, 5.4);
    boot(pen, k.leather, 21, 0.4, 0.95);
  } else {
    leg(pen, m, 1, k.trousers, k.leather, { hipX: -3, hipY: -20 + down, footX: -5, width: 6.6, reach: 8 });
    leg(pen, m, 0, k.trousers, k.leather, { hipX: 2.4, hipY: -20 + down, footX: 5, width: 7, reach: 8 });
  }
  pen.at(0, -18 + down, 0.13 + m.lean - sit * 0.5, () => {
    const swing = m.breath * 0.8 + m.stride * Math.sin(m.step) * 2;
    // Pack with a bedroll, a spool of fuse and the antenna.
    const bend = swing * 0.9 - m.recoil * 4;
    pen.wire(k.metal.light, 1.1, [-15, -23, -17.5 - bend * 0.4, -33, -18 - bend, -40]);
    pen.oval(material(k.accent, null, 0.8), -18 - bend, -40.4, 2, 2);
    pen.shape(k.second, [-23, -24, -7, -27, -5, -2, -20, 1, -24, -5], { round: 3 });
    pen.shape(k.leather, [-24, -30, -8, -32.5, -6.6, -26, -23.4, -23], { round: 3 });
    pen.line(k.line, 0.8, [-19, -29.8, -18.4, -24.4], 0.7);
    pen.line(k.line, 0.8, [-12, -31, -11.4, -25.8], 0.7);
    pen.oval(k.metal, -18.6, -8, 5, 5.4);
    pen.dot(k.accent, -18.6, -8, 3, 3.2, 0.9);
    pen.dot(k.line, -18.6, -8, 1.2, 1.3);
    pen.occlude(-7, -13, 6, 14, 0.7);
    arm(pen, farSide(k.coat), k.skin, 6, -19, 12 + m.wind * 5, -10 - m.wind * 12, -1, 6);
    // Narrow jacket, open collar.
    pen.shape(k.coat, [-9, -20, -4, -24, 6, -24, 9.6, -19, 8, -4, 9.6, 4 + swing * 0.3, -8.6, 4, -9.4, -6], { round: 2.4 });
    pen.line(k.line, 0.8, [3.4, -22, 2.4, -8, 3, 3], 0.7);
    pen.line(k.coat.light, 0.8, [4.6, -20, 3.8, -8], 0.6);
    pen.strap(k.leather.mid, 2.3, [-6.4, -23, 7.8, -4]);
    pen.strap(k.leather.mid, 2.5, [-9, -3, 8.6, -3]);
    // Satchel charge on the hip: two sticks and a wire.
    pen.at(-6, -2 + m.wind * -2, 0.06 + swing * 0.05, () => {
      pen.shape(k.leather, [-6, 0, 6.4, 0, 6, 9.4, -5.4, 9.4], { round: 1.6 });
      pen.line(k.line, 0.9, [-5.6, 4, 6, 4], 0.75);
      pen.dot(k.accent, 0.3, 5.6, 1.5, 1.4);
      pen.wire(k.accent, 0.9, [3.6, 0, 6, -3, 8.6, -2]);
    });
    // Near arm: throws when he charges, holds the strap when he does not.
    if (m.strike > 0) arm(pen, k.coat, k.skin, -5.4, -19, 15, -22, -1, 6.6);
    else if (m.wind > 0) arm(pen, k.coat, k.skin, -5.4, -19, -13 - m.wind * 3, -27 - m.wind * 3, 1, 6.6);
    else if (m.recoil > 0) arm(pen, k.coat, k.skin, -5.4, -19, -13, -9, 1, 6.6);
    else arm(pen, k.coat, k.skin, -5.4, -19, 1.6, -11 + m.breath, 1, 6.6);
    if (m.wind > 0) pen.shape(k.leather, [-20 - m.wind * 3, -34 - m.wind * 3, -11 - m.wind * 3, -35 - m.wind * 3, -10 - m.wind * 3, -28 - m.wind * 3, -19 - m.wind * 3, -27 - m.wind * 3], { round: 1.4 });
    const hx = 2.6 + m.lean * 4;
    const hy = -29.6 + m.recoil * 1.5 + sit * 2;
    pen.limb(k.skin, [0.6, -21, hx, hy + 4], 5, 5);
    // Scarf in his colour.
    const scarf = material(k.echo ? k.second.mid : mixHex(k.accent, '#ffffff', 0.1), 'cloth', 0.9, 0.7);
    pen.soft(scarf, [-6, -21, -5, -25.6, 3, -26.6, 8.6, -23.6, 6, -19.4, -1, -18.4]);
    pen.soft(scarf, [-4, -21, -9 - swing, -17, -10 - swing * 1.4, -11, -5.4 - swing, -14]);
    face(pen, hx, hy, 6.2, { skin: k.skin, line: k.line, pain: painOf(m) });
    // Hair that no comb has met, goggles pushed up.
    pen.soft(k.hair, [hx - 7.4, hy + 2, hx - 8.6, hy - 5, hx - 6, hy - 11, hx - 1, hy - 10, hx + 2, hy - 13, hx + 5, hy - 9.6, hx + 8.4, hy - 9, hx + 7, hy - 4.4, hx, hy - 5.6, hx - 4, hy - 2]);
    pen.line(k.line, 2.8, [hx - 7.6, hy - 4, hx + 7.2, hy - 6.2]);
    for (const gx of [0.4, 5.2]) {
      pen.oval(k.metal, hx + gx, hy - 5.9, 2.7, 2.4, 0.8);
      pen.dot(k.accent, hx + gx, hy - 5.9, 1.6, 1.4);
      pen.dot('#ffffff', hx + gx - 0.5, hy - 6.4, 0.5, 0.5, 0.9);
    }
  });
  pen.occlude(0, -18 + down, 10, 3.4, 0.35);
}
