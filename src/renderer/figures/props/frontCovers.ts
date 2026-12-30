/**
 * Cover, one cell wide, of the places the war made or found: the vanguard, the field hospitals, the dry docks and the
 * old work underneath. Feet at y = 0, up is negative.
 */
import { FIGURE_HEX, PROP_HEX, TILE_ACCENT_HEX, TILE_HEX } from '../../../data/visualPalette';
import { material, type Pen } from '../figureKit';
import { BRASS, CANVAS, CANVAS_DARK, HOLE, INK, IRON, IRON_DARK, OLIVE, PAPER, RUST, SAND, STONE, STONE_DARK, WOOD_DARK, box, prop, slab } from './propKit';
import type { CoverLook } from './yardProps';

const LINEN = material(PROP_HEX.linen, 'cloth', 0.6);
const STAIN = FIGURE_HEX.bloodOld;
const HULL = material(TILE_HEX.hull, 'rust', 0.9);
const BLACK = material('#33353b', 'rust', 0.9, 0.5);
const BONE = material(TILE_ACCENT_HEX.bone ?? PROP_HEX.paper, 'rust', 0.8, 0.5);
const GREEN = material(TILE_HEX.bulkhead, 'metal', 0.8, 0.5);

function crack(pen: Pen, x: number, y: number): void {
  pen.flat(FIGURE_HEX.hollow, [x - 9, y - 20, x + 4, y - 24, x + 10, y - 13, x + 3, y - 3, x - 7, y - 6]);
  pen.line(INK, 1.5, [x - 9, y - 20, x - 18, y - 28, x - 15, y - 35]);
  pen.line(INK, 1.5, [x + 10, y - 13, x + 20, y - 9, x + 23, y - 2]);
}

/** The best the Pact had, broken and without spare parts. */
export const VANGUARD_COVER = prop<CoverLook>('cover_front', 84, [], (pen, _m, { variant, cracked }) => {
  if (variant === 0) {
    // Mobile shield: two plates on a frame, with the slit to look through.
    for (const x of [-24, 18]) pen.limb(IRON_DARK, [x, -30, x + 5, 2], 5, 4);
    pen.shape(GREEN, [-31, -4, -29, -50, -20, -58, 20, -58, 29, -50, 31, -4], { round: 1.5 });
    if (!cracked) slab(pen, GREEN, -25, -58, 50, 12, 1);
    pen.flat(FIGURE_HEX.hollow, [-13, -47, 13, -47, 13, -41, -13, -41]);
    pen.line(INK, 1.4, [0, -40, 0, -5], 0.8);
    pen.rivets(FIGURE_HEX.noiseBone, [-25, -10, 25, -10, -24, -47, 24, -47, -5, -10, 5, -10, -5, -34, 5, -34], 1.2);
    for (const [x, y] of [[-17, -27], [-11, -20], [12, -30], [18, -17]] as const) pen.dot(FIGURE_HEX.hollow, x, y, 2.4, 2.2);
    pen.flat(PROP_HEX.yellow, [-28, -13, -20, -13, -23, -7, -30, -7], 0.45);
  } else if (variant === 1) {
    // Turret torn off a carrier. It came down here and nobody has the machine to lift it.
    for (const [x, y, r] of [[-24, 1, 8], [22, 2, 9], [2, 4, 7]] as const) pen.oval(STONE_DARK, x, y, r, r * 0.55);
    pen.at(0, -4, -0.12, () => {
      pen.oval(IRON_DARK, 0, -4, 29, 9);
      for (let i = -4; i <= 4; i++) slab(pen, IRON, i * 6 - 2, 4 - Math.abs(i) * 0.9, 4, 7, 0.4);
      pen.shape(GREEN, [-29, -8, -24, -34, -12, -44, 14, -44, 26, -32, 29, -8], { round: 3 });
      pen.oval(IRON_DARK, -6, -44, 12, 4.6);
      pen.oval(HOLE, -6, -44, 8.6, 3);
      if (!cracked) pen.limb(IRON, [18, -26, 34, -10], 8, 6);
      pen.soft(RUST, [-26, -12, -22, -27, -13, -21, -15, -9]);
      pen.rivets(FIGURE_HEX.noiseBone, [-20, -33, -8, -36, 8, -36, 20, -31], 1.1);
      pen.line(INK, 1.4, [-22, -20, 20, -22], 0.6);
    });
  } else {
    // Field radio: cabinets, a dish with its ribs showing and cables that go nowhere.
    box(pen, OLIVE, -29, 0, 30, 34, 20);
    box(pen, IRON, 3, 0, 26, 25, 20);
    for (const y of [-26, -17, -8]) slab(pen, IRON_DARK, -25, y + 3, 22, 6, 0.6);
    for (const x of [9, 16, 23]) pen.oval(BRASS, x, -15, 2.2, 2.2);
    if (!cracked) {
      pen.limb(IRON_DARK, [12, -40, 12, -56], 4, 3);
      pen.shape(CANVAS, [-6, -80, 4, -86, 24, -72, 28, -58, 18, -56, 0, -66], { round: 3 });
      pen.line(INK, 1.2, [-3, -79, 23, -59], 0.6);
      pen.line(INK, 1.2, [14, -79, 7, -62], 0.6);
    }
    pen.wire(PROP_HEX.ironDark, 2.4, [-20, -2, -30, 5, -10, 8, 6, 3, 20, 7, 31, 1]);
  }
  if (cracked) crack(pen, 1, -4);
});

/** What was left when the ward had to move in one night. */
export const HOSPITAL_COVER = prop<CoverLook>('cover_hospital', 78, [], (pen, _m, { variant, cracked }) => {
  if (variant === 0) {
    // Iron bed on its side with the mattress still tied to it.
    for (const x of [-29, 25]) slab(pen, IRON, x, 0, 4, 48, 1.4);
    pen.line(PROP_HEX.iron, 3, [-27, -46, 27, -46]);
    pen.soft(LINEN, [-26, -6, -27, -40, 0, -44, 26, -40, 25, -5, 0, -2]);
    for (const x of [-13, 0, 13]) pen.line(PROP_HEX.linenShade, 1.6, [x, -40, x + 1, -6]);
    pen.flat(STAIN, [-10, -31, 2, -35, 12, -27, 9, -14, -3, -11, -13, -20], 0.75);
    for (const y of [-14, -33]) slab(pen, WOOD_DARK, -28, y, 56, 3, 0.4);
  } else if (variant === 1) {
    // Medicine cabinet, already emptied, and a drip stand.
    box(pen, material(TILE_HEX.tilewall, 'metal', 0.7), -29, 0, 42, 45, 15);
    for (const x of [-25, -7]) {
      pen.flat(FIGURE_HEX.hollow, [x, -40, x + 15, -40, x + 15, -6, x, -6]);
      for (const y of [-28, -17]) pen.line(PROP_HEX.rim, 1.8, [x, y, x + 15, y]);
      slab(pen, PAPER, x + 3, -29, 4, 7, 0.8);
      pen.oval(BRASS, x + 10, -20, 2.2, 3);
    }
    pen.flat(PROP_HEX.cloth, [-10, -57, -6, -57, -6, -53, -2, -53, -2, -50, -6, -50, -6, -46, -10, -46, -10, -50, -14, -50, -14, -53, -10, -53]);
    if (!cracked) {
      pen.limb(IRON, [22, 0, 22, -72], 3, 2.4);
      pen.wire(PROP_HEX.iron, 2.4, [15, -70, 22, -75, 29, -70]);
      pen.soft(LINEN, [24, -69, 32, -69, 32, -54, 28, -51, 24, -54]);
      pen.wire(PROP_HEX.linenShade, 1.4, [28, -51, 30, -36, 25, -22, 30, -6]);
    }
  } else {
    // Screen between two beds. Whoever pushed it left a hand on the cloth.
    for (const x of [-29, -1, 26]) slab(pen, IRON, x, 2, 3.4, 64, 1);
    pen.soft(LINEN, [-26, -8, -26, -58, 0, -56, 0, -7]);
    if (!cracked) pen.soft(LINEN, [3, -7, 3, -56, 26, -59, 26, -8]);
    for (const x of [-20, -13, -6, 9, 16, 22]) pen.line(PROP_HEX.linenShade, 1.6, [x, -54, x + 1, -10]);
    pen.oval(material(STAIN, null, 0.4), 13, -36, 5, 5.6);
    for (const [dx, dy] of [[-5, -8], [-1.6, -11], [2, -10.6], [5.4, -8]] as const) pen.line(STAIN, 2.6, [13 + dx * 0.6, -39, 13 + dx, -39 + dy]);
    pen.line(STAIN, 5, [12, -32, 11, -13], 0.7);
  }
  if (cracked) crack(pen, -2, -3);
});

export const PORT_COVER = prop<CoverLook>('cover_port', 76, [], (pen, _m, { variant, cracked }) => {
  if (variant === 0) {
    // Drums that came down with the ship.
    for (const [x, y, m] of [[-16, -2, RUST], [15, 0, IRON]] as const) {
      slab(pen, m, x - 14, y, 28, 36, 3);
      pen.oval(m, x, y - 37, 14, 7);
      for (const k of [-12, -25]) pen.line(INK, 1.8, [x - 14, y + k, x + 14, y + k], 0.7);
    }
    if (!cracked) pen.at(0, -44, 0.06, () => {
      slab(pen, HULL, -26, 0, 52, 21, 8);
      pen.oval(HOLE, 25, -10, 4, 9);
      for (const x of [-12, 5]) pen.line(INK, 1.8, [x, -20, x, 0], 0.7);
    });
  } else if (variant === 1) {
    // Anchor over a coil of rope.
    for (let i = 0; i < (cracked ? 2 : 4); i++) {
      pen.oval(SAND, -2, -6 - i * 9, 27 - i, 11);
      pen.line(INK, 1.2, [-26 + i, -5 - i * 9, -2, 3 - i * 9, 23 - i, -5 - i * 9], 0.5);
    }
    pen.oval(HOLE, -2, cracked ? -16 : -34, 14, 5);
    if (!cracked) {
      pen.limb(IRON, [14, -8, 5, -68], 7, 6);
      pen.wire(PROP_HEX.iron, 7, [-12, -26, 2, -10, 16, -6, 27, -14, 30, -30]);
      pen.limb(IRON_DARK, [-9, -60, 20, -64], 5, 5);
    }
  } else {
    // A piece of the hull, planted by the fall.
    pen.shape(HULL, [-30, 0, -31, -44, -20, cracked ? -40 : -70, 2, cracked ? -44 : -62, 14, -56, 28, -34, 31, 0], { round: 1 });
    for (const y of [-16, -33]) pen.line(INK, 1.6, [-30, y, 27, y + 2], 0.7);
    pen.rivets(FIGURE_HEX.noiseBone, [-24, -20, -12, -20, 0, -19, 12, -19, 23, -18, -24, -37, -12, -37, 0, -36, 12, -36], 1.1);
    pen.oval(IRON, -8, -48, 9, 9);
    pen.oval(HOLE, -8, -48, 6, 6);
    pen.wire(PROP_HEX.straw, 2, [14, -56, 22, -40, 15, -24, 25, -8, 19, 4]);
  }
  if (cracked) crack(pen, 2, -2);
});

/** No lights and no letters. Every seat is for two. */
export const ANCIENT_COVER = prop<CoverLook>('cover_ancient', 82, [], (pen, _m, { variant, cracked }) => {
  if (variant === 0) {
    box(pen, BLACK, -31, 0, 62, 21, 24);
    pen.shape(BLACK, [-31, -44, -29, cracked ? -52 : -74, -4, cracked ? -47 : -78, 0, -70, 4, -78, 29, -74, 31, -44], { round: 2 });
    for (const x of [-15, 15]) pen.dot(FIGURE_HEX.hollow, x, -34, 9, 4.6, 0.75);
    pen.line(INK, 1.4, [0, -70, 0, -2], 0.8);
  } else if (variant === 1) {
    // Ribs that hold nothing any more.
    box(pen, BLACK, -30, 0, 60, 12, 20);
    for (const [x, lean, h] of [[-22, 14, 74], [-7, 9, 80], [9, -7, cracked ? 40 : 78], [23, -13, cracked ? 30 : 70]] as const) {
      pen.limb(BONE, [x, -14, x - lean * 0.7, -h * 0.55, x + lean, -h], 8, 4);
    }
    pen.line(INK, 1.2, [-24, -7, 24, -7], 0.6);
  } else {
    // A joint of the machine. It still turns when nobody looks.
    box(pen, BLACK, -31, 0, 62, 16, 22);
    pen.oval(BONE, 0, -42, 25, 25);
    pen.oval(BLACK, 0, -42, 18, 18);
    for (let i = 0; i < 6; i++) pen.at(0, -42, (i * Math.PI) / 3 + 0.2, () => slab(pen, BONE, -3.4, -10, 6.8, 13, 1.6));
    pen.oval(BONE, 0, -42, 7, 7);
    pen.oval(HOLE, 0, -42, 3.4, 3.4);
    if (!cracked) pen.limb(BONE, [22, -50, 32, -30, 28, -6], 9, 6);
  }
  if (cracked) crack(pen, 0, -2);
});

export const HOSPITAL_LITTER = prop<unknown>('litter_bandages', 12, [], (pen) => {
  pen.wire(PROP_HEX.linenShade, 5, [-26, -7, -13, -11, -7, -2, -17, 5, -5, 9, 8, 3]);
  pen.wire(PROP_HEX.linen, 3, [-26, -7, -13, -11, -7, -2, -17, 5, -5, 9, 8, 3]);
  pen.line(STAIN, 3.4, [-12, -9, -8, -3, -13, 2], 0.85);
  pen.soft(LINEN, [10, -12, 25, -9, 23, 0, 12, 1]);
  pen.dot(STAIN, 17, -6, 4.6, 3.2, 0.8);
  pen.at(16, 11, 0.5, () => { slab(pen, PAPER, -7, 2, 12, 4, 1); pen.line(PROP_HEX.rim, 1.2, [5, 0, 13, 0]); });
});

/** Broken concrete with its iron still in it. Planks belong where there was a house. */
export const CHUNKS = prop<unknown>('litter_chunks', 14, [], (pen) => {
  for (const [x, y, s, rot] of [[-20, -7, 10, 0.3], [2, -12, 7, 1.2], [13, 0, 12, -0.4], [-7, 5, 7, 0.8], [27, -11, 5, 2]] as const) {
    pen.at(x, y, rot, () => pen.shape(s > 9 ? STONE : STONE_DARK, [-s, s * 0.35, -s * 0.7, -s * 0.5, s * 0.4, -s * 0.6, s, 0, s * 0.3, s * 0.6], { round: 0.6 }));
  }
  pen.wire(PROP_HEX.copper, 1.6, [18, -4, 26, -2, 33, 4]);
  pen.wire(PROP_HEX.copper, 1.4, [-27, -10, -34, -9, -37, -4]);
});

export const FRONT_LITTER = prop<unknown>('litter_belts', 12, [], (pen) => {
  for (let i = 0; i < 9; i++) pen.at(-25 + i * 6, Math.sin(i * 0.8) * 5 - 4, 1.4 + Math.cos(i) * 0.25, () => slab(pen, BRASS, -5, 2, 10, 4, 0.8));
  pen.soft(CANVAS_DARK, [4, 5, 13, 0, 25, 3, 27, 11, 14, 14, 5, 12]);
  pen.shape(OLIVE, [-21, 13, -20, 6, -13, 3, -6, 6, -5, 13], { round: 3 });
});

export const PORT_LITTER = prop<unknown>('litter_nets', 14, [], (pen) => {
  for (let i = -3; i <= 3; i++) {
    pen.wire(PROP_HEX.straw, 1.3, [i * 9 - 8, -10, i * 9, 0, i * 9 + 5, 11]);
    pen.wire(PROP_HEX.straw, 1.3, [i * 9 + 8, -10, i * 9, 0, i * 9 - 7, 11]);
  }
  for (const [x, y] of [[-24, -8], [20, 8]] as const) pen.oval(RUST, x, y, 5, 4.4);
});

export const WALL_HATCH = prop<unknown>('wall_hatch', 62, [], (pen) => {
  pen.shape(IRON_DARK, [-22, -3, -22, -52, -16, -58, 16, -58, 22, -52, 22, -3], { round: 3 });
  pen.shape(GREEN, [-17, -7, -17, -49, -12, -54, 12, -54, 17, -49, 17, -7], { round: 3 });
  pen.oval(IRON, 0, -31, 10, 10);
  pen.oval(GREEN, 0, -31, 7, 7);
  for (const a of [0.3, 1.35, 2.4]) pen.at(0, -31, a, () => pen.line(PROP_HEX.iron, 2.4, [-9, 0, 9, 0]));
  pen.rivets(FIGURE_HEX.noiseBone, [-19, -10, 19, -10, -19, -46, 19, -46], 1.1);
});

export const WALL_JUNCTION = prop<unknown>('wall_junction', 62, [], (pen) => {
  for (const [x, bend] of [[-12, -22], [-6, -14], [7, 15], [13, 24]] as const) pen.wire(PROP_HEX.ironDark, 3, [x, -44, x, -58, bend, -64]);
  slab(pen, IRON, -16, -14, 32, 32, 1.4);
  slab(pen, OLIVE, -12, -18, 24, 23, 0.8);
  pen.flat(PROP_HEX.yellow, [-1, -38, 4, -38, 1, -31, 5, -31, -3, -21, -1, -28, -5, -28], 0.7);
  pen.wire(PROP_HEX.ironDark, 2.4, [10, -14, 14, -5, 25, -3, 29, -12]);
});

/** Names on a list, and the ones that were crossed out. */
export const WALL_TRIAGE = prop<unknown>('wall_triage', 60, [], (pen) => {
  slab(pen, WOOD_DARK, -24, -13, 48, 38, 1);
  for (const [x, y, k] of [[-19, -29, 0], [-2, -31, 1], [-17, -16, 1], [5, -17, 0]] as const) {
    slab(pen, PAPER, x, y + 1, 14, 15, 0.4);
    for (let l = 0; l < 3; l++) pen.line(INK, 0.9, [x + 2, y - 10 + l * 3.6, x + 11 - l, y - 10 + l * 3.6], 0.6);
    if (k) pen.line(STAIN, 1.8, [x + 1, y - 2, x + 13, y - 12]);
  }
});

export const WALL_PORTHOLE = prop<unknown>('wall_porthole', 56, [], (pen) => {
  pen.oval(BRASS, 0, -33, 18, 18);
  pen.oval(IRON_DARK, 0, -33, 13.5, 13.5);
  pen.oval(HOLE, 0, -33, 11.5, 11.5);
  pen.line(PROP_HEX.rim, 1.4, [-7, -38, -1, -42], 0.7);
  for (let i = 0; i < 8; i++) pen.at(0, -33, i * 0.785, () => pen.oval(IRON, 15.8, 0, 1.4, 1.4));
  pen.soft(RUST, [-5, -15, 4, -15, 6, -3, 1, 0, -4, -5]);
});

/** Two seats cut into the wall. One of them is worn down. */
export const WALL_NICHE = prop<unknown>('wall_niche', 64, [], (pen) => {
  for (const x of [-15, 15]) {
    pen.shape(BONE, [x - 13, -3, x - 13, -42, x, -58, x + 13, -42, x + 13, -3], { round: 3 });
    pen.flat(FIGURE_HEX.hollow, [x - 9, -5, x - 9, -40, x, -52, x + 9, -40, x + 9, -5]);
    slab(pen, STONE_DARK, x - 9, -5, 18, x < 0 ? 12 : 8, 1.5);
  }
});
