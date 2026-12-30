/** Flat things people walk over, for each place of the story. Centred on y = 0. */
import type { CoverSet, LitterKind } from '../../../data/regionThemes';
import { PIT_HEX, PROP_HEX, TILE_HEX } from '../../../data/visualPalette';
import type { Figure } from '../../atlas/figureBodies';
import { material, type Material, type Pen } from '../figureKit';
import { CHUNKS, FRONT_LITTER, HOSPITAL_LITTER, PORT_LITTER } from './frontCovers';
import { BRASS, CLOTH, HOLE, INK, IRON, IRON_DARK, PAPER, RUST, STONE, STONE_DARK, WOOD, WOOD_DARK, prop, slab } from './propKit';
import { FALLEN_BAGS, RUBBLE, SPENT_SHELLS, TARP } from './yardProps';

const GLASS = material(PROP_HEX.glass, 'metal', 1.3, 0.3);
const LINEN = material(PROP_HEX.linen, 'cloth', 0.6);
const LEATHER = material(PROP_HEX.leather, 'cloth', 0.9);
const CORN = material(TILE_HEX.stalks, 'cloth', 0.9);
const MOSS = material(PROP_HEX.moss, 'cloth', 0.9);

type Spot = readonly [number, number, number];

function scatter(pen: Pen, spots: readonly Spot[], paint: (i: number) => void): void {
  spots.forEach(([x, y, rot], i) => pen.at(x, y, rot, () => paint(i)));
}

function chips(pen: Pen, m: Material, dark: Material, spots: readonly Spot[]): void {
  scatter(pen, spots, (i) => {
    const s = 6 + ((i * 5) % 8);
    pen.shape(i % 2 ? dark : m, [-s, s * 0.3, -s * 0.5, -s * 0.6, s * 0.6, -s * 0.5, s, s * 0.2, s * 0.2, s * 0.6], { round: 0.6 });
  });
}

const SPOTS: readonly Spot[] = [[-24, -6, 0.3], [-9, -15, 1.2], [8, -4, -0.5], [22, -13, 0.8], [-13, 5, -0.2], [17, 7, 2.1], [1, 11, 0.5]];

const SCRAP = prop<unknown>('litter_scrap', 14, [], (pen) => {
  chips(pen, RUST, IRON_DARK, SPOTS.slice(0, 4));
  pen.oval(IRON, 14, 3, 10, 8);
  pen.oval(HOLE, 14, 3, 5, 4);
  pen.wire(PROP_HEX.rim, 1.8, [-30, 6, -18, 1, -10, 9, 0, 5, 4, 12]);
});

const INGOTS = prop<unknown>('litter_ingots', 14, [], (pen) => scatter(pen, [[-14, -6, 0.2], [8, -10, -0.4], [6, 6, 0.1]], () => {
  slab(pen, IRON_DARK, -13, 6, 26, 10, 1);
  slab(pen, IRON, -11, 3, 22, 7, 1);
}));

const STONES = prop<unknown>('litter_stones', 14, [], (pen) => chips(pen, STONE, STONE_DARK, SPOTS));

const REEDS = prop<unknown>('litter_reeds', 26, [], (pen) => {
  pen.soft(MOSS, [-22, 2, -10, -6, 9, -5, 23, 2, 8, 8, -12, 8]);
  for (const [x, lean, h] of [[-13, -8, 22], [-6, 2, 28], [2, 7, 24], [10, -3, 18], [15, 9, 20]] as const) pen.limb(MOSS, [x, 2, x + lean * 0.4, -h * 0.5, x + lean, -h], 2.6, 1);
});

const SHARDS = prop<unknown>('litter_shards', 12, [], (pen) => scatter(pen, SPOTS, (i) => {
  const s = 7 + ((i * 7) % 9);
  pen.shape(GLASS, [-s, 1, s * 0.2, -s * 0.42, s, 0, 0, s * 0.3], { round: 0.2 });
  pen.line(PIT_HEX.frostLight, 1, [-s, 1, s * 0.2, -s * 0.42, s, 0], 0.9);
}));

const SNOW = material(PIT_HEX.frostLight, 'cloth', 0.7, 0.4);

const DRIFT = prop<unknown>('litter_drift', 14, [], (pen) => {
  pen.soft(SNOW, [-42, 4, -26, -7, -4, -12, 18, -7, 41, 2, 24, 9, -8, 11, -30, 10], 0);
  pen.line(PIT_HEX.frostLight, 1.4, [-28, -3, -6, -8, 16, -4], 0.6);
});

/** Left open. Somebody chose what to keep. */
const SUITCASE = prop<unknown>('litter_suitcase', 20, [], (pen) => {
  pen.at(0, 0, -0.14, () => {
    slab(pen, LEATHER, -22, 13, 42, 24, 2);
    slab(pen, LINEN, -18, 10, 34, 17, 1);
    slab(pen, LEATHER, -22, -12, 42, 14, 2);
  });
  pen.soft(CLOTH, [-9, 5, 8, -1, 27, 9, 22, 18, 5, 14]);
  slab(pen, PAPER, -35, 14, 11, 8, 0.4);
});

const WHEEL = prop<unknown>('litter_wheel', 20, [], (pen) => {
  pen.oval(WOOD_DARK, 0, 0, 23, 15);
  pen.oval(HOLE, 0, 0, 18, 11);
  for (const [dx, dy] of [[18, 0], [9, 9], [-9, 9]] as const) pen.line(PROP_HEX.wood, 3, [-dx, -dy, dx, dy]);
  pen.oval(IRON, 0, 0, 5, 3.4);
  slab(pen, WOOD, 14, 17, 26, 4, 0.4);
});

const HUSKS = prop<unknown>('litter_husks', 12, [], (pen) => scatter(pen, SPOTS, (i) => {
  pen.shape(CORN, [-15, 1, -2, -4, 14, -1, 1, 3], { round: 0.6 });
  if (i % 3 === 0) pen.oval(BRASS, 3, 0, 6, 2.4);
}));

/** Always in pairs, always facing the same way. */
const SHOES = prop<unknown>('litter_shoes', 12, [], (pen) => {
  for (const y of [-6, 4]) {
    pen.shape(LEATHER, [-12, y - 3, -2, y - 3.6, 9, y - 4, 13, y, 9, y + 3, -12, y + 3], { round: 2 });
    pen.oval(HOLE, -6, y, 4.4, 2.2);
  }
});

const LETTERS = prop<unknown>('litter_letters', 10, [], (pen) => scatter(pen, SPOTS.slice(0, 6), (i) => {
  slab(pen, PAPER, -8, 5, 16, 11, 0.4);
  for (let l = 0; l < 3; l++) pen.line(INK, 0.8, [-5, -3 + l * 2.8, 5 - (i + l) % 3, -3 + l * 2.8], 0.55);
}));

const PLATES = prop<unknown>('litter_plates', 10, [], (pen) => {
  pen.oval(PAPER, -7, 0, 11, 8);
  pen.oval(LINEN, -7, 0, 7, 5);
  scatter(pen, [[11, -5, 0.4], [18, 5, 2], [8, 8, 1.1]], () => pen.shape(PAPER, [-6, 2, 0, -5, 7, 1], { round: 0.4 }));
  pen.line(PROP_HEX.rim, 1.8, [-25, 8, -17, -6]);
});

const TOY = prop<unknown>('litter_toy', 18, [], (pen) => {
  pen.shape(WOOD, [-14, -2, -12, -12, 5, -12, 8, -21, 16, -20, 17, -13, 11, -11, 10, -1], { round: 1.6 });
  for (const x of [-10, 7]) pen.oval(CLOTH, x, 1, 4.4, 4.4);
  pen.line(PROP_HEX.cloth, 1.6, [16, -15, 25, -3, 34, 1]);
});

export const LITTER: Readonly<Record<LitterKind, Figure<unknown>>> = {
  shells: SPENT_SHELLS, bags: FALLEN_BAGS, tarp: TARP, rubble: CHUNKS, scrap: SCRAP, ingots: INGOTS, stones: STONES, reeds: REEDS, shards: SHARDS, drift: DRIFT,
  suitcase: SUITCASE, wheel: WHEEL, husks: HUSKS, shoes: SHOES, letters: LETTERS, plates: PLATES, toy: TOY,
  belts: FRONT_LITTER, bandages: HOSPITAL_LITTER, nets: PORT_LITTER,
};

/** What is left of each cover once it breaks. */
export const COVER_REMAINS: Readonly<Record<CoverSet, Figure<unknown>>> = { war: RUBBLE, foundry: SCRAP, stone: STONES, glass: SHARDS, road: SUITCASE, home: RUBBLE, table: PLATES, front: SCRAP, hospital: HOSPITAL_LITTER, port: SCRAP, ancient: STONES };
