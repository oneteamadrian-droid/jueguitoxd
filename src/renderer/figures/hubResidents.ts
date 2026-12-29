/**
 * Grounded painted figures for all Amarra Hub NPCs and living residents (`docs/art/VISUAL_BIBLE.md`).
 * Built with `figureKit.ts` / `figureParts.ts` and `visualPalette.ts` (zero hardcoded hex colors,
 * zero floating emoji medallions). Drawn through `drawFigure` for atlas baking and headless fallback.
 */
import {
  ACT1_LAMP_AMBER_HEX, ACT1_LAMP_HOT_HEX, BRUN_ROLE_HEX, ELEMENTAL_LIGHT_HEX,
  FIGURE_HEX, getPalette, HIT_FLASH_HEX, PICKUP_ROLE_HEX, UI_ROLE_HEX,
} from '../../data/visualPalette';
import { drawFigure, FIGURE_HEAVY_CELL, figureTopPx, type Figure } from '../atlas/figureBodies';
import { drawAnchoredShadow } from '../depth/depth25DMetrics';
import { LIVING_PEN, paintIlsa, paintTeo, personLook } from './allyFigures';
import { mixHex } from './figureColor';
import { material, type Material, type Pen, type Pts } from './figureKit';
import { arm, face, farSide, leg, pouch } from './figureParts';
import type { FigurePose, Motion } from './figurePose';

export const HUB_RESIDENT_IDS = [
  'npc_korvus', 'npc_vex', 'npc_orin', 'npc_seren', 'npc_kael',
  'mara', 'ilsa', 'teo', 'mila', 'candela', 'postman', 'children',
] as const;

export type HubResidentId = (typeof HUB_RESIDENT_IDS)[number];

export interface HubResidentLook { readonly variant: number; }

export interface HubResidentDrawOpts {
  readonly facing?: number; readonly near?: boolean; readonly accentColor?: string; readonly label?: string;
  readonly pose?: FigurePose; readonly scale?: number; readonly withSuitcases?: boolean; readonly omitHelmetBall?: boolean;
}

const MAT = {
  soot: material(FIGURE_HEX.noiseCoat, 'cloth', 0.85),
  apronLeather: material(FIGURE_HEX.noiseRust, 'cloth', 0.9),
  leather: material(FIGURE_HEX.leather, 'cloth', 0.9),
  steel: material(FIGURE_HEX.gunmetal, 'metal', 1),
  steelDark: material(FIGURE_HEX.noiseSteelDark, 'metal', 0.95),
  brass: material(FIGURE_HEX.brass, 'metal', 0.95),
  cloakVex: material(mixHex(FIGURE_HEX.noiseCoatBrown, FIGURE_HEX.noiseSteelDark, 0.35), 'cloth', 0.88),
  coatOrin: material(FIGURE_HEX.noiseCoatBlue, 'cloth', 0.88),
  coatKael: material(FIGURE_HEX.noiseCoatOlive, 'cloth', 0.9),
  capKael: material(FIGURE_HEX.reyesCap, 'cloth', 0.9),
  coatMara: material(mixHex(FIGURE_HEX.ilsaApron, UI_ROLE_HEX, 0.42), 'cloth', 0.72),
  apronMara: material(FIGURE_HEX.bandage, 'cloth', 0.65),
  apronMila: material(FIGURE_HEX.ilsaApron, 'cloth', 0.75),
  coatMila: material(FIGURE_HEX.teoCloth, 'cloth', 0.82),
  shawlCandela: material(FIGURE_HEX.noiseCoatBrown, 'cloth', 0.85),
  skirtCandela: material(FIGURE_HEX.noiseCoat, 'cloth', 0.8),
  capePost: material(mixHex(FIGURE_HEX.noiseCoatBlue, FIGURE_HEX.ilsaShield, 0.45), 'cloth', 0.88),
  sahriCape: material(FIGURE_HEX.sahriCape, 'cloth', 0.8),
  sahriCloth: material(FIGURE_HEX.sahriCloth, 'cloth', 0.82),
  sahriSkin: material(FIGURE_HEX.sahriSkin, null, 0.72),
  sahriHair: material(FIGURE_HEX.sahriHair, null, 1),
  trousersDark: material(FIGURE_HEX.ilsaTrousers, 'cloth', 0.82),
  trousersWarm: material(FIGURE_HEX.reyesTrousers, 'cloth', 0.82),
  paper: material(FIGURE_HEX.noisePaper, null, 0.6),
  crate: material(FIGURE_HEX.crateWood, 'rust', 0.9),
  skinWarm: material(FIGURE_HEX.skinWarm, null, 0.8),
  skinPale: material(FIGURE_HEX.skinPale, null, 0.8),
  hairGrey: material(FIGURE_HEX.hairGrey, null, 0.95),
  hairAsh: material(FIGURE_HEX.hairAsh, null, 0.95),
  hairChestnut: material(FIGURE_HEX.hairChestnut, null, 0.95),
  kidCoatA: material(FIGURE_HEX.teoJacket, 'cloth', 0.85),
  kidCoatB: material(FIGURE_HEX.ilsaCoat, 'cloth', 0.85),
} as const;

const SAHRI_FRECKLES = [[-0.5, 2.2], [0.8, 1.5], [2.1, 2.8], [3.2, 1.4], [3.8, 2.6]] as const;
const FOOT_SHADOW_Y = 12.6;
const RESIDENT_RADIUS = 14;
const RESIDENT_ACTORS: Readonly<Record<HubResidentId, object>> = Object.fromEntries(
  HUB_RESIDENT_IDS.map((id) => [id, { id }]),
) as Record<HubResidentId, object>;

function standLegs(pen: Pen, m: Motion, trousers: Material, width = 7.4, hipY = -22, spread = 5.2): void {
  leg(pen, m, 1, trousers, MAT.leather, { hipX: -spread * 0.55, hipY, footX: -spread, width, reach: 5 });
  leg(pen, m, 0, trousers, MAT.leather, { hipX: spread * 0.55, hipY, footX: spread, width: width + 0.4, reach: 5 });
}

function paintHead(pen: Pen, hx: number, hy: number, r: number, skin: Material, neckY = -24, hair?: Material, hairPts?: Pts): void {
  pen.limb(skin, [0, neckY, hx, hy + r * 0.78], r * 0.88, r * 0.82);
  face(pen, hx, hy, r, { skin, line: FIGURE_HEX.personLine, pain: 0 });
  if (hair && hairPts) pen.soft(hair, hairPts);
}

function paintKorvus(pen: Pen, m: Motion): void {
  const down = m.crouch - m.bob;
  standLegs(pen, m, MAT.trousersDark, 9.2, -21 + down, 6.6);
  pen.at(0, -19 + down, m.lean * 0.5, () => {
    const chest = 1 + m.breath * 0.024;
    arm(pen, farSide(MAT.soot), MAT.leather, 11, -19, 17, -9 + m.breath * 0.7, -1, 8.6);
    pen.shape(MAT.soot, [-15 * chest, -23, -8, -27, 8, -27, 15 * chest, -23, 13, -3, 12, 8, -12, 8, -14, -3], { round: 3 });
    pen.shape(MAT.apronLeather, [-9.5, -22, 9.5, -22, 11.5, -4, 10.5, 11, -10.5, 11, -11, -4], { round: 2.2 });
    pen.strap(FIGURE_HEX.leather, 2.4, [-13, -4, 13, -4]);
    pen.strap(FIGURE_HEX.leather, 1.8, [-7, -25, -7, -21]);
    pen.strap(FIGURE_HEX.leather, 1.8, [7, -25, 7, -21]);
    pen.dot(FIGURE_HEX.noiseSteelPale, -3, -9, 3.6, 2.4, 0.35);
    arm(pen, MAT.soot, MAT.leather, -12, -20, 6, -10 + m.breath * 0.8, 1, 8.8);
    // Iron forge tongs with warm ember tip
    pen.wire(MAT.steel.light, 1.7, [3, -10, 17, -14, 24, -18]);
    pen.wire(MAT.steelDark.light, 1.5, [5, -8.4, 18, -12, 24.5, -14.8]);
    pen.dot(ACT1_LAMP_AMBER_HEX, 23.6, -16.4, 2.3, 1.9, 0.9);
    pen.dot(ACT1_LAMP_HOT_HEX, 23.6, -16.4, 1.0, 0.9, 0.95);
    const hx = 1.4;
    const hy = -33.5 + m.breath * 0.35;
    paintHead(pen, hx, hy, 6.8, MAT.skinWarm, -25, MAT.hairGrey, [hx - 7.8, hy - 3, hx - 5, hy - 10, hx + 4, hy - 10.4, hx + 7.2, hy - 5.2, hx + 2, hy - 6.6, hx - 5, hy - 3.6]);
    pen.soft(MAT.hairGrey, [hx - 4.4, hy + 2.8, hx + 1.6, hy + 3.4, hx + 6.4, hy + 2.6, hx + 5.2, hy + 8.6, hx - 1.4, hy + 9.2, hx - 5.8, hy + 6.4]);
  });
}

function paintVex(pen: Pen, m: Motion): void {
  const down = m.crouch - m.bob;
  standLegs(pen, m, MAT.trousersDark, 6.8, -23 + down, 4.6);
  pen.at(0, -21 + down, m.lean * 0.45, () => {
    const sway = m.breath * 0.7;
    arm(pen, farSide(MAT.cloakVex), MAT.leather, 7, -18, 12, -8, -1, 5.8);
    pen.shape(MAT.cloakVex, [-10, -22, -5, -25, 6, -25, 11, -21, 13 + sway, 10, 4 + sway, 13, -11 + sway, 12, -13, -4], { round: 2.6 });
    pen.shape(MAT.cloakVex, [-12, -22, -6, -26, 7, -26, 12, -21, 9, -11, -9, -11], { round: 2.6 });
    pen.line(PICKUP_ROLE_HEX, 1.5, [-8, -11.4, 8, -11.4], 0.85);
    pen.dot(PICKUP_ROLE_HEX, 2.5, -21.5, 1.9, 1.9);
    pen.at(-8.5, -2, 0.14 + sway * 0.04, () => {
      pen.shape(MAT.leather, [-4.5, 0, 5.5, 0, 5.2, 8.6, -4.2, 8.6], { round: 1.2 });
      pen.shape(MAT.paper, [-3, -3.4, 4, -3.4, 4, 1, -3, 1], { round: 0.7, ink: 0.7 });
      pen.dot(ACT1_LAMP_AMBER_HEX, 0.8, 3.8, 1.4, 1.4);
    });
    arm(pen, MAT.cloakVex, MAT.leather, -7.5, -18, 4, -10 + m.breath * 0.6, 1, 6.2);
    const hx = 1.4;
    const hy = -33 + m.breath * 0.35;
    paintHead(pen, hx, hy, 6.0, MAT.skinPale, -24, MAT.cloakVex, [hx - 9.4, hy + 4, hx - 9.8, hy - 7, hx - 2.6, hy - 12.2, hx + 7.2, hy - 9.4, hx + 8.6, hy - 4.8, hx + 2, hy - 6.2, hx - 4.4, hy - 3, hx - 5.4, hy + 4.4]);
  });
}

function paintOrin(pen: Pen, m: Motion): void {
  const down = m.crouch - m.bob;
  standLegs(pen, m, MAT.trousersWarm, 7.0, -23 + down, 4.8);
  pen.at(0, -21 + down, m.lean * 0.5, () => {
    const sway = m.breath * 0.7;
    pen.shape(MAT.paper, [-16, -24, -11.5, -26, -8.5, -12, -13, -10], { round: 1, ink: 0.8 });
    pen.shape(MAT.paper, [-12, -26, -7.5, -27.5, -5.5, -13, -10, -11.5], { round: 1, ink: 0.8 });
    arm(pen, farSide(MAT.coatOrin), MAT.skinWarm, 7.2, -19, 13, -10 + m.breath * 0.6, -1, 6);
    pen.shape(MAT.coatOrin, [-9.5, -21, -4.5, -25, 5.5, -25, 9.8, -21, 9.2, -4, 11 + sway, 11, -10.5 + sway, 11, -9.2, -4], { round: 2.2 });
    pen.line(ELEMENTAL_LIGHT_HEX.frost, 1.3, [3.2, -22, 2.8, -4], 0.85);
    pen.strap(FIGURE_HEX.leather, 2.3, [-7.2, -23.5, 8.6, -3.4]);
    pen.strap(FIGURE_HEX.leather, 2.2, [-9.2, -4, 9, -4]);
    pen.at(-8.4, -3.2, 0.08 + sway * 0.04, () => {
      pen.shape(MAT.leather, [-6, 0, 6.4, 0, 6, 10.2, -5.6, 10.2], { round: 1.5 });
      pen.line(FIGURE_HEX.brass, 1.0, [-5, 4.2, 5.4, 4.2], 0.85);
    });
    arm(pen, MAT.coatOrin, MAT.skinWarm, -6.4, -19, 4.5, -11 + m.breath * 0.6, 1, 6.2);
    pen.oval(MAT.brass, 7.2, -11 + m.breath * 0.6, 2.6, 2.6, 0.7);
    pen.dot(ELEMENTAL_LIGHT_HEX.frost, 7.2, -11 + m.breath * 0.6, 1.4, 1.4, 0.95);
    const hx = 1.6;
    const hy = -33 + m.breath * 0.35;
    paintHead(pen, hx, hy, 6.1, MAT.skinWarm, -24, MAT.hairChestnut, [hx - 7.2, hy + 1, hx - 7.8, hy - 7, hx - 1, hy - 10.6, hx + 6.6, hy - 8.6, hx + 7.2, hy - 4.4, hx + 0.5, hy - 5.6, hx - 4.2, hy - 2]);
  });
}

function paintSeren(pen: Pen, m: Motion, look: HubResidentLook): void {
  const down = m.crouch - m.bob;
  const showSuitcases = look.variant !== 0;
  standLegs(pen, m, MAT.sahriCloth, 6.6, -24 + down, 4.4);
  if (showSuitcases) {
    // Heavy grounded travel suitcase at her feet
    pen.shape(MAT.crate, [11, -13, 27, -13, 27, 0, 11, 0], { round: 1.4 });
    pen.strap(FIGURE_HEX.leather, 1.8, [15, -12.6, 15, -0.4]);
    pen.strap(FIGURE_HEX.leather, 1.8, [23, -12.6, 23, -0.4]);
    pen.wire(FIGURE_HEX.brass, 1.2, [17, -13, 17, -16, 21, -16, 21, -13]);
    pen.rivets(FIGURE_HEX.brass, [15, -6.5, 23, -6.5], 0.8);
  }
  pen.at(0, -22 + down, m.lean * 0.35, () => {
    const sway = m.breath * 0.7;
    arm(pen, farSide(MAT.sahriCloth), MAT.sahriSkin, 6.6, -18, 12, -5, -1, 5.4);
    pen.shape(MAT.sahriCape, [-9.2, -21, -5.5, -24.5, 5.5, -24.5, 9.2, -21, 12.6 + sway, 13, 0 + sway, 15, -13 + sway, 13], { round: 5 });
    pen.line(ELEMENTAL_LIGHT_HEX.void, 1.3, [-7.5, 9.5, 0, 11, 7.5, 9.5], 0.75);
    pen.shape(MAT.sahriCape, [-7.8, -21, -4, -24.8, 4.6, -24.8, 8, -21, 3, -17.4, -3.6, -17.6], { round: 2.2 });
    arm(pen, MAT.sahriCloth, MAT.sahriSkin, -6.6, -17, -12, -4 + m.breath * 0.5, 1, 5.6);
    if (showSuitcases) {
      pen.shape(MAT.leather, [-21, -3.6, -9.6, -3.6, -9.6, 7.4, -21, 7.4], { round: 1.2 });
      pen.line(FIGURE_HEX.brass, 0.9, [-19, 1.8, -11.6, 1.8], 0.85);
    }
    const hx = 1.4;
    const hy = -33 + m.breath * 0.3;
    pen.limb(MAT.sahriSkin, [-1, -23, hx - 0.6, hy + 5], 4.8, 4.6);
    pen.at(hx, hy, 0, () => face(pen, 0, 0, 5.2, { skin: MAT.sahriSkin, line: FIGURE_HEX.personLine, pain: 0 }), false, 1.2);
    for (const [fx, fy] of SAHRI_FRECKLES) pen.dot(FIGURE_HEX.sahriFreckle, hx + fx, hy + fy, 0.55);
    pen.soft(MAT.sahriHair, [hx - 6.8, hy + 4, hx - 7.2, hy - 6, hx, hy - 10.6, hx + 5.8, hy - 8.4, hx + 5.2, hy - 5.2, hx - 2.6, hy - 4.4, hx - 4.4, hy + 5.6]);
  });
}

function paintKael(pen: Pen, m: Motion): void {
  const down = m.crouch - m.bob;
  standLegs(pen, m, MAT.trousersWarm, 8.2, -23 + down, 5.6);
  pen.at(0, -21 + down, m.lean * 0.4, () => {
    const chest = 1 + m.breath * 0.02;
    const sway = m.breath * 0.6;
    arm(pen, farSide(MAT.coatKael), MAT.leather, 9.6, -20, 14, -7, -1, 7.2);
    pen.shape(MAT.coatKael, [-12.5 * chest, -22, -6.5, -26, 6.5, -26, 12.5 * chest, -22, 11, -4, 13 + sway, 13, -12.5 + sway, 13, -11, -4], { round: 2.6 });
    pen.strap(FIGURE_HEX.leather, 2.6, [-11.4, -4, 11.4, -4]);
    pen.strap(FIGURE_HEX.leather, 2.0, [-9.2, -24.5, 8.8, -4.5]);
    pen.rivets(FIGURE_HEX.brass, [-3.4, -18, 3.6, -18, -3.4, -12, 3.6, -12], 0.75);
    // Collar radio handset & whip antenna
    pen.shape(MAT.steel, [-11.5, -24.5, -6, -24.5, -6, -16, -11.5, -16], { round: 1.2 });
    pen.wire(MAT.steel.light, 1.1, [-9, -24.5, -11.5, -39]);
    pen.dot(BRUN_ROLE_HEX, -8.8, -19, 1.4, 1.4, 0.95);
    arm(pen, MAT.coatKael, MAT.leather, -9.4, -20, -4, -9 + m.breath * 0.5, 1, 7.6);
    const hx = 1.6;
    const hy = -34 + m.breath * 0.3;
    paintHead(pen, hx, hy, 6.4, MAT.skinWarm, -25);
    pen.wire(FIGURE_HEX.gunmetal, 1.0, [-7, -23.5, hx - 4.4, hy + 1.2]);
    pen.dot(BRUN_ROLE_HEX, hx - 4.2, hy + 1.2, 1.2, 1.2);
    pen.shape(MAT.capKael, [hx - 8.4, hy - 4.6, hx - 8.2, hy - 10.6, hx + 1, hy - 12.2, hx + 8.4, hy - 9.4, hx + 7.8, hy - 4.8], { round: 1.8 });
    pen.shape(MAT.leather, [hx + 1.5, hy - 5.6, hx + 11.4, hy - 4.6, hx + 11, hy - 2.8, hx + 1.5, hy - 3.6], { round: 0.9 });
  });
}

function paintMara(pen: Pen, m: Motion): void {
  const down = m.crouch - m.bob;
  standLegs(pen, m, MAT.trousersDark, 7.0, -23 + down, 4.6);
  pen.at(0, -21 + down, m.lean * 0.35, () => {
    const sway = m.breath * 0.6;
    arm(pen, farSide(MAT.coatMara), MAT.skinPale, 7.6, -19, 12.4, -8, -1, 6.0);
    pen.shape(MAT.coatMara, [-10.2, -21.5, -5.2, -25, 5.4, -25, 10.2, -21.5, 9.6, -4, 11.4 + sway, 12, -11.2 + sway, 12, -9.6, -4], { round: 2.4 });
    pen.shape(MAT.apronMara, [-6.4, -20.5, 6.6, -20.5, 7.4, -3, 7.2, 10, -7, 10, -7.2, -3], { round: 1.8 });
    pen.strap(FIGURE_HEX.leather, 2.0, [-9.4, -4.4, 9.4, -4.4]);
    pouch(pen, MAT.leather, -10.2, -3.5, 5.2, 6.0);
    pen.line(MAT.steel.mid, 1.2, [-4.2, -24, -4.6, -15, 0.2, -12, 4.8, -15, 4.2, -24], 0.85);
    pen.dot(FIGURE_HEX.brass, 0.2, -11.8, 1.6, 1.6);
    arm(pen, MAT.coatMara, MAT.skinPale, -7.4, -19, 2.6, -10 + m.breath * 0.6, 1, 6.2);
    const hx = 1.4;
    const hy = -33 + m.breath * 0.3;
    pen.oval(MAT.hairAsh, hx - 7.8, hy + 2.6, 3.8, 3.4);
    paintHead(pen, hx, hy, 6.1, MAT.skinPale, -24, MAT.hairAsh, [hx - 7.2, hy + 1, hx - 7.6, hy - 7.4, hx - 0.5, hy - 10.6, hx + 6.8, hy - 8.4, hx + 7.2, hy - 4.4, hx + 1, hy - 5.6, hx - 4.4, hy - 2]);
  });
}

function paintMila(pen: Pen, m: Motion): void {
  const down = m.crouch - m.bob;
  standLegs(pen, m, MAT.trousersDark, 6.2, -20 + down, 4.2);
  pen.at(0, -18 + down, m.lean * 0.4, () => {
    const sway = m.breath * 0.6;
    arm(pen, farSide(MAT.coatMila), MAT.skinPale, 6.6, -16.5, 11, -7.5, -1, 5.2);
    pen.shape(MAT.coatMila, [-8.6, -18.5, -4.5, -21.5, 4.8, -21.5, 8.8, -18.5, 8.2, -3, 9.6 + sway, 9, -9.4 + sway, 9, -8.2, -3], { round: 2.2 });
    pen.shape(MAT.apronMila, [-6.4, -17.4, 6.6, -17.4, 7.6, 8, -7.4, 8], { round: 1.8 });
    pen.dot(HIT_FLASH_HEX, 2.2, -7.6, 3.8, 2.4, 0.42);
    pen.dot(UI_ROLE_HEX, -2.4, 1.4, 3.2, 2.0, 0.36);
    pen.dot(FIGURE_HEX.noiseSteelDark, -3.0, -4.2, 2.2, 1.4, 0.45);
    pen.dot(FIGURE_HEX.noiseSteelDark, 3.4, 2.6, 1.8, 1.2, 0.38);
    arm(pen, MAT.coatMila, MAT.skinPale, -6.2, -16.5, 1.8, -9 + m.breath * 0.6, 1, 5.4);
    const hx = 1.4;
    const hy = -28.6 + m.breath * 0.35;
    paintHead(pen, hx, hy, 5.6, MAT.skinPale, -21, MAT.hairChestnut, [hx - 7.6, hy + 5, hx - 7.8, hy - 6, hx - 0.5, hy - 9.8, hx + 6.2, hy - 7.8, hx + 6.6, hy - 4, hx, hy - 5.2, hx - 4.2, hy - 1.6]);
  });
}

function paintCandela(pen: Pen, m: Motion): void {
  const down = m.crouch - m.bob;
  standLegs(pen, m, MAT.skirtCandela, 6.8, -21 + down, 4.0);
  pen.at(0, -19 + down, m.lean * 0.3, () => {
    const sway = m.breath * 0.5;
    pen.shape(MAT.skirtCandela, [-9.5, -8, 9.5, -8, 12 + sway, 15, -12 + sway, 15], { round: 2.6 });
    pen.shape(MAT.shawlCandela, [-13.5, -19, -7, -24.5, 7, -24.5, 13.5, -19, 14.5 + sway, -3, 7 + sway, 2.5, -8 + sway, 2.5, -14.5 + sway, -3], { round: 4 });
    pen.line(FIGURE_HEX.brass, 1.4, [-12.6, -2.4, -3, 0.4, 6, 0.4, 12.6, -2.4], 0.8);
    pen.line(MAT.shawlCandela.dark, 1.0, [-8.5, -13, 0, -9, 9, -13], 0.7);
    const hx = 1.0;
    const hy = -31.8 + m.breath * 0.3;
    pen.oval(MAT.hairGrey, hx - 7.8, hy + 1.8, 3.8, 3.6);
    paintHead(pen, hx, hy, 6.0, MAT.skinWarm, -23.5, MAT.hairGrey, [hx - 7.2, hy, hx - 7.4, hy - 7.6, hx, hy - 10.6, hx + 6.4, hy - 8.2, hx + 6.8, hy - 4.4, hx + 0.4, hy - 5.6, hx - 4.2, hy - 2]);
  });
}

function paintPostman(pen: Pen, m: Motion): void {
  const down = m.crouch - m.bob;
  standLegs(pen, m, MAT.trousersWarm, 7.0, -22 + down, 5.2);
  pen.at(0, -20 + down, 0.08 + m.lean * 0.4, () => {
    const sway = m.breath * 0.7;
    arm(pen, farSide(MAT.capePost), MAT.leather, 7.4, -18, 13, -9, -1, 5.8);
    pen.shape(MAT.capePost, [-11, -20, -6, -24, 6, -24, 11, -20, 12.5 + sway, 6, -12 + sway, 6], { round: 3 });
    pen.strap(FIGURE_HEX.leather, 2.6, [-7, -23, 8.5, -2]);
    pen.at(7.6, -3.5, -0.06 + sway * 0.04, () => {
      pen.shape(MAT.leather, [-6.4, 0, 7.2, 0, 6.8, 10.4, -6, 10.4], { round: 1.6 });
      pen.shape(MAT.paper, [-4.2, -3.2, 3.6, -3.2, 3.6, 1.2, -4.2, 1.2], { round: 0.5, ink: 0.7 });
      pen.line(FIGURE_HEX.reyesPencil, 0.8, [-3.4, -1.2, 2.4, -1.2], 0.75);
    });
    arm(pen, MAT.capePost, MAT.leather, -7.2, -18, 3.2, -10 + m.breath * 0.6, 1, 6.0);
    const hx = 1.6;
    const hy = -31.8 + m.breath * 0.35;
    paintHead(pen, hx, hy, 5.9, MAT.skinWarm, -23.5);
    pen.shape(MAT.capePost, [hx - 8.2, hy - 4.4, hx - 7.4, hy - 9.8, hx + 1, hy - 11.4, hx + 8, hy - 8.8, hx + 7.6, hy - 4.6], { round: 2.2 });
    pen.shape(MAT.leather, [hx + 1, hy - 5.4, hx + 11, hy - 4.2, hx + 10.4, hy - 2.6, hx + 1, hy - 3.6], { round: 0.9 });
  });
}

function paintSingleKid(pen: Pen, m: Motion, coat: Material, skin: Material, hair: Material, kick: number): void {
  leg(pen, m, 1, MAT.trousersDark, MAT.leather, { hipX: -2.4, hipY: -15, footX: -3.6, width: 5.4, bootSize: 0.75, reach: 4 });
  pen.limb(coat, [2.2, -15, 5.2 + kick * 3.5, -8.5, 4.2 + kick * 7.5, -2.6 - Math.abs(kick) * 2.2], 5.6, 4.6);
  pen.oval(MAT.leather, 5.4 + kick * 7.5, -1.4 - Math.abs(kick) * 2.2, 3.0, 2.0);
  pen.at(0, -14, kick * 0.14, () => {
    arm(pen, farSide(coat), skin, 4.8, -12, 9.2, -5.5 - kick * 2, -1, 4.4);
    pen.shape(coat, [-6.6, -14.4, -3.4, -17, 3.6, -17, 6.8, -14.4, 6.4, 1.5, -6.4, 1.5], { round: 2 });
    arm(pen, coat, skin, -4.8, -12, -8.4, -5.0 + kick * 2, 1, 4.4);
    face(pen, 1.0, -23.4, 4.8, { skin, line: FIGURE_HEX.personLine, pain: 0 });
    pen.soft(hair, [-5.2, -23, -5.6, -29.2, 0.5, -31.2, 5.8, -28.8, 5.4, -25.8, -0.5, -26.8, -3.2, -24.4]);
  });
}

function paintChildren(pen: Pen, m: Motion, look: HubResidentLook): void {
  const wave = Math.sin(m.t * Math.PI * 2);
  pen.at(-22, 0, 0, () => paintSingleKid(pen, m, MAT.kidCoatA, MAT.skinWarm, MAT.hairChestnut, Math.max(0, wave)));
  pen.at(22, 0, 0, () => paintSingleKid(pen, m, MAT.kidCoatB, MAT.skinPale, MAT.hairAsh, Math.max(0, -wave)), true);
  if (look.variant === 0) return;
  const ballX = wave * 11;
  const ballY = -4.2 - (1 - wave * wave) * 4.4;
  pen.at(ballX, ballY, wave * 0.55, () => {
    pen.shape(MAT.steel, [-5.6, 1.4, -5.2, -3.4, -1.6, -5.4, 2.4, -5.2, 5.4, -2.6, 5.6, 1.6], { round: 2.2 });
    pen.line(FIGURE_HEX.noiseRust, 1.2, [-3.4, -2.4, 2.2, -3.4], 0.85);
    pen.wire(FIGURE_HEX.leather, 0.9, [-3.8, 1.4, -1.2, 3.6, 2.8, 2.6]);
  });
}

function residentFigure(
  id: HubResidentId, height: number, body: (pen: Pen, m: Motion, look: HubResidentLook) => void, size = 0.9, cell = undefined as Figure<HubResidentLook>['cell'],
): Figure<HubResidentLook> {
  return { id: `hub_${id}`, kind: 'friendly', height, size, radius: RESIDENT_RADIUS, pen: LIVING_PEN, glow: [], cell, body };
}

const HUB_RESIDENT_FIGURES: Readonly<Record<HubResidentId, Figure<HubResidentLook>>> = {
  npc_korvus: residentFigure('npc_korvus', 62, (pen, m) => paintKorvus(pen, m), 0.94),
  npc_vex: residentFigure('npc_vex', 60, (pen, m) => paintVex(pen, m), 0.9),
  npc_orin: residentFigure('npc_orin', 60, (pen, m) => paintOrin(pen, m), 0.9),
  npc_seren: residentFigure('npc_seren', 64, (pen, m, look) => paintSeren(pen, m, look), 0.92, FIGURE_HEAVY_CELL),
  npc_kael: residentFigure('npc_kael', 64, (pen, m) => paintKael(pen, m), 0.94),
  mara: residentFigure('mara', 60, (pen, m) => paintMara(pen, m), 0.9),
  ilsa: residentFigure('ilsa', 64, (pen, m) => paintIlsa(pen, m, personLook('ilsa', false)), 0.9),
  teo: residentFigure('teo', 60, (pen, m) => paintTeo(pen, m, personLook('teo', false)), 0.9),
  mila: residentFigure('mila', 52, (pen, m) => paintMila(pen, m), 0.84),
  candela: residentFigure('candela', 58, (pen, m) => paintCandela(pen, m), 0.88),
  postman: residentFigure('postman', 59, (pen, m) => paintPostman(pen, m), 0.89),
  children: residentFigure('children', 46, (pen, m, look) => paintChildren(pen, m, look), 0.9, FIGURE_HEAVY_CELL),
};

export function isHubResidentId(id: string): id is HubResidentId {
  return (HUB_RESIDENT_IDS as readonly string[]).includes(id);
}

export function getHubResidentFigure(id: HubResidentId): Figure<HubResidentLook> {
  return HUB_RESIDENT_FIGURES[id];
}

/** Draws a grounded Amarra Hub NPC or living resident at `(x, y)` with shadow, idle breath & optional proximity ring. */
export function drawHubResidentFigure(
  ctx: CanvasRenderingContext2D, residentId: HubResidentId | string, x: number, y: number, clock: number, opts: HubResidentDrawOpts = {},
): void {
  const id: HubResidentId = isHubResidentId(residentId) ? residentId : 'npc_orin';
  const figure = HUB_RESIDENT_FIGURES[id];
  const scale = opts.scale ?? 1;
  const facing = opts.facing ?? 0;
  const pose: FigurePose = opts.pose ?? 'idle';
  const variant =
    (id === 'npc_seren' && opts.withSuitcases === false) || (id === 'children' && opts.omitHelmetBall === true) ? 0 : 1;
  const palette = getPalette('tech');
  const shadowRx = (id === 'children' ? 28 : 15) * scale;
  const shadowRy = (id === 'children' ? 8 : 5.6) * scale;

  ctx.save();
  drawAnchoredShadow(ctx, x, y + FOOT_SHADOW_Y * scale, shadowRx, shadowRy, 0, 0.72);
  if (opts.near) {
    const pulse = 1 + 0.04 * Math.sin(clock * 4);
    ctx.save();
    ctx.strokeStyle = opts.accentColor ?? palette.ui; ctx.globalAlpha = 0.72; ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(x, y + FOOT_SHADOW_Y * scale, (shadowRx + 7) * pulse, (shadowRy + 3.2) * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  ctx.save();
  ctx.translate(x, y);
  drawFigure(ctx, {
    figure, look: { variant }, lookKey: variant === 1 ? 'v1' : 'v0', actor: RESIDENT_ACTORS[id],
    state: { pose, clock }, facing, radius: RESIDENT_RADIUS, x, y, scaleX: scale, scaleY: scale, flash: 0,
  });
  ctx.restore();
  if (opts.label) {
    const labelY = y - figureTopPx(figure, RESIDENT_RADIUS) * scale - 6;
    ctx.textAlign = 'center'; ctx.fillStyle = opts.near ? (opts.accentColor ?? palette.ui) : palette.ui;
    ctx.globalAlpha = opts.near ? 0.96 : 0.76; ctx.font = 'bold 9px monospace';
    ctx.fillText(opts.label, x, labelY);
  }
  ctx.restore();
}
