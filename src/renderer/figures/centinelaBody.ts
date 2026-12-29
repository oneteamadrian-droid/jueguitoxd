/**
 * Act 1 climax boss: El Centinela de Hierro (`iron_warden`).
 * Weathered Pact siege-gate colossus with riveted concrete and iron bastion armor, caged sodium-amber battery
 * housings, deep joint occlusion, and a heavy hydraulic lever arm.
 *
 * Follows all painted figure rules: feet at y = 0, up negative, looking right, deterministic from `motion` + `look`,
 * NO glow colours in figure fills (`glow: []`), and sized cleanly inside its atlas cells (`clipped === 0`).
 */
import {
  ACT1_LAMP_AMBER_HEX,
  ACT1_LAMP_HOT_HEX,
  FIGURE_HEX,
  getPalette,
} from '../../data/visualPalette';
import type { BodyCell } from '../atlas/bakedBody';
import type { Figure } from '../atlas/figureBodies';
import { mixHex } from './figureColor';
import { material, type Pen, type PenStyle } from './figureKit';
import { boot, farSide } from './figureParts';
import { footOf, jointOf, type Motion } from './figurePose';

export type CentinelaPhase = 1 | 2 | 3;

export interface CentinelaLook {
  readonly phase: CentinelaPhase;
}

export function centinelaLookKey(look: CentinelaLook): string {
  return `centinela:p${look.phase}`;
}

const TECH_PALETTE = getPalette('tech');
const CENTINELA_PEN: PenStyle = {
  rim: mixHex(FIGURE_HEX.noiseRim, TECH_PALETTE.ui, 0.25),
  ink: FIGURE_HEX.ink,
  rimWidth: 2.0,
  inkWidth: 1.4,
  rimShade: 0.56,
};

const CONCRETE = material(FIGURE_HEX.noiseSteelPale, 'rust', 0.92, 0.65);
const IRON = material(FIGURE_HEX.noiseSteel, 'metal', 1.0);
const IRON_DARK = material(FIGURE_HEX.noiseSteelDark, 'metal', 0.95);
const RUST = material(FIGURE_HEX.noiseRust, 'rust', 0.92);
const RUST_DARK = material(FIGURE_HEX.noiseRustDark, 'rust', 0.9);
const HOLLOW = material(FIGURE_HEX.hollow, null, 0.2);
const AMBER = material(ACT1_LAMP_AMBER_HEX, 'metal', 0.8);
const AMBER_HOT = material(ACT1_LAMP_HOT_HEX, 'metal', 0.65);
const BRASS = material(FIGURE_HEX.brass, 'metal', 0.95);
const CHEVRON = material(FIGURE_HEX.noiseBone, 'rust', 0.75, 0.55);

/** Generous bake cells tailored for boss radius 42 (zero clipping across all poses, phases, and falls). */
export const CENTINELA_CELL: BodyCell = { width: 236, height: 210, originX: 118, originY: 132 };
export const CENTINELA_PART_CELL: BodyCell = { width: 204, height: 204, originX: 102, originY: 102 };

/** Heavy hydraulic pillar leg with bolted gate-anchor boot. */
function pistonLeg(pen: Pen, m: Motion, side: 0 | 1, hipX: number, hipY: number, footX: number): void {
  const [dx, dy] = footOf(m, side, 10, 5);
  const fx = footX + dx;
  const fy = dy;
  const bone = (-hipY - 8) * 0.55;
  const [kx, ky] = jointOf(hipX, hipY, fx, fy - 8, bone, bone, -1);
  const frame = side ? farSide(IRON_DARK) : IRON_DARK;
  const armor = side ? farSide(CONCRETE) : CONCRETE;
  const rust = side ? farSide(RUST) : RUST;
  // Inner hydraulic strut + outer concrete shin casing
  pen.limb(frame, [hipX, hipY, kx, ky, fx, fy - 6], 16, 13);
  pen.shape(armor, [kx - 7, ky - 8, kx + 9, ky - 6, kx + 10, ky + 6, kx - 6, ky + 8], { round: 2.2 });
  pen.rivets(FIGURE_HEX.noiseBone, [kx - 4, ky - 4, kx + 6, ky - 3, kx + 6, ky + 4], 1.0);
  // Hydraulic rod gleam on shin
  pen.line(BRASS.light, 2.0, [kx - 5, ky + 4, fx - 4, fy - 7], 0.85);
  boot(pen, rust, fx, fy, 1.95);
  pen.occlude(kx, ky, 10, 6, 0.45);
}

/** Caged industrial sodium-amber battery housing (never uses glow channel). */
function batteryHousing(pen: Pen, x: number, y: number, w: number, h: number, phase: CentinelaPhase): void {
  const hw = w * 0.5;
  const hh = h * 0.5;
  pen.shape(IRON_DARK, [x - hw - 2, y - hh - 2, x + hw + 2, y - hh - 2, x + hw + 2, y + hh + 2, x - hw - 2, y + hh + 2], { round: 2 });
  const cellMat = phase === 3 ? AMBER_HOT : AMBER;
  pen.shape(cellMat, [x - hw, y - hh, x + hw, y - hh, x + hw, y + hh, x - hw, y + hh], { round: 1.2, ink: 0.9 });
  if (phase >= 2) {
    pen.flat(ACT1_LAMP_HOT_HEX, [x - hw * 0.45, y - hh * 0.65, x + hw * 0.45, y - hh * 0.65, x + hw * 0.45, y + hh * 0.65, x - hw * 0.45, y + hh * 0.65], 0.72);
  }
  // Iron guard bars across the sodium glass
  const bars = 2;
  for (let i = 1; i <= bars; i++) {
    const by = y - hh + (h * i) / (bars + 1);
    pen.line(FIGURE_HEX.ink, 2.0, [x - hw - 1, by, x + hw + 1, by], 0.92);
    pen.line(IRON.light, 0.7, [x - hw, by - 0.5, x + hw, by - 0.5], 0.6);
  }
}

/** Heavy hydraulic gate-lever ram arm (painted along +X, origin at shoulder/elbow mount). */
function hydraulicLeverArm(pen: Pen, m: Motion, phase: CentinelaPhase): void {
  const thrust = m.strike * 10 - m.wind * 8;
  // Upper hydraulic housing + pressure hose
  pen.wire(RUST_DARK.mid, 2.2, [-10, -10, -2, -16, 12, -13, 20, -6]);
  pen.shape(IRON_DARK, [-12, -9, 14, -9, 16, 9, -12, 9], { round: 2.5 });
  pen.rivets(FIGURE_HEX.noiseBone, [-8, -5.5, 9, -5.5, -8, 5.5, 9, 5.5], 1.0);
  // Telescoping brass hydraulic rod
  pen.shape(BRASS, [12, -4.4, 34 + thrust * 0.5, -4.0, 34 + thrust * 0.5, 4.0, 12, 4.4], { round: 0.8 });
  // Massive riveted concrete-and-iron gate lever head
  const hx = 28 + thrust;
  pen.shape(CONCRETE, [hx, -14, hx + 28, -11, hx + 33, -3, hx + 33, 5, hx + 26, 13, hx, 14], { round: 2.4 });
  pen.shape(RUST, [hx + 18, -12, hx + 31, -8, hx + 34, 0, hx + 31, 9, hx + 18, 12, hx + 22, 0], { round: 1.4 });
  // Amber pressure indicator strip on the ram collar (non-emissive fill)
  pen.flat(phase === 3 ? ACT1_LAMP_HOT_HEX : ACT1_LAMP_AMBER_HEX, [hx + 4, -8, hx + 11, -8, hx + 11, 8, hx + 4, 8], 0.9);
  pen.line(FIGURE_HEX.ink, 1.2, [hx + 4, 0, hx + 11, 0], 0.85);
  pen.rivets(FIGURE_HEX.noiseBone, [hx + 4, -10.5, hx + 15, -9.5, hx + 4, 10.5, hx + 15, 9.5], 1.0);
  pen.occlude(14, 0, 8, 10, 0.45);
}

function paintCentinela(pen: Pen, m: Motion, look: CentinelaLook): void {
  const { phase } = look;
  const flat = m.fall;
  const heave = m.pose === 'idle' ? Math.sin(m.t * Math.PI * 2) * 1.8 : 0;
  const down = m.crouch * 1.35 + flat * 24 - m.bob * 0.8 + heave;
  const hipY = -44 + down;

  pen.at(flat * 16, flat * 8, flat * 0.55, () => {
    if (flat < 0.7) {
      pistonLeg(pen, m, 1, -18, hipY, -24);
      pistonLeg(pen, m, 0, 16, hipY, 20);
    } else {
      // Toppled onto buckled hydraulic knees
      pen.limb(farSide(IRON_DARK), [-14, -22, -28, -8, -36, -2], 15, 12);
      boot(pen, farSide(RUST), -36, 0, 1.8);
      pen.limb(IRON_DARK, [10, -20, 22, -6, 12, -2], 16, 12);
      boot(pen, RUST, 12, 0, 1.85);
    }

    // Main bastion hull mounted over heavy waist piston ring
    pen.at(0, hipY, m.lean * 0.45 - m.wind * 0.16 + m.strike * 0.14 - m.recoil * 0.14, () => {
      // Dorsal sodium-amber battery pack rising above the rear shoulder
      pen.shape(IRON_DARK, [-44, -64, -16, -68, -12, -16, -42, -18], { round: 3 });
      batteryHousing(pen, -28, -50, 18, 22, phase);
      if (phase >= 2) {
        pen.wire(RUST.mid, 2.2, [-42, -46, -50, -34, -46, -20]);
      }

      // Far armored bastion shield-shoulder
      pen.shape(farSide(CONCRETE), [20, -56, 48, -62, 54, -26, 36, -16, 18, -24], { round: 3.2 });
      pen.rivets(FIGURE_HEX.noiseBone, [28, -52, 44, -54, 46, -30], 1.05);

      // Waist hydraulic ring + dark occlusion beneath torso overhang
      pen.shape(IRON_DARK, [-24, -14, 24, -14, 22, 6, -22, 6], { round: 2.4 });
      pen.line(BRASS.mid, 2.0, [-14, -11, -14, 4], 0.8);
      pen.line(BRASS.mid, 2.0, [14, -11, 14, 4], 0.8);
      pen.occlude(0, -10, 26, 8, 0.65);

      // Central riveted concrete-and-iron bastion hull
      pen.shape(IRON, [-34, -56, -22, -66, 22, -66, 36, -54, 32, -14, -32, -14], { round: 3.6 });
      pen.shape(CONCRETE, [-28, -52, -18, -60, 20, -60, 28, -50, 25, -20, -25, -20], { round: 2.6 });
      // Gate warning chevron plates across lower chest
      pen.flat(CHEVRON.mid, [-22, -26, -12, -26, -16, -20, -24, -20], 0.72);
      pen.flat(CHEVRON.mid, [12, -26, 22, -26, 24, -20, 16, -20], 0.72);
      // Central chest sodium-amber reactor battery cell behind iron grate
      batteryHousing(pen, 2, -38, 22, 20, phase);
      pen.rivets(FIGURE_HEX.noiseBone, [-24, -54, -24, -24, 24, -54, 24, -24, 0, -57], 1.1);
      if (phase === 3) {
        // Battle-fractured concrete seam in phase 3
        pen.line(FIGURE_HEX.ink, 1.8, [-18, -56, -8, -44, -14, -32], 0.95);
        pen.line(ACT1_LAMP_AMBER_HEX, 1.0, [-17, -55, -8, -44, -13, -33], 0.75);
      }

      // Near heavy siege-gate shoulder battlement with crenelated iron cap
      pen.shape(CONCRETE, [-52, -52, -46, -68, -22, -70, -14, -52, -18, -22, -46, -22], { round: 3.2 });
      pen.shape(RUST, [-50, -64, -38, -74, -24, -74, -16, -64, -22, -56, -46, -56], { round: 2.0 });
      pen.rivets(FIGURE_HEX.noiseBone, [-44, -46, -44, -28, -22, -46, -22, -28], 1.1);
      pen.occlude(-20, -44, 12, 22, 0.55);

      // Sunk bastion gate-turret head with deep shadowed visor aperture (no glow in fill)
      pen.at(4 + m.lean * 6, -66 + m.recoil * 2, m.lean * 0.25, () => {
        pen.shape(IRON_DARK, [-18, 2, -20, -18, -10, -26, 14, -26, 22, -16, 20, 2], { round: 2.6 });
        pen.shape(CONCRETE, [-14, -16, -8, -28, 12, -28, 18, -16, 12, -10, -10, -10], { round: 1.8 });
        // Recessed dark visor slot with dull industrial amber optic bars
        pen.shape(HOLLOW, [-8, -13, 18, -13, 17, -3, -8, -3], { round: 1.2, edge: false });
        if (flat < 0.65) {
          const barColor = phase >= 2 ? ACT1_LAMP_HOT_HEX : ACT1_LAMP_AMBER_HEX;
          pen.flat(barColor, [-4, -10.5, 4, -10.5, 4, -5.5, -4, -5.5], 0.92);
          pen.flat(barColor, [7, -10.5, 15, -10.5, 15, -5.5, 7, -5.5], 0.92);
        }
        pen.rivets(FIGURE_HEX.noiseBone, [-14, -20, 14, -20], 1.0);
      });
      pen.occlude(2, -62, 22, 7, 0.62);
    });
  });

  // When fallen, the heavy hydraulic lever arm rests slammed into the floor in front
  if (flat > 0.35) {
    pen.at(28, -6, 0.14, () => hydraulicLeverArm(pen, m, phase));
  }
}

export const CENTINELA_FIGURE: Figure<CentinelaLook> = {
  id: 'centinela_de_hierro',
  height: 138,
  radius: 42,
  pen: CENTINELA_PEN,
  glow: [],
  cell: CENTINELA_CELL,
  body: paintCentinela,
  parts: [{
    id: 'hydraulic_lever_arm',
    facings: 12,
    turns: true,
    cell: CENTINELA_PART_CELL,
    key: (look) => `p${look.phase}`,
    at: (m) => [16 + m.lean * 8 - m.wind * 10 + m.strike * 12, -74 + m.crouch * 1.35 - m.bob * 0.8],
    behind: (facing) => Math.sin(facing) < -0.4,
    paint(pen, m, look) {
      pen.at(0, 0, -m.wind * 0.45 + m.strike * 0.16, () => {
        hydraulicLeverArm(pen, m, look.phase);
      });
    },
  }],
};
