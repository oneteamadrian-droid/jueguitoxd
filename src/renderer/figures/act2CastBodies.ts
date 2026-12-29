/**
 * Painted Act 2 (Crisol Profano) cast, bosses, and foundry enemies (`docs/art/VISUAL_BIBLE.md`, `docs/design/SENSACION.md`).
 * Palette: soot & rust base with furnace-orange accents from `visualPalette.ts` (`getPalette('lava')` & `FIGURE_HEX` —
 * zero hardcoded hex literals, zero glow channel fills, zero danger hues). Feet at y = 0, up negative, looking right.
 */
import type { BossPhase, EnemyArchetype } from '../../core/types';
import { ACT1_LAMP_AMBER_HEX, ACT1_LAMP_HOT_HEX, ELEMENTAL_LIGHT_HEX, FIGURE_HEX, getPalette } from '../../data/visualPalette';
import type { BodyCell } from '../atlas/bakedBody';
import { drawFigure, FIGURE_HEAVY_CELL, PART_CELL, PART_LONG_CELL, type Figure } from '../atlas/figureBodies';
import { drawAnchoredShadow } from '../depth/depth25DMetrics';
import { LIVING_PEN, painOf } from './allyFigures';
import { mixHex } from './figureColor';
import { material, type Material, type Pen, type PenStyle } from './figureKit';
import { arm, boot, face, farSide, leg, pouch, ragged } from './figureParts';
import { footOf, jointOf, type FigurePose, type Motion } from './figurePose';

export type Act2FoundryArchetype = 'mortar' | 'blinker' | 'censor';
export interface Act2BossLook { readonly phase: BossPhase; }
export interface NadirLook { readonly braced: boolean; readonly rangefinderUp: boolean; }
export interface Act2EnemyLook { readonly archetype: Act2FoundryArchetype; readonly heated: boolean; }
export interface NadirDrawOpts { readonly facing?: number; readonly pose?: FigurePose; readonly scale?: number; readonly braced?: boolean; readonly rangefinderUp?: boolean; }

export const sigilOracleLookKey = (look: Act2BossLook): string => `act2:sigil_oracle:p${look.phase}`;
export const crucibleArchitectLookKey = (look: Act2BossLook): string => `act2:crucible_architect:p${look.phase}`;
export const nadirLookKey = (look: NadirLook): string => `act2:nadir:${look.braced ? 'braced' : 'ready'}:${look.rangefinderUp ? 'optic' : 'hip'}`;
export const act2EnemyLookKey = (look: Act2EnemyLook): string => `act2:${look.archetype}:${look.heated ? 'hot' : 'cold'}`;

const LAVA = getPalette('lava');
const TECH = getPalette('tech');
const FURNACE = LAVA.construct;
const EMBER = ELEMENTAL_LIGHT_HEX.burn;
const BOSS_PEN: PenStyle = { rim: mixHex(FIGURE_HEX.noiseRim, LAVA.ui, 0.28), ink: FIGURE_HEX.ink, rimWidth: 1.9, inkWidth: 1.35, rimShade: 0.54 };
const FOUNDRY_PEN: PenStyle = { rim: mixHex(FIGURE_HEX.noiseRim, FURNACE, 0.2), ink: FIGURE_HEX.ink, rimWidth: 1.5, inkWidth: 1.2, rimShade: 0.48 };

const MAT = {
  soot: material(mixHex(FIGURE_HEX.noiseCoat, LAVA.world, 0.45), 'cloth', 0.88),
  iron: material(FIGURE_HEX.noiseSteel, 'metal', 1.0), ironDark: material(FIGURE_HEX.noiseSteelDark, 'metal', 0.95),
  ironPale: material(FIGURE_HEX.noiseSteelPale, 'metal', 0.95), rust: material(FIGURE_HEX.noiseRust, 'rust', 0.92),
  rustDark: material(FIGURE_HEX.noiseRustDark, 'rust', 0.9),
  apron: material(mixHex(FIGURE_HEX.leather, FIGURE_HEX.noiseRustDark, 0.35), 'cloth', 0.92),
  labCoat: material(mixHex(FIGURE_HEX.ilsaApron, FIGURE_HEX.noisePaper, 0.42), 'cloth', 0.78),
  labScorch: material(mixHex(FIGURE_HEX.noiseCoat, FIGURE_HEX.noiseRustDark, 0.4), 'cloth', 0.85),
  coastal: material(mixHex(FIGURE_HEX.noiseCoatBlue, FIGURE_HEX.noiseCoat, 0.36), 'cloth', 0.86),
  trousers: material(FIGURE_HEX.ilsaTrousers, 'cloth', 0.82), brass: material(FIGURE_HEX.brass, 'metal', 0.95),
  furnace: material(FURNACE, 'metal', 0.78), emberHot: material(ACT1_LAMP_HOT_HEX, 'metal', 0.65),
  paper: material(FIGURE_HEX.noisePaper, null, 0.62), leather: material(FIGURE_HEX.leather, 'cloth', 0.9),
  hollow: material(FIGURE_HEX.hollow, null, 0.2), skinWarm: material(FIGURE_HEX.skinWarm, null, 0.8),
  skinPale: material(FIGURE_HEX.skinPale, null, 0.8), hairAsh: material(FIGURE_HEX.hairAsh, null, 0.95),
  hairChestnut: material(FIGURE_HEX.hairChestnut, null, 0.95),
  prism: material(mixHex(TECH.ui, EMBER, 0.28), 'metal', 0.88),
} as const;

export const ACT2_BOSS_CELL: BodyCell = { width: 236, height: 210, originX: 118, originY: 132 };
export const ACT2_BOSS_PART_CELL: BodyCell = { width: 204, height: 204, originX: 102, originY: 102 };
const UPWARDS = (facing: number): boolean => Math.sin(facing) < -0.35;
const swayOf = (m: Motion): number => m.breath * 0.75 + Math.sin(m.step) * 2.0 * m.stride;

function grateBox(pen: Pen, x: number, y: number, w: number, h: number, hot: boolean, bars = 3, vertical = false): void {
  const hw = w * 0.5, hh = h * 0.5;
  pen.shape(MAT.ironDark, [x - hw - 1.6, y - hh - 1.6, x + hw + 1.6, y - hh - 1.6, x + hw + 1.6, y + hh + 1.6, x - hw - 1.6, y + hh + 1.6], { round: 1.6 });
  pen.shape(hot ? MAT.emberHot : MAT.furnace, [x - hw, y - hh, x + hw, y - hh, x + hw, y + hh, x - hw, y + hh], { round: 0.9, ink: 0.85 });
  if (hot) pen.flat(EMBER, [x - hw * 0.55, y - hh * 0.55, x + hw * 0.55, y - hh * 0.55, x + hw * 0.55, y + hh * 0.55, x - hw * 0.55, y + hh * 0.55], 0.65);
  for (let i = 1; i <= bars; i++) {
    const f = i / (bars + 1);
    pen.line(FIGURE_HEX.ink, 1.7, vertical ? [x - hw + w * f, y - hh - 1, x - hw + w * f, y + hh + 1] : [x - hw - 1, y - hh + h * f, x + hw + 1, y - hh + h * f], 0.92);
  }
}

function bossLegs(pen: Pen, m: Motion, fallen: boolean, cloth: Material, shoe: Material, hipY: number, spread: number, w: number, bootScale: number): void {
  if (fallen) {
    pen.limb(farSide(cloth), [-spread * 0.8, -18, -spread * 1.6, -6, -spread * 2.1, -2], w * 0.92, w * 0.74);
    boot(pen, farSide(shoe), -spread * 2.1, 0, bootScale * 0.94);
    pen.limb(cloth, [spread * 0.6, -16, spread * 1.4, -5, spread * 0.8, -1.5], w * 0.95, w * 0.76);
    boot(pen, shoe, spread * 0.8, 0, bootScale * 0.96);
    return;
  }
  for (const side of [1, 0] as const) {
    const [dx, dy] = footOf(m, side, 9, 4.5);
    const hipX = side ? -spread : spread * 0.9, fx = (side ? -spread * 1.3 : spread * 1.2) + dx, bone = (-hipY - 7) * 0.55;
    const [kx, ky] = jointOf(hipX, hipY, fx, dy - 7, bone, bone, -1);
    pen.limb(side ? farSide(cloth) : cloth, [hipX, hipY, kx, ky, fx, dy - 5], w, w * 0.78);
    boot(pen, side ? farSide(shoe) : shoe, fx, dy, bootScale);
    pen.occlude(kx, ky, w * 0.55, 5, 0.42);
  }
}

function foundryPairLegs(pen: Pen, m: Motion, hipY: number, hipX: number, footX: number, w: number, reach: number, bootSize: number): void {
  leg(pen, m, 1, MAT.soot, MAT.ironDark, { hipX: -hipX, hipY, footX: -footX, width: w, reach, bootSize });
  leg(pen, m, 0, MAT.soot, MAT.ironDark, { hipX, hipY: hipY + 0.5, footX, width: w + 0.4, reach, bootSize: bootSize + 0.05 });
}

/** 1. Berta Olmedo (`sigil_oracle`): ash-scorched Pact engineer lab coat, brass caliper staff, calm analytical posture. */
function paintCaliperStaff(pen: Pen, m: Motion, phase: BossPhase): void {
  const p = m.strike * 8 - m.wind * 5;
  pen.shape(MAT.ironDark, [-28 + p, -2.6, 36 + p, -2.2, 36 + p, 2.2, -28 + p, 2.6], { round: 1.0 });
  pen.shape(MAT.brass, [-10 + p, -3.8, 22 + p, -3.4, 22 + p, 3.4, -10 + p, 3.8], { round: 1.0 });
  for (const x of [-4, 6, 16]) pen.line(FIGURE_HEX.ink, 0.9, [x + p, -2.6, x + p, 2.6], 0.75);
  const jx = 32 + p;
  const sp = 1 + m.wind * 0.35 + (phase - 1) * 0.14;
  pen.shape(MAT.brass, [jx, -4, jx + 16, -15 * sp, jx + 25, -9 * sp, jx + 15, -6 * sp, jx + 4, -1.5], { round: 1.2 });
  pen.shape(MAT.brass, [jx, 4, jx + 16, 15 * sp, jx + 25, 9 * sp, jx + 15, 6 * sp, jx + 4, 1.5], { round: 1.2 });
  pen.dot(phase === 3 ? ACT1_LAMP_HOT_HEX : FURNACE, jx + 13, 0, 3.6 + m.wind * 1.4, 3.6 + m.wind * 1.4, 0.92);
  pen.rivets(MAT.ironPale.edge, [jx + 2, -2, jx + 2, 2], 0.9);
}

function paintOlmedo(pen: Pen, m: Motion, { phase }: Act2BossLook): void {
  const flat = m.fall, s = swayOf(m), hipY = -42 + m.crouch * 0.9 + flat * 20 - m.bob * 0.7;
  pen.at(flat * 18, flat * 4, -flat * 0.85, () => {
    bossLegs(pen, m, flat >= 0.65, MAT.trousers, MAT.leather, hipY, 11, 10.8, 1.38);
    pen.at(0, hipY, m.lean * 0.35 - m.wind * 0.1 + m.strike * 0.1 - m.recoil * 0.12, () => {
      const ch = 1 + m.breath * 0.018;
      pen.wire(MAT.brass.mid, 2.0, [-30, -46 - phase * 2, -16, -62 - phase * 2, 16, -62 - phase * 2, 30, -46 - phase * 2]);
      if (phase >= 2) pen.wire(FURNACE, 1.5, [-25, -54, 0, -68, 25, -54]);
      if (flat < 0.5) arm(pen, farSide(MAT.labCoat), MAT.skinPale, 15, -42, 26 + m.wind * 4, -22 - m.wind * 5, -1, 9.5);
      pen.shape(MAT.labCoat, [-18 * ch, -48, -9, -54, 9, -54, 18 * ch, -48, 20, -12, 26 + s * 1.1, 22, 6 + s, 26, -8 + s, 26, -26 + s * 1.1, 22, -20, -12], { round: 3.4 });
      pen.shape(MAT.labScorch, [-23 + s * 0.7, 6, 23 + s * 0.7, 6, 26 + s * 1.1, 22, 6 + s, 26, -8 + s, 26, -26 + s * 1.1, 22], { round: 2.2 });
      pen.line(FURNACE, 2.2, [-22 + s * 0.6, 5.5, 22 + s * 0.6, 5.5], 0.92);
      pen.line(MAT.labCoat.dark, 1.4, [4, -50, 3.5, -6, 6 + s * 0.8, 23], 0.75);
      pen.strap(FIGURE_HEX.leather, 3.2, [-20, -11, 20, -11]);
      pen.shape(MAT.leather, [-22, -11, -10, -11, -10.5, 4, -21.5, 4], { round: 1.4 });
      pen.shape(MAT.paper, [-20, -16, -12, -16, -12, -9, -20, -9], { round: 0.7, ink: 0.85 });
      pen.line(FURNACE, 1.1, [-18.5, -13, -13.5, -13], 0.85);
      if (phase === 3) { pen.line(FIGURE_HEX.ink, 1.6, [-14, -36, -6, -22, -11, -10], 0.88); pen.line(EMBER, 1.0, [-13, -35, -5.5, -22, -10, -10.5], 0.8); }
      pen.occlude(0, -11, 20, 6, 0.5); pen.occlude(0, -49, 14, 5, 0.52);
      if (flat >= 0.5) arm(pen, MAT.labCoat, MAT.skinPale, -14, -42, 10, -28, 1, 9.5);
      const hx = 2.5 + m.lean * 4, hy = -66 + m.recoil * 1.8;
      pen.limb(MAT.skinPale, [-1, -52, hx - 1, hy + 9], 8.2, 7.6);
      pen.oval(MAT.hairAsh, hx - 12.5, hy + 3, 6.2, 5.4);
      face(pen, hx, hy, 10.2, { skin: MAT.skinPale, line: FIGURE_HEX.personLine, pain: painOf(m), eyes: flat > 0.6 ? 'closed' : 'open' });
      pen.soft(MAT.hairAsh, [hx - 11.5, hy - 2, hx - 11, hy - 13, hx - 1, hy - 17, hx + 10.5, hy - 13.5, hx + 11.5, hy - 7, hx + 2, hy - 9, hx - 6.5, hy - 4]);
      pen.oval(MAT.brass, hx + 2.2, hy - 0.5, 3.6, 3.0, 0.9); pen.oval(MAT.brass, hx + 8.6, hy - 0.5, 3.2, 2.8, 0.9);
      pen.line(MAT.brass.light, 1.2, [hx - 3, hy - 1.2, hx + 11.2, hy - 1.2], 0.85);
    });
  });
  if (flat > 0.35) pen.at(12, -4, 0.1, () => paintCaliperStaff(pen, m, phase));
}

export const SIGIL_ORACLE_FIGURE: Figure<Act2BossLook> = {
  id: 'sigil_oracle', height: 122, radius: 42, pen: BOSS_PEN, glow: [], cell: ACT2_BOSS_CELL, body: paintOlmedo,
  parts: [{
    id: 'caliper_staff', facings: 12, turns: true, cell: ACT2_BOSS_PART_CELL, key: (look) => `p${look.phase}`, behind: UPWARDS,
    at: (m) => [10 + m.lean * 6 - m.wind * 5 + m.strike * 9, -68 + m.crouch * 0.9 - m.bob * 0.7],
    paint(pen, m, look) {
      pen.at(0, 0, -m.wind * 0.32 + m.strike * 0.14, () => {
        paintCaliperStaff(pen, m, look.phase);
        arm(pen, MAT.labCoat, MAT.skinPale, -16, 4, 4 + m.strike * 4, 2, 1, 9.2);
      });
    },
  }],
};

/** 2. El Maestro de Hornada (`crucible_architect`): heavy foundry leather apron, slag tongs/ladle, iron grate visor. */
function paintCrucibleLadle(pen: Pen, m: Motion, phase: BossPhase): void {
  const t = m.strike * 10 - m.wind * 7;
  pen.shape(MAT.ironDark, [-14, -7, 16, -6.5, 16, 6.5, -14, 7], { round: 2.2 });
  pen.shape(MAT.iron, [12, -5.2, 42 + t * 0.5, -6.2, 42 + t * 0.5, -1.6, 12, -1.4], { round: 0.9 });
  pen.shape(MAT.iron, [12, 1.4, 42 + t * 0.5, 1.6, 42 + t * 0.5, 6.2, 12, 5.2], { round: 0.9 });
  const bx = 36 + t;
  pen.shape(MAT.ironDark, [bx, -13, bx + 20, -15, bx + 26, -4, bx + 26, 6, bx + 18, 15, bx, 13], { round: 2.4 });
  pen.shape(MAT.rust, [bx + 3, -10, bx + 18, -11, bx + 22, 0, bx + 18, 11, bx + 3, 10], { round: 1.8 });
  pen.flat(phase === 3 ? ACT1_LAMP_HOT_HEX : FURNACE, [bx + 6, -8, bx + 19, -7, bx + 21, 0, bx + 19, 7, bx + 6, 8], 0.94);
  if (phase >= 2) pen.dot(ACT1_LAMP_HOT_HEX, bx + 13, 0, 4.4, 4.0, 0.85);
  pen.rivets(MAT.ironPale.edge, [bx + 3, -10.5, bx + 3, 10.5, 8, -4, 8, 4], 1.0);
  pen.occlude(14, 0, 8, 9, 0.45);
}

function paintMaestro(pen: Pen, m: Motion, { phase }: Act2BossLook): void {
  const flat = m.fall, heave = m.pose === 'idle' ? Math.sin(m.t * Math.PI * 2) * 1.6 : 0;
  const hipY = -42 + m.crouch * 1.2 + flat * 22 - m.bob * 0.8 + heave;
  pen.at(flat * 16, flat * 6, flat * 0.52, () => {
    bossLegs(pen, m, flat >= 0.7, MAT.soot, MAT.rustDark, hipY, 16, 15.2, 1.88);
    pen.at(0, hipY, m.lean * 0.42 - m.wind * 0.14 + m.strike * 0.14 - m.recoil * 0.12, () => {
      pen.shape(MAT.ironDark, [-42, -60, -16, -64, -14, -14, -40, -16], { round: 2.8 });
      grateBox(pen, -28, -42, 16, 20, phase >= 2, 3, false);
      pen.shape(farSide(MAT.rust), [18, -56, 44, -60, 48, -26, 32, -18, 16, -24], { round: 3.0 });
      pen.shape(MAT.soot, [-34, -54, -20, -64, 20, -64, 34, -52, 30, -10, -30, -10], { round: 3.4 });
      pen.shape(MAT.apron, [-26, -54, 26, -54, 30, -6, 28, 22, -28, 22, -30, -6], { round: 2.8 });
      pen.shape(MAT.iron, [-27, 13, 27, 13, 28, 22, -28, 22], { round: 1.6 });
      pen.strap(FIGURE_HEX.leather, 4.2, [-29, -8, 29, -8]);
      pen.strap(FIGURE_HEX.leather, 3.2, [-18, -62, -18, -50]); pen.strap(FIGURE_HEX.leather, 3.2, [18, -62, 18, -50]);
      grateBox(pen, 2, -32, 22, 16, phase === 3, 3, true);
      pen.rivets(MAT.brass.light, [-22, -48, 22, -48, -22, 17, 22, 17, 0, 17], 1.15);
      pen.occlude(0, -10, 28, 7, 0.62);
      pen.shape(MAT.rust, [-48, -50, -42, -66, -18, -68, -12, -50, -16, -24, -42, -24], { round: 3.0 });
      pen.occlude(-18, -42, 11, 20, 0.52);
      pen.at(4 + m.lean * 5, -66 + m.recoil * 2, m.lean * 0.2, () => {
        pen.shape(MAT.ironDark, [-18, 2, -20, -18, -8, -27, 14, -27, 22, -16, 20, 2], { round: 3.0 });
        pen.shape(MAT.rustDark, [-14, -18, -6, -29, 12, -29, 18, -18, 12, -12, -10, -12], { round: 2.0 });
        if (flat < 0.65) grateBox(pen, 5, -8, 22, 11, phase >= 2, 4, true);
        else pen.shape(MAT.hollow, [-6, -13, 16, -13, 16, -2, -6, -2], { round: 1.0, edge: false });
        pen.rivets(MAT.brass.light, [-14, -20, 14, -20], 1.0);
      });
      pen.occlude(2, -62, 20, 6.5, 0.58);
    });
  });
  if (flat > 0.35) pen.at(24, -5, 0.12, () => paintCrucibleLadle(pen, m, phase));
}

export const CRUCIBLE_ARCHITECT_FIGURE: Figure<Act2BossLook> = {
  id: 'crucible_architect', height: 136, radius: 42, pen: BOSS_PEN, glow: [], cell: ACT2_BOSS_CELL, body: paintMaestro,
  parts: [{
    id: 'crucible_ladle', facings: 12, turns: true, cell: ACT2_BOSS_PART_CELL, key: (look) => `p${look.phase}`, behind: UPWARDS,
    at: (m) => [14 + m.lean * 7 - m.wind * 8 + m.strike * 10, -72 + m.crouch * 1.2 - m.bob * 0.8],
    paint(pen, m, look) { pen.at(0, 0, -m.wind * 0.42 + m.strike * 0.16, () => paintCrucibleLadle(pen, m, look.phase)); },
  }],
};

/** 3. Nadir (`nadir`): spotter/rifleman in low-profile coastal coat with rangefinder — grounded, never climbs towers. */
function paintSpotterRifle(pen: Pen): void {
  pen.shape(MAT.leather, [-14, 0, -4, -2.2, 9, -2.0, 9, 2.0, -4, 2.2, -13, 4.6], { round: 1.2 });
  pen.shape(MAT.ironDark, [7, -2.2, 36, -1.6, 36, 0.2, 7, 0.6], { round: 0.4 });
  pen.shape(MAT.brass, [3, -4.6, 17, -4.6, 17, -2.2, 3, -2.2], { round: 0.6, ink: 0.75 });
  pen.dot(FURNACE, 16.5, -3.4, 1.1, 1.1);
}

function paintNadir(pen: Pen, m: Motion, look: NadirLook): void {
  const lying = m.pose === 'fall' ? m.fall : 0, brace = look.braced ? 4.5 : 0, s = swayOf(m);
  pen.at(26 * lying, -8 * lying, -1.45 * lying, () => {
    const hipY = -21 + m.crouch + brace - m.bob;
    if (lying > 0.35) {
      pen.limb(farSide(MAT.trousers), [-2, -15, 5, -7, 2, -2], 6.4, 4.8); boot(pen, farSide(MAT.leather), 3, 0, 0.9);
      pen.limb(MAT.trousers, [2, -14, 9, -7, 6, -1], 6.8, 5.2); boot(pen, MAT.leather, 7, 0, 0.95);
    } else {
      leg(pen, m, 1, MAT.trousers, MAT.leather, { hipX: -4, hipY, footX: -8 - brace * 0.5, width: 6.8, reach: 6 });
      leg(pen, m, 0, MAT.trousers, MAT.leather, { hipX: 4, hipY, footX: 7 + brace * 0.5, width: 7.2, reach: 6 });
    }
    pen.at(0, hipY, 0.14 + m.lean * 0.55 + brace * 0.02, () => {
      const ch = 1 + m.breath * 0.02;
      if (lying <= 0.35) arm(pen, farSide(MAT.coastal), MAT.leather, 6, -17, 13 + m.wind * 2, -12, -1, 5.6);
      pen.shape(MAT.coastal, [-9.5 * ch, -19, -5, -23.5, 5.5, -23.5, 9.5 * ch, -19, 9, -4, 11 + s * 0.7, 9, -11 + s * 0.8, 9, -9, -4], { round: 2.4 });
      pen.shape(MAT.coastal, [-8.5, -23, -5, -27, 5, -27, 8.5, -23, 4.5, -18.5, -4.5, -18.5], { round: 1.6 });
      pen.line(FURNACE, 1.5, [-8.5, -13, 8.5, -13], 0.88);
      pen.strap(FIGURE_HEX.leather, 2.2, [-8, -22, 8.5, -4]);
      pouch(pen, MAT.leather, -10.5, -4, 5.4, 6.2);
      pen.shape(MAT.paper, [-9.2, -6.2, -6.2, -6.2, -6.2, -3.2, -9.2, -3.2], { round: 0.4, ink: 0.65 });
      pen.occlude(0, -18, 9, 3.6, 0.42);
      if (lying > 0.35) arm(pen, MAT.coastal, MAT.leather, -6, -17, 7, -12, 1, 5.8);
      const hx = 2.0 + m.lean * 3.5, hy = -30.5 + m.recoil * 1.2;
      pen.limb(MAT.skinWarm, [-0.5, -23, hx - 0.5, hy + 4.8], 4.8, 4.6);
      face(pen, hx, hy, 5.6, { skin: MAT.skinWarm, line: FIGURE_HEX.personLine, pain: painOf(m), eyes: lying > 0.6 ? 'closed' : 'open' });
      pen.soft(MAT.hairChestnut, [hx - 7.4, hy + 1.5, hx - 7.6, hy - 6.8, hx - 0.5, hy - 9.8, hx + 6.4, hy - 7.8, hx + 6.8, hy - 4.2, hx + 0.5, hy - 5.2, hx - 4.2, hy - 1.8]);
      const rx = look.rangefinderUp && lying <= 0.35 ? hx + 1.5 : -3, ry = look.rangefinderUp && lying <= 0.35 ? hy - 3.2 : -15;
      pen.shape(MAT.brass, [rx, ry, rx + 9.5, ry, rx + 9.5, ry + 4.6, rx, ry + 4.6], { round: 0.9 });
      pen.dot(ACT1_LAMP_AMBER_HEX, rx + 8.6, ry + 2.3, 1.2, 1.4);
    });
  });
  if (lying > 0.35) pen.at(-5, 2, 0.08, () => paintSpotterRifle(pen));
}

export const NADIR_FIGURE: Figure<NadirLook> = {
  id: 'nadir', kind: 'friendly', height: 58, size: 0.9, radius: 14, pen: LIVING_PEN, glow: [], cell: FIGURE_HEAVY_CELL, body: paintNadir,
  parts: [{
    id: 'spotter_rifle', facings: 8, turns: true, cell: PART_LONG_CELL, behind: UPWARDS,
    at: (m) => [4 + m.lean * 4 - m.strike * 4 + m.wind * 2, -33 + m.crouch - m.bob],
    paint(pen, m) { paintSpotterRifle(pen); arm(pen, MAT.coastal, MAT.leather, -7, 2, 10 + m.wind * 2, 1.5, 1, 5.6); },
  }],
};

const NADIR_ACTOR = { id: 'act2_nadir' } as const;

/** Draws Nadir grounded on the floor with contact shadow — she never climbs towers. */
export function drawNadirFigure(ctx: CanvasRenderingContext2D, x: number, y: number, clock: number, opts: NadirDrawOpts = {}): void {
  const scale = opts.scale ?? 1;
  const look: NadirLook = { braced: opts.braced ?? false, rangefinderUp: opts.rangefinderUp ?? true };
  ctx.save();
  drawAnchoredShadow(ctx, x, y + 12.6 * scale, 15 * scale, 5.6 * scale, 0, 0.72);
  ctx.translate(x, y);
  drawFigure(ctx, {
    figure: NADIR_FIGURE, look, lookKey: nadirLookKey(look), actor: NADIR_ACTOR,
    state: { pose: opts.pose ?? 'idle', clock }, facing: opts.facing ?? 0, radius: NADIR_FIGURE.radius, x, y, scaleX: scale, scaleY: scale, flash: 0,
  });
  ctx.restore();
}

/** 4. Act 2 Mortar (`mortar`): foundry slag bombardier with riveted back furnace drum. */
export const ACT2_MORTAR_FIGURE: Figure<Act2EnemyLook> = {
  id: 'act2_mortar', height: 58, radius: 22, pen: FOUNDRY_PEN, glow: [], cell: FIGURE_HEAVY_CELL,
  body(pen, m, look) {
    const drop = m.fall, down = m.crouch - m.bob + drop * 11, hot = look.heated || m.wind > 0.35;
    if (drop < 0.55) foundryPairLegs(pen, m, -16 + down, 5.5, 10.5, 9.2, 5.5, 1.2);
    pen.at(0, -15 + down, m.lean * 0.5 + drop * 0.55, () => {
      pen.shape(MAT.rust, [-26, -28, -4, -34, 8, -22, 6, 0, -16, 4, -26, -8], { round: 5 });
      pen.shape(MAT.ironDark, [-18, -38, -10, -38, -9, -28, -17, -28], { round: 1.2 });
      if (drop < 0.6) grateBox(pen, -13, -15, 13, 12, hot, 2, false);
      pen.rivets(MAT.brass.light, [-22, -23, -8, -27, -21, -4], 0.85);
      pen.shape(MAT.apron, [-8, -22, 13, -20, 15, 3, -6, 5], { round: 2.6 });
      pen.strap(FIGURE_HEX.leather, 2.6, [-12, -2, 14, -2]);
      pen.occlude(-2, -16, 12, 4.5, 0.55);
      pen.at(10 + m.lean * 3, -24 + m.recoil * 1.4, 0.14, () => {
        pen.shape(MAT.iron, [-8, 3, -8, -8, 1, -12, 10, -7, 11, 4], { round: 2.2 });
        pen.shape(MAT.hollow, [-1, -5, 9.5, -5, 9.5, 0.5, -1, 0.5], { round: 0.7, edge: false });
        if (drop < 0.6) pen.flat(hot ? ACT1_LAMP_HOT_HEX : FURNACE, [1, -3.6, 8, -3.6, 8, -0.8, 1, -0.8], 0.92);
      });
    });
  },
  parts: [{
    id: 'slag_mortar', facings: 12, turns: true, cell: PART_CELL, key: (look) => (look.heated ? 'hot' : 'cold'),
    at: (m) => [-2 - m.strike * 3, -36 + m.crouch - m.bob + m.wind * 2], behind: (f) => Math.sin(f) < 0.1,
    paint(pen, m, look) {
      const k = -m.wind * 3 - m.strike * 5;
      pen.shape(MAT.ironDark, [-10 + k, -6.5, 18 + k, -6.2, 18 + k, 6.2, -10 + k, 6.5], { round: 1.8 });
      pen.shape(MAT.rust, [15 + k, -8.4, 24 + k, -8.8, 24 + k, 8.8, 15 + k, 8.4], { round: 1.4 });
      pen.strap(FURNACE, 2.4, [9 + k, -6, 9 + k, 6]);
      pen.oval(MAT.hollow, 24 + k, 0, 2.4, 6.4);
      if (look.heated || m.wind > 0.35) pen.dot(ACT1_LAMP_HOT_HEX, 24 + k, 0, 1.5, 3.8);
    },
  }],
};

/** 5. Act 2 Blinker (`blinker`): ember phase-skirmisher with cracked prism lenses. */
export const ACT2_BLINKER_FIGURE: Figure<Act2EnemyLook> = {
  id: 'act2_blinker', height: 56, radius: 18, pen: FOUNDRY_PEN, glow: [], cell: FIGURE_HEAVY_CELL,
  body(pen, m, look) {
    const s = swayOf(m), flat = m.fall, down = m.crouch * 1.1 - m.bob + flat * 12;
    if (flat < 0.5) foundryPairLegs(pen, m, -18 + down, 4, 11.5, 6.4, 9, 0.95);
    pen.at(look.heated ? 2.5 : 0, -18 + down, 0.24 + m.lean * 0.8 - m.wind * 0.2 + flat * 0.8, () => {
      pen.shape(MAT.soot, [-10, -18, 8, -16, ...ragged(12, -20, 6 + flat * 5, 7, 4, -3 - s), -15 - s, -4], { round: 1.4 });
      pen.shape(MAT.rust, [-14, -22, -4, -26, 6, -20, -2, -13, -12, -14], { round: 1.8 });
      pen.strap(FURNACE, 2.0, [-9, -6, 10, -8]); pen.occlude(0, -15, 10, 4, 0.55);
      pen.at(7 + m.lean * 5 - m.wind * 3, -24 + m.recoil * 1.8, 0.1 + flat * 0.4, () => {
        pen.shape(MAT.ironDark, [-9, 2, -8, -9, 1, -13, 11, -8, 12, 3, 2, 6], { round: 1.4 });
        pen.shape(MAT.prism, [-2, -8, 9, -6, 10, 2, 0, 3], { round: 0.6, ink: 0.9 });
        if (flat < 0.65) pen.flat(look.heated ? ACT1_LAMP_HOT_HEX : EMBER, [0.5, -5.8, 7.6, -4.4, 8.2, 0.4, 1.4, 1.2], 0.92);
        pen.line(FIGURE_HEX.ink, 1.3, [2, -7.8, 4.8, -2.2, 8.4, 1.4], 0.95); pen.line(MAT.brass.light, 0.9, [-2, -8, 9, -6], 0.85);
      });
    });
  },
  parts: [{
    id: 'prism_blade', facings: 12, turns: true, cell: PART_CELL, key: (look) => (look.heated ? 'hot' : 'cold'), behind: UPWARDS,
    at: (m) => [6 + m.lean * 5 - m.wind * 6 + m.strike * 7, -28 + m.crouch - m.bob],
    paint(pen, m, look) {
      pen.at(0, 0, -m.wind * 0.75 + m.strike * 0.2, () => {
        arm(pen, MAT.soot, MAT.leather, -4, 0, 10, 2, 1, 6.2);
        pen.shape(MAT.ironPale, [8, -1.6, 22, -4.2, 31, 0.6, 20, 3.0, 8, 2.0], { round: 0.7 });
        pen.line(look.heated ? ACT1_LAMP_HOT_HEX : FURNACE, 1.3, [10, -1.2, 26, 0.2], 0.92);
      });
    },
  }],
};

/** 6. Act 2 Censor (`censor`): foundry warden carrying chained censer grate. */
export const ACT2_CENSOR_FIGURE: Figure<Act2EnemyLook> = {
  id: 'act2_censor', height: 62, radius: 20, pen: FOUNDRY_PEN, glow: [], cell: FIGURE_HEAVY_CELL,
  body(pen, m, look) {
    const s = swayOf(m), flat = m.fall, down = m.crouch * 0.8 - m.bob + flat * 14;
    if (flat < 0.55) foundryPairLegs(pen, m, -22 + down, 4, 7, 7.4, 5.5, 1.05);
    pen.at(flat * 10, -22 + down, m.lean * 0.35 + flat * 0.95, () => {
      pen.shape(MAT.soot, [-12, -24, -5, -28, 6, -28, 12, -24, 13 + s * 0.6, 12, 0 + s * 0.7, 15, -13 + s * 0.6, 12], { round: 2.6 });
      pen.shape(MAT.rustDark, [-15, -26, -7, -30, 7, -30, 15, -26, 12, -15, -12, -15], { round: 2.2 });
      pen.line(FURNACE, 1.5, [-11, -15.5, 11, -15.5], 0.9); pen.strap(FIGURE_HEX.brass, 2.4, [-11, -4, 11, -4]);
      pen.rivets(MAT.brass.light, [-11, -24, 11, -24, 0, -27], 0.85); pen.occlude(0, -15, 12, 4.5, 0.55);
      pen.at(2 + m.lean * 3, -34 + m.recoil * 1.4, m.lean * 0.15, () => {
        pen.shape(MAT.ironDark, [-8, 5, -9, -8, -4, -15, 5, -15, 10, -7, 9, 5], { round: 2.2 });
        if (flat < 0.65) grateBox(pen, 2, -4, 10, 9, look.heated || m.wind > 0.35, 2, true);
        else pen.shape(MAT.hollow, [-3, -8, 7, -8, 7, 1, -3, 1], { round: 0.8, edge: false });
      });
    });
  },
  parts: [{
    id: 'chained_censer', facings: 12, turns: true, cell: PART_LONG_CELL, key: (look) => (look.heated ? 'hot' : 'cold'), behind: UPWARDS,
    at: (m) => [8 + m.lean * 4 - m.wind * 4 + m.strike * 7, -38 + m.crouch * 0.8 - m.bob],
    paint(pen, m, look) {
      const swing = Math.sin(m.t * Math.PI * 2) * 3.5 + m.strike * 5 - m.wind * 4;
      arm(pen, MAT.soot, MAT.leather, -6, 1, 10, 1, 1, 6.6);
      pen.shape(MAT.iron, [8, -2, 24, -2, 24, 2, 8, 2], { round: 0.9 });
      pen.wire(MAT.ironPale.mid, 1.6, [23, 2, 23 + swing * 0.4, 10, 23 + swing, 17]);
      grateBox(pen, 23 + swing, 22, 12, 11, look.heated || m.wind > 0.35, 2, true);
    },
  }],
};

export const ACT2_FOUNDRY_FIGURES: Readonly<Record<Act2FoundryArchetype, Figure<Act2EnemyLook>>> = {
  mortar: ACT2_MORTAR_FIGURE, blinker: ACT2_BLINKER_FIGURE, censor: ACT2_CENSOR_FIGURE,
};

export function isAct2FoundryArchetype(archetype: EnemyArchetype): archetype is Act2FoundryArchetype {
  return archetype === 'mortar' || archetype === 'blinker' || archetype === 'censor';
}
