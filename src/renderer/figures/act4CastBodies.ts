/**
 * Painted Act 4 (Territorio de las Cenizas) cast and remaining legacy enemy archetypes (`VISUAL_BIBLE.md`, `SENSACION.md`).
 * Palette: ash & mud base + restrained signal-flare vermilion (`visualPalette.ts` — zero hardcoded hex, zero glow, zero danger hues).
 */
import type { EnemyArchetype } from '../../core/types';
import { ACT1_LAMP_HOT_HEX, AMMO_EXPLOSIVE_HEX, AMMO_HEAVY_HEX, FIGURE_HEX, getPalette } from '../../data/visualPalette';
import { drawFigure, FIGURE_HEAVY_CELL, PART_CELL, PART_LONG_CELL, type Figure } from '../atlas/figureBodies';
import { drawAnchoredShadow } from '../depth/depth25DMetrics';
import { LIVING_PEN, painOf } from './allyFigures';
import { mixHex } from './figureColor';
import { material, type Pen, type PenStyle } from './figureKit';
import { arm, boot, face, farSide, leg, orbitOf, pouch, ragged, slabCorners } from './figureParts';
import { type FigurePose, type Motion } from './figurePose';

export type Act4AshArchetype = 'harrier' | 'aegis_warden';
export interface GoranLealLook { readonly braced: boolean; readonly collarUp: boolean; }
export interface Act4EnemyLook { readonly archetype: Act4AshArchetype; readonly charged: boolean; }
export interface GoranLealDrawOpts { readonly facing?: number; readonly pose?: FigurePose; readonly scale?: number; readonly braced?: boolean; readonly collarUp?: boolean; readonly unarmed?: boolean; }

export const goranLealLookKey = (look: GoranLealLook): string => `act4:goran_leal:${look.braced ? 'braced' : 'weary'}:${look.collarUp ? 'hood' : 'open'}`;
export const act4EnemyLookKey = (look: Act4EnemyLook): string => `act4:${look.archetype}:${look.charged ? 'charged' : 'calm'}`;

const LAVA = getPalette('lava');
const ASH_HEX = mixHex(FIGURE_HEX.noiseSteelPale, FIGURE_HEX.hairAsh, 0.52);
const MUD_HEX = mixHex(FIGURE_HEX.noiseCoatBrown, FIGURE_HEX.noiseRustDark, 0.45);
const FLARE_HEX = mixHex(AMMO_EXPLOSIVE_HEX, LAVA.construct, 0.32);
const FLARE_HOT_HEX = mixHex(AMMO_HEAVY_HEX, ACT1_LAMP_HOT_HEX, 0.46);

const ASH_PEN: PenStyle = { rim: mixHex(FIGURE_HEX.noiseRim, FLARE_HEX, 0.2), ink: FIGURE_HEX.ink, rimWidth: 1.5, inkWidth: 1.2, rimShade: 0.48 };

const MAT = {
  ash: material(ASH_HEX, 'cloth', 0.78),
  ashIron: material(mixHex(FIGURE_HEX.noiseSteel, ASH_HEX, 0.35), 'metal', 0.96),
  ironDark: material(FIGURE_HEX.noiseSteelDark, 'metal', 0.95),
  ironPale: material(FIGURE_HEX.noiseSteelPale, 'metal', 0.92),
  mud: material(MUD_HEX, 'cloth', 0.88),
  deserterCoat: material(mixHex(FIGURE_HEX.noiseCoatBrown, FIGURE_HEX.reyesCoat, 0.38), 'cloth', 0.82),
  trenchHem: material(mixHex(MUD_HEX, FIGURE_HEX.noiseCoat, 0.5), 'cloth', 0.9),
  trousers: material(FIGURE_HEX.reyesTrousers, 'cloth', 0.82),
  leather: material(FIGURE_HEX.leather, 'cloth', 0.9),
  brass: material(FIGURE_HEX.brass, 'metal', 0.95),
  bandage: material(FIGURE_HEX.bandage, 'cloth', 0.7),
  hollow: material(FIGURE_HEX.hollow, null, 0.2),
  skinWarm: material(FIGURE_HEX.skinWarm, null, 0.8),
  hairGrey: material(FIGURE_HEX.hairGrey, null, 0.92),
} as const;

const UPWARDS = (facing: number): boolean => Math.sin(facing) < -0.35;
const swayOf = (m: Motion): number => m.breath * 0.72 + Math.sin(m.step) * 2.0 * m.stride;

function ashPairLegs(pen: Pen, m: Motion, hipY: number, hipX: number, footX: number, w: number, reach: number, bootSize: number, bend: 1 | -1 = 1): void {
  leg(pen, m, 1, MAT.mud, MAT.ironDark, { hipX: -hipX, hipY, footX: -footX, width: w, reach, bootSize, bend });
  leg(pen, m, 0, MAT.mud, MAT.ironDark, { hipX, hipY: hipY + 0.5, footX, width: w + 0.4, reach, bootSize: bootSize + 0.05, bend });
}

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
    state: { pose: opts.pose ?? 'idle', clock }, facing: opts.facing ?? 0, radius: GORAN_LEAL_FIGURE.radius, x, y, scaleX: scale, scaleY: scale, flash: 0, bare: opts.unarmed,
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

export const ACT4_ASH_FIGURES: Readonly<Record<Act4AshArchetype, Figure<Act4EnemyLook>>> = { harrier: ACT4_HARRIER_FIGURE, aegis_warden: ACT4_AEGIS_WARDEN_FIGURE };
export function isAct4AshArchetype(archetype: EnemyArchetype): archetype is Act4AshArchetype { return archetype === 'harrier' || archetype === 'aegis_warden'; }
