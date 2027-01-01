/** What lies on the floor with the line (`data/lineSoldiers.ts`): the litter somebody carries a body on and the roof that falls on Tres. Feet at y = 0. */
import { FIGURE_HEX, PROP_HEX } from '../../../data/visualPalette';
import { CANVAS_DARK, INK, IRON, STONE, STONE_DARK, WOOD_DARK, lighter, prop } from './propKit';

/** Two poles and a tarp, seen from above at three quarters. The body goes on top. */
export const LITTER_BED = prop<null>('line_litter', 22, [], (pen) => {
  pen.dot(FIGURE_HEX.ink, 0, 3, 34, 11, 0.45);
  pen.limb(WOOD_DARK, [-34, -9, 34, -9], 2.8, 2.6);
  pen.shape(CANVAS_DARK, [-27, -9, 27, -9, 26, 7, -26, 7], { round: 1.5 });
  pen.limb(WOOD_DARK, [-34, 7, 34, 7], 3, 2.8);
  for (const x of [-20, 0, 20]) pen.line(PROP_HEX.straw, 1.2, [x, -9, x + 1, 7], 0.5);
}, { width: 90, height: 50, originX: 45, originY: 30 });

export interface SlabLook {
  /** How far it is up, in quarters. */
  readonly up: 0 | 1 | 2 | 3 | 4;
}

/** A piece of the roof over the legs of somebody, with its iron out. It goes up by one end. */
export const ROOF_SLAB = prop<SlabLook>('line_roof', 40, [], (pen, _m, { up }) => {
  for (const [x, y, r] of [[-44, 9, 6], [46, 8, 7], [-30, 16, 4.6], [28, 17, 5.4], [54, -4, 4]] as const) pen.oval(STONE_DARK, x, y, r, r * 0.66);
  pen.at(-40, 8, -0.1 * up, () => {
    pen.shape(STONE_DARK, [0, 0, 6, -15, 78, -19, 86, -3, 80, 8, 4, 9], { round: 2 });
    pen.shape(STONE, [2, -6, 9, -20, 74, -25, 84, -9, 78, -1, 6, 2], { round: 2 });
    pen.line(INK, 1.2, [20, -20, 30, -12, 26, -2], 0.6);
    pen.line(INK, 1, [54, -23, 50, -13, 60, -4], 0.5);
    pen.line(lighter(STONE).light, 1, [12, -18, 70, -23], 0.45);
    for (const [x, y, dx, dy] of [[82, -12, 15, -5], [83, -7, 12, 4], [6, -16, -12, -8]] as const) pen.wire(IRON.mid, 2, [x, y, x + dx * 0.6, y + dy * 0.4, x + dx, y + dy]);
  });
}, { width: 160, height: 110, originX: 76, originY: 78 });
