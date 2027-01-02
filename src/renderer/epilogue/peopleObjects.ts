/** Painted objects used by `peoplePlates.ts`. Feet at y = 0, up is negative; every prop id starts with `plate_`. */
import { ACT1_LAMP_HOT_HEX, BLOOD_MID_HEX, FIGURE_HEX, PROP_GLOW_HEX, PROP_HEX } from '../../data/visualPalette';
import { mixHex } from '../figures/figureColor';
import { material } from '../figures/figureKit';
import {
  boards, box, BRASS, BRICK, CANVAS, CLOTH, COPPER, crate, FLAME_GLOW, HOLE, INK, IRON, IRON_DARK, lantern, lighter,
  OLIVE, PAPER, prop, SAND, slab, STONE_DARK, WOOD, WOOD_DARK,
} from '../figures/props/propKit';

const SLATE = material(mixHex(FIGURE_HEX.noiseSteelDark, FIGURE_HEX.hollow, 0.45), 'rust', 0.7, 0.4);
const GLASS = material(PROP_HEX.glass, 'metal', 0.75, 0.35);
const DRINK = material(PROP_HEX.copper, null, 0.85);
const RED_WOOD = material(FIGURE_HEX.reyesPencil, 'rust', 0.85);
const PARCHMENT = material(PROP_HEX.linen, 'cloth', 0.55, 0.35);
const SALT = material(mixHex(PROP_HEX.linen, FIGURE_HEX.noiseRim, 0.2), 'rust', 0.65, 0.55);
const SNOW = material(mixHex(PROP_HEX.linen, FIGURE_HEX.noiseRim, 0.25), null, 0.5);
const CHALK = PROP_HEX.linen;
const STAIN = mixHex(BLOOD_MID_HEX, PROP_HEX.woodDark, 0.42);
const RED_MARK = mixHex(FIGURE_HEX.reyesPencil, PROP_HEX.drum, 0.4);

/** Same bread oven as `ilsa_alive`, cold and swept clean. */
export const COLD_OVEN = prop<null>('plate_cold_oven', 96, [], (pen) => {
  box(pen, STONE_DARK, -48, 4, 96, 80, 14);
  pen.shape(HOLE, [-26, -14, -26, -44, -10, -58, 10, -58, 26, -44, 26, -14], { round: 6 });
  pen.oval(STONE_DARK, 0, -16, 17, 4.5);
  slab(pen, IRON, -31, -9, 62, 5, 1);
  slab(pen, IRON_DARK, 22, -90, 16, 44, 1);
}, { width: 120, height: 170, originX: 60, originY: 146 });

/** Big open book resting across a lap. */
export const OPEN_BOOK = prop<null>('plate_open_book', 34, [], (pen) => {
  pen.shape(WOOD_DARK, [-28, -4, 0, -1, 28, -4, 25, -24, 0, -21, -25, -24], { round: 1.4 });
  pen.shape(lighter(PAPER, 0.22), [-25, -6, -1, -4, -1, -22, -23, -24], { round: 1 });
  pen.shape(PAPER, [1, -4, 25, -6, 23, -24, 1, -22], { round: 1 });
  pen.line(INK, 1.4, [0, -22, 0, -3], 0.85);
  for (let i = 0; i < 4; i++) {
    const y = -20 + i * 3.8;
    pen.line(INK, 0.8, [-20, y - 0.6, -5, y], 0.55);
    pen.line(INK, 0.8, [5, y, 20 - (i % 2) * 4, y - 0.6], 0.55);
  }
  pen.wire(PROP_HEX.cloth, 1.3, [0, -4, 3, 4]);
}, { width: 76, height: 50, originX: 38, originY: 36 });

/** Sapper schoolroom blackboard with a chalk door drawn on it. */
export const BLACKBOARD = prop<null>('plate_blackboard', 110, [], (pen) => {
  slab(pen, WOOD_DARK, -88, 0, 176, 102, 1.4);
  slab(pen, SLATE, -82, -8, 164, 88, 0.8);
  slab(pen, WOOD, -90, 4, 180, 7, 1);
  // Chalk drawing of a door with hinges and swing arc.
  pen.line(CHALK, 1.5, [-26, -18, -26, -78, 18, -78, 18, -18], 0.82);
  pen.line(CHALK, 1.1, [-20, -24, -20, -72, 12, -72, 12, -24, -20, -24], 0.45);
  pen.dot(CHALK, 8, -48, 2.2, 2.2, 0.85);
  for (const y of [-66, -32]) pen.line(CHALK, 2.2, [-29, y, -22, y], 0.8);
  pen.line(CHALK, 1, [18, -78, 34, -71, 43, -55, 45, -34, 41, -18], 0.5);
  pen.line(CHALK, 1, [-64, -68, -40, -68], 0.45);
  pen.line(CHALK, 1, [-64, -60, -46, -60], 0.4);
  for (const x of [-56, -40, 52]) slab(pen, lighter(PAPER, 0.4), x, -2, 8, 2.6, 0.5);
}, { width: 204, height: 130, originX: 102, originY: 112 });

/** Wooden sign hanging from a single nail; text is painted on top with `written()`. */
export const WOOD_SIGN = prop<null>('plate_wood_sign', 76, [], (pen) => {
  pen.wire(PROP_HEX.linen, 1.2, [-58, -50, 0, -76, 58, -50]);
  pen.dot(PROP_HEX.rim, 0, -76, 2.6);
  slab(pen, WOOD_DARK, -74, 0, 148, 54, 1.6);
  boards(pen, -74, 0, 148, 54, 2);
  pen.rivets(PROP_HEX.iron, [-66, -46, 66, -46], 1.2);
}, { width: 170, height: 100, originX: 85, originY: 86 });

/** School or archive desk; `sapper` adds a coil of fuse and a red pencil on top. */
export const SAPPER_DESK = prop<{ readonly sapper: boolean }>('plate_sapper_desk', 84, [], (pen, _m, { sapper }) => {
  for (const x of [-58, 48]) slab(pen, WOOD_DARK, x, 2, 10, 52, 1);
  slab(pen, WOOD, -52, -32, 104, 20, 1);
  pen.shape(lighter(WOOD, 0.1), [-66, -72, 66, -72, 74, -52, -74, -52], { round: 1 });
  slab(pen, WOOD_DARK, -74, -46, 148, 7, 0.8);
  if (!sapper) return;
  // Coil of fuse on the left.
  for (const r of [18, 13, 8]) {
    pen.oval(SAND, -22, -62, r, r * 0.42, 0.9);
  }
  pen.wire(PROP_HEX.straw, 2, [-4, -60, 8, -57, 14, -61]);
  pen.dot(PROP_GLOW_HEX.shut, 14, -61, 1.6, 1.6, 0.75);
  // Red pencil on the right.
  pen.limb(RED_WOOD, [22, -60, 54, -64], 3.8, 3.6);
  pen.shape(SAND, [54, -66, 62, -65, 54, -62], { round: 0.4, ink: 0.7 });
  pen.dot(INK, 62, -65, 1.1);
}, { width: 176, height: 104, originX: 88, originY: 86 });

/** Tavern bar counter with dark timber panels. */
export const TAVERN_COUNTER = prop<null>('plate_tavern_counter', 92, [], (pen) => {
  slab(pen, WOOD_DARK, -108, 0, 216, 70, 1.2);
  for (const x of [-96, -32, 32]) slab(pen, WOOD, x, -8, 56, 52, 1);
  pen.shape(lighter(WOOD, 0.12), [-112, -84, 112, -84, 118, -68, -118, -68], { round: 1 });
  slab(pen, WOOD_DARK, -118, -62, 236, 7, 0.8);
  slab(pen, BRASS, -104, -5, 208, 4, 0.8);
}, { width: 256, height: 112, originX: 128, originY: 96 });

/** Heavy glass tumbler filled with amber drink. */
export const TAVERN_GLASS = prop<null>('plate_tavern_glass', 28, [], (pen) => {
  pen.shape(GLASS, [-9, -24, 9, -24, 7.6, 0, -7.6, 0], { round: 1.4 });
  pen.shape(DRINK, [-7.6, -18, 7.6, -18, 6.6, -3, -6.6, -3], { round: 0.8, ink: 0.6 });
  pen.oval(lighter(DRINK, 0.25), 0, -18, 7.4, 2.2, 0.6);
  pen.line(PROP_HEX.linen, 1.2, [-5, -21, -4.4, -5], 0.5);
}, { width: 36, height: 42, originX: 18, originY: 32 });

/** Empty wooden tavern stool. */
export const BAR_STOOL = prop<null>('plate_bar_stool', 68, [], (pen) => {
  pen.limb(WOOD_DARK, [-11, -50, -18, 2], 4.2, 3.4);
  pen.limb(WOOD_DARK, [11, -50, 18, 2], 4.2, 3.4);
  pen.limb(WOOD_DARK, [0, -50, 0, -2], 3.8, 3.2);
  pen.line(PROP_HEX.wood, 2.6, [-14, -22, 14, -22], 0.9);
  pen.oval(WOOD, 0, -52, 20, 6.8);
  pen.oval(lighter(WOOD, 0.12), 0, -54, 17, 5);
}, { width: 64, height: 84, originX: 32, originY: 70 });

/** Empty door frame with two loose hinges and no door. */
export const OPEN_DOORFRAME = prop<null>('plate_open_doorframe', 196, [], (pen) => {
  slab(pen, WOOD_DARK, -68, 0, 12, 188, 1);
  slab(pen, WOOD_DARK, 56, 0, 12, 188, 1);
  slab(pen, WOOD, -72, -184, 144, 14, 1);
  // Two loose hinges hanging open into the empty opening.
  for (const y of [-142, -52]) {
    slab(pen, IRON, -58, y + 6, 8, 16, 0.6);
    pen.shape(IRON_DARK, [-50, y - 8, -36, y - 4, -38, y + 6, -50, y + 3], { round: 0.6 });
    pen.rivets(PROP_HEX.rim, [-54, y - 4, -54, y + 2, -42, y], 0.8);
  }
}, { width: 170, height: 218, originX: 85, originY: 204 });

/** Tall snow-capped watchtower with front ladder, six o'clock dial, sentinel silhouette, and top lantern. */
export const WATCHTOWER = prop<null>('plate_watchtower', 192, FLAME_GLOW, (pen) => {
  // Timber legs and cross-bracing.
  pen.limb(WOOD_DARK, [-34, 4, -20, -142], 7.4, 5.4);
  pen.limb(WOOD_DARK, [34, 4, 20, -142], 7.4, 5.4);
  slab(pen, WOOD, -24, -18, 48, 118, 1);
  boards(pen, -24, -18, 48, 118, 8);
  // Observation gallery and snow-dusted roof.
  slab(pen, WOOD_DARK, -36, -136, 72, 10, 1);
  slab(pen, WOOD, -32, -146, 64, 12, 0.8);
  for (const x of [-28, 24]) slab(pen, WOOD_DARK, x, -156, 4.4, 26, 0.6);
  // Silhouette standing in Nadir's place on top.
  pen.shape(HOLE, [-10, -156, -8, -172, -3, -175, 4, -175, 8, -171, 10, -156], { round: 1.4 });
  pen.oval(HOLE, 0, -179, 4.4, 4.8);
  // Lantern still burning on top right of the gallery.
  lantern(pen, 22, -156, true, 1.05);
  pen.shape(IRON_DARK, [-40, -178, -24, -194, 24, -194, 40, -178], { round: 1.4 });
  pen.shape(SNOW, [-40, -179, -24, -195, 24, -195, 40, -179, 26, -185, -26, -185], { round: 1 });
  // Clock face with hands at six.
  pen.oval(IRON_DARK, 0, -108, 16, 16);
  pen.oval(lighter(PAPER, 0.25), 0, -108, 13.4, 13.4, 0.8);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    pen.line(INK, i % 3 === 0 ? 1.4 : 0.8, [Math.cos(a) * 9.5, -108 + Math.sin(a) * 9.5, Math.cos(a) * 12, -108 + Math.sin(a) * 12], 0.85);
  }
  pen.line(INK, 1.5, [0, -108, 0, -119], 0.95);
  pen.line(INK, 2.2, [0, -108, 0, -99], 0.95);
  pen.dot(INK, 0, -108, 1.7);
  // Ladder down the front.
  for (const x of [-10, 10]) pen.limb(IRON_DARK, [x, 4, x, -138], 2.8, 2.6);
  for (let y = -6; y >= -132; y -= 10.5) pen.line(PROP_HEX.iron, 2.2, [-10, y, 10, y], 0.95);
}, { width: 120, height: 224, originX: 60, originY: 206 });

/** Archive lectern holding a long handwritten list and an unlit lantern. */
export const LECTERN = prop<null>('plate_lectern', 190, [], (pen) => {
  box(pen, WOOD_DARK, -54, 4, 108, 14, 12);
  slab(pen, WOOD_DARK, -18, -10, 36, 68, 1);
  pen.shape(WOOD, [-94, -184, 94, -184, 104, -70, -104, -70], { round: 2 });
  slab(pen, WOOD_DARK, -104, -64, 208, 9, 1);
  // Long sheet pinned flat on the reading slope.
  pen.shape(lighter(PAPER, 0.2), [-68, -176, 64, -176, 70, -76, -72, -76], { round: 0.8 });
  for (let i = 0; i < 6; i++) {
    const y = -166 + i * 16;
    pen.line(PROP_HEX.linenShade, 0.8, [-60, y, 56, y], 0.55);
  }
  // Faint earlier scribbled entries near the top of the list.
  for (const y of [-169, -153]) {
    pen.line(INK, 1, [-54, y, -42, y], 0.45);
    pen.line(INK, 1.1, [-30, y, -6, y - 1, 14, y + 1, 38, y - 0.5], 0.45);
  }
  // Unlit lantern resting on the upper-right ledge.
  lantern(pen, 84, -148, false, 1.25);
}, { width: 236, height: 214, originX: 118, originY: 196 });

/** Big map pinned to a wooden wall: coasts, exact-north compass rose, stain across north, pencil on string. */
export const PINNED_MAP = prop<null>('plate_pinned_map', 184, [], (pen) => {
  pen.shape(PARCHMENT, [-138, -178, 138, -176, 140, -6, -140, -4], { round: 1.4 });
  // Brass pins at the four corners.
  for (const [x, y] of [[-129, -168], [129, -166], [-131, -14], [131, -14]] as const) pen.oval(BRASS, x, y, 3.8, 3.8, 0.8);
  // Coastlines and sea hatching.
  pen.flat(PROP_HEX.glassDark, [-130, -168, -42, -168, -56, -138, -22, -112, -48, -74, -18, -42, -34, -14, -130, -14], 0.16);
  pen.line(INK, 1.6, [-42, -168, -56, -138, -40, -124, -22, -112, -48, -74, -30, -56, -18, -42, -34, -14], 0.82);
  pen.line(INK, 1.4, [38, -166, 52, -134, 86, -116, 118, -124, 130, -104], 0.72);
  pen.line(INK, 1.2, [16, -42, 48, -54, 84, -38, 122, -48], 0.65);
  for (let i = 0; i < 6; i++) pen.line(PROP_HEX.glassDark, 0.9, [-118, -148 + i * 22, -74 - (i % 2) * 16, -148 + i * 22], 0.35);
  // Compass rose whose north arrow points straight up (x = 46).
  const cx = 46;
  const cy = -98;
  pen.line(INK, 1, [cx - 26, cy, cx + 26, cy], 0.65);
  pen.line(INK, 1, [cx, cy - 34, cx, cy + 26], 0.65);
  pen.oval(PARCHMENT, cx, cy, 14, 14, 1);
  pen.flat(INK, [cx, cy - 42, cx - 6, cy - 14, cx + 6, cy - 14], 0.92);
  pen.flat(PROP_HEX.woodDark, [cx, cy + 24, cx - 4, cy + 12, cx + 4, cy + 12], 0.7);
  pen.flat(PROP_HEX.woodDark, [cx - 24, cy, cx - 12, cy - 4, cx - 12, cy + 4], 0.6);
  pen.flat(PROP_HEX.woodDark, [cx + 24, cy, cx + 12, cy - 4, cx + 12, cy + 4], 0.6);
  // Stain across the north: one irregular blot plus many small drops.
  for (const [dx, dy, rx, ry] of [[44, -142, 24, 17], [60, -134, 15, 12], [30, -132, 12, 13], [50, -153, 14, 8]] as const) pen.dot(STAIN, dx, dy, rx, ry, 0.5);
  for (const [dx, dy, r] of [
    [-12, -156, 3.2], [4, -164, 2.4], [14, -144, 2.8], [78, -158, 3.4], [88, -142, 2.1], [72, -114, 2.6],
    [52, -110, 2.2], [26, -112, 3.0], [8, -126, 2.0], [94, -156, 1.8], [-2, -142, 1.9], [60, -168, 2.4],
    [34, -168, 2.1], [16, -166, 1.7], [82, -128, 1.9],
  ] as const) {
    pen.dot(STAIN, dx, dy, r, r * 0.88, 0.72);
  }
  // Pencil hanging on a string from the top-right pin.
  pen.wire(PROP_HEX.linen, 1.2, [129, -166, 122, -126, 114, -84, 118, -56]);
  pen.limb(WOOD, [118, -56, 108, -22], 3.8, 3.6);
  pen.shape(SAND, [106, -22, 110, -21, 105, -14], { round: 0.3, ink: 0.7 });
  pen.dot(INK, 105, -14, 1);
}, { width: 320, height: 204, originX: 160, originY: 188 });

/** Distant horizon tower silhouette with one light. */
export const FAR_TOWER = prop<null>('plate_far_tower', 52, FLAME_GLOW, (pen) => {
  pen.shape(IRON_DARK, [-7, 2, -4, -42, 4, -42, 7, 2], { round: 0.6 });
  slab(pen, IRON_DARK, -8, -38, 16, 8, 0.8);
  pen.dot(PROP_GLOW_HEX.flameCore, 0, -42, 2.2);
}, { width: 40, height: 68, originX: 20, originY: 54 });

/** Field canteen resting on the snow line. */
export const CANTEEN = prop<{ readonly tilted: boolean }>('plate_canteen', 42, [], (pen, _m, { tilted }) => {
  pen.at(0, 0, tilted ? 0.32 : -0.14, () => {
    pen.wire(PROP_HEX.leather, 2.4, [-12, -18, -18, -32, 0, -37, 16, -28, 11, -14]);
    pen.oval(OLIVE, 0, -16, 15, 16);
    pen.oval(CANVAS, 0, -15, 11.4, 12, 0.8);
    pen.strap(PROP_HEX.leather, 2.2, [-14, -15, 14, -15]);
    slab(pen, BRASS, -4, -31, 8, 6.5, 0.8);
    slab(pen, WOOD, -3.2, -36, 6.4, 3.6, 0.8);
  });
}, { width: 64, height: 60, originX: 32, originY: 46 });

/** Forge hearth, either cold with dark ash or burning orange. */
export const FORGE_HEARTH = prop<{ readonly lit: boolean }>('plate_forge_hearth', 132, FLAME_GLOW, (pen, _m, { lit }) => {
  box(pen, BRICK, -60, 4, 120, 62, 16);
  slab(pen, STONE_DARK, -52, -52, 104, 12, 1);
  pen.shape(IRON_DARK, [-54, -96, -28, -138, 28, -138, 54, -96], { round: 1.4 });
  pen.shape(HOLE, [-44, -62, 44, -62, 40, -76, -40, -76], { round: 2 });
  if (lit) {
    pen.flat(PROP_GLOW_HEX.flame, [-36, -63, -24, -84, -8, -72, 4, -92, 18, -74, 32, -82, 36, -63]);
    pen.flat(PROP_GLOW_HEX.flameCore, [-22, -63, -8, -76, 4, -82, 18, -72, 22, -63]);
  } else {
    pen.oval(STONE_DARK, 0, -64, 30, 5.5);
  }
}, { width: 150, height: 164, originX: 75, originY: 146 });

/** Heavy blacksmith anvil mounted on a timber block. */
export const ANVIL = prop<null>('plate_anvil', 98, [], (pen) => {
  box(pen, WOOD_DARK, -36, 4, 72, 50, 12);
  boards(pen, -36, 4, 72, 50, 3);
  slab(pen, IRON_DARK, -34, -46, 68, 12, 1.4);
  pen.shape(IRON_DARK, [-24, -56, 24, -56, 20, -74, -20, -74], { round: 1.6 });
  pen.shape(IRON, [-46, -74, 38, -74, 62, -84, 38, -94, -46, -94], { round: 1.6 });
  pen.line(PROP_HEX.rim, 1.4, [-42, -92, 36, -92], 0.75);
}, { width: 150, height: 118, originX: 75, originY: 102 });

/** Blacksmith hammer resting flat. */
export const FORGE_HAMMER = prop<null>('plate_forge_hammer', 34, [], (pen) => {
  pen.limb(WOOD, [-36, -4, 18, -14], 5.6, 5.2);
  pen.shape(IRON, [12, -26, 30, -29, 34, -6, 16, -3], { round: 1.6 });
  pen.line(PROP_HEX.rim, 1.1, [14, -25, 29, -28], 0.7);
}, { width: 96, height: 50, originX: 48, originY: 36 });

/** Badly made iron spoon: crooked handle and dented bowl. */
export const CROOKED_SPOON = prop<null>('plate_crooked_spoon', 26, [], (pen) => {
  const metal = lighter(IRON, 0.24);
  pen.limb(metal, [-44, -6, -24, -14, -6, -5, 12, -10], 5.2, 4.4);
  // Uneven, dented bowl.
  pen.shape(metal, [10, -11, 20, -20, 34, -18, 42, -10, 36, -2, 22, -1, 12, -6], { round: 3 });
  pen.oval(IRON_DARK, 27, -11, 9.5, 5.2, 0.7);
  pen.dot(INK, 23, -10, 2.4, 1.8, 0.45);
  pen.dot(INK, 31, -12, 2.1, 1.5, 0.4);
  pen.line(PROP_HEX.rim, 1, [-40, -7, -24, -15, -6, -6], 0.65);
}, { width: 112, height: 42, originX: 56, originY: 28 });

/** Desk lamp, either switched on or off. */
export const DESK_LAMP = prop<{ readonly lit: boolean }>('plate_desk_lamp', 76, FLAME_GLOW, (pen, _m, { lit }) => {
  pen.oval(BRASS, -16, 0, 14, 5);
  pen.limb(IRON_DARK, [-16, -3, -22, -48, 2, -66], 4.4, 3.6);
  pen.shape(IRON, [-10, -68, 12, -68, 22, -52, -14, -52], { round: 2 });
  if (lit) {
    pen.oval(lighter(PAPER, 0.6), 4, -52, 13, 3.4, 0.4);
    pen.dot(ACT1_LAMP_HOT_HEX, 4, -52, 6, 2.4, 0.95);
  } else {
    pen.oval(HOLE, 4, -52, 12, 3.2, 0.6);
  }
}, { width: 76, height: 92, originX: 38, originY: 78 });

/** Contract sheet with ruled scribbles and a red crossed-out word (correction word painted via `written()`). */
export const CONTRACT_PAGE = prop<null>('plate_contract_page', 194, [], (pen) => {
  pen.shape(PARCHMENT, [-114, -190, 114, -190, 116, 0, -116, 0], { round: 1 });
  // Wax seal at lower right.
  pen.oval(CLOTH, 74, -22, 13, 13, 0.9);
  pen.oval(COPPER, 74, -22, 8, 8, 0.6);
  for (let i = 0; i < 8; i++) {
    const y = -168 + i * 20;
    pen.line(PROP_HEX.linenShade, 0.9, [-94, y, 94, y], 0.55);
    if (i === 4) {
      // Line with one word crossed out in red; "firmados" sits right above it.
      pen.line(INK, 1.4, [-90, y - 4, -24, y - 4], 0.72);
      pen.line(INK, 1.5, [-14, y - 4, 42, y - 4], 0.8);
      pen.line(RED_MARK, 2.4, [-18, y - 6, 46, y - 2], 0.95);
      pen.line(RED_MARK, 2.0, [-16, y - 1, 44, y - 7], 0.85);
      pen.line(INK, 1.4, [52, y - 4, 88, y - 4], 0.72);
    } else {
      const end = i === 7 ? 38 : 88 - ((i * 19) % 28);
      pen.line(INK, 1.4, [-90, y - 4, -36, y - 5, 16, y - 3, end, y - 4], 0.68);
    }
  }
}, { width: 256, height: 214, originX: 128, originY: 200 });

/** Two distinct writing instruments: a dark metal fountain pen or a red wooden pencil. */
export const WRITING_PEN = prop<{ readonly red: boolean }>('plate_writing_pen', 72, [], (pen, _m, { red }) => {
  if (red) {
    pen.limb(RED_WOOD, [-8, -64, 8, -10], 5.6, 5.2);
    pen.shape(SAND, [5, -10, 11, -11, 10, 0], { round: 0.4, ink: 0.7 });
    pen.dot(RED_MARK, 10, 0, 1.6);
    slab(pen, BRASS, -11, -61, 6.2, 6, 0.6);
    return;
  }
  pen.limb(IRON_DARK, [10, -68, -6, -12], 7.4, 5.6);
  pen.line(PROP_HEX.shell, 2, [2, -40, -1, -30], 0.9);
  pen.shape(BRASS, [-9, -12, -3, -12, -8, 1], { round: 0.5, ink: 0.7 });
  pen.dot(INK, -8, 1, 1.2);
}, { width: 46, height: 88, originX: 23, originY: 76 });

/** Tall archive shelf packed with labelled document boxes. */
export const ARCHIVE_SHELF = prop<null>('plate_archive_shelf', 196, [], (pen) => {
  slab(pen, WOOD_DARK, -64, 0, 128, 192, 1);
  slab(pen, HOLE, -58, -6, 116, 180, 0.6);
  const mats = [CANVAS, SAND, PAPER, WOOD, OLIVE] as const;
  for (let row = 0; row < 4; row++) {
    const sy = -14 - row * 44;
    slab(pen, WOOD, -62, sy + 5, 124, 5, 0.6);
    for (let col = 0; col < 4; col++) {
      const bx = -54 + col * 28;
      const bh = 28 + ((row * 3 + col * 5) % 8);
      slab(pen, mats[(row + col) % mats.length], bx, sy, 24, bh, 0.8);
      slab(pen, lighter(PAPER, 0.25), bx + 5, sy - bh + 12, 14, 5, 0.4);
    }
  }
}, { width: 150, height: 214, originX: 75, originY: 202 });

/** Closed archive folder with a pair of round wire-rimmed glasses left on top. */
export const FILE_WITH_GLASSES = prop<null>('plate_file_glasses', 42, [], (pen) => {
  pen.shape(CANVAS, [-44, -22, 42, -26, 48, -2, -38, 2], { round: 1.2 });
  pen.line(PROP_HEX.linen, 1.4, [-38, -2, 46, -5], 0.8);
  pen.wire(PROP_HEX.cloth, 1.6, [-16, -24, -12, -1]);
  // Round wire-rimmed glasses resting on the file.
  pen.wire(PROP_HEX.shell, 1.6, [-18, -14, -26, -26, -12, -28]);
  pen.wire(PROP_HEX.shell, 1.6, [18, -14, 24, -26, 10, -28]);
  pen.oval(GLASS, -10, -13, 8.2, 7.6, 1.2);
  pen.oval(GLASS, 10, -13, 8.2, 7.6, 1.2);
  pen.wire(PROP_HEX.shell, 1.6, [-2, -14, 2, -14]);
  pen.line(PROP_HEX.linen, 1.1, [-13, -16, -8, -11], 0.55);
  pen.line(PROP_HEX.linen, 1.1, [7, -16, 12, -11], 0.55);
}, { width: 118, height: 54, originX: 59, originY: 38 });

/** Heavy boat deck crate built with `propKit.crate`. */
export const BOAT_CRATE = prop<null>('plate_boat_crate', 78, [], (pen) => {
  crate(pen, -46, 4, 92, 62, 14, WOOD);
}, { width: 120, height: 96, originX: 60, originY: 82 });

/** Tall, rough white post of crusted salt with a smooth knot-free cord wrapped around it. */
export const SALT_POST = prop<null>('plate_salt_post', 164, [], (pen) => {
  pen.shape(SALT, [-28, 4, -18, -6, 20, -6, 30, 4], { round: 4 });
  pen.shape(SALT, [-16, 0, -18, -42, -14, -84, -17, -126, -12, -158, 2, -162, 14, -154, 17, -118, 14, -76, 18, -36, 16, 0], { round: 2.4 });
  pen.line(PROP_HEX.rim, 1.1, [-6, -146, -9, -104, -4, -64, -8, -22], 0.55);
  pen.line(PROP_HEX.rim, 1, [6, -138, 9, -92, 5, -44], 0.45);
  // Smooth wraps around the post: deliberately no knot.
  for (const y of [-96, -89, -82]) {
    pen.wire(PROP_HEX.sand, 2.8, [-16, y - 1, 0, y + 2, 16, y - 1]);
  }
}, { width: 84, height: 186, originX: 42, originY: 170 });

/** Lit storm lantern placed alone on wet ground. */
export const GROUND_LAMP = prop<null>('plate_ground_lamp', 34, FLAME_GLOW, (pen) => {
  lantern(pen, 0, 2, true, 1.55);
}, { width: 48, height: 52, originX: 24, originY: 42 });

export const TALLY_FRESH_HEX = ACT1_LAMP_HOT_HEX;
export const RED_INK_HEX = RED_MARK;
