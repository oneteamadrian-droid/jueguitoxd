/**
 * Living Sahri (Marea del Retorno) soldiers: four organic, curved silhouettes contrasting with straight Pact steel and
 * hollow Noise magnetic-tape shells (`docs/design/HISTORIA.md`, "El enemigo vivo: la Marea del Retorno").
 *
 * Shared Sahri biology: elongated grey salt-freckled face, living eyes & pain response, curved salt-linen drapery, and
 * knotted blue rank cordage (`FIGURE_HEX.sahri*`). Feet at y = 0, up negative, looking right, `glow: []`.
 */
import type { EnemyArchetype } from '../../core/types';
import type { MareaRank } from '../../data/mareaRanks';
import { ACT1_LAMP_AMBER_HEX, FIGURE_HEX, getPalette } from '../../data/visualPalette';
import { FIGURE_HEAVY_CELL, PART_CELL, PART_LONG_CELL, type Figure, type FigurePart } from '../atlas/figureBodies';
import { LIVING_PEN, painOf } from './allyFigures';
import { mixHex } from './figureColor';
import { material, type Material, type Pen, type PenStyle } from './figureKit';
import { arm, boot, face, farSide, orbitOf, slabCorners } from './figureParts';
import { footOf, jointOf, type Motion } from './figurePose';

export interface MareaSoldierLook {
  readonly rank: MareaRank;
  /** Anudado in a duel room after dropping their shield. */
  readonly shieldDropped?: boolean;
  /** Mudo holding breath for 0.35 s before lunging. */
  readonly holdingBreath?: boolean;
  /** Surrendered Orillero lowering posture. */
  readonly surrendered?: boolean;
}

/** Deterministic cache key covering every visual input of `MareaSoldierLook`. */
export function mareaLookKey(look: MareaSoldierLook): string {
  return `marea:${look.rank}${look.shieldDropped ? ':bare' : ''}${look.holdingBreath ? ':hush' : ''}${look.surrendered ? ':yield' : ''}`;
}

/** Pure fallback mapping from humanoid archetype to Marea rank when no explicit rank was assigned. */
export function inferMareaRankFromArchetype(archetype: EnemyArchetype): MareaRank {
  if (archetype === 'sniper' || archetype === 'cinder_mortar' || archetype === 'rift_siphon' || archetype === 'censor') {
    return 'acompasador';
  }
  if (archetype === 'aegis_lancer' || archetype === 'aegis_warden') return 'anudado';
  if (archetype === 'phase_stalker' || archetype === 'harrier' || archetype === 'zigzag' || archetype === 'blinker') {
    return 'mudo';
  }
  return 'orillero';
}

const TECH_UI = getPalette('tech').ui;
const SAHRI_PEN: PenStyle = {
  rim: mixHex(FIGURE_HEX.allyRim, FIGURE_HEX.sahriCape, 0.25),
  ink: FIGURE_HEX.ink,
  rimWidth: 1.5,
  rimShade: 0.34,
};

const CAPE_PALE = material(FIGURE_HEX.sahriCape, 'cloth', 0.78);
const CAPE_MID = material(mixHex(FIGURE_HEX.sahriCape, FIGURE_HEX.sahriCloth, 0.38), 'cloth', 0.8);
const CLOTH = material(FIGURE_HEX.sahriCloth, 'cloth', 0.8);
const SHROUD_DARK = material(mixHex(FIGURE_HEX.sahriCloth, FIGURE_HEX.sahriHair, 0.52), 'cloth', 0.85);
const SKIN = material(FIGURE_HEX.sahriSkin, null, 0.72);
const HAIR = material(FIGURE_HEX.sahriHair, null, 0.95);
const CORD = material(FIGURE_HEX.sahriCord, null, 0.95);
const PAULDRON = material(mixHex(FIGURE_HEX.sahriCape, FIGURE_HEX.noiseBone, 0.42), 'cloth', 0.88);
const LEATHER = material(FIGURE_HEX.leather, 'cloth', 0.9);
const STEEL = material(FIGURE_HEX.gunmetal, 'metal', 0.95);
const BRASS = material(FIGURE_HEX.brass, 'metal', 0.9);
const BONE_TRIM = material(FIGURE_HEX.bandage, 'cloth', 0.7);
const AMBER_TRIM = material(ACT1_LAMP_AMBER_HEX, 'cloth', 0.75);

const FRECKLES = [[-0.5, 2.2], [0.9, 1.6], [2.1, 2.8], [3.0, 1.4], [3.7, 2.6], [0.7, 3.5]] as const;
const UPWARDS = (facing: number): boolean => Math.sin(facing) < -0.35;
const swayOf = (m: Motion): number => m.breath * 0.85 + Math.sin(m.step) * 2.1 * m.stride;

/** Curved shore wader leg with cuffed leather boot. */
function sahriLeg(
  pen: Pen, m: Motion, side: 0 | 1, hipX: number, hipY: number, footX: number, width: number, reach: number, cloth: Material = CLOTH,
): void {
  const [dx, dy] = footOf(m, side, reach);
  const fx = footX + dx;
  const bone = (-hipY - 5) * 0.56;
  const [kx, ky] = jointOf(hipX, hipY, fx - 0.5, dy - 6, bone, bone, -1);
  pen.limb(side ? farSide(cloth) : cloth, [hipX, hipY, kx, ky], width, width * 0.86);
  const shoe = side ? farSide(LEATHER) : LEATHER;
  pen.limb(shoe, [kx, ky, fx - 0.5, dy - 5], width * 0.92, width * 0.78);
  boot(pen, shoe, fx, dy, width / 7.6);
  pen.limb(shoe, [kx, ky - 1.2, kx - 0.1, ky + 1.5], width * 1.05, width * 1.05);
}

/** Living elongated Sahri head with salt freckles and rank-specific hair/hood/shroud. */
function sahriHead(
  pen: Pen, m: Motion, x: number, y: number, r: number, closed: boolean, variant: 'bare' | 'hooded' | 'braided' | 'shrouded',
): void {
  pen.limb(SKIN, [x - 2, y + r * 2.1, x - 0.8, y + r * 0.95], r * 0.9, r * 0.86);
  if (variant === 'bare' || variant === 'braided') {
    pen.limb(HAIR, [x - r * 0.95, y + r * 0.9, x - r * 1.4, y + r * 2.1, x - r * 1.2, y + r * 2.8], 4, 2.2);
  }
  pen.at(x, y, 0, () => face(pen, 0, 0, r, {
    skin: SKIN, line: FIGURE_HEX.personLine, pain: painOf(m), eyes: closed ? 'closed' : 'open',
  }), false, 1.24);
  for (const [fx, fy] of FRECKLES) {
    if (variant !== 'shrouded' || fy < 2.2) pen.dot(FIGURE_HEX.sahriFreckle, x + fx * (r / 5.2), y + fy * (r / 5.2), 0.55);
  }
  if (variant === 'bare') {
    pen.soft(HAIR, [
      x - r * 1.05, y - r * 1.4, x - 0.2, y - r * 1.85, x + r * 1.05, y - r * 1.5, x + r * 0.95, y - r * 0.95,
      x + 0.6, y - r * 1.15, x - r * 0.55, y - r * 0.7, x - r * 0.75, y + r * 0.6, x - r * 1.35, y + r * 0.8,
    ]);
    pen.strap(CORD.mid, 1.4, [x - r * 1.3, y + r * 0.9, x - r * 0.65, y + r * 0.7]);
  } else if (variant === 'hooded') {
    pen.soft(CAPE_PALE, [
      x - r * 1.55, y + r * 1.15, x - r * 1.85, y - r * 0.7, x - r * 1.0, y - r * 2.15, x + r * 0.85, y - r * 2.1,
      x + r * 1.45, y - r * 1.05, x + r * 0.4, y - r * 1.25, x - r * 0.55, y - r * 0.85, x - r * 0.75, y + r * 0.7,
    ]);
    pen.line(AMBER_TRIM.mid, 1.1, [x + r * 1.25, y - r * 1.05, x + r * 0.25, y - r * 1.85, x - r * 0.9, y - r * 1.8], 0.85);
    pen.occlude(x + 0.5, y - r * 0.8, r * 1.1, r * 0.6, 0.35);
  } else if (variant === 'braided') {
    pen.soft(HAIR, [
      x - r * 1.1, y - r * 1.35, x, y - r * 1.9, x + r * 1.05, y - r * 1.45, x + r * 0.9, y - r * 0.85,
      x - r * 0.4, y - r * 0.9, x - r * 0.8, y + r * 0.9, x - r * 1.4, y + r * 0.95,
    ]);
    pen.line(FIGURE_HEX.sahriFreckle, 1.0, [x - r * 0.9, y - r * 1.1, x + r * 0.4, y - r * 1.35], 0.75);
    pen.strap(CORD.mid, 1.6, [x - r * 1.15, y - r * 0.85, x + r * 1.05, y - r * 0.95]);
    pen.dot(FIGURE_HEX.sahriFreckle, x - r * 0.6, y - r * 0.88, 1.05);
  } else {
    pen.soft(SHROUD_DARK, [
      x - r * 1.45, y + r * 1.15, x - r * 1.65, y - r * 0.65, x - r * 0.8, y - r * 1.95, x + r * 1.0, y - r * 1.75,
      x + r * 1.3, y - r * 0.8, x + r * 0.1, y - r * 0.9, x - r * 0.65, y - r * 0.4, x - r * 0.85, y + r * 0.85,
    ]);
    pen.soft(SHROUD_DARK, [x - r * 0.7, y + r * 0.12, x + r * 1.15, y + r * 0.08, x + r * 1.0, y + r * 1.25, x - r * 0.65, y + r * 1.3]);
    pen.line(CORD.mid, 1.0, [x - r * 0.6, y + r * 0.65, x + r * 1.05, y + r * 0.52], 0.85);
    pen.dot(TECH_UI, x + r * 0.22, y - r * 0.06, 0.7, 0.55, 0.85);
    pen.dot(TECH_UI, x + r * 0.72, y - r * 0.06, 0.65, 0.55, 0.85);
  }
}

/** Knotted blue ancestor cord draped across cloth or forearm. */
function knottedCord(pen: Pen, pts: readonly number[], knots: number, paleKnots = false): void {
  pen.line(FIGURE_HEX.ink, 2.4, pts, 0.75);
  pen.line(CORD.mid, 1.45, pts);
  const segs = pts.length / 2 - 1;
  for (let k = 0; k < knots; k++) {
    const f = (k + 0.5) / knots;
    const idx = Math.min(segs - 1, Math.floor(f * segs));
    const local = f * segs - idx;
    const kx = pts[idx * 2] + (pts[(idx + 1) * 2] - pts[idx * 2]) * local;
    const ky = pts[idx * 2 + 1] + (pts[(idx + 1) * 2 + 1] - pts[idx * 2 + 1]) * local;
    pen.dot(FIGURE_HEX.ink, kx, ky, 1.45);
    pen.dot(paleKnots ? FIGURE_HEX.sahriFreckle : CORD.light, kx, ky, 0.95);
  }
}

function shoreCarbine(pen: Pen): void {
  pen.shape(LEATHER, [-12, 0.2, -3, -2.2, 8, -1.8, 8, 1.8, -3, 2.2, -11, 4.4], { round: 1.5 });
  pen.shape(BONE_TRIM, [7, -1.4, 21, -1.2, 21, 1.4, 7, 1.7], { round: 0.9 });
  pen.shape(STEEL, [9, -2.2, 31, -1.7, 31, -0.2, 9, -0.5], { round: 0.5 });
  pen.strap(CORD.mid, 1.4, [15, -1.7, 15.5, 1.6]);
}

function cadenceStaff(pen: Pen, m: Motion): void {
  const sway = swayOf(m);
  pen.shape(LEATHER, [-16, -1.5, 22, -1.4, 22, 1.5, -16, 1.6], { round: 1.1 });
  pen.shape(STEEL, [4, -2.2, 27, -1.8, 27, 0.2, 4, -0.1], { round: 0.6 });
  pen.soft(BRASS, [22, -1.8, 29, -6.2, 35, -4.4, 34, 1.8, 28, 3.2, 24, 1.2]);
  pen.dot(FIGURE_HEX.ink, 29.5, -1.4, 2.1, 2.0);
  pen.dot(ACT1_LAMP_AMBER_HEX, 29.5, -1.4, 1.3, 1.25);
  pen.wire(CORD.mid, 1.3, [23, 1.6, 21 - sway * 0.5, 7, 23 - sway, 12.5]);
  pen.dot(CORD.light, 23 - sway, 12.5, 1.2);
}

function boardingSpear(pen: Pen): void {
  pen.shape(LEATHER, [-18, -1.8, 26, -1.6, 26, 1.7, -18, 1.8], { round: 1.0 });
  pen.strap(CORD.mid, 1.8, [-6, -1.8, -5.5, 1.8]);
  pen.strap(CORD.mid, 1.8, [14, -1.8, 14.5, 1.8]);
  pen.soft(STEEL, [23, -1.6, 30, -4.8, 40, -0.4, 30, 4.4, 23, 1.7]);
  pen.line(FIGURE_HEX.sahriFreckle, 0.7, [26, -0.5, 36, -0.3], 0.6);
}

function hookBlade(pen: Pen): void {
  pen.shape(LEATHER, [-7, -1.8, 5, -2.2, 5, 2.2, -7, 1.8], { round: 1.2 });
  pen.strap(CORD.mid, 1.5, [-2, -2, -1.5, 2]);
  pen.soft(STEEL, [4, -2.4, 16, -5.2, 27, -2.6, 31, 2.8, 24, 0.6, 15, 2.4, 4, 2.2]);
  pen.line(TECH_UI, 0.75, [7, -2.2, 18, -3.9, 26, -1.7], 0.65);
}

function pairLegs(pen: Pen, m: Motion, lying: boolean, hipY: number, hipX: number, footX: number, w: number, reach: number, cloth = CLOTH): void {
  if (lying) {
    sahriLeg(pen, m, 1, -2, -14, 5, w, 0, cloth);
    sahriLeg(pen, m, 0, 1, -13, 8, w + 0.4, 0, cloth);
  } else {
    sahriLeg(pen, m, 1, -hipX, hipY, -footX, w, reach, cloth);
    sahriLeg(pen, m, 0, hipX, hipY, footX - 1, w + 0.4, reach, cloth);
  }
}

function paintOrillero(pen: Pen, m: Motion, look: MareaSoldierLook): void {
  const lying = m.pose === 'fall' ? m.fall : 0;
  const down = m.crouch - m.bob + (look.surrendered ? 4 : 0);
  const s = swayOf(m);
  pen.at(26 * lying, -8 * lying, -1.45 * lying, () => {
    const hipY = -22 + down;
    pairLegs(pen, m, lying > 0.35, hipY, 3, 6, 6.4, 6.5);
    pen.at(0, hipY, 0.08 + m.lean * 0.65, () => {
      const chest = 1 + m.breath * 0.03;
      if (lying <= 0.35) arm(pen, farSide(CLOTH), SKIN, 6, -15, 13 + m.wind * 3, -9 - m.wind * 3, -1, 5.6);
      pen.soft(CLOTH, [-8.5 * chest, -18, 0, -21, 8.5 * chest, -17.5, 8, -2, 7.5, 6, -7.5, 6, -8.5, -3]);
      pen.soft(CAPE_PALE, [-9.5 * chest, -18.5, -2, -22, 8 * chest, -19.5, 10, -10, 6 + s * 0.6, 4, -4 + s * 0.9, 12.5, -15 + s * 1.1, 10.5, -13.5 + s * 0.5, -3]);
      pen.line(CAPE_PALE.dark, 0.95, [-3, -18, -5.5 + s * 0.5, 1, -8 + s, 10], 0.7);
      pen.line(CAPE_PALE.light, 0.85, [2, -17, 1 + s * 0.4, 2], 0.55);
      pen.strap(LEATHER.mid, 2.2, [-8, -3, 8.2, -3.5]);
      knottedCord(pen, [-6.5, -18, 1.5, -12, 6.5, -5.5], 1);
      pen.occlude(0, -17.5, 8.5, 3.6, 0.35);
      if (lying > 0.35) arm(pen, CLOTH, SKIN, -5, -15, 8, -11, 1, 5.8);
      sahriHead(pen, m, 1.6 + m.lean * 3.5 - m.recoil * 1.5, -28 + m.recoil * 1.2, 4.9, lying > 0.55, 'bare');
    });
  });
  if (lying > 0.35) pen.at(-4, 2, 0.08, () => shoreCarbine(pen));
}

function paintAcompasador(pen: Pen, m: Motion): void {
  const lying = m.pose === 'fall' ? m.fall : 0;
  const down = m.crouch * 0.7 - m.bob;
  const s = swayOf(m);
  pen.at(28 * lying, -9 * lying, -1.45 * lying, () => {
    const hipY = -25 + down;
    pairLegs(pen, m, lying > 0.35, hipY, 3.2, 5.5, 6.6, 6);
    pen.at(0, hipY, m.lean * 0.45, () => {
      const chest = 1 + m.breath * 0.032;
      if (lying <= 0.35) arm(pen, farSide(CLOTH), SKIN, 6.5, -18, 14 + m.wind * 3, -14 - m.wind * 5, -1, 5.8);
      pen.soft(CAPE_PALE, [-10.5 * chest, -20, -4, -24, 5, -24, 10.5 * chest, -19.5, 11.5, -6, 14 + s * 0.8, 12.5, 4 + s * 0.9, 15.5, -6 + s * 0.9, 15.5, -15.5 + s, 12.5, -12, -5]);
      pen.line(CAPE_PALE.dark, 1.05, [3.2, -20, 4.4 + s * 0.4, -2, 6.5 + s * 0.9, 14], 0.75);
      pen.line(CAPE_PALE.dark, 0.9, [-5.5, -18, -6.5 + s * 0.4, 0, -9 + s, 13.5], 0.6);
      pen.soft(CAPE_MID, [-11.5 * chest, -18, -5, -24.5, 5.5, -24.5, 11.5 * chest, -17.5, 8.5, -8.5, -9, -8.5]);
      pen.line(AMBER_TRIM.mid, 1.25, [-10.5, -9.5, 0, -7.8, 10.2, -9.5], 0.9);
      knottedCord(pen, [-8.5, -20, -1, -13.5, 8.5, -12], 2);
      knottedCord(pen, [-7.5, -15, 0.5, -9.5, 7.5, -8], 2);
      pen.strap(LEATHER.mid, 2.3, [-9, -3.5, 9, -3.5]);
      pen.oval(BRASS, -7.5, 0.5, 2.6, 3.2, 0.8);
      pen.occlude(0, -20, 9.5, 4, 0.38);
      if (lying > 0.35) arm(pen, CLOTH, SKIN, -6, -17, 7, -11, 1, 6);
      sahriHead(pen, m, 1.6 + m.lean * 3 - m.recoil * 1.4, -31.5 + m.recoil * 1.2, 5.1, lying > 0.55, 'hooded');
    });
  });
  if (lying > 0.35) pen.at(-6, 3, 0.08, () => cadenceStaff(pen, m));
}

function paintAnudado(pen: Pen, m: Motion): void {
  const lying = m.pose === 'fall' ? m.fall : 0;
  const down = m.crouch * 0.85 - m.bob * 0.85;
  const s = swayOf(m);
  pen.at(24 * lying, -7 * lying, -1.35 * lying, () => {
    const hipY = -23 + down;
    pairLegs(pen, m, lying > 0.35, hipY, 4.5, 8.5, 7.6, 6.2);
    pen.at(0, hipY, 0.1 + m.lean * 0.65, () => {
      const chest = 1 + m.breath * 0.025;
      if (lying <= 0.35) arm(pen, farSide(CLOTH), LEATHER, 9, -18, 17 + m.wind * 2, -10 - m.wind * 2, -1, 7.2);
      pen.soft(CAPE_MID, [-13 * chest, -18, -5, -24, 6, -24, 13 * chest, -18, 12.5, -2, 13 + s * 0.7, 10.5, -13.5 + s * 0.9, 10.5, -14, -2]);
      pen.soft(CLOTH, [-11 * chest, -20, 0, -23.5, 11 * chest, -19.5, 10, -2, -10, -2]);
      // Curved organic reed/salt-hide pauldrons + multi-knot ancestor bandolier
      pen.soft(PAULDRON, [-17.5, -16, -15, -24, -6, -26, -2, -19, -7, -12, -15, -11.5]);
      pen.soft(PAULDRON, [16.5, -16, 14, -24, 5.5, -25.5, 2.5, -18.5, 7.5, -12, 14.5, -12]);
      pen.line(PAULDRON.dark, 0.95, [-15.5, -17.5, -6, -21], 0.7);
      pen.line(PAULDRON.dark, 0.95, [14.5, -17.5, 6, -20.5], 0.7);
      knottedCord(pen, [-12, -21, -2, -13, 9.5, -5], 5, true);
      knottedCord(pen, [-11.5, -14, -14 + s * 0.5, -5, -15 + s, 4], 3, true);
      pen.strap(LEATHER.mid, 2.8, [-11, -3, 11, -3]);
      pen.occlude(0, -21, 11, 4.4, 0.42);
      if (lying > 0.35) arm(pen, CLOTH, LEATHER, -8, -16, 6, -9, 1, 7.2);
      sahriHead(pen, m, 2.0 + m.lean * 3 - m.recoil * 1.2, -30 + m.recoil * 1.1, 5.3, lying > 0.55, 'braided');
    });
  });
  if (lying > 0.35) pen.at(-4, 2, 0.1, () => boardingSpear(pen));
}

function paintMudo(pen: Pen, m: Motion, look: MareaSoldierLook): void {
  const lying = m.pose === 'fall' ? m.fall : 0;
  const hush = look.holdingBreath ? 1 : 0;
  const down = m.crouch * 1.15 - m.bob * 1.25 + hush * 3.5;
  const s = swayOf(m);
  pen.at(24 * lying, -7 * lying, -1.4 * lying, () => {
    const hipY = -19 + down;
    pairLegs(pen, m, lying > 0.35, hipY, 4.5, 10.5, 6.4, 8.2, SHROUD_DARK);
    pen.at(1, hipY, 0.28 + m.lean * 0.9 - m.wind * 0.22 + m.strike * 0.24, () => {
      const chest = 1 + (hush > 0 ? 0 : m.breath) * 0.02;
      if (lying <= 0.35) arm(pen, farSide(SHROUD_DARK), LEATHER, 7, -14, 15 + m.strike * 5, -5 - m.wind * 3, -1, 5.8);
      pen.soft(SHROUD_DARK, [-10 * chest, -16, -2, -21, 9.5 * chest, -16.5, 11, -5, 5, 2, -8 - s * 1.2, 8.5, -21 - s * 1.6, 5, -16 - s * 0.8, -7]);
      pen.line(CAPE_PALE.dark, 0.9, [-6, -15, -13 - s, 3], 0.55);
      pen.strap(LEATHER.mid, 2.2, [-8, -15, 9, -4]);
      pen.strap(LEATHER.mid, 2.2, [7.5, -15, -7.5, -3]);
      knottedCord(pen, [-9, -11, 0, -9, 9, -11], 2);
      pen.occlude(1, -15, 9, 4, 0.48);
      if (lying > 0.35) arm(pen, SHROUD_DARK, LEATHER, -6, -14, 8, -8, 1, 6);
      sahriHead(pen, m, 6.5 + m.lean * 4 - m.wind * 2, -23.5 + m.recoil * 1.2, 4.9, lying > 0.55, 'shrouded');
    });
  });
  if (lying > 0.35) pen.at(6, 2, 0.14, () => hookBlade(pen));
}

const ANUDADO_BUCKLER: FigurePart<MareaSoldierLook> = {
  id: 'sahri_buckler',
  facings: 8,
  cell: PART_CELL,
  key: (look) => (look.shieldDropped ? 'bare' : 'buckler'),
  at: (m, facing) => {
    const o = orbitOf(facing, 15, 5);
    return [Math.abs(o.x) + m.strike * 5 - m.wind * 2, o.y - 12 - m.bob * 0.5];
  },
  behind: (facing) => Math.sin(facing) < -0.3,
  paint(pen, _m, look, facing) {
    if (look.shieldDropped) return;
    const o = orbitOf(facing, 1, 1, 0.54);
    const c = slabCorners(o, 24, 34);
    pen.soft(o.inside ? farSide(PAULDRON) : PAULDRON, c);
    if (!o.inside) {
      pen.line(CORD.mid, 2.2, [c[0] * 0.65, (c[1] + c[7]) * 0.5, c[2] * 0.65, (c[3] + c[5]) * 0.5]);
      pen.dot(FIGURE_HEX.sahriFreckle, (c[0] + c[2]) * 0.5, (c[1] + c[5]) * 0.5, 2.4 * o.open, 2.6);
    }
  },
};

export const MAREA_ORILLERO: Figure<MareaSoldierLook> = {
  id: 'marea_orillero', height: 58, radius: 17, pen: SAHRI_PEN, glow: [], cell: FIGURE_HEAVY_CELL, body: paintOrillero,
  parts: [{
    id: 'shore_carbine', facings: 8, turns: true, cell: PART_LONG_CELL, behind: UPWARDS,
    at: (m) => [4 + m.lean * 4 - m.strike * 4 + m.wind * 2, -33 + m.crouch - m.bob],
    paint(pen, m) { shoreCarbine(pen); arm(pen, CLOTH, SKIN, -7, 2, 10 + m.wind * 2, 1.4, 1, 5.6); },
  }],
};

export const MAREA_ACOMPASADOR: Figure<MareaSoldierLook> = {
  id: 'marea_acompasador', height: 64, radius: 18, pen: LIVING_PEN, glow: [], cell: FIGURE_HEAVY_CELL,
  body: (pen, m) => paintAcompasador(pen, m),
  parts: [{
    id: 'cadence_staff', facings: 8, turns: true, cell: PART_LONG_CELL, behind: UPWARDS,
    at: (m) => [5 + m.lean * 4 - m.strike * 4 + m.wind * 3, -38 + m.crouch * 0.7 - m.bob - m.wind * 4],
    paint(pen, m) {
      pen.at(0, 0, -m.wind * 0.35 + m.strike * 0.14, () => {
        cadenceStaff(pen, m);
        arm(pen, CLOTH, SKIN, -8, 3, 8 + m.wind * 2, 1.2, 1, 5.8);
      });
    },
  }],
};

export const MAREA_ANUDADO: Figure<MareaSoldierLook> = {
  id: 'marea_anudado', height: 62, radius: 20, pen: SAHRI_PEN, glow: [], cell: FIGURE_HEAVY_CELL,
  body: (pen, m) => paintAnudado(pen, m),
  parts: [{
    id: 'boarding_spear', facings: 8, turns: true, cell: PART_LONG_CELL, behind: UPWARDS,
    at: (m) => [4 + m.lean * 4 - m.wind * 6 + m.strike * 7, -34 + m.crouch * 0.85 - m.bob],
    paint(pen, m) {
      boardingSpear(pen);
      arm(pen, CLOTH, LEATHER, -8, 2, 10 + m.strike * 2, 1.5, 1, 6.8);
      knottedCord(pen, [-2, 1.5, 4, 1.2, 9, 1.4], 3, true);
    },
  }, ANUDADO_BUCKLER],
};

export const MAREA_MUDO: Figure<MareaSoldierLook> = {
  id: 'marea_mudo', height: 54, radius: 17, pen: SAHRI_PEN, glow: [], cell: FIGURE_HEAVY_CELL, body: paintMudo,
  parts: [{
    id: 'hook_blade', facings: 12, turns: true, cell: PART_CELL, behind: UPWARDS,
    at: (m) => [8 + m.lean * 6 - m.wind * 6 + m.strike * 8, -26 + m.crouch * 1.15 - m.bob],
    paint(pen, m) {
      pen.at(0, 0, -m.wind * 0.85 + m.strike * 0.18, () => {
        arm(pen, SHROUD_DARK, LEATHER, -4, 1, 10, 2, 1, 6.0);
        pen.at(10, 2, 0, () => hookBlade(pen));
      });
    },
  }],
};

export const MAREA_SOLDIER_FIGURES: Readonly<Record<MareaRank, Figure<MareaSoldierLook>>> = {
  orillero: MAREA_ORILLERO,
  acompasador: MAREA_ACOMPASADOR,
  anudado: MAREA_ANUDADO,
  mudo: MAREA_MUDO,
};
