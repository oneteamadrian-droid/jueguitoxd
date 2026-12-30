/**
 * Painted figures for the five per-act odd enemies (Entrega 2):
 * - Act I `camillero`: two dirty field-medic bearers joined by a stretcher with a covered body; wide horizontal silhouette, no faces, one slit.
 * - Act II `vertido`: foundry worker whose upper body is a spill of slag (stage 0 soft/dripping, 1 half crusted, 2 stiff cracked grey statue with raised arms, no movement).
 * - Act III `zurdo`: mirror image of the player soldier with left-handed rifle, wrong-side buttons, and flat blank faceplate.
 * - Act IV `quieto` & Act V `comensal`: re-exported from `./oddBodiesLate`.
 * Colours come solely from `FIGURE_HEX` (`visualPalette.ts`), zero glow (`glow: []`), zero hex literals.
 */
import { FIGURE_HEX } from '../../data/visualPalette';
import { FIGURE_HEAVY_CELL, PART_LONG_CELL, type Figure } from '../atlas/figureBodies';
import { material, type Pen, type PenStyle } from './figureKit';
import { arm, boot, farSide, leg, pouch, ragged } from './figureParts';
import type { Motion } from './figurePose';
import { COMENSAL, QUIETO, type ComensalLook, type QuietoLook } from './oddBodiesLate';

export { COMENSAL, QUIETO, type ComensalLook, type QuietoLook };

export interface VertidoLook {
  readonly stage: 0 | 1 | 2;
}

export type OddEnemyArchetype = 'camillero' | 'vertido' | 'zurdo' | 'quieto' | 'comensal';
export type OddEnemyLook = null | VertidoLook | QuietoLook | ComensalLook;

export function oddLookKey(archetype: OddEnemyArchetype, look: OddEnemyLook = null): string {
  if (archetype === 'vertido' && look && 'stage' in look) return `odd:vertido:s${look.stage}`;
  if (archetype === 'quieto' && look && 'still' in look) return `odd:quieto:${look.still ? 'still' : 'move'}`;
  if (archetype === 'comensal' && look && 'angry' in look) return `odd:comensal:${look.angry ? 'angry' : 'calm'}`;
  return `odd:${archetype}`;
}

const ODD_PEN: PenStyle = {
  rim: FIGURE_HEX.noiseRim,
  ink: FIGURE_HEX.ink,
  rimWidth: 1.5,
  inkWidth: 1.2,
  rimShade: 0.52,
};

const MAT = {
  medic: material(FIGURE_HEX.oddMedicCoat, 'cloth', 0.82),
  bandage: material(FIGURE_HEX.bandage, 'cloth', 0.72),
  apron: material(FIGURE_HEX.ilsaApron, 'cloth', 0.82),
  wood: material(FIGURE_HEX.crateWood, 'rust', 0.86, 0.75),
  leather: material(FIGURE_HEX.leather, 'cloth', 0.88),
  coat: material(FIGURE_HEX.noiseCoat, 'cloth', 0.85),
  olive: material(FIGURE_HEX.noiseCoatOlive, 'cloth', 0.85),
  brown: material(FIGURE_HEX.noiseCoatBrown, 'cloth', 0.86),
  steel: material(FIGURE_HEX.noiseSteel, 'metal', 1),
  steelPale: material(FIGURE_HEX.noiseSteelPale, 'metal', 0.96),
  steelDark: material(FIGURE_HEX.noiseSteelDark, 'metal', 0.95),
  rust: material(FIGURE_HEX.noiseRust, 'rust', 0.92),
  rustDark: material(FIGURE_HEX.noiseRustDark, 'rust', 0.9),
  slagHot: material(FIGURE_HEX.oddSlagHot, 'rust', 0.78),
  slagCrust: material(FIGURE_HEX.oddSlagCrust, 'rust', 0.92),
  heroSuit: material(FIGURE_HEX.heroSuit, 'metal', 0.95),
  heroPlate: material(FIGURE_HEX.heroPlateLight, 'metal', 0.92),
  heroGlove: material(FIGURE_HEX.heroGlove, 'metal', 0.9),
  brass: material(FIGURE_HEX.brass, 'metal', 0.94),
  hollow: material(FIGURE_HEX.hollow, null, 0.2),
} as const;

const swayOf = (m: Motion): number => m.breath * 0.75 + Math.sin(m.step) * 2.0 * m.stride;
const upwards = (facing: number): boolean => Math.sin(facing) < 0.25;

/** One dirty field-medic bearer: no face, hollow brim with a single dull slit. */
function medicBearer(pen: Pen, m: Motion, x: number, phaseShift: number, front: boolean): void {
  const flat = m.fall;
  const down = m.crouch * 0.9 + m.wind * 5.0 - m.bob * 0.8 - m.strike * 2.5 + flat * 12;
  const shifted: Motion = { ...m, step: m.step + phaseShift };
  const s = swayOf(shifted);
  const fallRot = flat * (front ? 0.95 : -0.88);
  const coatMat = front ? MAT.medic : farSide(MAT.medic);

  pen.at(x + flat * (front ? 7 : -7), flat * 2, fallRot, () => {
    if (flat < 0.55) {
      leg(pen, shifted, 1, MAT.olive, MAT.steelDark, { hipX: -3.2, hipY: -15 + down, footX: -5.4, width: 6.2, reach: 5.5, bootSize: 0.9 });
      leg(pen, shifted, 0, MAT.olive, MAT.steelDark, { hipX: 3.2, hipY: -15 + down, footX: 5.4, width: 6.5, reach: 5.5, bootSize: 0.95 });
    }
    const trunkTilt = m.lean * 0.45 + (front ? 0.08 : -0.06) + m.wind * (front ? -0.14 : 0.14) - m.recoil * 0.18;
    pen.at(0, -16 + down, trunkTilt, () => {
      // Dirty field-medic smock coat with grimy lower hem
      pen.shape(coatMat, [-8.5, -16, -4.5, -20.5, 4.8, -20.5, 8.8, -16, 8.4, -3, 10.2 + s * 0.5, 8, ...ragged(9.8 + s * 0.5, -9.8 + s * 0.5, 8, 2.6, 3, s * 0.4), -8.4, -3], { round: 2.2 });
      pen.dot(FIGURE_HEX.bloodOld, -4.2, 4.2, 3.0, 2.0, 0.55);
      pen.dot(FIGURE_HEX.bloodOld, 3.6, 5.0, 2.6, 1.8, 0.48);
      pen.strap(FIGURE_HEX.leather, 2.0, [-7.8, -18.5, 7.6, -4]);
      pen.strap(FIGURE_HEX.leather, 2.2, [-8.2, -4, 8.2, -4]);
      if (front) pouch(pen, MAT.leather, -9.2, -5.5, 4.6, 5.4);
      pen.occlude(0, -17, 7.8, 3.2, 0.48);

      // No face: hollow dark void under brim, battered field-medic helmet with a single muted slit
      pen.at(front ? 1.2 : 0.4, -24.5 + m.recoil * 1.4, m.hurt * 0.18, () => {
        pen.shape(MAT.hollow, [-5.6, -2.5, 6.0, -2.5, 5.4, 4.2, -5.2, 4.2], { round: 1.4, edge: false });
        pen.shape(front ? MAT.steel : farSide(MAT.steel), [-8.4, -1.2, -6.8, -7.8, 0, -10.2, 7.2, -7.4, 9.2, -0.8, 0.4, 0.4], { round: 1.8 });
        pen.line(FIGURE_HEX.bandage, 1.3, [-4.4, -4.8, 4.6, -4.8], 0.72);
        // One muted horizontal slit — no glow
        if (flat < 0.65) {
          pen.flat(FIGURE_HEX.hollow, [-3.4, 0.2, 5.2, 0.2, 5.0, 2.4, -3.2, 2.4], 0.96);
          pen.flat(FIGURE_HEX.noiseBone, [-2.4, 0.8, 4.2, 0.8, 4.2, 1.8, -2.4, 1.8], 0.88);
        }
      });
    });
  });
}

/** Act I: Camillero — two bearers in dirty field-medic coats joined by a stretcher with a covered body. */
export const CAMILLERO: Figure<null> = {
  id: 'camillero',
  height: 48,
  radius: 22,
  pen: ODD_PEN,
  glow: [],
  cell: FIGURE_HEAVY_CELL,
  body(pen, m) {
    const flat = m.fall;
    const s = swayOf(m);
    const down = m.crouch * 0.85 + m.wind * 5.2 - m.bob * 0.8 - m.strike * 3.2;
    const stretcherY = -16.5 + down + flat * 12.5;
    const stretcherRot = Math.sin(m.step) * 0.045 * m.stride - m.recoil * 0.14 + m.hurt * 0.07 + flat * 0.08;

    // Far arms holding the rear pole
    if (flat < 0.6) {
      arm(pen, farSide(MAT.medic), MAT.leather, -20, -30 + down, -26, stretcherY - 2.5, -1, 5.2);
      arm(pen, farSide(MAT.medic), MAT.leather, 20, -30 + down, 26, stretcherY - 2.5, 1, 5.2);
    }

    // Back bearer & front bearer
    medicBearer(pen, m, -22, 0, false);
    medicBearer(pen, m, 22, 1.05, true);

    // Stretcher joining them with a covered shape strapped on top
    pen.at(0, stretcherY, stretcherRot, () => {
      // Far wooden pole
      pen.shape(farSide(MAT.wood), [-31, -4.6, 31, -4.6, 31, -2.2, -31, -2.2], { round: 0.7 });
      // Canvas bed
      pen.shape(MAT.apron, [-19, -3.2, 19, -3.2, 18.5, 3.2, -18.5, 3.2], { round: 1.4 });
      // Covered body under a stained sheet: head mound on right, feet on left
      const slump = m.hurt * 1.4 + flat * 2.5;
      pen.soft(MAT.bandage, [-16, -0.5, -13, -7.2 + slump, -3, -9.2 + slump, 7, -10.8 + slump, 15.5, -8.4 + slump, 17, -1.5, 15, 3.4, -15, 3.2]);
      pen.line(FIGURE_HEX.ink, 0.85, [-11, -3.5 + slump, -2, -5.2 + slump, 8, -4.8 + slump], 0.55);
      pen.dot(FIGURE_HEX.bloodOld, 3.2, -4.2 + slump, 3.6, 2.2, 0.58);
      pen.dot(FIGURE_HEX.bloodOld, -8.4, -2.4 + slump, 2.8, 1.8, 0.45);
      // Leather tie-down straps across the covered shape
      pen.strap(FIGURE_HEX.leather, 2.2, [-8.5, -7.6 + slump, -8.2, 3.0]);
      pen.strap(FIGURE_HEX.leather, 2.2, [5.6, -9.2 + slump, 5.4, 3.0]);
      // Near wooden pole & hand grips
      pen.shape(MAT.wood, [-32, 1.2, 32, 1.2, 32, 4.0, -32, 4.0], { round: 0.8 });
      pen.rivets(FIGURE_HEX.noiseSteelPale, [-18, 2.6, 18, 2.6], 0.75);
    });

    // Near arms gripping the front pole handles
    if (flat < 0.6) {
      arm(pen, farSide(MAT.medic), MAT.leather, -24, -29 + down, -28.5 + s * 0.3, stretcherY + 2.6, 1, 5.6);
      arm(pen, MAT.medic, MAT.leather, 20, -29 + down, 28.5 + s * 0.3, stretcherY + 2.6, -1, 5.8);
    }
  },
};

const RIGID_STATUE_MOTION: Motion = {
  pose: 'idle',
  t: 0,
  breath: 0,
  step: 0,
  stride: 0,
  bob: 0,
  crouch: 0,
  lean: 0,
  wind: 0,
  strike: 0,
  recoil: 0,
  hurt: 0,
  kneel: 0,
  fall: 0,
  twitch: 0,
};

/** Act II: Vertido — foundry worker whose upper body is a spill of slag (stage 0 soft/dripping, 1 half crusted, 2 stiff cracked grey statue, arms raised, no movement). */
export const VERTIDO: Figure<VertidoLook> = {
  id: 'vertido',
  height: 56,
  radius: 21,
  pen: ODD_PEN,
  glow: [],
  cell: FIGURE_HEAVY_CELL,
  body(pen, rawM, look) {
    const stage = look.stage;
    const flat = rawM.fall;

    // Stage 2: stiff grey statue, cracked, arms raised, no movement at all; shatters on fall
    if (stage === 2) {
      if (flat > 0.05) {
        // Shatters into cracked grey statue chunks on the floor
        const sp = flat * 18;
        pen.shape(MAT.slagCrust, [-18 - sp * 0.5, -5, -8 - sp * 0.3, -15 + flat * 6, 1 - sp * 0.2, -9 + flat * 4, -5 - sp * 0.4, 1, -17 - sp * 0.5, 1], { round: 1.0 });
        pen.shape(MAT.slagCrust, [2 + sp * 0.3, -13 + flat * 5, 15 + sp * 0.6, -11 + flat * 4, 18 + sp * 0.7, 0, 4 + sp * 0.4, 1], { round: 1.0 });
        pen.shape(MAT.steelDark, [-7, -8 + flat * 4, 6, -7 + flat * 4, 8, 1, -8, 1], { round: 1.2 });
        pen.shape(MAT.slagCrust, [-4 - sp * 0.2, -22 + flat * 14, 5 - sp * 0.1, -24 + flat * 15, 7 - sp * 0.1, -14 + flat * 12, -5 - sp * 0.2, -14 + flat * 12], { round: 1.0 });
        return;
      }
      // Completely rigid standing statue
      leg(pen, RIGID_STATUE_MOTION, 1, MAT.slagCrust, MAT.steelDark, { hipX: -6, hipY: -19, footX: -10, width: 9.2, reach: 0, bootSize: 1.18 });
      leg(pen, RIGID_STATUE_MOTION, 0, MAT.slagCrust, MAT.steelDark, { hipX: 6, hipY: -19, footX: 10, width: 9.6, reach: 0, bootSize: 1.22 });
      pen.shape(MAT.slagCrust, [-13, -21, 13, -21, 14, -4, -14, -4], { round: 1.8 });
      // Both rigid arms locked raised high overhead
      pen.limb(farSide(MAT.slagCrust), [11, -34, 19, -43, 16, -54], 7.4, 5.6);
      pen.limb(MAT.slagCrust, [-11, -34, -20, -44, -17, -55], 7.8, 5.8);
      // Crusted torso & fused head
      pen.shape(MAT.slagCrust, [-15, -36, -8, -42, 8, -42, 15, -35, 13, -16, -13, -16], { round: 2.4 });
      pen.shape(MAT.slagCrust, [-8.5, -40, -7, -52, 0, -56, 7.5, -52, 8.5, -40], { round: 2.0 });
      // Deep jagged grey statue cracks
      pen.line(FIGURE_HEX.hollow, 1.8, [-11, -35, -3, -27, -6, -17], 0.96);
      pen.line(FIGURE_HEX.hollow, 1.7, [9, -37, 2, -29, 7, -18], 0.96);
      pen.line(FIGURE_HEX.hollow, 1.5, [-2, -53, 1, -46, -1, -40], 0.96);
      pen.line(FIGURE_HEX.ink, 1.1, [-16, -45, -18, -51], 0.9);
      pen.line(FIGURE_HEX.ink, 1.1, [16, -44, 18, -50], 0.9);
      pen.occlude(0, -18, 12, 4.2, 0.55);
      return;
    }

    // Stage 0 (soft & dripping) and Stage 1 (half crusted)
    const stiff = stage === 1 ? 0.58 : 1;
    const m: Motion = stage === 1
      ? { ...rawM, breath: rawM.breath * 0.55, bob: rawM.bob * 0.65, lean: rawM.lean * 0.65 }
      : rawM;
    const s = swayOf(m) * stiff;
    const down = m.crouch * 0.95 - m.bob * 0.8 + flat * 14;
    const sag = (stage === 0 ? 3.2 : 1.0) + m.breath * 1.4 * stiff + m.wind * 2.5;

    if (flat < 0.6) {
      leg(pen, m, 1, MAT.coat, MAT.steelDark, { hipX: -5.5, hipY: -17 + down, footX: -9.5, width: 8.6, reach: stage === 1 ? 4.5 : 6.2, bootSize: 1.15 });
      leg(pen, m, 0, MAT.coat, MAT.steelDark, { hipX: 5.5, hipY: -17 + down, footX: 9.5, width: 9.0, reach: stage === 1 ? 4.5 : 6.2, bootSize: 1.18 });
    }

    pen.at(flat * 6, -17 + down, (m.lean * 0.6 - m.wind * 0.14 + m.strike * 0.22 - m.recoil * 0.2) * stiff + flat * 0.45, () => {
      // Heavy foundry leather apron under the slag spill
      pen.shape(MAT.brown, [-11.5, -14, 11.5, -14, 13.5, 9, -13.5, 9], { round: 2.2 });
      pen.strap(FIGURE_HEX.leather, 2.4, [-12, -3, 12, -3]);

      // Far arm: dripping low in stage 0, beginning to lift & crust in stage 1
      const farY = stage === 0 ? 4 + sag - m.wind * 6 : -14 - m.wind * 7;
      const farX = 16 + m.strike * 7 - m.wind * 3;
      pen.limb(stage === 0 ? farSide(MAT.slagHot) : farSide(MAT.slagCrust), [10, -22, 15, (farY - 22) * 0.5, farX, farY], 7.4, 5.4);

      // Upper body spill of slag
      const spillMat = stage === 0 ? MAT.slagHot : MAT.rust;
      pen.soft(spillMat, [
        -18 - m.wind * 2, -16, -19, -28, -11, -36, 1, -38 - m.breath * 1.2, 12, -35, 19 + m.wind * 2, -25,
        16, -10 + sag, 11, -2 + sag * 1.2, 5, -9, -1, 1 + sag * 1.4, -7, -8, -13, -1 + sag * 1.1,
      ]);

      // Viscous slag folds & dripping tongues
      if (stage === 0) {
        pen.soft(MAT.rust, [-14, -27, -4, -33, 8, -30, 12, -18, 2, -13, -11, -17]);
        pen.soft(MAT.slagHot, [-9, -10, -5, -10, -6.5, 4 + sag, -8.5, 3 + sag]);
        pen.soft(MAT.slagHot, [6, -11, 10, -11, 8.8, 5 + sag * 1.1, 6.8, 4 + sag * 1.1]);
        // Falling slag droplets
        const dropPhase = (m.t * 10) % 6;
        pen.oval(MAT.slagHot, -14, 6 + dropPhase * 0.8, 2.0, 2.8, 0.7);
        pen.oval(MAT.slagHot, 15, 4 + ((dropPhase + 3) % 6) * 0.8, 1.8, 2.6, 0.7);
      } else {
        // Stage 1: jagged cooled grey crust plates locking over the molten spill
        pen.shape(MAT.slagCrust, [-18, -30, -7, -37, -1, -26, -10, -17, -17, -21], { round: 1.4 });
        pen.shape(MAT.slagCrust, [2, -36, 15, -31, 17, -19, 6, -17, 1, -25], { round: 1.4 });
        pen.shape(MAT.slagCrust, [-10, -16, 8, -15, 10, -6, -8, -6], { round: 1.2 });
        // Exposed warm slag seams between crust plates
        pen.line(FIGURE_HEX.oddSlagHot, 2.2, [-3, -34, 1, -25, -2, -15], 0.94);
        pen.line(FIGURE_HEX.oddSlagHot, 1.8, [-13, -19, -2, -16, 12, -18], 0.9);
      }

      // Slumped half-melted head mound
      pen.at(1.5 + m.lean * 4, -36 + m.recoil * 1.6 + m.hurt * 2, s * 0.04, () => {
        pen.soft(stage === 0 ? MAT.slagHot : MAT.slagCrust, [-8.5, 4, -9.5, -5, -3, -10, 5, -10, 9.5, -4, 8, 4]);
        pen.dot(FIGURE_HEX.hollow, 1.6, -2.5, 1.7, 2.0, 0.92);
        pen.dot(FIGURE_HEX.hollow, 5.6, -2.2, 1.5, 1.9, 0.92);
      });

      // Near arm
      const nearX = -15 - m.wind * 5 + m.strike * 14 + s * 1.2;
      const nearY = stage === 0 ? 5 + sag - m.wind * 8 - m.strike * 6 : -17 - m.wind * 9 + m.strike * 5;
      pen.limb(stage === 0 ? MAT.slagHot : MAT.slagCrust, [-11, -22, -17, (nearY - 22) * 0.5, nearX, nearY], 7.8, 5.6);
      if (stage === 0) pen.oval(MAT.slagHot, nearX, nearY + 4.2, 2.4, 3.2, 0.7);
      pen.occlude(0, -14, 13, 4.5, 0.52);
    });

    // Flattened slag puddle when fallen
    if (flat > 0.35) {
      pen.soft(stage === 0 ? MAT.slagHot : MAT.slagCrust, [-26, -2, -14, -7, 2, -6, 18, -7, 27, -1, 19, 4, -18, 4]);
    }
  },
};

function leftHandRifle(pen: Pen, m: Motion): void {
  const kick = -m.strike * 5 + m.wind * 2.5;
  pen.shape(MAT.leather, [-14 + kick, -0.5, -3 + kick, -2.6, 8 + kick, -2.4, 8 + kick, 2.4, -3 + kick, 2.8, -14 + kick, 5.4], { round: 1.2 });
  pen.shape(MAT.steelDark, [6 + kick, -2.8, 22 + kick, -2.6, 22 + kick, 2.0, 6 + kick, 2.4], { round: 0.7 });
  pen.shape(MAT.steelPale, [20 + kick, -1.6, 36 + kick, -1.4, 36 + kick, 0.8, 20 + kick, 1.2], { round: 0.4 });
  pen.shape(MAT.steelDark, [11 + kick, -5.2, 16 + kick, -5.2, 16 + kick, -2.6, 11 + kick, -2.6], { round: 0.6 });
  pen.strap(FIGURE_HEX.brass, 1.6, [15 + kick, -2.4, 15 + kick, 2.2]);
}

/** Act III: Zurdo — mirror image of the player soldier with rifle on the LEFT hand, wrong-side buttons, and flat blank faceplate. */
export const ZURDO: Figure<null> = {
  id: 'zurdo',
  height: 56,
  radius: 18,
  pen: ODD_PEN,
  glow: [],
  cell: FIGURE_HEAVY_CELL,
  body(pen, m) {
    const s = swayOf(m);
    const flat = m.fall;
    const down = m.crouch * 0.9 - m.bob * 0.8 + flat * 14;

    if (flat > 0.35) {
      pen.at(-6 + flat * 10, 0, 0.14, () => leftHandRifle(pen, m));
    }

    pen.at(flat * -10, flat * 3, flat * 1.35, () => {
      if (flat < 0.6) {
        leg(pen, m, 1, MAT.heroSuit, MAT.steelDark, { hipX: 4, hipY: -18 + down, footX: 7, width: 8.6, reach: 7, bootSize: 1.2, knee: MAT.heroPlate });
        leg(pen, m, 0, MAT.heroSuit, MAT.steelDark, { hipX: -4, hipY: -18 + down, footX: -6, width: 9.0, reach: 7, bootSize: 1.25, knee: MAT.heroPlate });
      } else {
        pen.limb(farSide(MAT.heroSuit), [2, -13, 8, -6, 6, -1], 7.8, 5.6);
        boot(pen, farSide(MAT.steelDark), 7, 0, 1.05);
        pen.limb(MAT.heroSuit, [-3, -12, 3, -5, 1, -1], 8.2, 6.0);
        boot(pen, MAT.steelDark, 2, 0, 1.1);
      }

      pen.at(0, -18 + down, m.lean * 0.62 - m.wind * 0.12 + m.strike * 0.14 - m.recoil * 0.2, () => {
        // Reversed heavy shoulder plate on the FAR (left) side
        pen.shape(farSide(MAT.heroPlate), [8, -22, 16, -21, 17, -12, 9, -11], { round: 2.2 });

        // Soldier coat tails
        pen.shape(MAT.coat, [-10.5, -5, 10.5, -5, 12.2 + s * 0.6, 8, -12.2 + s * 0.6, 8], { round: 1.6 });

        // Coat torso with buttons on the WRONG (back-left) side and reversed diagonal strap
        pen.shape(MAT.heroSuit, [-12, -20, -6.5, -24, 6.5, -24, 12, -20, 10.5, -3, -10.5, -3], { round: 3.0 });
        // Reversed double-breasted lapel seam running down the left side
        pen.flat(MAT.coat.dark, [-8.5, -22, -1.5, -22, -2.8, -4, -9.2, -4], 0.55);
        pen.line(FIGURE_HEX.ink, 1.0, [-2.0, -22, -3.0, -3], 0.78);
        // Brass buttons on the wrong side (x = -5.8)
        for (const by of [-18.5, -14.0, -9.5, -5.2]) {
          pen.dot(FIGURE_HEX.brass, -5.8, by, 1.35);
        }
        // Reversed diagonal leather cross-belt (from front-right shoulder to back-left hip)
        pen.strap(FIGURE_HEX.leather, 2.8, [9.5, -22.5, -9.2, -4.5]);
        pen.strap(FIGURE_HEX.leather, 3.0, [-10.8, -3.5, 10.8, -3.5]);
        pouch(pen, MAT.leather, 5.5, -5.2, 5.4, 5.6);
        pen.occlude(0, -19, 11, 3.6, 0.5);

        // Plain near (right) shoulder & empty right arm hanging slack at his side
        pen.shape(MAT.coat, [-13.5, -21, -7.5, -22, -7, -14, -13, -14], { round: 1.8 });
        arm(pen, MAT.heroSuit, MAT.heroGlove, -10.5, -18, -11.5 - m.wind * 2 + m.recoil * 3, -2 + m.breath * 1.1, 1, 6.8);

        // Compact line-soldier helmet with a FLAT BLANK FACE PLATE (no visor, no eyes, no slit)
        pen.at(1.2 + m.lean * 4, -30.5 + m.recoil * 1.6, m.hurt * 0.14 - m.recoil * 0.18, () => {
          pen.shape(MAT.heroSuit, [-11.5, -3.5, -7.8, -11.2, 3.8, -11.8, 10.6, -6.8, 11.4, 4.0, 6.5, 8.8, -7.5, 8.8, -11.5, 3.6], { round: 4.0 });
          pen.shape(MAT.steelDark, [-5.2, -12.4, 4.2, -12.4, 5.0, -8.8, -6.0, -8.8], { round: 1.2 });
          // Smooth, completely blank flat plate bolted over the face
          pen.shape(MAT.heroPlate, [-0.5, -6.4, 11.2, -6.0, 11.4, 5.2, 0.2, 5.8], { round: 1.6 });
          pen.rivets(FIGURE_HEX.noiseSteelDark, [1.2, -4.4, 9.4, -4.2, 1.8, 3.8, 9.6, 3.4], 0.72);
        });
      });
    });
  },
  parts: [{
    id: 'left_rifle',
    facings: 12,
    turns: true,
    cell: PART_LONG_CELL,
    at: (m) => [4 + m.lean * 5 - m.wind * 2.5, -33 + m.crouch * 0.9 - m.bob * 0.8],
    behind: upwards,
    paint(pen, m) {
      // Far/left arm extends from the left side to hold and fire the rifle left-handed
      leftHandRifle(pen, m);
      arm(pen, farSide(MAT.heroSuit), farSide(MAT.heroGlove), -6, -3, 12 + m.wind * 2.5 - m.strike * 4, 2.2, -1, 6.2);
      pen.oval(farSide(MAT.heroGlove), 1.5 - m.strike * 4, 2.4, 3.4, 3.0);
    },
  }],
};
