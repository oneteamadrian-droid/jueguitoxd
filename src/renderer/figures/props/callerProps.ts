/** Where whoever calls on the radio was caught (`src/data/radioVoices.ts`), and the set they call with. Feet at y = 0. */
import type { VoiceId } from '../../../data/radioVoices';
import { ELEMENTAL_LIGHT_HEX, FIGURE_HEX, PROP_GLOW_HEX, PROP_HEX } from '../../../data/visualPalette';
import type { Figure } from '../../atlas/figureBodies';
import { material, type Pen } from '../figureKit';
import type { SurvivorId } from '../survivorFigures';
import { BRASS, BRICK, CANVAS, CLOTH, FLAME_GLOW, HOLE, IRON, IRON_DARK, OLIVE, PAPER, RUST, STONE_DARK, WOOD, WOOD_DARK, boards, box, lantern, prop, slab } from './propKit';

const LINEN = material(PROP_HEX.linen, 'cloth', 0.6);
const GLASS = material(PROP_HEX.glass, null, 0.8);
const GLASS_DARK = material(PROP_HEX.glassDark, null, 0.7);
const STRAW = material(PROP_HEX.straw, 'cloth', 0.8);
const VAN = material(FIGURE_HEX.bandage, 'metal', 0.8);

export interface CallerPlaceLook {
  /** Somebody already got them out. */
  readonly open: boolean;
}
type Paint = (pen: Pen, look: CallerPlaceLook) => void;

/** A shelf of spare valves, on top of him or pushed aside. */
const shelf: Paint = (pen, { open }) => {
  pen.at(open ? 34 : 10, open ? -8 : -10, open ? 0.12 : 0.34, () => {
    slab(pen, WOOD_DARK, -36, 6, 74, 8, 1);
    slab(pen, WOOD_DARK, -36, -28, 74, 7, 1);
    for (const x of [-36, 32]) slab(pen, WOOD, x, 6, 6, 40, 0.8);
    slab(pen, WOOD, -30, -10, 62, 4, 0.6);
    for (let i = 0; i < 6; i++) {
      pen.oval(GLASS, -24 + i * 10, -17, 3, 4.6);
      pen.line(PROP_HEX.shell, 1.6, [-26 + i * 10, -12.4, -22 + i * 10, -12.4]);
    }
  });
  for (const [x, y] of [[-34, 4], [-22, 9], [44, 10], [30, 13], [-6, 12]] as const) { pen.oval(GLASS, x, y, 3.2, 2.4); pen.line(PROP_HEX.shell, 1.4, [x + 3, y, x + 6, y + 1]); }
};

/** The ambulance on its side: the cab, one door towards the sky and the light inside. */
const ambulance: Paint = (pen, { open }) => {
  pen.shape(VAN, [-74, 4, -78, -46, -66, -58, 36, -58, 62, -44, 72, -22, 72, 4], { round: 5 });
  pen.shape(IRON_DARK, [-76, 6, -72, -4, 70, -4, 74, 6], { round: 2 });
  for (const x of [-48, 42]) { pen.oval(IRON_DARK, x, -58, 14, 12); pen.oval(IRON, x, -58, 6, 5); }
  pen.shape(open ? HOLE : GLASS_DARK, [30, -50, 54, -40, 62, -22, 30, -22], { round: 2 });
  pen.line(PROP_HEX.glass, 1, [36, -44, 52, -30], 0.5);
  if (!open) pen.dot(PROP_GLOW_HEX.flame, 40, -30, 3.4, 2.6, 0.85);
  pen.shape(CLOTH, [-42, -46, -30, -46, -30, -38, -22, -38, -22, -26, -30, -26, -30, -18, -42, -18, -42, -26, -50, -26, -50, -38, -42, -38], { round: 0.8 });
  pen.wire(PROP_HEX.leather, 2.6, [30, -26, 22, -12, 26, 2]);
  pen.dot(FIGURE_HEX.ink, 66, 8, 22, 4, 0.5);
};

/** The small furnace, cold, with its door. By the hours on the inside. */
const furnace: Paint = (pen, { open }) => {
  box(pen, BRICK, -36, 2, 72, 58, 12);
  for (const y of [-12, -26, -40]) pen.line(FIGURE_HEX.ink, 1, [-35, y, 35, y], 0.5);
  pen.shape(HOLE, [-22, 0, -22, -36, -12, -46, 12, -46, 22, -36, 22, 0], { round: 3 });
  if (open) {
    for (let i = 0; i < 7; i++) pen.line(PROP_HEX.shell, 1.3, [-14 + i * 4.4, -34, -14.6 + i * 4.4, -24], 0.75);
    pen.shape(IRON, [24, 6, 40, 10, 42, -36, 34, -46, 24, -38], { round: 2 });
  } else {
    pen.shape(IRON, [-21, 1, -21, -35, -12, -44, 12, -44, 21, -35, 21, 1], { round: 3 });
    pen.shape(HOLE, [-8, -36, 8, -36, 8, -30, -8, -30], { round: 1 });
    pen.wire(PROP_HEX.rim, 2.6, [10, -20, 16, -20, 16, -12]);
  }
  slab(pen, IRON_DARK, -8, -58, 16, 26, 2);
};

/** What fell from the ladle, black by now except for the middle, and his tools. */
const slag: Paint = (pen, { open }) => {
  pen.soft(material(FIGURE_HEX.oddSlagCrust, 'rust', 0.9), [-46, -8, -20, -22, 16, -20, 50, -10, 46, 6, 8, 12, -34, 8]);
  for (const [x, y, w] of [[-12, -8, 12], [16, -4, 9], [-28, 0, 7]] as const) { pen.dot(FIGURE_HEX.oddSlagHot, x, y, w, w * 0.4, open ? 0.35 : 0.75); if (!open) pen.dot(PROP_GLOW_HEX.flame, x, y, w * 0.5, w * 0.18, 0.8); }
  pen.at(-40, -20, 0.5, () => { slab(pen, WOOD_DARK, -3, 26, 5, 44, 1.5); box(pen, IRON, -11, -16, 21, 10, 3); });
  pen.shape(RUST, [34, -34, 62, -30, 58, -4, 38, -6], { round: 3 });
  pen.shape(HOLE, [37, -31, 58, -28, 56, -24, 38, -27], { round: 1 });
};

/** Doors that he drew on the floor, and one that stands. */
const doors: Paint = (pen, { open }) => {
  slab(pen, STONE_DARK, -24, 0, 6, 84, 1);
  slab(pen, STONE_DARK, 18, 0, 6, 84, 1);
  slab(pen, STONE_DARK, -28, -80, 56, 8, 1);
  slab(pen, open ? HOLE : IRON, -18, 0, 36, 79, 0.6);
  if (!open) { boards(pen, -18, 0, 36, 79, 4); pen.dot(PROP_HEX.shell, 12, -36, 2); }
  pen.line(ELEMENTAL_LIGHT_HEX.frost, 0.9, [-18, -79, -18, 0], 0.5);
  for (const [x, y, t] of [[-54, 6, -0.3], [44, 8, 0.24], [-38, 16, 0.12], [62, -4, -0.14]] as const) {
    pen.at(x, y, t, () => { pen.shape(PAPER, [-10, -7, 10, -7, 10, 7, -10, 7], { round: 0.6 }); pen.line(FIGURE_HEX.sahriCord, 0.8, [-5, 5, -5, -4, 3, -4, 3, 5], 0.85); });
  }
};

/** Two mirrors under their sheets, and the one that is not. */
const mirrors: Paint = (pen, { open }) => {
  for (const [x, covered] of [[-44, true], [44, true], [0, open]] as const) {
    slab(pen, IRON_DARK, x - 17, 0, 34, 74, 3);
    if (covered) {
      pen.soft(LINEN, [x - 20, -78, x, -82, x + 20, -78, x + 21, -30, x + 18, -4, x + 6, -9, x - 5, -3, x - 19, -8, x - 21, -36]);
      pen.line(FIGURE_HEX.ink, 0.8, [x - 8, -70, x - 10, -14], 0.3);
      pen.line(FIGURE_HEX.ink, 0.8, [x + 8, -72, x + 10, -18], 0.3);
    } else {
      pen.shape(GLASS_DARK, [x - 13, -70, x + 13, -70, x + 13, -5, x - 13, -5], { round: 1 });
      pen.line(PROP_HEX.glass, 1.4, [x - 8, -60, x + 6, -34], 0.7);
      pen.line(FIGURE_HEX.allyRim, 0.7, [x + 4, -64, x + 9, -48], 0.6);
    }
  }
};

/** What is left of a place to rest on the Shore: a pack, a lamp, and the blue cord tied to nobody. */
const cord: Paint = (pen) => {
  pen.soft(material(FIGURE_HEX.sahriCape, 'cloth', 0.8), [-48, -10, -20, -30, 12, -26, 22, -4, -14, 4, -44, 4]);
  pen.shape(material(FIGURE_HEX.sahriCloth, 'cloth', 0.9), [26, -26, 50, -28, 54, 0, 24, 2], { round: 5 });
  pen.strap(FIGURE_HEX.leather, 2.2, [30, -27, 32, 1]);
  pen.wire(FIGURE_HEX.sahriCord, 2.2, [-20, -14, -44, -2, -58, 8, -76, 6, -84, 12]);
  pen.oval(material(FIGURE_HEX.sahriCord, 'cloth', 0.9), -60, 7, 3.6, 3);
  lantern(pen, 62, 4, true, 0.8);
};

/** The mouth of the silo and the grain that came out of it. */
const silo: Paint = (pen, { open }) => {
  pen.shape(IRON, [-46, 0, -46, -78, -34, -90, 34, -90, 46, -78, 46, 0], { round: 4 });
  for (const y of [-22, -46, -70]) pen.line(FIGURE_HEX.ink, 1.4, [-45, y, 45, y], 0.6);
  pen.rivets(PROP_HEX.rim, [-38, -30, 38, -30, -38, -54, 38, -54], 1.2);
  pen.shape(open ? HOLE : STRAW, [-22, 0, -22, -40, 22, -40, 22, 0], { round: 2 });
  pen.shape(RUST, open ? [22, -42, 48, -48, 48, -6, 22, 0] : [-24, -46, 24, -46, 24, -38, -24, -38], { round: 1.4 });
  pen.soft(STRAW, open ? [-60, 6, -30, -14, 0, -20, 34, -13, 64, 6, 0, 14] : [-38, 5, -18, -20, 10, -24, 32, -14, 42, 6, 0, 10]);
  for (let i = 0; i < 16; i++) pen.dot(i % 2 ? PROP_HEX.yellow : PROP_HEX.shell, -30 + ((i * 23) % 62), -8 + ((i * 7) % 15), 1.7, 1.2, 0.9);
};

/** A table laid for two. One plate never gets cold. */
const supper: Paint = (pen, { open }) => {
  for (const x of [-42, 38]) slab(pen, WOOD_DARK, x, 2, 5, 30, 1);
  pen.soft(LINEN, [-52, -32, -44, -46, 46, -46, 54, -32, 54, -16, 40, -20, 20, -15, 0, -20, -22, -15, -40, -20, -54, -16]);
  for (const x of [-22, 24]) { pen.oval(material(FIGURE_HEX.allyRim, null, 0.7), x, -37, 11, 5); pen.oval(material(x < 0 ? PROP_HEX.linenShade : PROP_HEX.copper, null, 0.7), x, -37.4, 7.6, 3.2); }
  if (!open) for (const [x, k] of [[18, 0], [24, 4], [30, 1]] as const) pen.wire(FIGURE_HEX.allyRim, 1, [x, -43, x + 3, -50 - k, x - 1, -57 - k, x + 2, -64 - k]);
  pen.line(PROP_HEX.rim, 1.2, [36, -40, 42, -34]);
  slab(pen, WOOD, 50, 4, 20, 24, 1.5);
  slab(pen, WOOD, 64, 4, 6, 52, 1.5);
};

/** A corner between crates, with everything that she wrote. */
const notes: Paint = (pen) => {
  box(pen, WOOD, -62, 0, 40, 34, 9);
  boards(pen, -62, 0, 40, 34, 3);
  box(pen, OLIVE, 22, 0, 44, 26, 9);
  box(pen, WOOD_DARK, 30, -34, 28, 20, 7);
  for (const [x, y, t] of [[-10, 6, 0.3], [8, 11, -0.2], [-26, 13, -0.5], [28, 13, 0.14], [-44, -44, 0.1], [2, -2, 0.7]] as const) {
    pen.at(x, y, t, () => { pen.shape(PAPER, [-6, -4.6, 6, -4.6, 6, 4.6, -6, 4.6], { round: 0.5 }); for (const l of [-2, 0.4, 2.6]) pen.line(FIGURE_HEX.ink, 0.7, [-4, l, 3.6, l], 0.7); });
  }
};

const place = (id: SurvivorId, height: number, glow: readonly string[], paint: Paint): Figure<CallerPlaceLook> => prop<CallerPlaceLook>(`caller_${id}`, height, glow, (pen, _m, look) => paint(pen, look));

export const CALLER_PLACES: Readonly<Record<SurvivorId, Figure<CallerPlaceLook>>> = {
  lorenzo: place('lorenzo', 50, [], shelf),
  sabina: place('sabina', 72, [PROP_GLOW_HEX.flame], ambulance),
  adela: place('adela', 86, [], furnace),
  nicanor: place('nicanor', 40, [PROP_GLOW_HEX.flame, FIGURE_HEX.oddSlagHot], slag),
  efrain: place('efrain', 90, [], doors),
  rita: place('rita', 82, [], mirrors),
  nahil: place('nahil', 34, FLAME_GLOW, cord),
  pilar: place('pilar', 92, [], silo),
  anselmo: place('anselmo', 66, [], supper),
  olalla: place('olalla', 58, [], notes),
};

export const isCallerPlace = (id: VoiceId): id is SurvivorId => id in CALLER_PLACES;

export type CallerSetState = 'on' | 'off' | 'broken';

/** A field set with its whip. The lamp is all there is to see of whoever speaks. */
export const CALLER_SET = prop<{ readonly state: CallerSetState }>('caller_set', 44, FLAME_GLOW, (pen, _m, { state }) => {
  const broken = state === 'broken';
  pen.wire(PROP_HEX.iron, 1.6, broken ? [6, -17, 12, -24, 20, -18] : [6, -17, 8, -30, 7.4, -42]);
  box(pen, OLIVE, -10, 0, 20, 14, 5);
  pen.oval(IRON, -4, -7, 4, 4);
  pen.oval(HOLE, -4, -7, 2.6, 2.6);
  pen.oval(BRASS, 5, -10, 1.6, 1.6);
  if (state === 'on') { pen.dot(PROP_GLOW_HEX.flame, 5, -4.6, 2.2, 2.2); pen.dot(PROP_GLOW_HEX.flameCore, 5, -4.6, 1.1, 1.1); }
  else pen.dot(FIGURE_HEX.hollow, 5, -4.6, 1.7, 1.7);
  if (broken) { pen.line(FIGURE_HEX.hollow, 2, [-8, -12, -2, -6, -5, -1, 3, 0]); pen.wire(PROP_HEX.copper, 0.9, [0, -14, 4, -20, 1, -23]); }
  pen.wire(PROP_HEX.ironDark, 1.4, [-10, -5, -16, -3, -18, 2]);
  pen.at(-20, 3, 0.4, () => { pen.limb(IRON_DARK, [-5, 0, 5, 0], 3, 3); pen.oval(IRON_DARK, -5.4, 0.5, 2.8, 2.4); pen.oval(IRON_DARK, 5.4, 0.5, 2.8, 2.4); });
});

export interface ListeningTableLook {
  /** Somebody is on the air in some act. */
  readonly busy: boolean;
}

/** The listening table of Amarra: three sets of different armies, headsets, a brick that is still warm and the log. */
export const LISTENING_TABLE = prop<ListeningTableLook>('listening_table', 74, FLAME_GLOW, (pen, _m, { busy }) => {
  for (const x of [-66, 60]) { slab(pen, WOOD_DARK, x, 4, 7, 30, 1); slab(pen, IRON_DARK, x - 2, 5, 11, 3, 0.6); }
  pen.shape(WOOD, [-68, -40, 68, -40, 76, -24, -76, -24], { round: 1 });
  slab(pen, WOOD_DARK, -76, -18, 152, 6, 0.6);
  box(pen, OLIVE, -58, -34, 34, 22, 8);
  box(pen, IRON, -14, -35, 30, 17, 7);
  box(pen, material(FIGURE_HEX.sahriCloth, 'metal', 0.9), 26, -34, 26, 21, 7);
  for (const [x, y, r] of [[-48, -45, 6], [-1, -44, 5], [40, -45, 6.4]] as const) { pen.oval(IRON_DARK, x, y, r, r); pen.oval(HOLE, x, y, r * 0.62, r * 0.62); }
  for (const x of [-34, -29, 9, 13]) pen.oval(BRASS, x, -41, 1.8, 1.8);
  for (const [x, on] of [[-32, true], [11, busy], [49, busy]] as const) pen.dot(on ? PROP_GLOW_HEX.flame : FIGURE_HEX.hollow, x, -49, 1.9, 1.9);
  pen.wire(PROP_HEX.iron, 1.8, [-28, -64, -26, -84, -30, -104]);
  pen.wire(PROP_HEX.iron, 1.8, [44, -62, 48, -78, 46, -92]);
  pen.wire(PROP_HEX.ironDark, 1.4, [-30, -98, 0, -88, 46, -90]);
  pen.at(-6, -29, -0.05, () => { pen.shape(PAPER, [-15, -5, 0, -4, 0, 6, -16, 5], { round: 0.6 }); pen.shape(PAPER, [0, -4, 15, -5, 16, 5, 0, 6], { round: 0.6 }); for (const y of [-1.4, 1.2, 3.6]) { pen.line(FIGURE_HEX.ink, 0.7, [-12, y, -3, y], 0.6); pen.line(FIGURE_HEX.ink, 0.7, [3, y, 11, y], 0.6); } });
  box(pen, BRICK, 56, -26, 13, 6, 3);
  pen.wire(PROP_HEX.ironDark, 2, [-68, -28, -64, -36, -56, -36, -52, -28]);
  pen.oval(CANVAS, -68, -27, 3.4, 4);
  pen.oval(CANVAS, -52, -27, 3.4, 4);
});
