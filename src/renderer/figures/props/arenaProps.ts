/**
 * What can be used or broken in the rooms of a run, made of the place where it stands: the support that falls, the thing
 * that stores the power of the place, the conduit that shoots it and the barricade. Feet at y = 0, up is negative.
 */
import type { CoverSet } from '../../../data/regionThemes';
import { FIGURE_HEX, PIT_HEX, PROP_GLOW_HEX, PROP_HEX, TILE_HEX } from '../../../data/visualPalette';
import { material, type Pen } from '../figureKit';
import type { Motion } from '../figurePose';
import { BRASS, BRICK, CANVAS_DARK, CLOTH, HOLE, INK, IRON, IRON_DARK, OLIVE, PAPER, RUST, SAND, STONE, STONE_DARK, WOOD, WOOD_DARK, box, boards, flame, lighter, prop, sandbags, slab } from './propKit';

const GLASS = material(PROP_HEX.glass, 'metal', 1.3, 0.3);
const GLASS_DARK = material(PROP_HEX.glassDark, 'metal', 1.1, 0.3);
const HUSK = material(TILE_HEX.stalks, 'cloth', 0.9);
const LINEN = material(PROP_HEX.linen, 'cloth', 0.6);

export interface SupportLook {
  readonly place: CoverSet;
  /** 0 whole, 1 cracked, 2 about to fall. */
  readonly worn: 0 | 1 | 2;
}

function cracks(pen: Pen, worn: number, hot: boolean): void {
  if (worn === 0) return;
  const tone = hot ? PROP_GLOW_HEX.flame : INK;
  pen.line(tone, 2, [-13, -66, -3, -54, -10, -42, 2, -30]);
  if (worn < 2) return;
  pen.line(tone, 2, [2, -30, 13, -20, 8, -6]);
  pen.line(tone, 1.4, [-3, -54, 12, -47, 16, -38]);
  pen.flat(FIGURE_HEX.hollow, [-10, -42, 2, -30, -6, -26, -15, -33]);
}

const SUPPORTS: Readonly<Record<CoverSet, (pen: Pen) => void>> = {
  war: (pen) => {
    // Concrete with its iron showing where a shell took the corner.
    box(pen, STONE_DARK, -24, 0, 48, 10, 8);
    slab(pen, STONE, -18, -10, 36, 64, 2);
    for (const y of [-26, -42, -58]) pen.line(INK, 1, [-17, y, 17, y], 0.5);
    pen.shape(HOLE, [6, -74, 18, -74, 18, -56, 12, -60], { round: 1, edge: false });
    for (const x of [9, 14]) pen.wire(PROP_HEX.copper, 1.6, [x, -57, x + 1, -70, x + 5, -80]);
    box(pen, STONE_DARK, -24, -70, 30, 9, 8);
    pen.flat(PROP_HEX.yellow, [-17, -14, 17, -14, 17, -20, -17, -20], 0.6);
  },
  foundry: (pen) => {
    box(pen, IRON_DARK, -24, 0, 48, 9, 8);
    slab(pen, BRICK, -17, -9, 34, 62, 1);
    for (let i = 1; i < 7; i++) {
      pen.line(INK, 1, [-16, -9 - i * 9, 16, -9 - i * 9], 0.7);
      for (const x of i % 2 ? [-6, 6] : [-11, 0, 11]) pen.line(INK, 1, [x, -9 - i * 9, x, -i * 9], 0.6);
    }
    for (const y of [-20, -52]) slab(pen, RUST, -20, y, 40, 7, 1);
    box(pen, IRON, -23, -70, 46, 9, 9);
  },
  stone: (pen) => {
    box(pen, STONE_DARK, -24, 0, 48, 12, 8);
    for (let i = 0; i < 4; i++) slab(pen, i % 2 ? STONE : STONE_DARK, -17 + (i % 2), -12 - i * 14, 34, 15, 3);
    box(pen, STONE, -23, -68, 46, 10, 9);
    pen.soft(material(PROP_HEX.moss, 'cloth', 0.9), [-22, -76, -6, -80, -10, -66, -16, -56]);
  },
  glass: (pen) => {
    box(pen, STONE_DARK, -22, 0, 44, 8, 8);
    pen.shape(GLASS_DARK, [-18, -8, -21, -46, -9, -92, 3, -60, 4, -8], { round: 1 });
    pen.shape(GLASS, [-4, -8, -2, -52, 9, -78, 19, -40, 17, -8], { round: 1 });
    pen.line(PIT_HEX.frostLight, 1.3, [-9, -90, -7, -50, -11, -12], 0.8);
    pen.line(PIT_HEX.frostLight, 1.2, [9, -76, 8, -40, 11, -12], 0.7);
    pen.soft(LINEN, [-26, 3, -14, -6, 4, -5, 22, -7, 27, 2, 3, 8]);
  },
  road: (pen) => {
    // Telegraph post on a broken base, wires down.
    for (const [x, y, r] of [[-15, 0, 9], [12, 1, 10], [0, 5, 9]] as const) pen.oval(STONE_DARK, x, y, r, r * 0.7);
    slab(pen, WOOD_DARK, -7, 0, 14, 92, 2);
    for (const y of [-78, -62]) {
      slab(pen, WOOD, -28, y, 56, 6, 1);
      for (const x of [-24, -13, 13, 24]) slab(pen, PAPER, x - 2, y - 6, 4, 6, 1.5);
    }
    pen.wire(PROP_HEX.ironDark, 1.8, [24, -84, 32, -40, 22, -8, 34, 5]);
    pen.wire(PROP_HEX.ironDark, 1.8, [-24, -68, -34, -30, -26, 3]);
    pen.soft(HUSK, [-20, 4, -13, -11, -6, 4]);
  },
  home: (pen) => {
    // Turned column of the staircase, with its garland.
    box(pen, WOOD_DARK, -23, 0, 46, 13, 8);
    pen.shape(WOOD, [-14, -13, -17, -26, -10, -36, -13, -58, -9, -70, 9, -70, 13, -58, 10, -36, 17, -26, 14, -13], { round: 4 });
    for (const y of [-26, -37, -60]) pen.line(PROP_HEX.shell, 1.8, [-13, y, 13, y], 0.8);
    box(pen, WOOD_DARK, -22, -70, 44, 9, 9);
    pen.wire(PROP_HEX.olive, 4, [-18, -74, -20, -48, 0, -42, 20, -54, 18, -74]);
  },
  table: (pen) => SUPPORTS.home(pen),
  front: (pen) => SUPPORTS.war(pen),
  hospital: (pen) => SUPPORTS.war(pen),
  port: (pen) => SUPPORTS.foundry(pen),
  ancient: (pen) => SUPPORTS.stone(pen),
};

export const SUPPORT = prop<SupportLook>('support', 84, [PROP_GLOW_HEX.flame], (pen, _m, { place, worn }) => {
  SUPPORTS[place](pen);
  cracks(pen, worn, worn === 2);
});

/** On the ground after the support fell. */
export const SUPPORT_REMAINS = prop<{ readonly place: CoverSet }>('support_remains', 16, [], (pen, _m, { place }) => {
  const m = { war: STONE, foundry: BRICK, stone: STONE, glass: GLASS, road: WOOD_DARK, home: WOOD, table: WOOD, front: STONE, hospital: STONE, port: RUST, ancient: STONE_DARK }[place];
  for (const [x, y, w, h, turn] of [[-9, 0, 19, 13, 0.3], [9, 5, 15, 11, -0.5], [-2, -8, 12, 9, 0.9]] as const) {
    pen.at(x, y, turn, () => pen.shape(m, [-w / 2, -h, w / 2 - 2, -h - 2, w / 2, 0, -w / 2 + 3, 1], { round: 1 }));
  }
  for (const [x, y] of [[-20, 4], [19, -4], [3, 11], [-14, -12]] as const) pen.oval(m, x, y, 2.8, 2.1);
});

export interface ChargeLook {
  readonly place: CoverSet;
  readonly ready: boolean;
}

type Charge = (pen: Pen, m: Motion, ready: boolean) => void;

const CHARGES: Readonly<Record<CoverSet, Charge>> = {
  war: (pen, _m, ready) => {
    // Field battery: two coils on a crate of cells.
    box(pen, OLIVE, -21, 0, 42, 20, 8);
    for (const x of [-15, -5, 5]) slab(pen, IRON_DARK, x, -3, 8, 12, 0.6);
    for (const x of [-11, 11]) {
      slab(pen, IRON_DARK, x - 3, -24, 6, 26, 1);
      for (let i = 0; i < 5; i++) pen.line(PROP_HEX.copper, 3, [x - 6, -28 - i * 4.4, x + 6, -29.5 - i * 4.4]);
      pen.oval(BRASS, x, -53, 5, 4);
    }
    if (ready) pen.line(PROP_GLOW_HEX.rune, 2, [-7, -54, -2, -58, 1, -51, 7, -55]);
  },
  foundry: (pen, m, ready) => {
    for (const x of [-13, 10]) slab(pen, IRON_DARK, x, 0, 4, 20, 0.6);
    pen.shape(RUST, [-21, -36, 21, -36, 14, -17, -14, -17], { round: 3 });
    pen.oval(HOLE, 0, -36, 19, 6);
    for (const x of [-10, 0, 10]) pen.oval(IRON_DARK, x, -37, 6, 4);
    if (ready) for (const [x, s] of [[-8, 18], [8, 16], [0, 27]] as const) flame(pen, x, -36, s, m);
  },
  stone: (pen, m, ready) => CHARGES.foundry(pen, m, ready),
  glass: (pen, _m, ready) => {
    box(pen, IRON_DARK, -15, 0, 30, 10, 7);
    for (const s of [-1, 1]) pen.wire(PROP_HEX.shell, 2.4, [s * 11, -12, s * 21, -32, s * 12, -52]);
    pen.shape(ready ? lighter(GLASS, 0.25) : GLASS_DARK, [0, -64, 12, -42, 0, -16, -12, -42], { round: 0.8 });
    pen.line(ready ? PROP_GLOW_HEX.rune : INK, 1.6, [0, -61, 0, -20], 0.9);
    pen.line(ready ? PROP_GLOW_HEX.rune : INK, 1.2, [-10, -42, 10, -42], 0.8);
  },
  road: (pen, _m, ready) => {
    // Something the Salinar grew around a drum.
    slab(pen, OLIVE, -13, 0, 26, 27, 3);
    pen.line(INK, 1, [-13, -13, 13, -13], 0.7);
    for (const s of [-1, 1]) pen.wire(TILE_HEX.stalks, 4, [s * 5, -2, s * 21, -16, s * 13, -38]);
    pen.soft(HUSK, [-17, -29, -12, -53, 0, -60, 13, -52, 17, -29, 0, -23]);
    for (const [x, y, r] of [[-6, -42, 4.4], [6, -47, 3.6], [3, -34, 4.8]] as const) {
      pen.oval(HOLE, x, y, r + 1, r);
      if (ready) pen.dot(PROP_GLOW_HEX.ready, x, y, r - 1);
    }
  },
  home: (pen, m, ready) => {
    pen.oval(BRASS, 0, -1, 14, 6);
    slab(pen, BRASS, -2.4, -3, 4.8, 38, 1);
    pen.wire(PROP_HEX.shell, 3, [-19, -42, -14, -28, 0, -26, 14, -28, 19, -42]);
    for (const [x, y] of [[-19, -42], [0, -42], [19, -42]] as const) {
      pen.oval(BRASS, x, y, 5, 2.6);
      slab(pen, PAPER, x - 2.4, y, 4.8, 12, 1);
      if (ready) flame(pen, x, y - 12, 11, m);
    }
  },
  table: (pen, m, ready) => CHARGES.home(pen, m, ready),
  front: (pen, m, ready) => CHARGES.war(pen, m, ready),
  hospital: (pen, m, ready) => CHARGES.war(pen, m, ready),
  port: (pen, m, ready) => CHARGES.foundry(pen, m, ready),
  ancient: (pen, m, ready) => CHARGES.foundry(pen, m, ready),
};

export const CHARGE = prop<ChargeLook>('charge', 64, [PROP_GLOW_HEX.rune, PROP_GLOW_HEX.flame, PROP_GLOW_HEX.flameCore, PROP_GLOW_HEX.ready], (pen, m, { place, ready }) => CHARGES[place](pen, m, ready));

export type Heading = 'n' | 's' | 'w' | 'e';

export interface ConduitLook {
  readonly heading: Heading;
  readonly ready: boolean;
}

/** Valve box with the nozzle on the side where it shoots. */
export const CONDUIT = prop<ConduitLook>('conduit', 48, [PROP_GLOW_HEX.flame, PROP_GLOW_HEX.shut], (pen, _m, { heading, ready }) => {
  const nozzle = (): void => {
    if (heading === 'n') box(pen, RUST, -7, -30, 14, 7, 13);
    else if (heading === 's') {
      pen.oval(RUST, 0, -13, 9, 9);
      pen.oval(HOLE, 0, -13, 5.6, 5.6);
    } else pen.at(0, 0, 0, () => {
      slab(pen, RUST, 14, -10, 15, 11, 1);
      slab(pen, IRON, 26, -8, 5, 15, 1);
    }, heading === 'w');
  };
  if (heading === 'n') nozzle();
  box(pen, IRON, -17, 0, 34, 27, 9);
  pen.rivets(FIGURE_HEX.noiseBone, [-14, -24, 14, -24, -14, -3, 14, -3], 0.9);
  if (heading !== 'n') nozzle();
  pen.oval(CLOTH, -4, -37, 9, 5);
  pen.oval(HOLE, -4, -37, 5.6, 2.8);
  slab(pen, IRON_DARK, 8, -30, 6, 9, 1);
  pen.dot(ready ? PROP_GLOW_HEX.flame : PROP_GLOW_HEX.shut, 11, -40, 2.8);
});

export interface BarricadeLook {
  readonly place: CoverSet;
  /** Across the way, or along it. */
  readonly wide: boolean;
}

export const BARRICADE = prop<BarricadeLook>('barricade', 40, [], (pen, _m, { place, wide }) => {
  const m = { war: WOOD, foundry: RUST, stone: STONE, glass: GLASS_DARK, road: WOOD_DARK, home: WOOD, table: WOOD, front: IRON, hospital: IRON, port: RUST, ancient: STONE_DARK }[place];
  if (!wide) {
    for (const y of [-26, -6, 14]) box(pen, m, -11, y, 22, 20, 9);
    pen.limb(WOOD_DARK, [-10, 13, 9, -44], 5, 5);
    return;
  }
  for (const x of [-21, 15]) slab(pen, WOOD_DARK, x, 5, 6, 40, 0.8);
  for (const [y, dx] of [[-3, -1], [-15, 1], [-27, -2]] as const) {
    slab(pen, m, -29 + dx, y, 58, 10, 0.8);
    boards(pen, -29 + dx, y, 58, 10, 2);
  }
  pen.limb(m, [-24, 2, 23, -31], 6, 6);
  if (place === 'war') sandbags(pen, -28, 9, 4, 16);
  else if (place === 'home') pen.shape(CANVAS_DARK, [-6, -37, 20, -38, 22, -14, 6, -19, -8, -12], { round: 2 });
  else if (place === 'road') pen.wire(PROP_HEX.iron, 1.6, [-30, -26, -14, -40, 0, -26, 15, -41, 30, -28]);
  else if (place === 'foundry') for (const x of [-12, 9]) pen.oval(IRON_DARK, x, -20, 5, 5);
  else pen.soft(SAND, [-27, 9, -14, 1, 4, 3, 24, 1, 28, 9]);
});
