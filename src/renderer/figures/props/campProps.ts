/** What the soldiers of the front set up: tents, radios, crates, lamps and the graves of their own. */
import type { FurnaceFate } from '../../../data/furnace';
import { FIGURE_HEX, PROP_GLOW_HEX, PROP_HEX } from '../../../data/visualPalette';
import { BRASS, BRICK, CANVAS, CANVAS_DARK, CLOTH, COPPER, FLAME_GLOW, HOLE, INK, IRON, IRON_DARK, OLIVE, PAPER, RUST, STONE_DARK, WOOD, WOOD_DARK, box, crate, flame, lantern, prop, sandbags, shell, slab, type PropLook } from './propKit';

/** Ridge tent with its bedroll, a fire with a kettle on a tripod, and a crate to sit on. */
export const CAMP = prop<PropLook>('camp', 84, FLAME_GLOW, (pen, m) => {
  pen.wire(PROP_HEX.sand, 0.8, [-60, -62, -90, -8]);
  pen.wire(PROP_HEX.sand, 0.8, [30, -62, 60, -14]);
  pen.shape(CANVAS_DARK, [-60, -66, 28, -66, 46, -14, -20, -14], { round: 2 });
  pen.shape(CANVAS, [-60, -66, 28, -66, 12, -8, -82, -8], { round: 2 });
  for (const x of [-40, -18, 4]) pen.line(INK, 0.9, [x, -65, x - 21, -9], 0.35);
  pen.strap(PROP_HEX.canvasDark, 2.2, [-60, -65, 28, -65]);
  // The flap is tied open: a bedroll and a lamp inside.
  pen.shape(HOLE, [-34, -52, -10, -8, -58, -8], { round: 1, edge: false });
  pen.soft(OLIVE, [-50, -16, -20, -16, -18, -8, -52, -8]);
  pen.line(PROP_HEX.paper, 1, [-48, -12, -22, -12], 0.4);
  pen.shape(CANVAS, [-34, -53, -52, -30, -60, -8, -66, -8, -50, -40], { round: 1.5 });
  crate(pen, 52, 0, 26, 15, 9);
  pen.soft(CANVAS, [54, -23, 76, -23, 77, -17, 53, -17]);
  // Fire inside a ring of stones.
  for (const [x, y] of [[8, -6], [16, -9], [28, -9], [36, -6]] as const) pen.oval(STONE_DARK, x, y, 5, 3.6);
  pen.limb(WOOD_DARK, [12, 0, 33, -8], 5, 4);
  pen.limb(WOOD_DARK, [33, 0, 11, -8], 5, 4);
  flame(pen, 22, -5, 19, m);
  for (const [x, y] of [[4, 0], [13, 4], [23, 5], [33, 4], [41, 0]] as const) pen.oval(STONE_DARK, x, y, 5.4, 4);
  pen.wire(PROP_HEX.iron, 1.6, [0, 2, 22, -40]);
  pen.wire(PROP_HEX.iron, 1.6, [45, 2, 22, -40]);
  pen.wire(PROP_HEX.iron, 0.9, [22, -40, 22, -33]);
  pen.soft(IRON_DARK, [15, -33, 29, -33, 31, -24, 22, -21, 13, -24]);
}, { width: 220, height: 170, originX: 110, originY: 110 });

/** Brick forge with its chimney and an anvil on a stump. */
export const FORGE = prop<PropLook & { readonly fire?: FurnaceFate }>('forge', 92, [...FLAME_GLOW, PROP_GLOW_HEX.brine], (pen, m, { fire }) => {
  slab(pen, BRICK, -44, -44, 24, 46, 1);
  slab(pen, IRON_DARK, -47, -88, 30, 5, 1);
  box(pen, BRICK, -56, 0, 62, 42, 12);
  for (const y of [-9, -18, -27, -36]) pen.line(INK, 0.8, [-55, y, 5, y], 0.55);
  for (const [x, y] of [[-46, -4], [-6, -4], [-50, -13], [-2, -13], [-46, -22], [-4, -22], [-48, -32], [-4, -32]] as const) pen.line(INK, 0.8, [x, y - 4, x, y + 4], 0.5);
  pen.shape(HOLE, [-44, -4, -44, -22, -34, -31, -16, -31, -8, -22, -8, -4], { round: 3, edge: false });
  if (fire === 'doused') {
    // Ash, and the hammer on it.
    pen.soft(STONE_DARK, [-42, -5, -36, -11, -26, -13, -15, -10, -10, -5]);
    for (const [x, y] of [[-34, -8], [-24, -10], [-17, -7]] as const) pen.dot(PROP_HEX.linenShade, x, y, 3, 1.4, 0.5);
  } else if (fire === 'rekindled') {
    // A pipe of brine that glows, and no flame.
    pen.flat(PROP_GLOW_HEX.brine, [-41, -7, -41, -12, -11, -12, -11, -7], 0.95);
    pen.flat(PROP_GLOW_HEX.brine, [-38, -17, -37, -20 - m.breath, -15, -20 - m.breath, -14, -17], 0.7);
    pen.limb(COPPER, [-42, -14.5, -10, -14.5], 3.4, 3.4);
  } else if (fire === 'burning') {
    flame(pen, -33, -5, 21, m);
    flame(pen, -18, -5, 22, m);
    flame(pen, -26, -5, 29, m);
  } else flame(pen, -26, -5, 22, m);
  pen.strap(PROP_HEX.iron, 3, [-46, -4, -6, -4]);
  // Bellows on the side.
  pen.soft(CLOTH, [-74, -22, -58, -28, -56, -12, -73, -10]);
  pen.wire(PROP_HEX.wood, 2, [-76, -24, -88, -34]);
  slab(pen, WOOD_DARK, 26, 2, 26, 17, 3);
  pen.shape(IRON, [16, -34, 62, -34, 54, -26, 46, -24, 48, -16, 30, -16, 32, -24, 26, -26], { round: 1.4 });
  pen.limb(WOOD, [40, -40, 58, -46], 3, 3);
  slab(pen, IRON_DARK, 33, -35, 9, 9, 1);
}, { width: 200, height: 160, originX: 100, originY: 112 });

/** Field radio on two crates, with its aerial, its handset and the cable on a drum. */
export const RADIO = prop<PropLook>('radio', 104, [PROP_GLOW_HEX.flame, PROP_GLOW_HEX.ready], (pen) => {
  pen.wire(PROP_HEX.iron, 1.6, [22, -40, 27, -102]);
  pen.wire(PROP_HEX.iron, 0.8, [27, -100, 48, -4]);
  pen.wire(PROP_HEX.iron, 0.8, [19, -86, 34, -88]);
  crate(pen, -34, 0, 62, 19, 10);
  box(pen, OLIVE, -27, -22, 48, 28, 7);
  pen.shape(IRON_DARK, [-24, -47, 18, -47, 18, -25, -24, -25], { round: 1 });
  pen.flat(PROP_GLOW_HEX.flame, [-20, -44, -4, -44, -4, -38, -20, -38]);
  pen.line(INK, 0.8, [-13, -44, -10, -38]);
  for (const [x, y] of [[-17, -31], [-8, -31], [4, -31], [13, -31]] as const) {
    pen.oval(BRASS, x, y, 3, 3, 0.8);
    pen.line(INK, 0.8, [x, y, x + 1, y - 2.6]);
  }
  pen.dot(PROP_GLOW_HEX.ready, 5, -42, 1.7);
  for (const x of [9, 12, 15]) pen.line(INK, 1, [x, -44, x, -38], 0.8);
  pen.wire(PROP_HEX.ironDark, 1.4, [21, -34, 31, -24, 34, -28]);
  pen.limb(IRON_DARK, [31, -33, 36, -23], 5, 5);
  // Cable drum on the floor.
  pen.oval(WOOD_DARK, -48, -9, 11, 11);
  pen.oval(COPPER, -48, -9, 7, 7);
  pen.dot(INK, -48, -9, 2.2);
  pen.wire(PROP_HEX.ironDark, 1.2, [-40, -2, -34, 3, -20, 3, -14, -2]);
}, { width: 150, height: 160, originX: 75, originY: 118 });

/** Crossroads post: two boards and a lamp that somebody keeps lit. */
export const SIGNPOST = prop<PropLook>('signpost', 84, FLAME_GLOW, (pen) => {
  slab(pen, WOOD, -3.5, 0, 7, 80, 1);
  for (const [y, d, l] of [[-64, 1, 40], [-47, -1, 34]] as const) {
    pen.shape(WOOD, d > 0 ? [-8, y - 7, l - 6, y - 7, l, y, l - 6, y + 7, -8, y + 7] : [8, y - 7, 6 - l, y - 7, -l, y, 6 - l, y + 7, 8, y + 7], { round: 0.8 });
    pen.line(FIGURE_HEX.noiseBone, 1.8, d > 0 ? [0, y - 1, 22, y - 1] : [-22, y - 1, 0, y - 1], 0.8);
    pen.line(FIGURE_HEX.noiseBone, 1.2, d > 0 ? [0, y + 3, 14, y + 3] : [-14, y + 3, 0, y + 3], 0.6);
  }
  pen.wire(PROP_HEX.iron, 1.6, [0, -78, 14, -82, 18, -78]);
  lantern(pen, 18, -57, true, 1.05);
  for (const [x, y, r] of [[-9, 0, 6], [7, 1, 7], [-1, 4, 5]] as const) pen.oval(STONE_DARK, x, y, r, r * 0.7);
}, { width: 110, height: 120, originX: 55, originY: 98 });

/** Ammunition box with its lid thrown back, and what is left inside. */
export const SUPPLY_CRATE = prop<PropLook>('supply', 40, [], (pen, _m, { used }) => {
  pen.shape(WOOD_DARK, [-25, -40, 25, -40, 28, -24, -28, -24], { round: 1 });
  pen.shape(HOLE, [-26, -28, 26, -28, 28, -20, -28, -20], { round: 0.6, edge: false });
  if (!used) {
    for (const x of [-19, -11, -3]) shell(pen, x, -18, 18, 6.6);
    pen.soft(PAPER, [4, -27, 22, -28, 23, -19, 4, -19]);
    pen.line(FIGURE_HEX.bloodOld, 2, [13, -27, 13, -20]);
  }
  slab(pen, WOOD, -29, 0, 58, 20, 1);
  pen.line(INK, 0.9, [-28, -10, 28, -10], 0.7);
  for (const x of [-24, 19]) slab(pen, IRON_DARK, x, 0, 5, 20, 0.3);
  pen.flat(PROP_HEX.paper, [-10, -16, 10, -16, 10, -5, -10, -5], 0.55);
  pen.line(INK, 1.2, [-7, -10.5, 7, -10.5], 0.7);
});

/** The same box, badly closed: a wire runs from the lid to a grenade that nobody should touch in a hurry. */
export const TRAPPED_CRATE = prop<PropLook>('trapped', 40, [PROP_GLOW_HEX.shut], (pen, _m, { used }) => {
  crate(pen, -30, 0, 56, 22, 12);
  if (used) {
    pen.shape(HOLE, [-22, -33, 18, -33, 20, -23, -24, -23], { round: 0.6, edge: false });
    return;
  }
  pen.shape(WOOD_DARK, [-30, -40, 24, -35, 27, -31, -31, -35], { round: 0.8 });
  pen.flat(PROP_HEX.drum, [-10, -17, 6, -17, -2, -5], 0.9);
  pen.line(PROP_HEX.paper, 1.4, [-2, -14, -2, -10]);
  pen.wire(PROP_HEX.shell, 0.8, [20, -34, 38, -14]);
  pen.soft(OLIVE, [33, -13, 43, -13, 44, -2, 38, 0, 32, -2]);
  slab(pen, IRON, 35.5, -12, 5, 5, 0.8);
  pen.dot(PROP_GLOW_HEX.shut, 38, -19, 1.6);
});

/** Electrical box on a post, with its knife switch and the cables that leave for the guns. */
export const BREAKER = prop<PropLook>('breaker', 72, [PROP_GLOW_HEX.ready, PROP_GLOW_HEX.shut], (pen, _m, { used }) => {
  for (const x of [-10, -3, 4]) pen.wire(PROP_HEX.ironDark, 2, [x, -20, x - 6, -4, x - 16 - x, 3, -40, 5 + x * 0.3]);
  slab(pen, IRON_DARK, 8, 0, 6, 24, 0.6);
  slab(pen, IRON_DARK, -16, 0, 6, 24, 0.6);
  box(pen, IRON, -22, -18, 42, 46, 6);
  pen.shape(IRON_DARK, [-18, -60, 16, -60, 16, -23, -18, -23], { round: 1 });
  pen.flat(PROP_HEX.yellow, [-15, -29, -6, -29, -10.5, -37], 0.95);
  pen.line(INK, 1.2, [-10.5, -35, -11.5, -32, -9.5, -32, -10.5, -30]);
  for (const x of [-2, 8]) {
    slab(pen, COPPER, x, -50, 4, 6, 0.4);
    slab(pen, COPPER, x, -28, 4, 6, 0.4);
  }
  const tip = used ? -30 : -58;
  pen.limb(BRASS, [0, -42, 0, tip + 4], 2.6, 2.6);
  pen.limb(BRASS, [10, -42, 10, tip + 4], 2.6, 2.6);
  slab(pen, CLOTH, -4, tip + 6, 18, 6, 2);
  pen.dot(used ? PROP_GLOW_HEX.shut : PROP_GLOW_HEX.ready, -10.5, -52, 3);
  pen.rivets(FIGURE_HEX.noiseBone, [-19.5, -61, 17.5, -61, -19.5, -21, 17.5, -21], 0.9);
}, { width: 120, height: 110, originX: 60, originY: 86 });

/** Bulkhead door in its frame. Ajar once somebody opened it. */
export const DOOR = prop<PropLook>('door', 80, [PROP_GLOW_HEX.shut, PROP_GLOW_HEX.ready], (pen, _m, { used }) => {
  slab(pen, STONE_DARK, -34, 0, 68, 76, 2);
  slab(pen, IRON_DARK, -26, 0, 52, 68, 2);
  if (used) {
    pen.shape(HOLE, [-21, -63, 21, -63, 21, 0, -21, 0], { round: 1, edge: false });
    pen.shape(IRON, [-21, -63, -6, -58, -6, 5, -21, 0], { round: 0.8 });
    pen.dot(PROP_HEX.shell, -9, -28, 1.8);
  } else {
    slab(pen, IRON, -21, 0, 42, 63, 1);
    slab(pen, IRON_DARK, -14, -36, 28, 18, 1.4);
    for (const x of [-7, 0, 7]) pen.line(INK, 1.4, [x, -53, x, -37]);
    pen.oval(RUST, 0, -20, 8, 8);
    pen.oval(IRON, 0, -20, 4.6, 4.6);
    pen.line(FIGURE_HEX.noiseBone, 1.6, [-8, -20, 8, -20]);
    pen.line(FIGURE_HEX.noiseBone, 1.6, [0, -28, 0, -12]);
    pen.rivets(FIGURE_HEX.noiseBone, [-17, -59, 17, -59, -17, -5, 17, -5, -17, -32, 17, -32], 1);
  }
  pen.dot(used ? PROP_GLOW_HEX.ready : PROP_GLOW_HEX.shut, 0, -71.6, 2.6, 1.9);
});

/** Milestone post: a helmet on top and a name plate nailed to the wood. */
export const MEMORIAL_POST = prop<PropLook>('post', 72, FLAME_GLOW, (pen) => {
  slab(pen, WOOD_DARK, -4, 0, 8, 58, 1);
  pen.shape(WOOD, [-22, -44, 22, -46, 22, -34, -22, -32], { round: 0.8 });
  slab(pen, BRASS, -13, -34, 26, 9, 0.6);
  pen.line(INK, 1, [-10, -40, 10, -40], 0.8);
  pen.line(INK, 1, [-7, -37, 7, -37], 0.6);
  pen.soft(OLIVE, [-15, -56, -12, -68, 0, -72, 12, -68, 15, -56, 0, -53]);
  pen.line(INK, 1, [-13, -57, 13, -57], 0.6);
  for (const [x, y, r] of [[-13, 1, 7], [12, 1, 8], [0, 4, 7]] as const) pen.oval(STONE_DARK, x, y, r, r * 0.7);
  lantern(pen, 27, 4, true, 0.9);
});

/** Rifles planted by the bayonet, each with the helmet of the one who carried it. */
export const FALLEN_RIFLES = prop<PropLook>('rifles', 62, FLAME_GLOW, (pen) => {
  for (const [x, y, lean] of [[-42, -6, -3], [0, -10, 1], [42, -6, 4], [-21, 2, -1], [22, 2, 2]] as const) {
    pen.oval(STONE_DARK, x, y, 9, 4);
    pen.limb(IRON_DARK, [x, y, x + lean * 0.5, y - 26], 2.4, 3);
    pen.limb(WOOD, [x + lean * 0.4, y - 20, x + lean, y - 46], 4, 6);
    pen.soft(OLIVE, [x + lean - 10, y - 42, x + lean - 7, y - 51, x + lean, y - 54, x + lean + 7, y - 51, x + lean + 10, y - 42, x + lean, y - 40]);
    pen.wire(PROP_HEX.shell, 0.8, [x + lean, y - 38, x + lean + 3, y - 28]);
  }
  lantern(pen, 0, 7, true, 0.85);
});

/** Long table with maps, mugs and one empty chair. */
export const TABLE = prop<PropLook>('table', 54, FLAME_GLOW, (pen) => {
  for (const x of [-46, 38]) {
    slab(pen, WOOD_DARK, x, -20, 8, 30, 1);
    slab(pen, WOOD_DARK, x - 2, -18, 14, 5, 1);
  }
  for (const x of [-50, 44]) slab(pen, WOOD_DARK, x, 4, 6, 26, 0.6);
  pen.shape(WOOD, [-54, -40, 54, -40, 60, -20, -60, -20], { round: 1 });
  for (const y of [-34, -27]) pen.line(INK, 0.8, [-56, y, 56, y], 0.5);
  slab(pen, WOOD_DARK, -60, -14, 120, 6, 0.8);
  pen.shape(PAPER, [-26, -38, 14, -37, 16, -24, -29, -25], { round: 0.6 });
  pen.line(PROP_HEX.drum, 1.2, [-20, -34, -8, -30, 4, -33, 10, -27], 0.8);
  pen.line(PROP_HEX.iron, 0.8, [-22, -28, 8, -28], 0.6);
  for (const x of [-44, 30]) slab(pen, IRON, x, -26, 7, 8, 1);
  lantern(pen, 44, -25, true, 0.9);
}, { width: 150, height: 100, originX: 75, originY: 70 });

/** Reading lamp on a little round table with a cloth. */
export const TABLE_LAMP = prop<PropLook>('table_lamp', 66, FLAME_GLOW, (pen) => {
  slab(pen, WOOD_DARK, -3, 2, 6, 26, 0.6);
  pen.soft(CLOTH, [-26, -30, 26, -30, 30, -14, 18, -10, 8, -14, -4, -9, -16, -14, -30, -12]);
  pen.oval(CLOTH, 0, -30, 27, 7);
  slab(pen, BRASS, -2, -30, 4, 16, 0.6);
  pen.oval(BRASS, 0, -30, 8, 2.6);
  pen.shape(PAPER, [-9, -64, 9, -64, 17, -45, -17, -45], { round: 1.4 });
  pen.flat(PROP_GLOW_HEX.flame, [-8, -62, 8, -62, 15, -46, -15, -46], 0.9);
  pen.flat(PROP_GLOW_HEX.flameCore, [-5, -54, 5, -54, 9, -46.6, -9, -46.6]);
  pen.soft(PAPER, [-20, -33, -10, -35, -8, -31, -18, -29], 0.7);
});

/** Lamp for the open: concrete foot, pole and a shaded lamp. */
export const LAMP_POST = prop<PropLook>('lamp_post', 88, FLAME_GLOW, (pen) => {
  box(pen, STONE_DARK, -9, 2, 18, 8, 4);
  slab(pen, IRON, -2.4, -8, 4.8, 74, 0.6);
  pen.wire(PROP_HEX.iron, 2.2, [0, -80, 5, -86, 14, -86]);
  pen.wire(PROP_HEX.ironDark, 1, [-2, -76, -6, -44, -3, -12]);
  pen.shape(IRON_DARK, [9, -87, 19, -87, 25, -76, 3, -76], { round: 1.4 });
  pen.flat(PROP_GLOW_HEX.flame, [5, -76.4, 23, -76.4, 20, -71, 8, -71]);
  pen.dot(PROP_GLOW_HEX.flameCore, 14, -74, 4.4, 2.2);
}, { width: 70, height: 116, originX: 30, originY: 98 });

/** The lantern somebody left on the floor beside something worth finding. */
export const FLOOR_LANTERN = prop<PropLook>('floor_lantern', 22, FLAME_GLOW, (pen) => lantern(pen, 0, 0, true, 1.1), { width: 40, height: 50, originX: 20, originY: 36 });

/** Lamp on a wall, under its iron hood. */
export const WALL_LAMP = prop<PropLook>('wall_lamp', 26, FLAME_GLOW, (pen) => {
  slab(pen, IRON_DARK, -5, 0, 10, 24, 1);
  pen.shape(IRON, [-7, -24, 7, -24, 12, -15, -12, -15], { round: 1.2 });
  pen.flat(PROP_GLOW_HEX.flame, [-8, -15, 8, -15, 6, -6, -6, -6]);
  pen.dot(PROP_GLOW_HEX.flameCore, 0, -11, 3.4, 2.6);
}, { width: 50, height: 50, originX: 25, originY: 36 });

/** Bags stacked two high. */
export const SANDBAGS = prop<PropLook>('sandbags', 26, [], (pen) => {
  sandbags(pen, -31, -9, 4);
  sandbags(pen, -24, -17, 3);
  sandbags(pen, -32, 0, 4);
});
