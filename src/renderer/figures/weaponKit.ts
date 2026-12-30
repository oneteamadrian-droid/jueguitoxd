/** Stuff and pieces shared by the painted weapons. A weapon points along +X; the near hand holds it around (8, 2). */
import { FIGURE_HEX, PROP_GLOW_HEX, PROP_HEX } from '../../data/visualPalette';
import { mixHex } from './figureColor';
import { material, type Material, type Pen } from './figureKit';

/** Darkest line of a weapon: slots, bores and seams. */
export const BORE = FIGURE_HEX.heroVoid;

export const STUFF = {
  steel: material(FIGURE_HEX.noiseSteelPale, 'metal', 0.95),
  pale: material(FIGURE_HEX.heroGlove, 'metal', 0.95),
  dark: material(PROP_HEX.iron, 'metal', 0.9),
  black: material(PROP_HEX.ironDark, 'metal', 0.8),
  wood: material(PROP_HEX.wood, 'cloth', 0.9),
  darkWood: material(PROP_HEX.woodDark, 'cloth', 0.9),
  brass: material(FIGURE_HEX.brass, 'metal', 0.9),
  copper: material(PROP_HEX.copper, 'metal', 0.9),
  rust: material(FIGURE_HEX.noiseRust, 'metal', 1),
  red: material(PROP_HEX.drum, 'metal', 0.9),
  olive: material(PROP_HEX.olive, 'metal', 0.9),
  leather: material(FIGURE_HEX.leather, 'cloth', 0.8),
  pennant: material(PROP_HEX.cloth, 'cloth', 0.9),
  bone: material(FIGURE_HEX.bandage, null, 0.9),
  porcelain: material(PROP_HEX.linen, null, 0.9),
  glass: material(PROP_HEX.glass, null, 1),
  frost: material(mixHex(PROP_HEX.glass, FIGURE_HEX.nameRim, 0.5), null, 0.9),
} satisfies Record<string, Material>;

export const GLOW = PROP_GLOW_HEX;

/** Tube along X, with its bore when it is open. */
export function tube(pen: Pen, m: Material, x0: number, x1: number, y: number, r: number, open = false): void {
  pen.shape(m, [x0, y - r, x1, y - r, x1, y + r, x0, y + r], { round: Math.min(1, r * 0.5) });
  if (open) pen.dot(BORE, x1 - 0.5, y, 0.9, r * 0.66);
}

/** Box along X. */
export function block(pen: Pen, m: Material, x0: number, y0: number, x1: number, y1: number, round = 1): void {
  pen.shape(m, [x0, y0, x1, y0, x1, y1, x0, y1], { round });
}

/** Ring around a tube. */
export function ring(pen: Pen, m: Material, x: number, y: number, r: number, width = 2.2): void {
  pen.shape(m, [x, y - r, x + width, y - r, x + width, y + r, x, y + r], { round: 0.5 });
}

/** Shoulder stock with its butt plate, from the receiver to the back. */
export function stock(pen: Pen, m: Material, x: number, y: number, long = 12, drop = 4): void {
  pen.shape(m, [x, y - 2.6, x, y + 2.4, x - long * 0.5, y + 3.4, x - long, y + drop + 3.6, x - long - 0.6, y - 1.2, x - long * 0.45, y - 1], { round: 1.4 });
  pen.shape(STUFF.black, [x - long - 0.8, y - 1.6, x - long + 1.2, y - 1.4, x - long + 1.2, y + drop + 3.8, x - long - 0.6, y + drop + 4], { round: 0.5 });
}

/** Pistol grip under the receiver. */
export function grip(pen: Pen, m: Material, x: number, y: number): void {
  pen.shape(m, [x, y, x + 4.4, y, x + 2.4, y + 7, x - 2.2, y + 6.4], { round: 1 });
}

/** Bolts, slots or cooling holes in a row. */
export function row(pen: Pen, from: number, to: number, step: number, y: number, r = 0.8, color: string = BORE): void {
  for (let x = from; x <= to + 0.01; x += step) pen.dot(color, x, y, r);
}
