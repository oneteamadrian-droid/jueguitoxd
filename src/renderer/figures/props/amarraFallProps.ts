/** The passage of the north house of Amarra: nailed shut, and later open from the inside. */
import { BLOOD_DARK_HEX, PROP_HEX } from '../../../data/visualPalette';
import { material } from '../figureKit';
import { HOLE, INK, IRON, prop, slab } from './propKit';

export interface PassageLook {
  readonly open: boolean;
  /** Somebody is hitting it. */
  readonly pounded: boolean;
  readonly covered: boolean;
}

const PLANK = material(PROP_HEX.wood, 'rust', 0.9);
const DOOR = material(PROP_HEX.woodDark, 'rust', 0.9);

export const NORTH_PASSAGE_DOOR = prop<PassageLook>('amarra_passage', 62, [], (pen, m, { open, pounded, covered }) => {
  const jolt = pounded ? Math.abs(Math.sin(m.t * Math.PI * 4)) * 1.8 : 0;
  slab(pen, IRON, -23, 0, 46, 58, 3);
  pen.shape(HOLE, [-18, -2, -18, -52, 18, -52, 18, -2], { round: 2 });
  if (open) {
    pen.shape(DOOR, [-18, -2, -18, -50, -31, -45, -33, 4], { round: 1 });
    pen.at(17, 3, 0.2, () => slab(pen, PLANK, -17, 3, 34, 7, 1));
    pen.at(-6, 9, -0.35, () => slab(pen, PLANK, -15, 3, 30, 7, 1));
    if (!covered) for (const [x, y] of [[4, 4], [12, 11], [20, 17]] as const) pen.dot(BLOOD_DARK_HEX, x, y, 5, 2.4, 0.7);
    return;
  }
  slab(pen, DOOR, -18 + jolt * 0.4, -2, 36, 50, 1);
  for (const x of [-7, 5]) pen.line(INK, 1, [x + jolt * 0.4, -51, x + jolt * 0.4, -4], 0.7);
  for (const [y, a] of [[-42, 0.12], [-27, -0.16], [-12, 0.08]] as const) {
    pen.at(0, y + jolt, a, () => {
      slab(pen, PLANK, -27, 4, 54, 8, 1);
      for (const x of [-23, 22]) pen.dot(PROP_HEX.rim, x, 0, 1.5, 1.5);
    });
  }
  if (!covered) {
    pen.dot(BLOOD_DARK_HEX, 2, 0, 15, 3, 0.75);
    for (const x of [-6, -2, 2]) pen.line(BLOOD_DARK_HEX, 1.5, [x, -22, x + 1, -13], 0.8);
  }
}, { width: 100, height: 96, originX: 50, originY: 74 });
