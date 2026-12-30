/**
 * Painted Act 5 (El Trono del Fin) cast (`VISUAL_BIBLE.md`, `SENSACION.md`).
 * Palette: clean domestic warm white, dark wool, aged bronze/brass, and dark-saline cord
 * (`visualPalette.ts` only — zero hardcoded hex, zero glow, zero danger hues, `clipped === 0`).
 */
import { ACT1_LAMP_AMBER_HEX, FIGURE_HEX, MUZZLE_WARM_WHITE_HEX } from '../../data/visualPalette';
import { drawFigure, FIGURE_HEAVY_CELL, PART_CELL, type Figure } from '../atlas/figureBodies';
import { drawAnchoredShadow } from '../depth/depth25DMetrics';
import { LIVING_PEN, painOf } from './allyFigures';
import { mixHex } from './figureColor';
import { material, type Pen } from './figureKit';
import { arm, boot, face, farSide, leg, pouch } from './figureParts';
import { type FigurePose, type Motion } from './figurePose';

export interface MargaSolerLook { readonly braced: boolean; readonly doorwayGuard: boolean; }
export interface MargaSolerDrawOpts {
  readonly facing?: number; readonly pose?: FigurePose; readonly scale?: number;
  readonly braced?: boolean; readonly doorwayGuard?: boolean;
}

export const margaSolerLookKey = (look: MargaSolerLook): string =>
  `act5:marga_soler:${look.braced ? 'braced' : 'poised'}:${look.doorwayGuard ? 'door' : 'table'}`;

const WARM_WHITE_HEX = mixHex(MUZZLE_WARM_WHITE_HEX, FIGURE_HEX.nameRim, 0.35);
const HONOR_PLATE_HEX = mixHex(FIGURE_HEX.heroPlateLight, WARM_WHITE_HEX, 0.35);
const HONOR_TRIM_HEX = mixHex(FIGURE_HEX.brass, ACT1_LAMP_AMBER_HEX, 0.38);

const MAT = {
  warmWhite: material(WARM_WHITE_HEX, 'cloth', 0.55),
  brass: material(FIGURE_HEX.brass, 'metal', 0.95),
  honorPlate: material(HONOR_PLATE_HEX, 'metal', 0.9),
  honorSteel: material(FIGURE_HEX.heroSuit, 'metal', 0.95),
  ironDark: material(FIGURE_HEX.noiseSteelDark, 'metal', 0.95),
  leather: material(FIGURE_HEX.leather, 'cloth', 0.88),
  skinPale: material(FIGURE_HEX.skinPale, null, 0.74),
  hairAsh: material(FIGURE_HEX.hairAsh, null, 0.92),
} as const;

const UPWARDS = (facing: number): boolean => Math.sin(facing) < -0.35;
const swayOf = (m: Motion): number => m.breath * 0.7 + Math.sin(m.step) * 1.9 * m.stride;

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
