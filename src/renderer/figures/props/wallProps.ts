/** What hangs on the walls of each place, on a face 64 px tall whose foot is at y = 0. Up is negative. */
import type { WallDecorKind } from '../../../data/regionThemes';
import { FIGURE_HEX, PIT_HEX, PROP_GLOW_HEX, PROP_HEX, TILE_HEX } from '../../../data/visualPalette';
import type { Figure } from '../../atlas/figureBodies';
import { material } from '../figureKit';
import { WALL_HATCH, WALL_JUNCTION, WALL_NICHE, WALL_PORTHOLE, WALL_TRIAGE } from './frontCovers';
import { BRASS, CLOTH, HOLE, INK, IRON, IRON_DARK, PAPER, RUST, STONE_DARK, WOOD, WOOD_DARK, prop, slab } from './propKit';
import { WALL_PIPE, WALL_VENT, WALL_WINDOW } from './yardProps';

const FLAMES: readonly string[] = [PROP_GLOW_HEX.flame, PROP_GLOW_HEX.flameCore];
const MOSS = material(PROP_HEX.moss, 'cloth', 0.9);
const GLASS = material(PROP_HEX.glass, 'metal', 1.3, 0.3);

/** Mouth of a furnace with its door half open. */
const FURNACE = prop<unknown>('wall_furnace', 64, FLAMES, (pen) => {
  slab(pen, IRON_DARK, -29, -2, 58, 58, 2);
  pen.shape(STONE_DARK, [-22, -8, -22, -38, -13, -50, 13, -50, 22, -38, 22, -8], { round: 3 });
  pen.flat(PROP_GLOW_HEX.flame, [-16, -9, -16, -36, -10, -44, 10, -44, 16, -36, 16, -9]);
  pen.flat(PROP_GLOW_HEX.flameCore, [-11, -9, -9, -24, -3, -19, 2, -33, 6, -20, 11, -26, 12, -9]);
  for (const x of [-9, 0, 9]) pen.line(PROP_HEX.ironDark, 2.6, [x, -44, x, -9]);
  pen.rivets(FIGURE_HEX.noiseBone, [-26, -55, 26, -55, -26, -30, 26, -30, -26, -6, 26, -6], 1.2);
});

const GAUGE = prop<unknown>('wall_gauge', 60, [PROP_GLOW_HEX.shut], (pen) => {
  slab(pen, RUST, -3, 0, 6, 26, 1);
  pen.oval(IRON, 0, -34, 17, 17);
  pen.oval(PAPER, 0, -34, 12.5, 12.5);
  for (let i = 0; i < 7; i++) pen.at(0, -34, -2.4 + i * 0.8, () => pen.line(INK, 1.1, [8, 0, 11, 0]));
  pen.line(PROP_GLOW_HEX.shut, 2, [0, -34, 7, -41]);
  pen.oval(BRASS, 0, -34, 2.4, 2.4);
  slab(pen, IRON, -28, -28, 12, 6, 1);
});

const CHAIN = prop<unknown>('wall_chain', 70, [], (pen) => {
  for (const [x, long] of [[-13, 40], [12, 26]] as const) {
    for (let i = 0; i < long / 6; i++) pen.oval(i % 2 ? IRON : IRON_DARK, x, -62 + i * 6, i % 2 ? 1.6 : 3, 4);
    pen.wire(PROP_HEX.rim, 3.4, [x, -62 + long, x + 6, -57 + long, x + 4, -49 + long, x - 4, -50 + long]);
  }
});

/** Mouth of the water, with what it has left on the stone. */
const GRILLE = prop<unknown>('wall_grille', 60, [], (pen) => {
  pen.shape(STONE_DARK, [-22, 0, -22, -32, -12, -47, 12, -47, 22, -32, 22, 0], { round: 3 });
  pen.flat(FIGURE_HEX.hollow, [-16, 0, -16, -30, -9, -40, 9, -40, 16, -30, 16, 0]);
  for (const x of [-10, -3, 4, 11]) pen.line(PROP_HEX.iron, 2.6, [x, -39, x, 0]);
  pen.line(PROP_HEX.iron, 2.4, [-16, -20, 16, -20]);
  pen.soft(MOSS, [-17, -4, -8, -9, 6, -5, 15, -10, 18, 3, -18, 3]);
});

const MOSS_FALL = prop<unknown>('wall_moss', 66, [], (pen) => {
  pen.soft(MOSS, [-27, -68, 26, -68, 23, -50, 15, -53, 11, -29, 5, -49, -2, -44, -7, -16, -12, -46, -20, -52, -24, -36]);
  for (const x of [-18, -7, 4, 13]) pen.line(INK, 1, [x, -64, x + 1, -46], 0.45);
});

const NEEDLES = prop<unknown>('wall_needles', 72, [PROP_GLOW_HEX.rune], (pen) => {
  for (const [x, w, long] of [[-22, 5, 32], [-11, 7, 56], [3, 6, 40], [14, 8, 62], [25, 4, 26]] as const) {
    pen.shape(GLASS, [x - w, -72, x + w, -72, x + 1, -72 + long], { round: 0.4 });
    pen.line(PIT_HEX.frostLight, 1.2, [x - w * 0.3, -70, x + 0.6, -74 + long], 0.85);
  }
  pen.dot(PROP_GLOW_HEX.rune, 14, -48, 1.8, 7, 0.8);
});

const FROST_WINDOW = prop<unknown>('wall_frost_window', 66, [PROP_GLOW_HEX.rune], (pen) => {
  pen.shape(IRON, [-19, -4, -19, -48, 0, -66, 19, -48, 19, -4], { round: 1 });
  pen.flat(PROP_HEX.glassDark, [-14, -8, -14, -46, 0, -59, 14, -46, 14, -8]);
  pen.flat(PROP_GLOW_HEX.rune, [-14, -30, 3, -56, 11, -49, -14, -14], 0.55);
  pen.line(PROP_HEX.ironDark, 2.4, [0, -60, 0, -8]);
  pen.line(PROP_HEX.ironDark, 2, [-14, -32, 14, -32]);
  pen.soft(material(PROP_HEX.linen, 'cloth', 0.6), [-21, -2, -14, -12, -3, -7, 8, -13, 20, -3]);
});

/** Boards nailed over a window by somebody who meant to come back. */
const BOARDS = prop<unknown>('wall_boards', 62, [], (pen) => {
  pen.flat(FIGURE_HEX.hollow, [-20, -8, -20, -50, 20, -50, 20, -8]);
  for (const [y, rot] of [[-14, 0.06], [-28, -0.09], [-41, 0.04]] as const) {
    pen.at(0, y, rot, () => {
      slab(pen, y === -28 ? WOOD_DARK : WOOD, -26, 5, 52, 10, 0.6);
      pen.rivets(FIGURE_HEX.noiseBone, [-21, 0, 21, 0], 1.2);
    });
  }
});

const WIRE = prop<unknown>('wall_wire', 52, [], (pen) => {
  for (const x of [-27, 24]) slab(pen, WOOD_DARK, x, 0, 6, 50, 1);
  for (const y of [-14, -28, -42]) {
    pen.wire(PROP_HEX.rim, 1.2, [-24, y, -8, y + 3, 9, y + 2, 27, y - 1]);
    for (const x of [-15, 0, 14]) pen.wire(PROP_HEX.rim, 1, [x - 3, y - 2, x + 3, y + 6]);
  }
  pen.shape(CLOTH, [3, -41, 13, -40, 11, -27, 7, -30, 4, -24], { round: 1 });
});

/** Window of the house: curtains, and dinner light behind them. */
const HOME_WINDOW = prop<unknown>('wall_home_window', 68, FLAMES, (pen) => {
  slab(pen, WOOD, -25, -6, 50, 58, 1);
  pen.flat(PROP_GLOW_HEX.flame, [-19, -11, -19, -58, 19, -58, 19, -11], 0.85);
  pen.flat(PROP_GLOW_HEX.flameCore, [-9, -11, -7, -52, 7, -52, 9, -11], 0.8);
  pen.line(PROP_HEX.woodDark, 2.6, [0, -58, 0, -11]);
  pen.line(PROP_HEX.woodDark, 2.2, [-19, -36, 19, -36]);
  pen.shape(CLOTH, [-23, -62, -6, -62, -11, -38, -18, -10, -25, -9], { round: 2 });
  pen.shape(CLOTH, [23, -62, 6, -62, 11, -38, 18, -10, 25, -9], { round: 2 });
  slab(pen, BRASS, -28, -61, 56, 4, 1);
  slab(pen, WOOD, -28, -4, 56, 5, 0.6);
});

/** A family portrait. One of the faces has been taken out with care. */
const PORTRAIT = prop<unknown>('wall_portrait', 62, [], (pen) => {
  slab(pen, BRASS, -21, -14, 42, 46, 1.5);
  pen.flat(PROP_HEX.woodDark, [-16, -19, -16, -55, 16, -55, 16, -19]);
  for (const [x, y, h] of [[-9, -40, 0], [1, -44, 1], [10, -38, 0]] as const) {
    pen.flat(PROP_HEX.ironDark, [x - 6, -19, x - 5, y + 7, x + 5, y + 7, x + 6, -19]);
    pen.dot(h ? FIGURE_HEX.hollow : PROP_HEX.sand, x, y, 3.6, 4.4);
  }
});

const SHELF = prop<unknown>('wall_shelf', 58, [], (pen) => {
  for (const y of [-16, -38]) slab(pen, WOOD, -28, y, 56, 5, 0.5);
  for (const [x, y] of [[-20, -30], [-6, -30], [9, -52], [22, -52]] as const) {
    pen.oval(PAPER, x, y, 6.4, 7);
    pen.oval(material(TILE_HEX.wallpaper, null, 0.7), x, y, 3.4, 3.8);
  }
  for (const [x, h, m] of [[-24, 15, CLOTH], [-18, 13, WOOD_DARK], [-12, 16, IRON]] as const) slab(pen, m, x, -43, 5, h, 0.4);
  slab(pen, BRASS, 10, -21, 10, 11, 2);
});

/** All of them stopped at the same hour. */
const CLOCK = prop<unknown>('wall_clock', 66, [], (pen) => {
  slab(pen, WOOD_DARK, -12, -4, 24, 40, 1.5);
  pen.flat(FIGURE_HEX.hollow, [-7, -9, -7, -30, 7, -30, 7, -9]);
  pen.line(PROP_HEX.shell, 1.6, [0, -30, 3, -17]);
  pen.oval(BRASS, 3.4, -15, 3.6, 3.6);
  pen.oval(WOOD, 0, -48, 17, 17);
  pen.oval(PAPER, 0, -48, 12.6, 12.6);
  pen.line(INK, 2, [0, -48, -6, -53]);
  pen.line(INK, 1.4, [0, -48, 2, -58]);
  pen.oval(HOLE, 0, -48, 1.5, 1.5);
});

/** `sign` is painted on the wall itself (`regionArt/yardWalls.ts`). */
export const WALL_DECOR: Readonly<Record<Exclude<WallDecorKind, 'sign'>, Figure<unknown>>> = {
  window: WALL_WINDOW, pipe: WALL_PIPE, vent: WALL_VENT, furnace: FURNACE, gauge: GAUGE, chain: CHAIN, grille: GRILLE, moss: MOSS_FALL, needles: NEEDLES,
  frost_window: FROST_WINDOW, boards: BOARDS, wire: WIRE, home_window: HOME_WINDOW, portrait: PORTRAIT, shelf: SHELF, clock: CLOCK,
  hatch: WALL_HATCH, junction: WALL_JUNCTION, triage: WALL_TRIAGE, porthole: WALL_PORTHOLE, niche: WALL_NICHE,
};
