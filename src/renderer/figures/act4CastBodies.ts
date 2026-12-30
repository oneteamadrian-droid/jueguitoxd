/**
 * Painted Act 4 (Territorio de las Cenizas) cast, bosses, and remaining legacy enemy archetypes (`VISUAL_BIBLE.md`, `SENSACION.md`).
 * Palette: ash & mud base + restrained signal-flare vermilion (`visualPalette.ts` — zero hardcoded hex, zero glow, zero danger hues).
 */
import type { BossPhase, EnemyArchetype } from '../../core/types';
import {
  ACT1_LAMP_AMBER_HEX, ACT1_LAMP_HOT_HEX, AMMO_EXPLOSIVE_HEX, AMMO_HEAVY_HEX,
  ELEMENTAL_LIGHT_HEX, FIGURE_HEX, getPalette, UI_ROLE_HEX,
} from '../../data/visualPalette';
import type { BodyCell } from '../atlas/bakedBody';
import { drawFigure, FIGURE_HEAVY_CELL, PART_CELL, PART_LONG_CELL, type Figure } from '../atlas/figureBodies';
import { drawAnchoredShadow } from '../depth/depth25DMetrics';
import { LIVING_PEN, painOf } from './allyFigures';
import { mixHex } from './figureColor';
import { material, type Material, type Pen, type PenStyle } from './figureKit';
import { arm, boot, face, farSide, leg, orbitOf, pouch, ragged, slabCorners } from './figureParts';
import { footOf, jointOf, type FigurePose, type Motion } from './figurePose';

export type Act4AshArchetype = 'harrier' | 'aegis_warden';
export interface Act4BossLook { readonly phase: BossPhase; }
export interface GoranLealLook { readonly braced: boolean; readonly collarUp: boolean; }
export interface Act4EnemyLook { readonly archetype: Act4AshArchetype; readonly charged: boolean; }
export interface GoranLealDrawOpts { readonly facing?: number; readonly pose?: FigurePose; readonly scale?: number; readonly braced?: boolean; readonly collarUp?: boolean; }

export const cinderSeraphLookKey = (look: Act4BossLook): string => `act4:cinder_seraph:p${look.phase}`;
export const necroticHiveLookKey = (look: Act4BossLook): string => `act4:necrotic_hive:p${look.phase}`;
export const voltaicJudgeLookKey = (look: Act4BossLook): string => `act4:voltaic_judge:p${look.phase}`;
export const goranLealLookKey = (look: GoranLealLook): string => `act4:goran_leal:${look.braced ? 'braced' : 'weary'}:${look.collarUp ? 'hood' : 'open'}`;
export const act4EnemyLookKey = (look: Act4EnemyLook): string => `act4:${look.archetype}:${look.charged ? 'charged' : 'calm'}`;

const LAVA = getPalette('lava'), TOXIC = getPalette('toxic'), ICE = getPalette('ice');
const ASH_HEX = mixHex(FIGURE_HEX.noiseSteelPale, FIGURE_HEX.hairAsh, 0.52);
const MUD_HEX = mixHex(FIGURE_HEX.noiseCoatBrown, FIGURE_HEX.noiseRustDark, 0.45);
const WET_COAT_HEX = mixHex(FIGURE_HEX.noiseCoatOlive, FIGURE_HEX.noiseCoat, 0.55);
const FLARE_HEX = mixHex(AMMO_EXPLOSIVE_HEX, LAVA.construct, 0.32);
const FLARE_HOT_HEX = mixHex(AMMO_HEAVY_HEX, ACT1_LAMP_HOT_HEX, 0.46);
const BILE_HEX = mixHex(TOXIC.construct, FIGURE_HEX.noiseCoatOlive, 0.38);
const BILE_BRIGHT_HEX = mixHex(ELEMENTAL_LIGHT_HEX.toxic, FIGURE_HEX.noisePaper, 0.35);
const NAMAR_ARC_HEX = mixHex(ELEMENTAL_LIGHT_HEX.shock, ICE.ui, 0.35);

const ASH_BOSS_PEN: PenStyle = { rim: mixHex(FIGURE_HEX.noiseRim, ASH_HEX, 0.35), ink: FIGURE_HEX.ink, rimWidth: 1.9, inkWidth: 1.35, rimShade: 0.52 };
const ASH_PEN: PenStyle = { rim: mixHex(FIGURE_HEX.noiseRim, FLARE_HEX, 0.2), ink: FIGURE_HEX.ink, rimWidth: 1.5, inkWidth: 1.2, rimShade: 0.48 };

const MAT = {
  ash: material(ASH_HEX, 'cloth', 0.78), ashIron: material(mixHex(FIGURE_HEX.noiseSteel, ASH_HEX, 0.35), 'metal', 0.96),
  ironDark: material(FIGURE_HEX.noiseSteelDark, 'metal', 0.95), ironPale: material(FIGURE_HEX.noiseSteelPale, 'metal', 0.92),
  mud: material(MUD_HEX, 'cloth', 0.88), wetCoat: material(WET_COAT_HEX, 'cloth', 0.84),
  deserterCoat: material(mixHex(FIGURE_HEX.noiseCoatBrown, FIGURE_HEX.reyesCoat, 0.38), 'cloth', 0.82),
  trenchHem: material(mixHex(MUD_HEX, FIGURE_HEX.noiseCoat, 0.5), 'cloth', 0.9),
  rust: material(FIGURE_HEX.noiseRust, 'rust', 0.92), rustDark: material(FIGURE_HEX.noiseRustDark, 'rust', 0.92),
  flare: material(FLARE_HEX, 'metal', 0.74), flareHot: material(FLARE_HOT_HEX, 'metal', 0.62),
  lanternWarm: material(ACT1_LAMP_AMBER_HEX, 'metal', 0.65), bile: material(BILE_HEX, 'rust', 0.82),
  namarSteel: material(mixHex(FIGURE_HEX.noiseSteel, ICE.world, 0.3), 'metal', 0.98),
  namarTrim: material(mixHex(FIGURE_HEX.brass, UI_ROLE_HEX, 0.36), 'metal', 0.9), namarArc: material(NAMAR_ARC_HEX, 'metal', 0.72),
  trousers: material(FIGURE_HEX.reyesTrousers, 'cloth', 0.82), leather: material(FIGURE_HEX.leather, 'cloth', 0.9),
  brass: material(FIGURE_HEX.brass, 'metal', 0.95), bandage: material(FIGURE_HEX.bandage, 'cloth', 0.7),
  hollow: material(FIGURE_HEX.hollow, null, 0.2), skinWarm: material(FIGURE_HEX.skinWarm, null, 0.8),
  hairAsh: material(FIGURE_HEX.hairAsh, null, 0.95), hairGrey: material(FIGURE_HEX.hairGrey, null, 0.92),
} as const;

export const ACT4_BOSS_CELL: BodyCell = { width: 236, height: 210, originX: 118, originY: 132 };
export const ACT4_BOSS_PART_CELL: BodyCell = { width: 204, height: 204, originX: 102, originY: 102 };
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
    if (knee) pen.shape(side ? farSide(knee) : knee, [kx - w * 0.4, ky - 4.5, kx + w * 0.48, ky - 4, kx + w * 0.5, ky + 3, kx - w * 0.35, ky + 4.5], { round: 1.3 });
    boot(pen, side ? farSide(shoe) : shoe, fx, dy, bootScale);
    pen.occlude(kx, ky, w * 0.55, 5, 0.42);
  }
}

function ashPairLegs(pen: Pen, m: Motion, hipY: number, hipX: number, footX: number, w: number, reach: number, bootSize: number, bend: 1 | -1 = 1): void {
  leg(pen, m, 1, MAT.mud, MAT.ironDark, { hipX: -hipX, hipY, footX: -footX, width: w, reach, bootSize, bend });
  leg(pen, m, 0, MAT.mud, MAT.ironDark, { hipX, hipY: hipY + 0.5, footX, width: w + 0.4, reach, bootSize: bootSize + 0.05, bend });
}

function fusedLantern(pen: Pen, x: number, y: number, scale: number, hot: boolean, cracked: boolean): void {
  const w = 4.6 * scale, h = 9.5 * scale;
  pen.shape(MAT.ironDark, [x - w * 1.2, y - 2, x + w * 1.2, y - 2, x + w, y + 1.5, x - w, y + 1.5], { round: 0.7 });
  pen.shape(cracked ? MAT.rustDark : hot ? MAT.flareHot : MAT.lanternWarm, [x - w, y + 1.5, x + w, y + 1.5, x + w * 1.1, y + h, x - w * 1.1, y + h], { round: 0.7, ink: 0.85 });
  if (!cracked) pen.dot(hot ? ACT1_LAMP_HOT_HEX : FLARE_HEX, x, y + h * 0.58, w * 0.52, h * 0.28, 0.9);
  pen.line(FIGURE_HEX.ink, 0.85, [x - w * 0.9, y + 1.5, x - w, y + h], 0.85); pen.line(FIGURE_HEX.ink, 0.85, [x + w * 0.9, y + 1.5, x + w, y + h], 0.85);
  pen.shape(MAT.ironDark, [x - w * 1.25, y + h, x + w * 1.25, y + h, x + w, y + h + 2.8, x - w, y + h + 2.8], { round: 0.7 });
}

/** 1. Ada Rivas (`cinder_seraph`): rain-soaked Pact sergeant greatcoat, fused oil lanterns in restrained charred wing-silhouette, steady rifle stance. */
function paintSeraphRifle(pen: Pen, m: Motion, phase: BossPhase): void {
  const k = -m.strike * 7 + m.wind * 3.5;
  pen.shape(MAT.leather, [-22 + k, 0.5, -8 + k, -2.8, 10 + k, -2.6, 10 + k, 2.6, -8 + k, 3.2, -21 + k, 6.2], { round: 1.3 });
  pen.shape(MAT.ironDark, [7 + k, -3.2, 46 + k, -2.2, 46 + k, 1.0, 7 + k, 1.6], { round: 0.5 });
  pen.shape(MAT.ashIron, [10 + k, -3.8, 28 + k, -3.4, 28 + k, 2.2, 10 + k, 2.6], { round: 0.8 });
  pen.strap(phase >= 2 ? FLARE_HOT_HEX : FLARE_HEX, 2.2, [15 + k, -3.2, 22 + k, -3.2]);
  pen.shape(MAT.brass, [42 + k, -4.4, 45 + k, -4.4, 45 + k, -1.8, 42 + k, -1.8], { round: 0.4, ink: 0.65 });
  if (phase === 3 || m.wind > 0.35) pen.dot(ACT1_LAMP_HOT_HEX, 46 + k, -0.6, 2.0, 1.6, 0.9);
}

function paintAdaRivas(pen: Pen, m: Motion, { phase }: Act4BossLook): void {
  const flat = m.fall, s = swayOf(m), hipY = -43 + m.crouch * 0.85 + m.hurt * 3.5 + flat * 21 - m.bob * 0.65;
  pen.at(flat * 14, flat * 5, flat * 0.68, () => {
    bossLegs(pen, m, flat >= 0.65, MAT.trousers, MAT.leather, hipY, 11, 11.2, 1.44, MAT.mud);
    pen.at(0, hipY, m.lean * 0.28 - m.wind * 0.08 + m.strike * 0.1 - m.recoil * 0.14 + m.hurt * 0.06, () => {
      const spread = 1 + (phase - 1) * 0.08 + m.wind * 0.06, lit = flat < 0.65;
      for (const dir of [-1, 1] as const) {
        const w1x = dir * 28 * spread, w2x = dir * 50 * spread, w3x = dir * 64 * spread;
        pen.shape(farSide(MAT.ironDark), [dir * 12, -52, w1x, -66, w2x, -60, w3x, -42, w2x * 0.86, -34, w1x * 0.82, -44, dir * 10, -34], { round: 1.6 });
        pen.wire(MAT.rust.mid, 1.8, [dir * 14, -46, w1x, -56, w2x, -48, w3x * 0.92, -32]);
        fusedLantern(pen, w1x * 0.92, -55, 0.92, phase >= 2 && lit, !lit);
        fusedLantern(pen, w2x * 0.92, -48, 0.86, phase >= 2 && lit, !lit || (phase === 3 && dir === -1));
        fusedLantern(pen, w3x * 0.88, -36, 0.78, phase === 3 && lit, !lit);
      }
      if (flat < 0.5) arm(pen, farSide(MAT.wetCoat), MAT.leather, 15, -43, 25 + m.wind * 3, -26 - m.wind * 3, -1, 9.2);
      const ch = 1 + m.breath * 0.018;
      pen.shape(MAT.wetCoat, [-19 * ch, -48, -10, -54, 10, -54, 19 * ch, -48, 21, -10, 26 + s, 22, 6 + s, 26, -8 + s, 26, -26 + s, 22, -21, -10], { round: 3.0 });
      pen.shape(MAT.trenchHem, [-23 + s * 0.7, 7, 23 + s * 0.7, 7, 26 + s, 22, 6 + s, 26, -8 + s, 26, -26 + s, 22], { round: 2.0 });
      pen.shape(MAT.mud, [-17, -52, 17, -52, 15, -40, -15, -40], { round: 1.8 });
      pen.line(FLARE_HEX, 2.2, [-15, -36, -9, -39, -3, -36], 0.92); pen.line(FLARE_HEX, 1.8, [-14, -31, -9, -34, -4, -31], 0.88);
      pen.strap(FIGURE_HEX.leather, 3.4, [-18, -50, 18, -10]); pen.strap(FIGURE_HEX.leather, 3.2, [-21, -10, 21, -10]);
      pouch(pen, MAT.leather, -20, -9, 9.5, 11);
      if (phase === 3) pen.line(FLARE_HOT_HEX, 1.3, [-12, -42, 4, -22, -3, -10], 0.84);
      pen.occlude(0, -11, 21, 6, 0.54); pen.occlude(0, -49, 15, 5, 0.55);
      if (flat >= 0.5) arm(pen, MAT.wetCoat, MAT.leather, -14, -42, 10, -26, 1, 9.2);
      const hx = 2.5 + m.lean * 4, hy = -65 + m.recoil * 1.6;
      pen.limb(MAT.skinWarm, [-1, -52, hx - 1, hy + 8.5], 7.8, 7.2);
      face(pen, hx, hy, 9.6, { skin: MAT.skinWarm, line: FIGURE_HEX.personLine, pain: painOf(m), eyes: flat > 0.6 ? 'closed' : 'open' });
      pen.soft(MAT.hairAsh, [hx - 11, hy + 2, hx - 11, hy - 8, hx - 2, hy - 11, hx + 5, hy - 8, hx - 4, hy - 4, hx - 6, hy + 2]);
      pen.shape(MAT.ironDark, [hx - 12.5, hy - 6, hx - 11, hy - 16, hx, hy - 19, hx + 11.5, hy - 15, hx + 14, hy - 6.5, hx + 3, hy - 7.5, hx - 11, hy - 5.5], { round: 2.0 });
      pen.line(FLARE_HEX, 1.6, [hx - 9, hy - 8.5, hx + 10.5, hy - 8.5], 0.9); pen.occlude(hx, hy - 5, 11, 3.5, 0.45);
    });
  });
  if (flat > 0.35) pen.at(16, -4, 0.1, () => paintSeraphRifle(pen, m, phase));
}

export const CINDER_SERAPH_FIGURE: Figure<Act4BossLook> = {
  id: 'cinder_seraph', height: 126, radius: 42, pen: ASH_BOSS_PEN, glow: [], cell: ACT4_BOSS_CELL, body: paintAdaRivas,
  parts: [{
    id: 'seraph_rifle', facings: 12, turns: true, cell: ACT4_BOSS_PART_CELL, key: (look) => `p${look.phase}`, behind: UPWARDS,
    at: (m) => [10 + m.lean * 6 - m.wind * 4 + m.strike * 7, -68 + m.crouch * 0.85 + m.hurt * 3.5 - m.bob * 0.65],
    paint(pen, m, look) { pen.at(0, 0, -m.wind * 0.24 + m.strike * 0.12, () => { paintSeraphRifle(pen, m, look.phase); arm(pen, MAT.wetCoat, MAT.leather, -16, 4, 4 + m.strike * 3, 1.5, 1, 9.0); }); },
  }],
};

/** 2. Goran Leal (`goran_leal`): weathered deserter trench coat, gas-filter pack on back, injured bandaged tucked hand. */
function paintLealCarbine(pen: Pen): void {
  pen.shape(MAT.leather, [-12, 0.5, -3, -2.0, 8, -1.8, 8, 1.8, -3, 2.2, -11, 4.4], { round: 1.0 });
  pen.shape(MAT.ironDark, [6, -2.0, 26, -1.4, 26, 0.8, 6, 1.0], { round: 0.4 }); pen.strap(FLARE_HEX, 1.5, [10, -1.6, 15, -1.6]);
}

function paintGoranLeal(pen: Pen, m: Motion, look: GoranLealLook): void {
  const lying = m.pose === 'fall' ? m.fall : 0, brace = (look.braced ? 3.5 : 0) + m.hurt * 2.4, s = swayOf(m);
  pen.at(24 * lying, -7 * lying, -1.4 * lying, () => {
    const hipY = -21 + m.crouch + brace - m.bob;
    if (lying > 0.35) {
      pen.limb(farSide(MAT.trousers), [-2, -15, 5, -7, 2, -2], 6.4, 4.8); boot(pen, farSide(MAT.leather), 3, 0, 0.92);
      pen.limb(MAT.trousers, [2, -14, 9, -7, 6, -1], 6.8, 5.2); boot(pen, MAT.leather, 7, 0, 0.96);
    } else {
      leg(pen, m, 1, MAT.trousers, MAT.leather, { hipX: -4, hipY, footX: -7.5 - brace * 0.4, width: 6.8, reach: 6 });
      leg(pen, m, 0, MAT.trousers, MAT.leather, { hipX: 4, hipY, footX: 7 + brace * 0.4, width: 7.2, reach: 6 });
    }
    pen.at(0, hipY, 0.1 + m.lean * 0.48 + brace * 0.02, () => {
      pen.shape(MAT.ironDark, [-18, -22, -9, -23, -8, -4, -17, -4], { round: 1.6 });
      pen.shape(MAT.brass, [-17, -19, -11, -19, -11, -12, -17, -12], { round: 1.0 }); pen.shape(MAT.ashIron, [-17, -11, -11, -11, -11, -5, -17, -5], { round: 1.0 });
      pen.wire(MAT.ironDark.mid, 2.0, [-13, -22, -10, -28, -2, -26, 4, -22]); pen.rivets(MAT.ironPale.edge, [-16, -21, -10, -21, -16, -6], 0.65);
      const ch = 1 + m.breath * 0.022;
      pen.shape(MAT.deserterCoat, [-10.5 * ch, -20, -5, -24.5, 5.5, -24.5, 10.5 * ch, -20, 10, -4, 12.5 + s * 0.7, 13, ...ragged(12 + s * 0.7, -12 + s * 0.7, 12, 3.2, 3, -s * 0.5), -10, -4], { round: 2.4 });
      pen.shape(MAT.trenchHem, [-11 + s * 0.5, 4, 11 + s * 0.5, 4, 12 + s * 0.7, 12, -12 + s * 0.7, 12], { round: 1.4 });
      pen.strap(FIGURE_HEX.leather, 2.2, [-9.5, -5, 9.5, -5]); pouch(pen, MAT.leather, -11.5, -6, 5.8, 6.6);
      pen.line(FLARE_HEX, 1.3, [-9.5, -18, 9.5, -18], 0.85); pen.occlude(0, -18, 9.5, 3.6, 0.44);
      pen.limb(MAT.deserterCoat, [-8, -17.5, -6, -9.5, 4.5, -11.5], 6.0, 4.8);
      pen.shape(MAT.bandage, [2.5, -14.2, 8.6, -13.6, 8.4, -9.2, 2.2, -9.6], { round: 1.2, ink: 0.8 });
      pen.line(FIGURE_HEX.bloodOld, 1.0, [4.2, -13.2, 6.8, -10.2], 0.78); pen.occlude(4, -11, 4.5, 3.2, 0.35);
      const hx = 1.8 + m.lean * 3.2, hy = -31.5 + m.recoil * 1.2;
      pen.limb(MAT.skinWarm, [-0.5, -23.5, hx - 0.5, hy + 4.8], 4.8, 4.6);
      face(pen, hx, hy, 5.8, { skin: MAT.skinWarm, line: FIGURE_HEX.personLine, pain: painOf(m), eyes: lying > 0.6 ? 'closed' : 'open' });
      pen.soft(MAT.hairGrey, [hx - 7.4, hy + 1.5, hx - 7.6, hy - 6.8, hx - 0.5, hy - 9.8, hx + 6.4, hy - 7.8, hx + 6.6, hy - 4.2, hx + 0.5, hy - 5.2, hx - 4.2, hy - 1.6]);
      if (look.collarUp) pen.shape(MAT.mud, [-7.5, -24, 9.2, -23.5, 8.5, -28.5, -6.5, -28.5], { round: 1.3 });
    });
  });
  if (lying > 0.35) pen.at(6, -10, 0.22, () => paintLealCarbine(pen));
}

export const GORAN_LEAL_FIGURE: Figure<GoranLealLook> = {
  id: 'goran_leal', kind: 'friendly', height: 60, size: 0.9, radius: 14, pen: LIVING_PEN, glow: [], cell: FIGURE_HEAVY_CELL, body: paintGoranLeal,
  parts: [{
    id: 'leal_carbine', facings: 8, turns: true, cell: PART_CELL, behind: UPWARDS,
    key: (look) => `${look.braced ? 'b' : 'w'}:${look.collarUp ? 'h' : 'o'}`,
    at: (m) => [6 + m.lean * 4 - m.strike * 3 + m.wind * 2, -29 + m.crouch + m.hurt * 2.4 - m.bob],
    paint(pen, m, look) { pen.at(0, look.braced ? 3.5 : 0, 0.22 - m.wind * 0.28 + m.strike * 0.12, () => { arm(pen, farSide(MAT.deserterCoat), MAT.leather, -4, -1, 8 + m.wind * 2, 1.5, -1, 5.4); paintLealCarbine(pen); }); },
  }],
};

const GORAN_LEAL_ACTOR = { id: 'act4_goran_leal' } as const;

/** Draws Goran Leal grounded on the floor with contact shadow, gas-filter pack, and bandaged tucked hand. */
export function drawGoranLealFigure(ctx: CanvasRenderingContext2D, x: number, y: number, clock: number, opts: GoranLealDrawOpts = {}): void {
  const scale = opts.scale ?? 1, look: GoranLealLook = { braced: opts.braced ?? false, collarUp: opts.collarUp ?? true };
  ctx.save();
  drawAnchoredShadow(ctx, x, y + 12.6 * scale, 15 * scale, 5.6 * scale, 0, 0.72);
  ctx.translate(x, y);
  drawFigure(ctx, {
    figure: GORAN_LEAL_FIGURE, look, lookKey: goranLealLookKey(look), actor: GORAN_LEAL_ACTOR,
    state: { pose: opts.pose ?? 'idle', clock }, facing: opts.facing ?? 0, radius: GORAN_LEAL_FIGURE.radius, x, y, scaleX: scale, scaleY: scale, flash: 0,
  });
  ctx.restore();
}

/** 3. Harrier (`harrier`): fast forward-canted ash-raider silhouette with swept wind-vanes & talon-glaive. */
export const ACT4_HARRIER_FIGURE: Figure<Act4EnemyLook> = {
  id: 'act4_harrier', height: 54, radius: 16, pen: ASH_PEN, glow: [], cell: FIGURE_HEAVY_CELL,
  body(pen, m, look) {
    const s = swayOf(m), flat = m.fall, down = m.crouch * 1.15 + m.hurt * 2.5 - m.bob + flat * 12, hot = look.charged || m.wind > 0.35;
    if (flat < 0.5) ashPairLegs(pen, m, -17 + down, 4.5, 11, 5.8, 9.5, 0.92, -1);
    pen.at(hot ? 2.5 : 0, -17 + down, 0.32 + m.lean * 0.85 - m.wind * 0.22 + m.hurt * 0.08 + flat * 0.82, () => {
      pen.shape(MAT.ironDark, [-24, -26, -12, -32, -8, -18, -20, -16], { round: 1.0 });
      pen.shape(MAT.ash, [-11, -18, 9, -15, ...ragged(12, -22, 5 + flat * 4, 7, 4, -4 - s), -18 - s, -5], { round: 1.3 });
      pen.shape(MAT.mud, [-12, -21, 8, -18, 10, -4, -10, -6], { round: 2.0 });
      pen.strap(hot ? FLARE_HOT_HEX : FLARE_HEX, 2.0, [-10, -9, 10, -7]); pen.occlude(0, -15, 10, 4, 0.52);
      pen.at(9 + m.lean * 4 - m.wind * 2.5, -23 + m.recoil * 1.6, 0.14 + flat * 0.38, () => {
        pen.shape(MAT.ashIron, [-8, 3, -7, -8, 2, -12, 13, -6, 11, 4], { round: 1.3 });
        pen.shape(MAT.hollow, [0, -5.5, 10.5, -4.5, 10, 0.8, 0, 1.2], { round: 0.6, edge: false });
        if (flat < 0.65) pen.flat(hot ? FLARE_HOT_HEX : FLARE_HEX, [1.5, -4.2, 9.2, -3.4, 8.8, -0.4, 1.5, -0.2], 0.94);
      });
    });
  },
  parts: [{
    id: 'raider_talon', facings: 12, turns: true, cell: PART_CELL, key: (look) => (look.charged ? 'charged' : 'calm'), behind: UPWARDS,
    at: (m) => [6 + m.lean * 5 - m.wind * 6 + m.strike * 8, -26 + m.crouch + m.hurt * 2.5 - m.bob],
    paint(pen, m, look) {
      const hot = look.charged || m.wind > 0.35;
      pen.at(0, 0, -m.wind * 0.72 + m.strike * 0.24, () => {
        arm(pen, MAT.mud, MAT.ironDark, -5, 0, 9, 1.5, 1, 5.6);
        pen.shape(MAT.ironPale, [7, -1.8, 24, -5.2, 32, -0.5, 24, 3.8, 7, 2.2], { round: 0.7 });
        pen.line(hot ? FLARE_HOT_HEX : FLARE_HEX, 1.4, [9, -1.2, 27, -0.4], 0.92);
      });
    },
  }],
};

/** 4. Aegis Warden (`aegis_warden`): broad armored chassis with heavy mobile riveted blast shield plate. */
function wardenShield(pen: Pen, m: Motion, facing: number, tall: number, charged: boolean): void {
  const o = orbitOf(facing, 1, 1, 0.56), c = slabCorners(o, 40, 44 * tall);
  pen.shape(o.inside ? MAT.ironDark : MAT.ashIron, c, { round: 2.2 });
  if (o.inside) { pen.strap(FIGURE_HEX.noiseSteel, 3.0, [c[0] * 0.72, (c[1] + c[7]) * 0.5, c[2] * 0.72, (c[3] + c[5]) * 0.5]); return; }
  const cx = (c[0] + c[2] + c[4] + c[6]) * 0.25, cy = (c[1] + c[3] + c[5] + c[7]) * 0.25, hw = 14 * o.open, hh = 15 * tall;
  pen.shape(MAT.mud, [cx - hw, cy - hh, cx + hw, cy - hh, cx + hw, cy + hh, cx - hw, cy + hh], { round: 1.4 });
  pen.shape(MAT.hollow, [cx - hw * 0.72, cy - hh * 0.55, cx + hw * 0.72, cy - hh * 0.55, cx + hw * 0.72, cy - hh * 0.2, cx - hw * 0.72, cy - hh * 0.2], { round: 0.5, edge: false });
  pen.line(charged || m.wind > 0.35 ? FLARE_HOT_HEX : FLARE_HEX, 2.2, [cx - hw * 0.75, cy + hh * 0.3, cx, cy + hh * 0.05, cx + hw * 0.75, cy + hh * 0.3], 0.94);
  pen.rivets(MAT.ironPale.edge, [cx - hw * 0.85, cy - hh * 0.8, cx + hw * 0.85, cy - hh * 0.8, cx - hw * 0.85, cy + hh * 0.8, cx + hw * 0.85, cy + hh * 0.8], 0.85);
}

export const ACT4_AEGIS_WARDEN_FIGURE: Figure<Act4EnemyLook> = {
  id: 'act4_aegis_warden', height: 64, radius: 23, pen: ASH_PEN, glow: [], cell: FIGURE_HEAVY_CELL,
  body(pen, m, look) {
    const flat = m.fall, down = m.crouch * 0.85 + m.hurt * 2.5 - m.bob + flat * 12, hot = look.charged || m.wind > 0.35;
    if (flat < 0.55) ashPairLegs(pen, m, -19 + down, 6, 10, 9.6, 5.5, 1.25);
    pen.at(0, -18 + down, m.lean * 0.42 + m.hurt * 0.08 + flat * 0.55, () => {
      pen.shape(MAT.ironDark, [-24, -32, -14, -36, 14, -36, 24, -30, 22, 2, -22, 2], { round: 3.2 });
      pen.shape(MAT.ashIron, [-18, -26, 18, -26, 16, -4, -16, -4], { round: 2.0 });
      pen.line(hot ? FLARE_HOT_HEX : FLARE_HEX, 2.0, [-16, -15, 16, -15], 0.92); pen.strap(FIGURE_HEX.leather, 3.0, [-20, -2, 20, -2]);
      pen.rivets(MAT.brass.light, [-15, -23, 15, -23, -14, -7, 14, -7], 0.85); pen.occlude(0, -25, 17, 5, 0.58);
      pen.at(2 + m.lean * 3, -35 + m.recoil * 1.4, m.lean * 0.12, () => {
        pen.shape(MAT.mud, [-11, 4, -12, -8, -4, -13, 8, -13, 13, -6, 12, 4], { round: 2.0 });
        pen.shape(MAT.hollow, [-3, -6, 10, -6, 10, 0, -3, 0], { round: 0.7, edge: false });
        if (flat < 0.65) pen.flat(hot ? FLARE_HOT_HEX : FLARE_HEX, [-1, -4.5, 8.5, -4.5, 8.5, -1.5, -1, -1.5], 0.94);
      });
    });
    if (flat > 0) pen.at(6 + flat * 4, -1, flat * 0.12, () => wardenShield(pen, m, 1.2, 1 - flat * 0.64, hot));
  },
  parts: [{
    id: 'warden_shield', facings: 8, cell: PART_LONG_CELL, key: (look) => (look.charged ? 'charged' : 'calm'),
    at: (m, facing) => { const o = orbitOf(facing, 17, 6); return [Math.abs(o.x) + m.strike * 6 - m.wind * 3, o.y - 1 - m.bob * 0.5 - m.wind * 3.5]; },
    behind: (facing) => Math.sin(facing) < -0.3,
    paint: (pen, m, look, facing) => wardenShield(pen, m, facing, 1, look.charged),
  }],
};

/** 5. Madre Necrótica (`necrotic_hive`): corroded husk-carrier chassis with fused bed-frame ribs and toxic brood pods. */
function paintHiveInjector(pen: Pen, m: Motion, phase: BossPhase): void {
  const push = m.strike * 9 - m.wind * 6, swell = 1 + m.wind * 0.25 + (phase - 1) * 0.1;
  pen.shape(MAT.rustDark, [-20 + push * 0.4, -3.5, 18 + push * 0.5, -3.0, 18 + push * 0.5, 3.0, -20 + push * 0.4, 3.5], { round: 1.2 });
  pen.shape(MAT.ironDark, [14 + push * 0.6, -7 * swell, 34 + push, -10 * swell, 44 + push, 0, 34 + push, 10 * swell, 14 + push * 0.6, 7 * swell], { round: 2.2 });
  pen.oval(MAT.bile, 29 + push * 0.85, 0, 9.5 * swell, 6.2 * swell);
  pen.dot(phase === 3 || m.wind > 0.35 ? BILE_BRIGHT_HEX : FLARE_HEX, 31 + push * 0.85, 0, 4.2 * swell, 2.8 * swell, 0.9);
  pen.rivets(MAT.ironPale.edge, [18 + push * 0.6, -5, 18 + push * 0.6, 5], 0.9);
}

function paintNecroticHive(pen: Pen, m: Motion, { phase }: Act4BossLook): void {
  const flat = m.fall, s = swayOf(m), heave = m.pose === 'idle' ? Math.sin(m.t * Math.PI * 2) * 1.5 : 0;
  const hipY = -40 + m.crouch * 1.1 + m.hurt * 3.5 + flat * 20 - m.bob * 0.7 + heave;
  pen.at(flat * 14, flat * 5, flat * 0.56, () => {
    bossLegs(pen, m, flat >= 0.65, MAT.rustDark, MAT.ironDark, hipY, 20, 12.6, 1.56, MAT.ashIron);
    pen.at(0, hipY, m.lean * 0.32 - m.wind * 0.1 + m.strike * 0.12 - m.recoil * 0.12 + m.hurt * 0.06, () => {
      const arch = 34 + phase * 3.5;
      pen.wire(MAT.rust.mid, 2.4, [-arch, -16, -arch * 0.88, -56, -14, -72, 14, -72, arch * 0.88, -56, arch, -16]);
      pen.wire(MAT.ironDark.mid, 1.8, [-arch * 0.72, -14, -arch * 0.62, -50, 0, -64, arch * 0.62, -50, arch * 0.72, -14]);
      pen.shape(MAT.rustDark, [-36, -42, -24, -58, 22, -58, 36, -40, 32, -6, -32, -6], { round: 4.5 });
      pen.shape(MAT.ash, [-30, -14, 30, -14, 34 + s, 18, ...ragged(32 + s, -32 + s, 18, 7, 5, -s), -34 + s, 18], { round: 2.2 });
      pen.shape(MAT.mud, [-26, -46, 26, -46, 24, -14, -24, -14], { round: 3.0 });
      for (const [px, py, r] of [[-16, -30, 8.5], [0, -34, 10], [16, -30, 8.5]] as const) {
        pen.oval(MAT.bile, px, py, r, r * 0.85);
        if (flat < 0.65) pen.dot(phase >= 2 || m.wind > 0.3 ? BILE_BRIGHT_HEX : FLARE_HEX, px, py, r * 0.48, r * 0.42, 0.88);
        pen.line(FIGURE_HEX.ink, 1.1, [px - r * 0.7, py, px + r * 0.7, py], 0.8);
      }
      pen.strap(FIGURE_HEX.noiseSteelDark, 3.6, [-30, -12, 30, -12]); pen.occlude(0, -14, 28, 7, 0.58);
      pen.at(4 + m.lean * 4, -64 + m.recoil * 1.6, m.lean * 0.14, () => {
        pen.shape(MAT.ash, [-16, 6, -18, -12, -8, -22, 10, -22, 18, -10, 16, 6], { round: 3.0 });
        pen.shape(MAT.hollow, [-6, -10, 13, -10, 13, 0, -6, 0], { round: 1.0, edge: false });
        if (flat < 0.65) { pen.dot(phase === 3 ? BILE_BRIGHT_HEX : FLARE_HEX, 0, -5, 2.4, 2.0, 0.92); pen.dot(phase === 3 ? BILE_BRIGHT_HEX : FLARE_HEX, 8, -5, 2.4, 2.0, 0.92); }
      });
      pen.occlude(2, -56, 18, 6, 0.52);
    });
  });
  if (flat > 0.35) pen.at(20, -4, 0.12, () => paintHiveInjector(pen, m, phase));
}

export const NECROTIC_HIVE_FIGURE: Figure<Act4BossLook> = {
  id: 'necrotic_hive', height: 132, radius: 42, pen: ASH_BOSS_PEN, glow: [], cell: ACT4_BOSS_CELL, body: paintNecroticHive,
  parts: [{
    id: 'hive_injector', facings: 12, turns: true, cell: ACT4_BOSS_PART_CELL, key: (look) => `p${look.phase}`, behind: UPWARDS,
    at: (m) => [14 + m.lean * 6 - m.wind * 6 + m.strike * 8, -64 + m.crouch * 1.1 + m.hurt * 3.5 - m.bob * 0.7],
    paint(pen, m, look) { pen.at(0, 0, -m.wind * 0.34 + m.strike * 0.18, () => paintHiveInjector(pen, m, look.phase)); },
  }],
};

/** 6. Juez Voltaico (`voltaic_judge`): namar tribunal arbiter frame with single-pan balance yoke & twin verdict bars. */
function paintTribunalRod(pen: Pen, m: Motion, phase: BossPhase): void {
  const p = m.strike * 9 - m.wind * 6, tip = 32 + p, open = 1 + m.wind * 0.28 + (phase - 1) * 0.12;
  pen.shape(MAT.namarSteel, [-26 + p, -2.6, 34 + p, -2.2, 34 + p, 2.2, -26 + p, 2.6], { round: 0.9 });
  pen.shape(MAT.namarTrim, [-6 + p, -3.8, 18 + p, -3.4, 18 + p, 3.4, -6 + p, 3.8], { round: 0.9 });
  pen.shape(MAT.namarSteel, [tip - 2, -2.5, tip + 16, -12 * open, tip + 21, -8 * open, tip + 6, -1.2], { round: 0.8 });
  pen.shape(MAT.namarSteel, [tip - 2, 2.5, tip + 16, 12 * open, tip + 21, 8 * open, tip + 6, 1.2], { round: 0.8 });
  pen.wire(phase === 3 || m.wind > 0.35 ? NAMAR_ARC_HEX : FLARE_HEX, 1.6, [tip + 17, -9 * open, tip + 22, 0, tip + 17, 9 * open]);
}

function paintVoltaicJudge(pen: Pen, m: Motion, { phase }: Act4BossLook): void {
  const flat = m.fall, tilt = (phase - 1) * 0.08 + m.wind * 0.12 + (m.pose === 'idle' ? Math.sin(m.t * Math.PI * 2) * 0.04 : 0);
  const hipY = -46 + m.crouch * 0.9 + m.hurt * 3.5 + flat * 22 - m.bob * 0.65;
  pen.at(flat * 16, flat * 5, -flat * 0.78, () => {
    bossLegs(pen, m, flat >= 0.65, MAT.namarSteel, MAT.ironDark, hipY, 11, 10.6, 1.4, MAT.namarTrim);
    pen.at(0, hipY, m.lean * 0.28 - m.wind * 0.08 + m.strike * 0.1 - m.recoil * 0.12 + m.hurt * 0.06, () => {
      pen.at(0, -56, tilt, () => {
        pen.shape(MAT.namarTrim, [-54, -3.4, 54, -3.4, 52, 3.4, -52, 3.4], { round: 1.2 });
        pen.rivets(MAT.ironPale.edge, [-44, 0, 0, 0, 44, 0], 1.0);
        pen.wire(MAT.namarTrim.mid, 1.5, [-46, 3, -54, 24, -38, 24, -46, 3]);
        pen.shape(MAT.namarSteel, [-58, 24, -34, 24, -38, 32, -54, 32], { round: 1.6 });
        if (flat < 0.65) pen.line(phase >= 2 ? NAMAR_ARC_HEX : FLARE_HEX, 1.8, [-54, 27, -38, 27], 0.9);
        pen.wire(MAT.namarSteel.mid, 1.6, [46, 3, 46, 16]);
        pen.shape(MAT.namarArc, [42, 16, 50, 16, 46, 25], { round: 0.7 });
      });
      pen.shape(MAT.namarSteel, [-20, -56, -12, -62, 12, -62, 20, -56, 18, -6, 12, 12, -12, 12, -18, -6], { round: 2.4 });
      for (const vy of [-44, -31, -18]) {
        pen.shape(MAT.ashIron, [-14, vy - 4, 14, vy - 4, 12, vy + 4, -12, vy + 4], { round: 1.0 });
        pen.line(phase >= 2 ? NAMAR_ARC_HEX : FLARE_HEX, 1.3, [-10, vy, 10, vy], 0.88);
      }
      pen.strap(FIGURE_HEX.brass, 3.0, [-18, -8, 18, -8]); pen.occlude(0, -12, 18, 6, 0.54); pen.occlude(0, -56, 16, 5, 0.56);
      if (flat < 0.5) arm(pen, farSide(MAT.namarSteel), MAT.namarTrim, 16, -48, 25 + m.wind * 3, -28 - m.wind * 4, -1, 8.6);
      else arm(pen, MAT.namarSteel, MAT.namarTrim, -14, -46, 10, -28, 1, 8.6);
      pen.at(2 + m.lean * 4, -74 + m.recoil * 1.6, m.lean * 0.12, () => {
        pen.shape(MAT.namarSteel, [-12, 6, -14, -14, -6, -25, 6, -25, 14, -14, 12, 6, 0, 10], { round: 2.0 });
        pen.shape(MAT.namarTrim, [-5, -23, 0, -34, 5, -23], { round: 0.8 });
        pen.shape(MAT.hollow, [-7, -14, 9, -14, 9, 1, -7, 1], { round: 0.8, edge: false });
        if (flat < 0.65) {
          pen.flat(phase === 3 ? NAMAR_ARC_HEX : FLARE_HEX, [-4, -11, -1, -11, -1, -2, -4, -2], 0.94);
          pen.flat(NAMAR_ARC_HEX, [3, -11, 6, -11, 6, -2, 3, -2], 0.94);
        }
      });
    });
  });
  if (flat > 0.35) pen.at(16, -4, 0.1, () => paintTribunalRod(pen, m, phase));
}

export const VOLTAIC_JUDGE_FIGURE: Figure<Act4BossLook> = {
  id: 'voltaic_judge', height: 136, radius: 42, pen: ASH_BOSS_PEN, glow: [], cell: ACT4_BOSS_CELL, body: paintVoltaicJudge,
  parts: [{
    id: 'tribunal_rod', facings: 12, turns: true, cell: ACT4_BOSS_PART_CELL, key: (look) => `p${look.phase}`, behind: UPWARDS,
    at: (m) => [10 + m.lean * 6 - m.wind * 5 + m.strike * 9, -74 + m.crouch * 0.9 + m.hurt * 3.5 - m.bob * 0.65],
    paint(pen, m, look) { pen.at(0, 0, -m.wind * 0.32 + m.strike * 0.16, () => { paintTribunalRod(pen, m, look.phase); arm(pen, MAT.namarSteel, MAT.namarTrim, -16, 4, 4 + m.strike * 4, 2, 1, 8.6); }); },
  }],
};

export const ACT4_ASH_FIGURES: Readonly<Record<Act4AshArchetype, Figure<Act4EnemyLook>>> = { harrier: ACT4_HARRIER_FIGURE, aegis_warden: ACT4_AEGIS_WARDEN_FIGURE };
export function isAct4AshArchetype(archetype: EnemyArchetype): archetype is Act4AshArchetype { return archetype === 'harrier' || archetype === 'aegis_warden'; }
