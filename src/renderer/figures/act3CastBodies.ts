/**
 * Painted Act 3 (Ciudadela del Velo) cast, bosses, and citadel enemies (`docs/art/VISUAL_BIBLE.md`, `docs/design/SENSACION.md`).
 * Palette: dirty white & frosted crystal base with pale-green accents from `visualPalette.ts` (`getPalette('ice')`,
 * `LOCKER_ACCENT_HEX`, `HEAL_HEX`, `FIGURE_HEX` — zero hardcoded hex literals, zero glow channel fills, zero danger hues).
 * Feet at y = 0, up negative, looking right.
 */
import type { BossPhase, EnemyArchetype } from '../../core/types';
import {
  ACT1_LAMP_AMBER_HEX, ACT1_LAMP_HOT_HEX, CLASS_CREST_HEX, FIGURE_HEX,
  getPalette, HEAL_HEX, LOCKER_ACCENT_HEX, UI_ROLE_HEX,
} from '../../data/visualPalette';
import type { BodyCell } from '../atlas/bakedBody';
import { drawFigure, FIGURE_HEAVY_CELL, PART_CELL, PART_LONG_CELL, type Figure } from '../atlas/figureBodies';
import { drawAnchoredShadow } from '../depth/depth25DMetrics';
import { LIVING_PEN, painOf } from './allyFigures';
import { mixHex } from './figureColor';
import { material, type Material, type Pen, type PenStyle } from './figureKit';
import { arm, boot, face, farSide, leg, orbitOf, pouch, ragged, slabCorners } from './figureParts';
import { footOf, jointOf, type FigurePose, type Motion } from './figurePose';

export type Act3CitadelArchetype = 'rift_weaver' | 'arc_weaver' | 'chrono_bulwark';
export interface Act3BossLook { readonly phase: BossPhase; }
export interface AnhelLook { readonly lanternLit: boolean; readonly seated: boolean; }
export interface Act3EnemyLook { readonly archetype: Act3CitadelArchetype; readonly charged: boolean; }
export interface AnhelDrawOpts { readonly facing?: number; readonly pose?: FigurePose; readonly scale?: number; readonly lanternLit?: boolean; readonly seated?: boolean; }

export const glassSovereignLookKey = (look: Act3BossLook): string => `act3:glass_sovereign:p${look.phase}`;
export const aetherSovereignLookKey = (look: Act3BossLook): string => `act3:aether_sovereign:p${look.phase}`;
export const anhelLookKey = (look: AnhelLook): string => `act3:anhel:${look.lanternLit ? 'lit' : 'unlit'}:${look.seated ? 'seated' : 'standing'}`;
export const act3EnemyLookKey = (look: Act3EnemyLook): string => `act3:${look.archetype}:${look.charged ? 'charged' : 'calm'}`;

const ICE = getPalette('ice');
const DIRTY_WHITE_HEX = mixHex(FIGURE_HEX.nameRim, FIGURE_HEX.bandage, 0.34);
const FROST_GLASS_HEX = mixHex(FIGURE_HEX.heroPlateLight, ICE.ui, 0.45);
const PALE_GREEN_HEX = mixHex(HEAL_HEX, FIGURE_HEX.nameRim, 0.48);
const PALE_GREEN_BRIGHT_HEX = mixHex(CLASS_CREST_HEX.abyss_stalker, FIGURE_HEX.nameRim, 0.38);
const SAGE_HEX = mixHex(LOCKER_ACCENT_HEX, FIGURE_HEX.sahriCape, 0.32);

const BOSS_PEN: PenStyle = { rim: mixHex(FIGURE_HEX.heroRim, PALE_GREEN_HEX, 0.22), ink: FIGURE_HEX.ink, rimWidth: 1.9, inkWidth: 1.3, rimShade: 0.46 };
const CITADEL_PEN: PenStyle = { rim: mixHex(FIGURE_HEX.noiseRim, PALE_GREEN_HEX, 0.3), ink: FIGURE_HEX.ink, rimWidth: 1.5, inkWidth: 1.2, rimShade: 0.46 };

const MAT = {
  dirtyWhite: material(DIRTY_WHITE_HEX, 'cloth', 0.72), dirtySlate: material(mixHex(FIGURE_HEX.sahriCape, FIGURE_HEX.noiseSteelPale, 0.44), 'cloth', 0.8),
  frostGlass: material(FROST_GLASS_HEX, 'metal', 0.86), glassDeep: material(mixHex(FIGURE_HEX.noiseSteelPale, ICE.construct, 0.24), 'metal', 0.92),
  silverTag: material(mixHex(FIGURE_HEX.heroRim, UI_ROLE_HEX, 0.35), 'metal', 0.65), paleGreen: material(PALE_GREEN_HEX, 'metal', 0.72),
  sage: material(SAGE_HEX, 'cloth', 0.82), slate: material(FIGURE_HEX.noiseSteel, 'metal', 0.96), slateDark: material(FIGURE_HEX.noiseSteelDark, 'metal', 0.94),
  archiveCoat: material(mixHex(DIRTY_WHITE_HEX, FIGURE_HEX.sahriCape, 0.4), 'cloth', 0.78),
  travelerCoat: material(mixHex(FIGURE_HEX.noiseCoatBrown, FIGURE_HEX.sahriCloth, 0.42), 'cloth', 0.86),
  trousers: material(FIGURE_HEX.ilsaTrousers, 'cloth', 0.82), leather: material(FIGURE_HEX.leather, 'cloth', 0.9),
  brass: material(FIGURE_HEX.brass, 'metal', 0.95), paper: material(FIGURE_HEX.noisePaper, null, 0.62),
  lanternHot: material(ACT1_LAMP_HOT_HEX, 'metal', 0.6), hollow: material(FIGURE_HEX.hollow, null, 0.2),
  skinWarm: material(FIGURE_HEX.skinWarm, null, 0.8), hairAsh: material(FIGURE_HEX.hairAsh, null, 0.95),
} as const;

export const ACT3_BOSS_CELL: BodyCell = { width: 236, height: 210, originX: 118, originY: 132 };
export const ACT3_BOSS_PART_CELL: BodyCell = { width: 204, height: 204, originX: 102, originY: 102 };
const UPWARDS = (facing: number): boolean => Math.sin(facing) < -0.35;
const swayOf = (m: Motion): number => m.breath * 0.72 + Math.sin(m.step) * 2.0 * m.stride;

function bossLegs(pen: Pen, m: Motion, fallen: boolean, cloth: Material, shoe: Material, hipY: number, spread: number, w: number, bootScale: number, knee?: Material): void {
  if (fallen) {
    pen.limb(farSide(cloth), [-spread * 0.8, -18, -spread * 1.5, -6, -spread * 2.0, -2], w * 0.92, w * 0.74);
    boot(pen, farSide(shoe), -spread * 2.0, 0, bootScale * 0.94);
    pen.limb(cloth, [spread * 0.6, -16, spread * 1.3, -5, spread * 0.8, -1.5], w * 0.95, w * 0.76);
    boot(pen, shoe, spread * 0.8, 0, bootScale * 0.96);
    return;
  }
  for (const side of [1, 0] as const) {
    const [dx, dy] = footOf(m, side, 9, 4.5);
    const hipX = side ? -spread : spread * 0.9, fx = (side ? -spread * 1.25 : spread * 1.15) + dx, bone = (-hipY - 7) * 0.55;
    const [kx, ky] = jointOf(hipX, hipY, fx, dy - 7, bone, bone, -1);
    pen.limb(side ? farSide(cloth) : cloth, [hipX, hipY, kx, ky, fx, dy - 5], w, w * 0.78);
    if (knee) pen.shape(side ? farSide(knee) : knee, [kx - w * 0.42, ky - 5, kx + w * 0.5, ky - 4, kx + w * 0.55, ky + 3, kx - w * 0.35, ky + 5], { round: 1.4 });
    boot(pen, side ? farSide(shoe) : shoe, fx, dy, bootScale);
    pen.occlude(kx, ky, w * 0.55, 5, 0.42);
  }
}

function citadelLegs(pen: Pen, m: Motion, hipY: number, hipX: number, footX: number, w: number, reach: number, bootSize: number): void {
  leg(pen, m, 1, MAT.slateDark, MAT.glassDeep, { hipX: -hipX, hipY, footX: -footX, width: w, reach, bootSize });
  leg(pen, m, 0, MAT.slateDark, MAT.glassDeep, { hipX, hipY: hipY + 0.5, footX, width: w + 0.4, reach, bootSize: bootSize + 0.05 });
}

function prismFacet(pen: Pen, x: number, y: number, w: number, h: number, lit: boolean): void {
  const hw = w * 0.5, hh = h * 0.5;
  pen.shape(lit ? MAT.paleGreen : MAT.glassDeep, [x, y - hh, x + hw, y, x, y + hh, x - hw, y], { round: 0.6, ink: 0.9 });
  pen.flat(lit ? PALE_GREEN_BRIGHT_HEX : FROST_GLASS_HEX, [x, y - hh * 0.62, x + hw * 0.55, y, x, y + hh * 0.62, x - hw * 0.55, y], 0.78);
}

/** 1. Soberano de Vidrio (`glass_sovereign`): frosted-glass mirror silhouette of Tres, motionless posture, blank silver tag. */
function paintMirrorBlade(pen: Pen, m: Motion, phase: BossPhase): void {
  const t = m.strike * 10 - m.wind * 7, bx = 18 + t;
  pen.shape(MAT.slateDark, [-14 + t * 0.3, -4.5, 10 + t * 0.3, -4.2, 10 + t * 0.3, 4.2, -14 + t * 0.3, 4.5], { round: 1.4 });
  pen.shape(MAT.frostGlass, [8 + t * 0.4, -7.8, 16 + t * 0.4, -10.5, 20 + t * 0.4, 0, 16 + t * 0.4, 10.5, 8 + t * 0.4, 7.8], { round: 1.2 });
  pen.shape(MAT.frostGlass, [bx, -5.2, bx + 36, -3.4, bx + 48, 0, bx + 36, 3.4, bx, 5.2], { round: 0.7 });
  pen.line(PALE_GREEN_BRIGHT_HEX, 1.5, [bx + 3, 0, bx + 42, 0], 0.92);
  pen.line(FIGURE_HEX.ink, 0.9, [bx + 12, -4.2, bx + 20, 4.2], 0.65);
  if (phase >= 2) pen.line(PALE_GREEN_HEX, 1.1, [bx + 24, -3.2, bx + 30, 3.2], 0.85);
  pen.oval(MAT.glassDeep, -2 + t * 0.2, 0, 6.2, 5.8);
}

function paintGlassSovereign(pen: Pen, m: Motion, { phase }: Act3BossLook): void {
  // Un-trembling motionless posture: no chest breath wobble, rigid frosted-glass silhouette mirroring Tres.
  const flat = m.fall, phaseShift = m.pose === 'idle' ? Math.sin(m.t * Math.PI * 2) * 0.4 : 0;
  const hipY = -44 + m.crouch * 0.85 + flat * 22 - m.bob * 0.6;
  pen.at(flat * 16, flat * 6, flat * 0.72, () => {
    bossLegs(pen, m, flat >= 0.65, MAT.slate, MAT.frostGlass, hipY, 13, 13.4, 1.72, MAT.glassDeep);
    pen.at(0, hipY, m.lean * 0.28 - m.wind * 0.1 + m.strike * 0.12 - m.recoil * 0.15, () => {
      const fin = 1 + (phase - 1) * 0.12;
      pen.shape(farSide(MAT.glassDeep), [-34 * fin, -50, -18, -64, -14, -12, -32 * fin, 10, -24, -18], { round: 1.4 });
      if (phase >= 2) {
        pen.shape(MAT.frostGlass, [-40, -58 + phaseShift, -24, -68, -22, -48, -36, -42], { round: 1.0 });
        pen.line(PALE_GREEN_HEX, 1.2, [-36, -54, -24, -62], 0.85);
      }
      pen.shape(farSide(MAT.frostGlass), [18, -50, 38, -56, 44, -34, 30, -24, 16, -30], { round: 2.2 });
      pen.shape(MAT.slate, [-18, -16, 18, -16, 16, 4, -16, 4], { round: 2.0 });
      pen.shape(MAT.frostGlass, [-28, -56, -14, -62, 16, -62, 28, -54, 24, -16, 0, -10, -24, -16], { round: 2.8 });
      pen.line(FIGURE_HEX.ink, 1.0, [-14, -60, -8, -14], 0.58); pen.line(FIGURE_HEX.ink, 1.0, [14, -60, 10, -14], 0.58);
      pen.line(PALE_GREEN_HEX, 1.3, [-24, -34, 24, -34], 0.78); pen.strap(FIGURE_HEX.noiseSteelDark, 3.6, [-22, -14, 22, -14]);
      // Blank silver tag plate on left chest: deliberately empty (no name or emblem)
      pen.shape(MAT.silverTag, [-16, -49, -1, -49, -1, -37, -16, -37], { round: 0.9, ink: 1.0 });
      pen.rivets(MAT.slateDark.dark, [-14, -47, -3, -47, -14, -39, -3, -39], 0.75);
      prismFacet(pen, 10, -42, 12, 14, phase >= 2 || m.wind > 0.3);
      if (phase === 3) { pen.line(FIGURE_HEX.ink, 1.6, [-18, -54, -4, -32, -12, -18], 0.9); pen.line(PALE_GREEN_BRIGHT_HEX, 1.0, [-17, -53, -3.5, -32, -11, -18.5], 0.85); }
      pen.occlude(0, -14, 22, 6, 0.55);
      pen.shape(MAT.frostGlass, [-44, -46, -38, -60, -18, -62, -12, -46, -16, -26, -40, -28], { round: 2.2 });
      pen.line(PALE_GREEN_HEX, 1.2, [-38, -42, -18, -44], 0.82); pen.occlude(-16, -42, 10, 18, 0.52);
      pen.at(2 + m.lean * 4, -68 + m.recoil * 1.5, m.recoil * -0.14, () => {
        pen.shape(MAT.frostGlass, [-16, 4, -18, -14, -8, -24, 12, -24, 20, -12, 18, 4, 2, 8], { round: 2.4 });
        pen.shape(MAT.paleGreen, [-4, -22, 2, -36 - phase * 1.5, 11, -24, 4, -20], { round: 0.9 });
        pen.shape(MAT.hollow, [-4, -12, 18, -12, 17, -2, -4, -2], { round: 1.0, edge: false });
        if (flat < 0.65) { pen.flat(phase === 3 ? PALE_GREEN_BRIGHT_HEX : PALE_GREEN_HEX, [-1, -9.5, 15, -9.5, 14.5, -4.5, -1, -4.5], 0.92); pen.line(FIGURE_HEX.ink, 1.1, [6, -11, 6, -3], 0.82); }
      });
      pen.occlude(2, -62, 18, 6, 0.56);
    });
  });
  if (flat > 0.35) pen.at(20, -5, 0.14, () => paintMirrorBlade(pen, m, phase));
}

export const GLASS_SOVEREIGN_FIGURE: Figure<Act3BossLook> = {
  id: 'glass_sovereign', height: 128, radius: 42, pen: BOSS_PEN, glow: [], cell: ACT3_BOSS_CELL, body: paintGlassSovereign,
  parts: [{
    id: 'mirror_blade', facings: 12, turns: true, cell: ACT3_BOSS_PART_CELL, key: (look) => `p${look.phase}`, behind: UPWARDS,
    at: (m) => [12 + m.lean * 6 - m.wind * 6 + m.strike * 10, -70 + m.crouch * 0.85 - m.bob * 0.6],
    paint(pen, m, look) { pen.at(0, 0, -m.wind * 0.36 + m.strike * 0.16, () => { paintMirrorBlade(pen, m, look.phase); arm(pen, MAT.glassDeep, MAT.frostGlass, -18, 4, 2 + m.strike * 4, 1, 1, 10.2); }); },
  }],
};

/** 2. La Soberana del Éter (`aether_sovereign`): tall crystal-ribbed archive sentinel with suspended prism rings. */
function paintPrismScepter(pen: Pen, m: Motion, phase: BossPhase): void {
  const p = m.strike * 9 - m.wind * 6, tip = 34 + p, open = 1 + m.wind * 0.25 + (phase - 1) * 0.12;
  pen.shape(MAT.slateDark, [-28 + p, -2.4, 34 + p, -2.0, 34 + p, 2.0, -28 + p, 2.4], { round: 0.9 });
  pen.shape(MAT.frostGlass, [-8 + p, -3.6, 18 + p, -3.2, 18 + p, 3.2, -8 + p, 3.6], { round: 0.9 });
  pen.shape(MAT.frostGlass, [tip - 4, -4, tip + 12, -13 * open, tip + 24, 0, tip + 12, 13 * open, tip - 4, 4], { round: 1.0 });
  prismFacet(pen, tip + 10, 0, 12, 14 * open, phase >= 2 || m.wind > 0.3);
}

function paintAetherSovereign(pen: Pen, m: Motion, { phase }: Act3BossLook): void {
  const flat = m.fall, s = swayOf(m), float = m.pose === 'idle' ? Math.sin(m.t * Math.PI * 2) * 1.4 : 0;
  const hipY = -46 + m.crouch * 0.9 + flat * 22 - m.bob * 0.65 + float;
  pen.at(flat * 16, flat * 5, -flat * 0.78, () => {
    bossLegs(pen, m, flat >= 0.65, MAT.slateDark, MAT.glassDeep, hipY, 10, 9.8, 1.32);
    pen.at(0, hipY, m.lean * 0.3 - m.wind * 0.1 + m.strike * 0.12 - m.recoil * 0.12, () => {
      const ringR = 26 + phase * 3 + m.wind * 3;
      pen.wire(MAT.frostGlass.mid, 2.2, [-ringR, -44, -ringR * 0.65, -66, 0, -72 - phase * 2, ringR * 0.65, -66, ringR, -44]);
      pen.wire(PALE_GREEN_HEX, 1.5, [-ringR * 0.78, -32, -ringR * 0.95, -52, 0, -64, ringR * 0.95, -52, ringR * 0.78, -32]);
      for (const sx of [-ringR * 0.85, 0, ringR * 0.85]) prismFacet(pen, sx, sx === 0 ? -72 - phase * 2 : -52, 8, 11, phase >= 2);
      pen.shape(MAT.archiveCoat, [-18, -56, -9, -62, 9, -62, 18, -56, 21, -8, 26 + s, 26, 6 + s, 30, -8 + s, 30, -26 + s, 26, -21, -8], { round: 3.0 });
      pen.shape(MAT.dirtySlate, [-14, -54, 14, -54, 17, 18, -17, 18], { round: 2.0 });
      for (const ry of [-46, -34, -22]) {
        pen.shape(MAT.frostGlass, [-19, ry - 3, -4, ry - 1.5, -4, ry + 3, -18, ry + 2], { round: 0.9 });
        pen.shape(MAT.frostGlass, [4, ry - 1.5, 19, ry - 3, 18, ry + 2, 4, ry + 3], { round: 0.9 });
      }
      prismFacet(pen, 0, -34, 10, 26, phase === 3 || m.wind > 0.35);
      pen.line(PALE_GREEN_HEX, 1.5, [-22 + s * 0.6, 12, 22 + s * 0.6, 12], 0.85);
      pen.occlude(0, -14, 19, 6, 0.52); pen.occlude(0, -56, 15, 5, 0.54);
      if (flat < 0.5) arm(pen, farSide(MAT.archiveCoat), MAT.frostGlass, 16, -50, 26 + m.wind * 4, -28 - m.wind * 5, -1, 8.6);
      else arm(pen, MAT.archiveCoat, MAT.frostGlass, -14, -48, 10, -30, 1, 8.6);
      pen.at(2 + m.lean * 4, -74 + m.recoil * 1.6, m.lean * 0.14, () => {
        pen.shape(MAT.frostGlass, [-13, 6, -15, -14, -7, -26, 7, -26, 15, -14, 14, 6, 0, 10], { round: 2.2 });
        pen.shape(MAT.dirtyWhite, [-9, -20, 0, -35, 9, -20, 4, -14, -4, -14], { round: 1.0 });
        pen.shape(MAT.hollow, [-6, -10, 12, -10, 12, -1, -6, -1], { round: 0.8, edge: false });
        if (flat < 0.65) pen.flat(phase === 3 ? PALE_GREEN_BRIGHT_HEX : PALE_GREEN_HEX, [-3, -7.5, 9.5, -7.5, 9.5, -3.5, -3, -3.5], 0.92);
      });
    });
  });
  if (flat > 0.35) pen.at(16, -4, 0.1, () => paintPrismScepter(pen, m, phase));
}

export const AETHER_SOVEREIGN_FIGURE: Figure<Act3BossLook> = {
  id: 'aether_sovereign', height: 138, radius: 42, pen: BOSS_PEN, glow: [], cell: ACT3_BOSS_CELL, body: paintAetherSovereign,
  parts: [{
    id: 'prism_scepter', facings: 12, turns: true, cell: ACT3_BOSS_PART_CELL, key: (look) => `p${look.phase}`, behind: UPWARDS,
    at: (m) => [10 + m.lean * 6 - m.wind * 5 + m.strike * 9, -74 + m.crouch * 0.9 - m.bob * 0.65],
    paint(pen, m, look) { pen.at(0, 0, -m.wind * 0.3 + m.strike * 0.15, () => { paintPrismScepter(pen, m, look.phase); arm(pen, MAT.archiveCoat, MAT.frostGlass, -16, 4, 4 + m.strike * 4, 2, 1, 8.6); }); },
  }],
};

/** 3. Hermano Anhel (`anhel`): long traveler coat, name-list ledger, and cooking-oil brass lantern. */
function paintBrassLantern(pen: Pen, lit: boolean, swing: number): void {
  pen.wire(MAT.brass.mid, 1.5, [8, 0, 12, -4, 15, 0]);
  pen.at(15, 1, swing * 0.08, () => {
    pen.shape(MAT.brass, [-5.5, 0, 5.5, 0, 4.5, 3, -4.5, 3], { round: 0.9 });
    pen.shape(lit ? MAT.lanternHot : MAT.slateDark, [-4.2, 3, 4.2, 3, 4.6, 12.5, -4.6, 12.5], { round: 0.8, ink: 0.85 });
    if (lit) pen.dot(ACT1_LAMP_AMBER_HEX, 0, 7.6, 2.5, 3.4, 0.9);
    pen.line(MAT.brass.dark, 1.0, [-3.8, 3, -4.0, 12.5], 0.9); pen.line(MAT.brass.dark, 1.0, [3.8, 3, 4.0, 12.5], 0.9);
    pen.shape(MAT.brass, [-5.8, 12.2, 5.8, 12.2, 5.2, 15, -5.2, 15], { round: 0.9 });
  });
}

function paintAnhel(pen: Pen, m: Motion, look: AnhelLook): void {
  const lying = m.pose === 'fall' ? m.fall : 0, seatDrop = look.seated ? 8.5 : 0, s = swayOf(m);
  pen.at(22 * lying, -6 * lying, -1.42 * lying, () => {
    const hipY = -21 + m.crouch + seatDrop - m.bob;
    if (look.seated && lying <= 0.35) {
      pen.shape(MAT.dirtySlate, [-12, -10, 6, -10, 7, 0, -13, 0], { round: 1.4 });
      pen.limb(farSide(MAT.trousers), [-2, hipY, 7, hipY + 3, 10, -2], 6.4, 5.2); boot(pen, farSide(MAT.leather), 11, 0, 0.94);
      pen.limb(MAT.trousers, [-1, hipY + 1, 9, hipY + 4, 13, -1.5], 6.8, 5.4); boot(pen, MAT.leather, 14, 0, 0.98);
    } else if (lying > 0.35) {
      pen.limb(farSide(MAT.trousers), [-2, -15, 5, -7, 2, -2], 6.4, 4.8); boot(pen, farSide(MAT.leather), 3, 0, 0.9);
      pen.limb(MAT.trousers, [2, -14, 9, -7, 6, -1], 6.8, 5.2); boot(pen, MAT.leather, 7, 0, 0.95);
    } else {
      leg(pen, m, 1, MAT.trousers, MAT.leather, { hipX: -4, hipY, footX: -7, width: 6.8, reach: 6 });
      leg(pen, m, 0, MAT.trousers, MAT.leather, { hipX: 4, hipY, footX: 7, width: 7.2, reach: 6 });
    }
    pen.at(0, hipY, 0.08 + m.lean * 0.45 + (look.seated ? 0.08 : 0), () => {
      const ch = 1 + m.breath * 0.022;
      if (lying <= 0.35) arm(pen, farSide(MAT.travelerCoat), MAT.skinWarm, 6, -17, 13 + m.wind * 2, -11, -1, 5.8);
      pen.shape(MAT.travelerCoat, [-10.5 * ch, -20, -5, -24.5, 5.5, -24.5, 10.5 * ch, -20, 10, -4, 12.5 + s * 0.7, 13, -12.5 + s * 0.8, 13, -10, -4], { round: 2.6 });
      pen.shape(MAT.sage, [-9, -23.5, 9, -23.5, 7.5, -17, -7.5, -17], { round: 1.8 });
      pen.line(PALE_GREEN_HEX, 1.4, [-8.5, -18, 8.5, -18], 0.88); pen.strap(FIGURE_HEX.leather, 2.2, [-9.5, -5, 9.5, -5]);
      pouch(pen, MAT.leather, -11.2, -5, 6.0, 6.8);
      pen.shape(MAT.paper, [-9.8, -7.6, -6.2, -7.6, -6.2, -4.2, -9.8, -4.2], { round: 0.5, ink: 0.65 });
      pen.occlude(0, -18, 9.5, 3.6, 0.42);
      if (lying > 0.35) arm(pen, MAT.travelerCoat, MAT.skinWarm, -6, -17, 7, -11, 1, 5.8);
      const hx = 1.8 + m.lean * 3.2, hy = -31.5 + m.recoil * 1.2;
      pen.limb(MAT.skinWarm, [-0.5, -23.5, hx - 0.5, hy + 4.8], 4.8, 4.6);
      face(pen, hx, hy, 5.8, { skin: MAT.skinWarm, line: FIGURE_HEX.personLine, pain: painOf(m), eyes: lying > 0.6 ? 'closed' : 'open' });
      pen.soft(MAT.hairAsh, [hx - 7.4, hy + 2, hx - 7.6, hy - 6.8, hx - 0.5, hy - 10.2, hx + 6.4, hy - 8.0, hx + 6.8, hy - 4.0, hx + 0.5, hy - 5.2, hx - 4.2, hy - 1.6]);
    });
  });
  if (lying > 0.35) pen.at(6, -11, 0.25, () => paintBrassLantern(pen, false, 0));
}

export const ANHEL_FIGURE: Figure<AnhelLook> = {
  id: 'anhel', kind: 'friendly', height: 60, size: 0.9, radius: 14, pen: LIVING_PEN, glow: [], cell: FIGURE_HEAVY_CELL, body: paintAnhel,
  parts: [{
    id: 'brass_lantern', facings: 8, turns: true, cell: PART_CELL, behind: UPWARDS,
    key: (look) => `${look.lanternLit ? 'lit' : 'unlit'}:${look.seated ? 's' : 'u'}`,
    at: (m) => [7 + m.lean * 4 + m.strike * 4 - m.wind * 2, -32 + m.crouch - m.bob],
    paint(pen, m, look) { pen.at(0, look.seated ? 8.5 : 0, 0, () => { arm(pen, MAT.travelerCoat, MAT.skinWarm, -6, 1, 9, 1, 1, 5.8); paintBrassLantern(pen, look.lanternLit, Math.sin(m.t * Math.PI * 2) * 2.4 + m.strike * 3); }); },
  }],
};

const ANHEL_ACTOR = { id: 'act3_anhel' } as const;

/** Draws Hermano Anhel grounded on the floor with contact shadow, traveler coat, and brass lantern. */
export function drawAnhelFigure(ctx: CanvasRenderingContext2D, x: number, y: number, clock: number, opts: AnhelDrawOpts = {}): void {
  const scale = opts.scale ?? 1, look: AnhelLook = { lanternLit: opts.lanternLit ?? true, seated: opts.seated ?? false };
  ctx.save();
  drawAnchoredShadow(ctx, x, y + 12.6 * scale, 15 * scale, 5.6 * scale, 0, 0.72);
  ctx.translate(x, y);
  drawFigure(ctx, {
    figure: ANHEL_FIGURE, look, lookKey: anhelLookKey(look), actor: ANHEL_ACTOR,
    state: { pose: opts.pose ?? 'idle', clock }, facing: opts.facing ?? 0, radius: ANHEL_FIGURE.radius, x, y, scaleX: scale, scaleY: scale, flash: 0,
  });
  ctx.restore();
}

/** 4. Act 3 Rift Weaver (`rift_weaver`): tattered dirty-white veil weaver with crystal shoulder spires & loom spindle. */
export const ACT3_RIFT_WEAVER_FIGURE: Figure<Act3EnemyLook> = {
  id: 'act3_rift_weaver', height: 60, radius: 18, pen: CITADEL_PEN, glow: [], cell: FIGURE_HEAVY_CELL,
  body(pen, m, look) {
    const s = swayOf(m), flat = m.fall, down = m.crouch * 0.9 - m.bob + flat * 14;
    if (flat < 0.55) citadelLegs(pen, m, -20 + down, 3.8, 7.2, 6.4, 6, 0.95);
    pen.at(flat * 10, -20 + down, 0.12 + m.lean * 0.45 + flat * 0.92, () => {
      pen.shape(MAT.dirtyWhite, [-11, -24, -4, -29, 5, -29, 11, -23, 13 + s * 0.6, 8, ...ragged(12 + s, -13 + s, 10, 6, 4, -s), -12, -8], { round: 2.0 });
      pen.shape(MAT.frostGlass, [-16, -28, -9, -36, -5, -24, -14, -19], { round: 0.9 });
      pen.shape(MAT.frostGlass, [6, -24, 10, -35, 16, -26, 13, -18], { round: 0.9 });
      pen.wire(PALE_GREEN_HEX, 1.3, [-12, -16, -18 - s, -4, -15 - s, 8]); pen.line(PALE_GREEN_HEX, 1.4, [-10, -14, 10, -14], 0.88);
      pen.occlude(0, -15, 10, 4, 0.5);
      pen.at(2 + m.lean * 3, -34 + m.recoil * 1.4, m.lean * 0.15, () => {
        pen.shape(MAT.glassDeep, [-7, 5, -8, -8, 0, -15, 8, -8, 7, 5], { round: 1.4 });
        pen.shape(MAT.hollow, [-2, -6, 6.5, -6, 6.5, 0, -2, 0], { round: 0.6, edge: false });
        if (flat < 0.65) pen.flat(look.charged || m.wind > 0.35 ? PALE_GREEN_BRIGHT_HEX : PALE_GREEN_HEX, [0, -4.5, 5.2, -4.5, 5.2, -1.5, 0, -1.5], 0.94);
      });
    });
  },
  parts: [{
    id: 'veil_spindle', facings: 12, turns: true, cell: PART_CELL, key: (look) => (look.charged ? 'charged' : 'calm'), behind: UPWARDS,
    at: (m) => [7 + m.lean * 4 - m.wind * 4 + m.strike * 7, -36 + m.crouch * 0.9 - m.bob],
    paint(pen, m, look) {
      arm(pen, MAT.dirtySlate, MAT.glassDeep, -5, 1, 9, 1, 1, 5.8);
      pen.shape(MAT.frostGlass, [8, -2.4, 24, -4.6, 30, 0, 24, 4.6, 8, 2.4], { round: 0.8 });
      prismFacet(pen, 20, 0, 8, 12, look.charged || m.wind > 0.35);
    },
  }],
};

/** 5. Act 3 Arc Weaver (`arc_weaver`): crouched voltaic conductor with twin dorsal crystal insulator coils & anchor baton. */
export const ACT3_ARC_WEAVER_FIGURE: Figure<Act3EnemyLook> = {
  id: 'act3_arc_weaver', height: 56, radius: 18, pen: CITADEL_PEN, glow: [], cell: FIGURE_HEAVY_CELL,
  body(pen, m, look) {
    const s = swayOf(m), flat = m.fall, down = m.crouch * 1.1 - m.bob + flat * 12, hot = look.charged || m.wind > 0.35;
    if (flat < 0.5) citadelLegs(pen, m, -18 + down, 4.5, 11, 6.6, 8.5, 0.98);
    pen.at(hot ? 2 : 0, -18 + down, 0.24 + m.lean * 0.72 - m.wind * 0.18 + flat * 0.8, () => {
      pen.shape(MAT.slate, [-22, -32, -16, -34, -10, -18, -16, -16], { round: 1.0 });
      pen.shape(MAT.slate, [-12, -35, -6, -36, -3, -20, -9, -18], { round: 1.0 });
      prismFacet(pen, -19, -33, 6, 8, hot); prismFacet(pen, -9, -35, 6, 8, hot);
      if (hot && flat < 0.65) pen.wire(PALE_GREEN_BRIGHT_HEX, 1.3, [-18, -33, -14, -37, -9, -35]);
      pen.shape(MAT.dirtySlate, [-11, -20, 9, -18, 11, 4, -10 + s * 0.5, 6], { round: 2.2 });
      pen.shape(MAT.dirtyWhite, [-9, -18, 8, -16, 7, -4, -8, -5], { round: 1.6 });
      pen.strap(FIGURE_HEX.noiseSteelDark, 2.2, [-10, -4, 10, -5]); pen.occlude(0, -15, 10, 4, 0.52);
      pen.at(8 + m.lean * 4 - m.wind * 2, -24 + m.recoil * 1.5, 0.12 + flat * 0.35, () => {
        pen.shape(MAT.frostGlass, [-8, 3, -7, -8, 2, -12, 11, -6, 10, 4], { round: 1.4 });
        pen.shape(MAT.hollow, [0, -6, 9.5, -5, 9.5, 0.5, 0, 1], { round: 0.6, edge: false });
        if (flat < 0.65) pen.flat(hot ? PALE_GREEN_BRIGHT_HEX : PALE_GREEN_HEX, [1.5, -4.5, 8.2, -3.8, 8.2, -0.6, 1.5, -0.4], 0.94);
      });
    });
  },
  parts: [{
    id: 'arc_baton', facings: 12, turns: true, cell: PART_LONG_CELL, key: (look) => (look.charged ? 'charged' : 'calm'), behind: UPWARDS,
    at: (m) => [6 + m.lean * 5 - m.wind * 5 + m.strike * 7, -27 + m.crouch - m.bob],
    paint(pen, m, look) {
      const hot = look.charged || m.wind > 0.35;
      pen.at(0, 0, -m.wind * 0.6 + m.strike * 0.2, () => {
        arm(pen, MAT.dirtySlate, MAT.slateDark, -5, 0, 10, 1, 1, 6.2);
        pen.shape(MAT.slate, [8, -2.2, 24, -2.0, 24, 2.0, 8, 2.2], { round: 0.8 });
        pen.shape(MAT.frostGlass, [22, -2.2, 32, -7.5, 34, -4.5, 25, -0.8], { round: 0.6 });
        pen.shape(MAT.frostGlass, [22, 2.2, 32, 7.5, 34, 4.5, 25, 0.8], { round: 0.6 });
        if (hot) pen.wire(PALE_GREEN_BRIGHT_HEX, 1.4, [32, -5.5, 35, 0, 32, 5.5]);
      });
    },
  }],
};

/** 6. Act 3 Chrono Bulwark (`chrono_bulwark`): broad crystal carapace sentinel with orbiting frosted stasis slab. */
function stasisSlab(pen: Pen, m: Motion, facing: number, tall: number, charged: boolean): void {
  const o = orbitOf(facing, 1, 1, 0.54), c = slabCorners(o, 40, 44 * tall);
  pen.shape(o.inside ? MAT.slateDark : MAT.frostGlass, c, { round: 2.2 });
  if (o.inside) { pen.strap(FIGURE_HEX.noiseSteel, 2.8, [c[0] * 0.7, (c[1] + c[7]) * 0.5, c[2] * 0.7, (c[3] + c[5]) * 0.5]); return; }
  const cx = (c[0] + c[2] + c[4] + c[6]) * 0.25, cy = (c[1] + c[3] + c[5] + c[7]) * 0.25;
  prismFacet(pen, cx, cy, 14 * o.open, 20 * tall, charged || m.wind > 0.35);
  pen.line(PALE_GREEN_HEX, 1.3, [cx - 12 * o.open, cy, cx + 12 * o.open, cy], 0.85);
}

export const ACT3_CHRONO_BULWARK_FIGURE: Figure<Act3EnemyLook> = {
  id: 'act3_chrono_bulwark', height: 64, radius: 21, pen: CITADEL_PEN, glow: [], cell: FIGURE_HEAVY_CELL,
  body(pen, m, look) {
    const flat = m.fall, down = m.crouch * 0.85 - m.bob + flat * 12, hot = look.charged || m.wind > 0.35;
    if (flat < 0.55) citadelLegs(pen, m, -19 + down, 6, 10, 9.6, 5.5, 1.25);
    pen.at(0, -18 + down, m.lean * 0.45 + flat * 0.55, () => {
      pen.wire(MAT.frostGlass.mid, 2.0, [-18, -32, -10, -42, 10, -42, 18, -32]);
      pen.shape(MAT.dirtyWhite, [-22, -28, -10, -34, 12, -34, 22, -26, 20, 2, -20, 2], { round: 3.4 });
      pen.shape(MAT.frostGlass, [-16, -24, 16, -24, 14, -4, -14, -4], { round: 2.0 });
      prismFacet(pen, 0, -14, 10, 12, hot);
      pen.strap(FIGURE_HEX.noiseSteelDark, 3.0, [-19, -2, 19, -2]); pen.occlude(0, -24, 16, 5, 0.58);
      pen.at(2 + m.lean * 3, -34 + m.recoil * 1.4, m.lean * 0.12, () => {
        pen.shape(MAT.slate, [-10, 4, -11, -8, -4, -13, 8, -13, 12, -6, 11, 4], { round: 2.0 });
        pen.shape(MAT.hollow, [-3, -6, 9, -6, 9, 0, -3, 0], { round: 0.7, edge: false });
        if (flat < 0.65) pen.flat(hot ? PALE_GREEN_BRIGHT_HEX : PALE_GREEN_HEX, [-1, -4.5, 7.5, -4.5, 7.5, -1.5, -1, -1.5], 0.94);
      });
    });
    if (flat > 0) pen.at(6 + flat * 4, -1, flat * 0.1, () => stasisSlab(pen, m, 1.2, 1 - flat * 0.64, hot));
  },
  parts: [{
    id: 'stasis_slab', facings: 8, cell: PART_LONG_CELL, key: (look) => (look.charged ? 'charged' : 'calm'),
    at: (m, facing) => { const o = orbitOf(facing, 18, 6); return [Math.abs(o.x) + m.strike * 6 - m.wind * 3, o.y - 1 - m.bob * 0.5 - m.wind * 4]; },
    behind: (facing) => Math.sin(facing) < -0.3,
    paint: (pen, m, look, facing) => stasisSlab(pen, m, facing, 1, look.charged),
  }],
};

export const ACT3_CITADEL_FIGURES: Readonly<Record<Act3CitadelArchetype, Figure<Act3EnemyLook>>> = {
  rift_weaver: ACT3_RIFT_WEAVER_FIGURE, arc_weaver: ACT3_ARC_WEAVER_FIGURE, chrono_bulwark: ACT3_CHRONO_BULWARK_FIGURE,
};

export function isAct3CitadelArchetype(archetype: EnemyArchetype): archetype is Act3CitadelArchetype {
  return archetype === 'rift_weaver' || archetype === 'arc_weaver' || archetype === 'chrono_bulwark';
}
