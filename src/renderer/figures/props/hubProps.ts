/** Pieces of the ships Amarra is made of. */
import { PROP_HEX } from '../../../data/visualPalette';
import { FLAME_GLOW, INK, IRON, IRON_DARK, WOOD, box, lantern, prop, slab, type PropLook } from './propKit';

/** Foot of a mast, sawn above a person's head, with its iron hoops, its ropes and a storm lantern. */
export const MAST = prop<PropLook>('mast', 104, FLAME_GLOW, (pen) => {
  box(pen, IRON_DARK, -19, 2, 38, 9, 6);
  pen.shape(WOOD, [-12, -7, -11, -92, -7, -98, 7, -98, 11, -92, 12, -7], { round: 1.6 });
  pen.oval(WOOD, 0, -96, 9, 4.4);
  pen.line(INK, 0.9, [-4, -96, 0, -94.4, 4, -96], 0.7);
  for (const y of [-20, -52, -84]) {
    slab(pen, IRON, -13, y, 26, 6, 0.8);
    pen.rivets(PROP_HEX.rim, [-9, y - 3, 0, y - 3, 9, y - 3], 1);
  }
  for (let i = 0; i < 5; i++) pen.line(PROP_HEX.sand, 3, [-13, -27 - i * 3.6, 13, -29 - i * 3.6]);
  pen.wire(PROP_HEX.iron, 2.2, [10, -76, 20, -79, 22, -70]);
  lantern(pen, 22, -51, true, 1.05);
});
