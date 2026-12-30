/**
 * Painted Act 5 (El Trono del Fin) cast & final bosses (`VISUAL_BIBLE.md`, `SENSACION.md`).
 * Palette: clean domestic warm white, dark wool, aged bronze/brass, and dark-saline cord
 * (`visualPalette.ts` only — zero hardcoded hex, zero glow, zero danger hues, `clipped === 0`).
 */
import type { BossPhase } from '../../core/types';
import {
  ACT1_LAMP_AMBER_HEX, ACT1_LAMP_HOT_HEX, AMMO_LIGHT_HEX, ELEMENTAL_LIGHT_HEX,
  FIGURE_HEX, getPalette, MUZZLE_WARM_WHITE_HEX, UI_ROLE_HEX,
} from '../../data/visualPalette';
import type { BodyCell } from '../atlas/bakedBody';
import { drawFigure, FIGURE_HEAVY_CELL, PART_CELL, type Figure } from '../atlas/figureBodies';
import { drawAnchoredShadow } from '../depth/depth25DMetrics';
import { LIVING_PEN, painOf } from './allyFigures';
import { mixHex } from './figureColor';
import { material, type Material, type Pen, type PenStyle } from './figureKit';
import { arm, boot, face, farSide, leg, pouch, ragged } from './figureParts';
import { footOf, jointOf, type FigurePose, type Motion } from './figurePose';

export interface Act5BossLook { readonly phase: BossPhase; }
export interface MargaSolerLook { readonly braced: boolean; readonly doorwayGuard: boolean; }
export interface MargaSolerDrawOpts {
  readonly facing?: number; readonly pose?: FigurePose; readonly scale?: number;
  readonly braced?: boolean; readonly doorwayGuard?: boolean;
}

export const abyssArchitectLookKey = (look: Act5BossLook): string => `act5:abyss_architect:p${look.phase}`;
export const mithrixColossusLookKey = (look: Act5BossLook): string => `act5:mithrix_colossus:p${look.phase}`;
export const riftWeaverBossLookKey = (look: Act5BossLook): string => `act5:rift_weaver_boss:p${look.phase}`;
export const margaSolerLookKey = (look: MargaSolerLook): string =>
  `act5:marga_soler:${look.braced ? 'braced' : 'poised'}:${look.doorwayGuard ? 'door' : 'table'}`;

const VOID = getPalette('void'), ICE = getPalette('ice');
const WARM_WHITE_HEX = mixHex(MUZZLE_WARM_WHITE_HEX, FIGURE_HEX.nameRim, 0.35);
const LINEN_HEX = mixHex(WARM_WHITE_HEX, FIGURE_HEX.bandage, 0.45);
const WOOL_DARK_HEX = mixHex(FIGURE_HEX.noiseCoat, FIGURE_HEX.noiseSteelDark, 0.42);
const WOOL_LAPEL_HEX = mixHex(WOOL_DARK_HEX, VOID.world, 0.35);
const BRONZE_DARK_HEX = mixHex(FIGURE_HEX.noiseRustDark, FIGURE_HEX.brass, 0.36);
const BRONZE_MID_HEX = mixHex(FIGURE_HEX.brass, FIGURE_HEX.noiseRust, 0.45);
const BRONZE_PATINA_HEX = mixHex(FIGURE_HEX.sahriCape, BRONZE_MID_HEX, 0.42);
const SALINE_CORD_HEX = mixHex(FIGURE_HEX.noiseCoatBlue, FIGURE_HEX.sahriCloth, 0.46);
const SALINE_DEEP_HEX = mixHex(FIGURE_HEX.noiseSteelDark, VOID.world, 0.45);
const BRINE_FROST_HEX = mixHex(ELEMENTAL_LIGHT_HEX.frost, ICE.ui, 0.48);
const HONOR_PLATE_HEX = mixHex(FIGURE_HEX.heroPlateLight, WARM_WHITE_HEX, 0.35);
const HONOR_TRIM_HEX = mixHex(FIGURE_HEX.brass, ACT1_LAMP_AMBER_HEX, 0.38);

const THRONE_BOSS_PEN: PenStyle = { rim: mixHex(WARM_WHITE_HEX, UI_ROLE_HEX, 0.28), ink: FIGURE_HEX.ink, rimWidth: 1.85, inkWidth: 1.3, rimShade: 0.46 };
const SALINE_BOSS_PEN: PenStyle = { rim: mixHex(FIGURE_HEX.sahriCape, ICE.ui, 0.35), ink: FIGURE_HEX.ink, rimWidth: 1.85, inkWidth: 1.3, rimShade: 0.5 };

const MAT = {
  woolDark: material(WOOL_DARK_HEX, 'cloth', 0.76), woolLapel: material(WOOL_LAPEL_HEX, 'cloth', 0.8),
  warmWhite: material(WARM_WHITE_HEX, 'cloth', 0.55), linen: material(LINEN_HEX, 'cloth', 0.65),
  porcelain: material(WARM_WHITE_HEX, null, 0.45), bronzeDark: material(BRONZE_DARK_HEX, 'metal', 0.96),
  bronze: material(BRONZE_MID_HEX, 'metal', 0.94), bronzePatina: material(BRONZE_PATINA_HEX, 'rust', 0.82),
  brass: material(FIGURE_HEX.brass, 'metal', 0.95), salineCord: material(SALINE_CORD_HEX, 'cloth', 0.86),
  salineDeep: material(SALINE_DEEP_HEX, 'cloth', 0.9), salineWood: material(FIGURE_HEX.crateWood, 'cloth', 0.86),
  brineTrim: material(BRINE_FROST_HEX, 'metal', 0.7), honorPlate: material(HONOR_PLATE_HEX, 'metal', 0.9),
  honorSteel: material(FIGURE_HEX.heroSuit, 'metal', 0.95), ironDark: material(FIGURE_HEX.noiseSteelDark, 'metal', 0.95),
  leather: material(FIGURE_HEX.leather, 'cloth', 0.88), hollow: material(FIGURE_HEX.hollow, null, 0.2),
  skinWarm: material(FIGURE_HEX.skinWarm, null, 0.78), skinPale: material(FIGURE_HEX.skinPale, null, 0.74),
  hairGrey: material(FIGURE_HEX.hairGrey, null, 0.9), hairAsh: material(FIGURE_HEX.hairAsh, null, 0.92),
} as const;

export const ACT5_BOSS_CELL: BodyCell = { width: 236, height: 210, originX: 118, originY: 132 };
export const ACT5_BOSS_PART_CELL: BodyCell = { width: 204, height: 204, originX: 102, originY: 102 };
const UPWARDS = (facing: number): boolean => Math.sin(facing) < -0.35;
const swayOf = (m: Motion): number => m.breath * 0.7 + Math.sin(m.step) * 1.9 * m.stride;

function throneBossLegs(pen: Pen, m: Motion, fallen: boolean, cloth: Material, shoe: Material, hipY: number, spread: number, w: number, bootScale: number, knee?: Material): void {
  if (fallen) {
    pen.limb(farSide(cloth), [-spread * 0.8, -18, -spread * 1.45, -6, -spread * 1.9, -2], w * 0.92, w * 0.74);
    boot(pen, farSide(shoe), -spread * 1.9, 0, bootScale * 0.94);
    pen.limb(cloth, [spread * 0.6, -16, spread * 1.25, -5, spread * 0.85, -1.5], w * 0.95, w * 0.76);
    boot(pen, shoe, spread * 0.85, 0, bootScale * 0.96);
    return;
  }
  for (const side of [1, 0] as const) {
    const [dx, dy] = footOf(m, side, 8.5, 4.2);
    const hipX = side ? -spread : spread * 0.9, fx = (side ? -spread * 1.2 : spread * 1.1) + dx, bone = (-hipY - 7) * 0.55;
    const [kx, ky] = jointOf(hipX, hipY, fx, dy - 7, bone, bone, -1);
    pen.limb(side ? farSide(cloth) : cloth, [hipX, hipY, kx, ky, fx, dy - 5], w, w * 0.78);
    if (knee) pen.shape(side ? farSide(knee) : knee, [kx - w * 0.4, ky - 4, kx + w * 0.48, ky - 3.6, kx + w * 0.48, ky + 3, kx - w * 0.35, ky + 4.2], { round: 1.3 });
    boot(pen, side ? farSide(shoe) : shoe, fx, dy, bootScale);
    pen.occlude(kx, ky, w * 0.52, 4.8, 0.4);
  }
}

/** 1. Ilyan Voss (`abyss_architect`): immaculate dark domestic wool coat, warm collar cloth, poised welcoming hand with cup & archive key. */
function paintVossWelcomingHand(pen: Pen, m: Motion, phase: BossPhase): void {
  const reach = m.strike * 7 - m.wind * 4;
  arm(pen, MAT.woolDark, MAT.skinWarm, -16, 4, 14 + reach, 1, 1, 8.8);
  pen.shape(MAT.warmWhite, [4 + reach * 0.6, -4.4, 10.5 + reach * 0.8, -4.2, 10.5 + reach * 0.8, 5.2, 4 + reach * 0.6, 5.4], { round: 1.0 });
  pen.dot(HONOR_TRIM_HEX, 7.5 + reach * 0.7, 2.2, 1.3, 1.3, 0.95);
  if (phase <= 2) {
    pen.shape(MAT.linen, [14 + reach, 2.5, 31 + reach, 2.5, 29 + reach, 5.8, 16 + reach, 5.8], { round: 1.2 });
    pen.shape(MAT.porcelain, [16 + reach, -7.2, 28 + reach, -7.2, 27 + reach, 2.5, 17 + reach, 2.5], { round: 1.4 });
    pen.line(AMMO_LIGHT_HEX, 1.3, [18 + reach, -5.2, 26 + reach, -5.2], 0.9);
    pen.wire(MAT.porcelain.mid, 1.6, [28 + reach, -5.4, 32 + reach, -3.4, 31 + reach, 0.4, 27 + reach, 1.2]);
  }
  if (phase >= 2) {
    const kx = phase === 3 ? 18 + reach : 22 + reach, ky = phase === 3 ? -2.5 : -10.5;
    pen.oval(MAT.brass, kx, ky, 5.2, 5.2);
    pen.dot(FIGURE_HEX.hollow, kx, ky, 2.1, 2.1, 0.85);
    pen.shape(MAT.brass, [kx + 4, ky - 1.5, kx + 24, ky - 1.5, kx + 24, ky + 1.5, kx + 4, ky + 1.5], { round: 0.5 });
    pen.shape(MAT.brass, [kx + 17, ky + 1.5, kx + 23, ky + 1.5, kx + 23, ky + 6.2, kx + 19.5, ky + 6.2, kx + 19.5, ky + 3.6, kx + 17, ky + 3.6], { round: 0.4 });
    if (phase === 3 || m.wind > 0.35) pen.dot(ACT1_LAMP_HOT_HEX, kx + 22, ky, 2.0, 1.6, 0.9);
  }
}

function paintIlyanVoss(pen: Pen, m: Motion, { phase }: Act5BossLook): void {
  const flat = m.fall, s = swayOf(m), hipY = -43 + m.crouch * 0.85 + m.hurt * 3.2 + flat * 20 - m.bob * 0.6;
  pen.at(flat * 14, flat * 5, flat * 0.62, () => {
    throneBossLegs(pen, m, flat >= 0.65, MAT.woolLapel, MAT.leather, hipY, 10, 10.6, 1.38);
    pen.at(0, hipY, m.lean * 0.24 - m.wind * 0.06 + m.strike * 0.08 - m.recoil * 0.12 + m.hurt * 0.05, () => {
      if (flat < 0.5) arm(pen, farSide(MAT.woolDark), MAT.skinWarm, -16, -42, -20 - m.wind * 2, -16, 1, 8.8);
      const ch = 1 + m.breath * 0.016;
      pen.shape(MAT.woolDark, [-18 * ch, -48, -10, -54, 10, -54, 18 * ch, -48, 20, -8, 23 + s * 0.7, 25, 5 + s * 0.6, 28, -6 + s * 0.6, 28, -23 + s * 0.7, 25, -20, -8], { round: 2.8 });
      pen.shape(MAT.warmWhite, [-7.5, -52, 7.5, -52, 5.5, -18, -5.5, -18], { round: 1.4 });
      pen.shape(MAT.woolLapel, [-15, -51, -6.5, -53, -3.5, -24, -14, -26], { round: 1.5 });
      pen.shape(MAT.woolLapel, [6.5, -53, 15, -51, 14, -26, 3.5, -24], { round: 1.5 });
      pen.shape(MAT.linen, [-14, -55, 14, -55, 11, -46, -11, -46], { round: 2.0 });
      pen.line(AMMO_LIGHT_HEX, 1.5, [-11, -49, 11, -49], 0.88);
      pen.strap(FIGURE_HEX.leather, 2.8, [-19, -9, 19, -9]);
      pen.rivets(MAT.brass.light, [-3.2, -38, -3.2, -28, -3.2, -18, 3.2, -38, 3.2, -28], 1.15);
      pen.shape(MAT.warmWhite, [6, -40, 12.5, -40, 11.5, -35.5, 6.8, -35.5], { round: 0.7, ink: 0.75 });
      if (phase >= 2) pen.dot(ACT1_LAMP_AMBER_HEX, -9.5, -42, 2.2, 2.2, 0.92);
      if (phase === 3) pen.line(WARM_WHITE_HEX, 1.4, [-16, -24, 16, -24], 0.78);
      pen.occlude(0, -10, 19, 5.5, 0.48);
      pen.occlude(0, -49, 14, 4.8, 0.48);
      if (flat >= 0.5) arm(pen, MAT.woolDark, MAT.skinWarm, -14, -40, 8, -24, 1, 8.8);
      const hx = 2.2 + m.lean * 3.6, hy = -65 + m.recoil * 1.5;
      pen.limb(MAT.skinWarm, [-0.5, -52, hx - 0.5, hy + 8.5], 7.4, 7.0);
      face(pen, hx, hy, 9.8, { skin: MAT.skinWarm, line: FIGURE_HEX.personLine, pain: painOf(m), eyes: flat > 0.6 ? 'closed' : 'open' });
      pen.soft(MAT.hairGrey, [hx - 11.5, hy + 1.5, hx - 11.5, hy - 9.5, hx - 1.5, hy - 13.5, hx + 8.8, hy - 10.5, hx + 9.2, hy - 5.5, hx + 1.0, hy - 6.8, hx - 5.8, hy - 2.2]);
      pen.line(WARM_WHITE_HEX, 1.1, [hx - 8, hy - 8.5, hx + 5, hy - 9.5], 0.55);
      pen.occlude(hx, hy + 9.5, 8.2, 3.2, 0.42);
    });
  });
  if (flat > 0.35) pen.at(16, -4, 0.08, () => paintVossWelcomingHand(pen, m, phase));
}

export const ABYSS_ARCHITECT_FIGURE: Figure<Act5BossLook> = {
  id: 'abyss_architect', height: 124, radius: 42, pen: THRONE_BOSS_PEN, glow: [], cell: ACT5_BOSS_CELL, body: paintIlyanVoss,
  parts: [{
    id: 'voss_archive_hand', facings: 12, turns: true, cell: ACT5_BOSS_PART_CELL, key: (look) => `p${look.phase}`, behind: UPWARDS,
    at: (m) => [10 + m.lean * 5 - m.wind * 3 + m.strike * 6, -66 + m.crouch * 0.85 + m.hurt * 3.2 - m.bob * 0.6],
    paint(pen, m, look) { pen.at(0, 0, -m.wind * 0.22 + m.strike * 0.14, () => paintVossWelcomingHand(pen, m, look.phase)); },
  }],
};

/** 2. El Campanero Hueco (`mithrix_colossus`): towering hollow bronze bell-tower silhouette with suspended swinging clapper pendulum. */
function paintBellStriker(pen: Pen, m: Motion, phase: BossPhase): void {
  const swing = m.strike * 9 - m.wind * 7;
  pen.shape(MAT.ironDark, [-24 + swing * 0.5, -3.2, 26 + swing * 0.7, -2.6, 26 + swing * 0.7, 2.6, -24 + swing * 0.5, 3.2], { round: 1.0 });
  pen.shape(MAT.bronze, [22 + swing * 0.7, -11.5, 42 + swing, -13.5, 46 + swing, -7.5, 46 + swing, 7.5, 42 + swing, 13.5, 22 + swing * 0.7, 11.5], { round: 2.0 });
  pen.shape(MAT.bronzePatina, [26 + swing * 0.7, -8, 39 + swing * 0.9, -9.2, 39 + swing * 0.9, 9.2, 26 + swing * 0.7, 8], { round: 1.2 });
  pen.rivets(MAT.brass.light, [25 + swing * 0.7, -7, 25 + swing * 0.7, 7, 41 + swing * 0.9, -8, 41 + swing * 0.9, 8], 1.1);
  if (phase >= 2 || m.wind > 0.35) pen.line(ACT1_LAMP_HOT_HEX, 1.8, [43 + swing, -8, 43 + swing, 8], 0.9);
}

function paintCampaneroHueco(pen: Pen, m: Motion, { phase }: Act5BossLook): void {
  const flat = m.fall, hipY = -42 + m.crouch * 0.9 + m.hurt * 3.6 + flat * 22 - m.bob * 0.7;
  const clapperSwing = (Math.sin(m.t * Math.PI * 2 + m.step) * (0.28 + phase * 0.05) + m.wind * 0.35 - m.strike * 0.42) * (1 - flat * 0.8);
  pen.at(flat * 14, flat * 5, flat * 0.54, () => {
    throneBossLegs(pen, m, flat >= 0.65, MAT.ironDark, MAT.bronzeDark, hipY, 18, 12.8, 1.56, MAT.bronze);
    pen.at(0, hipY, m.lean * 0.28 - m.wind * 0.08 + m.strike * 0.1 - m.recoil * 0.12 + m.hurt * 0.06, () => {
      pen.shape(MAT.ironDark, [-32, -80, 32, -80, 28, -70, -28, -70], { round: 2.0 });
      pen.shape(MAT.bronzeDark, [-12, -88, 12, -88, 14, -76, -14, -76], { round: 1.8 });
      pen.rivets(MAT.brass.light, [-24, -75, -10, -75, 10, -75, 24, -75], 1.15);
      pen.shape(MAT.bronze, [-19, -72, 19, -72, 27, -46, 36, -14, 42, 6, -42, 6, -36, -14, -27, -46], { round: 3.4 });
      pen.shape(MAT.bronzePatina, [-17, -64, 17, -64, 24, -38, -24, -38], { round: 2.0 });
      pen.strap(BRONZE_DARK_HEX, 3.8, [-28, -42, 28, -42]);
      pen.strap(HONOR_TRIM_HEX, 3.2, [-36, -14, 36, -14]);
      pen.strap(BRONZE_DARK_HEX, 4.2, [-40, 3, 40, 3]);
      if (phase >= 2) pen.line(FIGURE_HEX.ink, 1.9, [8, -62, 14, -44, 10, -28, 18, -10], 0.9);
      if (phase === 3) pen.line(ACT1_LAMP_HOT_HEX, 1.6, [-14, -56, -19, -36, -13, -18], 0.88);
      pen.shape(MAT.hollow, [-16, 4, -14, -26, -7, -34, -8, -45, 0, -51, 8, -45, 7, -34, 14, -26, 16, 4], { round: 2.2, edge: false });
      pen.at(0, -48, clapperSwing, () => {
        pen.wire(MAT.ironDark.mid, 3.2, [0, 0, 0, 52]);
        pen.oval(MAT.brass, 0, 56, 7.6, 8.8);
        pen.dot(ACT1_LAMP_HOT_HEX, -2.0, 53.5, 2.2, 2.4, 0.85);
      });
      pen.occlude(0, -68, 22, 5.5, 0.54);
      pen.occlude(0, -14, 32, 6.5, 0.54);
    });
  });
  if (flat > 0.35) pen.at(18, -4, 0.1, () => paintBellStriker(pen, m, phase));
}

export const MITHRIX_COLOSSUS_FIGURE: Figure<Act5BossLook> = {
  id: 'mithrix_colossus', height: 138, radius: 42, pen: THRONE_BOSS_PEN, glow: [], cell: ACT5_BOSS_CELL, body: paintCampaneroHueco,
  parts: [{
    id: 'bell_hammer', facings: 12, turns: true, cell: ACT5_BOSS_PART_CELL, key: (look) => `p${look.phase}`, behind: UPWARDS,
    at: (m) => [16 + m.lean * 6 - m.wind * 6 + m.strike * 8, -68 + m.crouch * 0.9 + m.hurt * 3.6 - m.bob * 0.7],
    paint(pen, m, look) {
      pen.at(0, 0, -m.wind * 0.42 + m.strike * 0.24, () => {
        paintBellStriker(pen, m, look.phase);
        arm(pen, MAT.ironDark, MAT.bronzeDark, -18, 4, 4 + m.strike * 3, 2, 1, 9.8);
      });
    },
  }],
};

/** 3. La Tejedora de Mareas (`rift_weaver` arena boss): woven dark-saline loom sentinel formed of taut ropes & knotted hands. */
function paintTidalShuttle(pen: Pen, m: Motion, phase: BossPhase): void {
  const pull = m.strike * 9 - m.wind * 6;
  pen.wire(MAT.salineCord.mid, 2.2, [-24 + pull * 0.4, 2, -6 + pull * 0.6, -2, 10 + pull * 0.7, 1]);
  pen.shape(MAT.salineWood, [4 + pull * 0.7, -5.8, 22 + pull, -7.2, 42 + pull, 0, 22 + pull, 7.2, 4 + pull * 0.7, 5.8], { round: 2.2 });
  pen.shape(MAT.brineTrim, [14 + pull * 0.85, -3.4, 30 + pull * 0.95, -3.0, 30 + pull * 0.95, 3.0, 14 + pull * 0.85, 3.4], { round: 1.0 });
  pen.line(WARM_WHITE_HEX, 1.4, [16 + pull * 0.85, 0, 35 + pull * 0.95, 0], 0.9);
  if (phase >= 2 || m.wind > 0.35) pen.dot(ELEMENTAL_LIGHT_HEX.frost, 38 + pull, 0, 2.4, 2.0, 0.92);
}

function paintTejedoraDeMareas(pen: Pen, m: Motion, { phase }: Act5BossLook): void {
  const flat = m.fall, s = swayOf(m), tension = 1 + (phase - 1) * 0.08 + m.wind * 0.08;
  const hipY = -44 + m.crouch * 0.9 + m.hurt * 3.4 + flat * 21 - m.bob * 0.7;
  pen.at(flat * 14, flat * 5, -flat * 0.64, () => {
    if (flat < 0.65) {
      for (const sx of [-18, -7, 7, 18] as const) {
        const stepOff = Math.sin(m.step + sx) * 4.2 * m.stride;
        pen.limb(sx < 0 ? farSide(MAT.salineCord) : MAT.salineCord, [sx * 0.7, hipY + 8, sx + stepOff * 0.5, hipY * 0.45, sx * 1.15 + stepOff, -2], 8.6, 6.2);
      }
    } else {
      pen.limb(MAT.salineCord, [-22, -16, -6, -6, 18, -2], 10, 7.2);
      pen.limb(farSide(MAT.salineDeep), [-16, -12, 4, -4, 24, -1], 9.2, 6.6);
    }
    pen.at(0, hipY, m.lean * 0.28 - m.wind * 0.08 + m.strike * 0.1 - m.recoil * 0.12 + m.hurt * 0.06, () => {
      const beam = 36 * tension;
      pen.shape(MAT.salineWood, [-beam, -64, beam, -64, beam - 3, -57, -beam + 3, -57], { round: 1.6 });
      pen.rivets(MAT.brass.light, [-beam + 6, -60.5, 0, -60.5, beam - 6, -60.5], 1.15);
      pen.shape(MAT.salineDeep, [-24, -56, 24, -56, 28 + s, 18, ...ragged(26 + s, -26 + s, 18, 7, 5, -s), -28 + s, 18], { round: 2.6 });
      pen.shape(MAT.hollow, [-13, -46, 13, -46, 16, 4, -16, 4], { round: 2.0, edge: false });
      for (const rx of [-22, -12, 0, 12, 22] as const) {
        pen.wire(rx === 0 ? BRINE_FROST_HEX : SALINE_CORD_HEX, rx === 0 ? 2.6 : 2.1, [rx * tension, -58, rx * 0.65, -24, rx * 1.1 + s * 0.6, 16]);
      }
      pen.strap(BRINE_FROST_HEX, 2.4, [-22, -26, 22, -26]);
      for (const [kx, ky] of [[-22 * tension, -42], [22 * tension, -42], [-15, -18], [15, -18]] as const) {
        pen.oval(MAT.skinPale, kx, ky, 5.2, 4.4);
        pen.line(FIGURE_HEX.ink, 0.9, [kx - 2.6, ky, kx + 2.6, ky], 0.85);
      }
      pen.occlude(0, -54, 24, 5.5, 0.52);
      pen.occlude(0, -14, 22, 6, 0.5);
      pen.at(2 + m.lean * 3.8, -74 + m.recoil * 1.6, m.lean * 0.12, () => {
        pen.shape(MAT.salineCord, [-11, 8, -14, -8, -6, -18, 6, -18, 14, -8, 11, 8], { round: 2.4 });
        pen.shape(MAT.hollow, [-6, -9, 9, -9, 8, 2, -6, 2], { round: 1.0, edge: false });
        if (flat < 0.65) pen.line(phase === 3 ? ELEMENTAL_LIGHT_HEX.frost : WARM_WHITE_HEX, 1.8, [-3, -4, 6.5, -4], 0.94);
      });
    });
  });
  if (flat > 0.35) pen.at(16, -4, 0.12, () => paintTidalShuttle(pen, m, phase));
}

export const RIFT_WEAVER_BOSS_FIGURE: Figure<Act5BossLook> = {
  id: 'rift_weaver_boss', height: 134, radius: 40, pen: SALINE_BOSS_PEN, glow: [], cell: ACT5_BOSS_CELL, body: paintTejedoraDeMareas,
  parts: [{
    id: 'tidal_shuttle', facings: 12, turns: true, cell: ACT5_BOSS_PART_CELL, key: (look) => `p${look.phase}`, behind: UPWARDS,
    at: (m) => [12 + m.lean * 6 - m.wind * 5 + m.strike * 8, -70 + m.crouch * 0.9 + m.hurt * 3.4 - m.bob * 0.7],
    paint(pen, m, look) { pen.at(0, 0, -m.wind * 0.3 + m.strike * 0.18, () => paintTidalShuttle(pen, m, look.phase)); },
  }],
};

/** 4. La Pretoriana, Marga Soler (`marga_soler`): grounded doorway sentinel in heavy warm-white honor plate. */
function paintMargaPike(pen: Pen, doorwayGuard: boolean): void {
  const len = doorwayGuard ? 36 : 30;
  pen.shape(MAT.ironDark, [-14, -1.6, len - 8, -1.4, len - 8, 1.4, -14, 1.6], { round: 0.6 });
  pen.shape(MAT.honorPlate, [len - 9, -4.8, len + 2, 0, len - 9, 4.8, len - 6, 0], { round: 0.8 });
  pen.strap(HONOR_TRIM_HEX, 1.8, [len - 12, -2.0, len - 8, -2.0]);
}

function paintMargaSoler(pen: Pen, m: Motion, look: MargaSolerLook): void {
  const lying = m.pose === 'fall' ? m.fall : 0, brace = (look.braced ? 3.0 : 0) + m.hurt * 2.2, s = swayOf(m);
  pen.at(22 * lying, -6 * lying, -1.35 * lying, () => {
    const hipY = -22 + m.crouch + brace - m.bob;
    if (lying > 0.35) {
      pen.limb(farSide(MAT.honorSteel), [-3, -15, 5, -7, 2, -2], 7.0, 5.2); boot(pen, farSide(MAT.ironDark), 3, 0, 0.96);
      pen.limb(MAT.honorSteel, [2, -14, 9, -7, 6, -1], 7.4, 5.6); boot(pen, MAT.ironDark, 7, 0, 1.0);
    } else {
      leg(pen, m, 1, MAT.honorSteel, MAT.ironDark, { hipX: -4.5, hipY, footX: -8 - brace * 0.4, width: 7.4, reach: 5.5, knee: MAT.honorPlate });
      leg(pen, m, 0, MAT.honorSteel, MAT.ironDark, { hipX: 4.5, hipY, footX: 7.5 + brace * 0.4, width: 7.8, reach: 5.5, knee: MAT.honorPlate });
    }
    pen.at(0, hipY, 0.06 + m.lean * 0.42 + brace * 0.015, () => {
      const ch = 1 + m.breath * 0.02;
      pen.shape(MAT.warmWhite, [-12 * ch, -22, 12 * ch, -22, 13.5 + s * 0.6, 13, 4 + s * 0.5, 15, -4 + s * 0.5, 15, -13.5 + s * 0.6, 13], { round: 2.2 });
      pen.shape(MAT.honorPlate, [-11.5 * ch, -23, -5, -26, 5, -26, 11.5 * ch, -23, 10.5, -5, -10.5, -5], { round: 2.2 });
      pen.shape(MAT.honorSteel, [-16, -24, -8, -26, -7, -15, -15, -15], { round: 2.0 });
      pen.shape(MAT.honorSteel, [8, -26, 16, -24, 15, -15, 7, -15], { round: 2.0 });
      pen.strap(HONOR_TRIM_HEX, 2.2, [-10.5, -6, 10.5, -6]);
      pen.line(HONOR_TRIM_HEX, 1.8, [0, -24, 0, 12], 0.92);
      pouch(pen, MAT.leather, -12, -7, 5.4, 6.2);
      pen.rivets(MAT.brass.light, [-9, -21, 9, -21, -8, -9, 8, -9], 0.75);
      pen.occlude(0, -20, 10.5, 3.8, 0.44);
      arm(pen, MAT.honorSteel, MAT.ironDark, -10, -19, -5.5, -8.5, 1, 6.2);
      const hx = 1.6 + m.lean * 2.8, hy = -33 + m.recoil * 1.2;
      pen.limb(MAT.skinPale, [-0.4, -25, hx - 0.4, hy + 4.8], 4.8, 4.6);
      face(pen, hx, hy, 5.8, { skin: MAT.skinPale, line: FIGURE_HEX.personLine, pain: painOf(m), eyes: lying > 0.6 ? 'closed' : 'open' });
      pen.soft(MAT.hairAsh, [hx - 7.4, hy + 1.2, hx - 7.4, hy - 6.8, hx - 0.5, hy - 9.8, hx + 6.4, hy - 7.2, hx + 6.4, hy - 3.8, hx + 0.5, hy - 5.2, hx - 4.4, hy - 1.5]);
      if (look.doorwayGuard) pen.shape(MAT.honorPlate, [-8, -25.5, 9.2, -25, 8.6, -29.2, -7.2, -29.2], { round: 1.2 });
    });
  });
  if (lying > 0.35) pen.at(6, -10, 0.16, () => paintMargaPike(pen, look.doorwayGuard));
}

export const MARGA_SOLER_FIGURE: Figure<MargaSolerLook> = {
  id: 'marga_soler', kind: 'friendly', height: 62, size: 0.92, radius: 14, pen: LIVING_PEN, glow: [], cell: FIGURE_HEAVY_CELL, body: paintMargaSoler,
  parts: [{
    id: 'marga_pike', facings: 8, turns: true, cell: PART_CELL, behind: UPWARDS,
    key: (look) => `${look.braced ? 'b' : 'p'}:${look.doorwayGuard ? 'd' : 't'}`,
    at: (m) => [7 + m.lean * 3.8 - m.strike * 2 + m.wind * 2.5, -30 + m.crouch + m.hurt * 2.2 - m.bob],
    paint(pen, m, look) {
      pen.at(0, look.braced ? 3.0 : 0, -0.35 - m.wind * 0.24 + m.strike * 0.18, () => {
        arm(pen, farSide(MAT.honorSteel), MAT.ironDark, -5, 0, 7 + m.wind * 2, 1.5, -1, 5.8);
        paintMargaPike(pen, look.doorwayGuard);
      });
    },
  }],
};

const MARGA_SOLER_ACTOR = { id: 'act5_marga_soler' } as const;

/** Draws La Pretoriana, Marga Soler grounded on the floor with contact shadow, honor plate, and doorway pike. */
export function drawMargaSolerFigure(ctx: CanvasRenderingContext2D, x: number, y: number, clock: number, opts: MargaSolerDrawOpts = {}): void {
  const scale = opts.scale ?? 1;
  const look: MargaSolerLook = { braced: opts.braced ?? false, doorwayGuard: opts.doorwayGuard ?? true };
  ctx.save();
  drawAnchoredShadow(ctx, x, y + 12.6 * scale, 15.5 * scale, 5.8 * scale, 0, 0.72);
  ctx.translate(x, y);
  drawFigure(ctx, {
    figure: MARGA_SOLER_FIGURE, look, lookKey: margaSolerLookKey(look), actor: MARGA_SOLER_ACTOR,
    state: { pose: opts.pose ?? 'idle', clock }, facing: opts.facing ?? 0, radius: MARGA_SOLER_FIGURE.radius,
    x, y, scaleX: scale, scaleY: scale, flash: 0,
  });
  ctx.restore();
}
