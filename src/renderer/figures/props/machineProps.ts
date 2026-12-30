/** Machines, levers and the older things that were here before the war: altars, arches, bells and stones. */
import { FIGURE_HEX, PROP_GLOW_HEX, PROP_HEX } from '../../../data/visualPalette';
import { BRASS, CLOTH, COPPER, FLAME_GLOW, HOLE, INK, IRON, IRON_DARK, OLIVE, PAPER, RUST, STONE, STONE_DARK, WOOD, WOOD_DARK, box, flame, prop, slab, type PropLook } from './propKit';

/** Control desk: sloped panel with dials, a row of switches and a tube screen. */
export const CONSOLE = prop<PropLook>('console', 66, [PROP_GLOW_HEX.rune, PROP_GLOW_HEX.flame, PROP_GLOW_HEX.ready], (pen, _m, { used }) => {
  box(pen, IRON, -42, -26, 84, 36, 5);
  pen.shape(IRON_DARK, [-16, -59, 16, -59, 16, -33, -16, -33], { round: 3 });
  pen.flat(used ? PROP_HEX.ironDark : PROP_GLOW_HEX.rune, [-12, -56, 12, -56, 12, -37, -12, -37], 0.9);
  if (!used) for (const y of [-52, -47, -42]) pen.line(INK, 1, [-9, y, y === -47 ? 2 : 8, y], 0.7);
  for (const x of [-30, 29]) {
    pen.oval(BRASS, x, -47, 8, 8);
    pen.oval(PAPER, x, -47, 5.6, 5.6, 0.7);
    pen.line(PROP_HEX.drum, 1.1, [x, -47, x + 3, -51]);
  }
  pen.shape(IRON, [-46, -28, 46, -28, 52, -12, -52, -12], { round: 1 });
  for (let i = 0; i < 9; i++) {
    const x = -36 + i * 9;
    pen.line(INK, 1, [x, -25, x, -15], 0.6);
    pen.dot(i % 4 === 0 ? PROP_GLOW_HEX.ready : i % 3 === 0 ? PROP_GLOW_HEX.flame : PROP_HEX.paper, x + 3.6, -20, 1.8);
  }
  slab(pen, IRON_DARK, -48, 2, 96, 14, 1);
  pen.rivets(FIGURE_HEX.noiseBone, [-44, -5, -22, -5, 0, -5, 22, -5, 44, -5], 1);
  for (const x of [-30, 34]) pen.wire(PROP_HEX.ironDark, 2.4, [x, -2, x + 5, 6, x + 18, 8]);
}, { width: 140, height: 100, originX: 70, originY: 78 });

/** The machine that writes names: a press as tall as a man, half out of the ash. */
export const NAME_MACHINE = prop<PropLook>('name_machine', 104, [PROP_GLOW_HEX.rift, PROP_GLOW_HEX.flame], (pen) => {
  slab(pen, IRON_DARK, -46, 0, 14, 98, 1.4);
  slab(pen, IRON_DARK, 32, 0, 14, 98, 1.4);
  box(pen, IRON, -52, -86, 104, 14, 5);
  for (const x of [-30, 18]) slab(pen, BRASS, x, -52, 12, 36, 2);
  pen.oval(RUST, 0, -72, 15, 15);
  pen.oval(IRON_DARK, 0, -72, 9, 9);
  for (let i = 0; i < 6; i++) pen.line(PROP_HEX.iron, 2.4, [0, -72, Math.cos(i * 1.047) * 13, -72 + Math.sin(i * 1.047) * 13]);
  pen.shape(HOLE, [-30, -46, 30, -46, 30, -24, -30, -24], { round: 1, edge: false });
  pen.flat(PROP_GLOW_HEX.rift, [-26, -36, 26, -36, 26, -33, -26, -33]);
  box(pen, STONE_DARK, -56, 2, 112, 20, 6);
  pen.shape(PAPER, [-14, -26, 14, -26, 17, 0, 10, 6, -9, 3, -17, 5], { round: 0.8 });
  for (const y of [-20, -15, -10, -5]) pen.line(INK, 0.9, [-10, y, y % 2 ? 8 : 11, y], 0.7);
  pen.dot(PROP_GLOW_HEX.flame, 39, -78, 2.4);
}, { width: 150, height: 140, originX: 75, originY: 118 });

/** Stone altar with a worn cloth, a bowl and candles. Used: the candles are out. */
export const ALTAR = prop<PropLook>('altar', 62, FLAME_GLOW, (pen, m, { used }) => {
  box(pen, STONE_DARK, -46, 4, 92, 8, 6);
  slab(pen, STONE, -32, -4, 64, 26, 1.4);
  for (const x of [-20, 0, 20]) pen.shape(STONE_DARK, [x - 6, -8, x - 6, -20, x, -26, x + 6, -20, x + 6, -8], { round: 1.4 });
  pen.shape(STONE, [-38, -46, 38, -46, 42, -36, -42, -36], { round: 1 });
  slab(pen, STONE, -42, -29, 84, 7, 1);
  pen.shape(CLOTH, [-14, -46, 14, -46, 16, -12, 0, -6, -16, -12], { round: 1 });
  pen.line(PROP_HEX.shell, 1.6, [-10, -40, -11, -15, 0, -11, 11, -15, 10, -40], 0.85);
  pen.shape(BRASS, [-10, -50, 10, -50, 5, -42, -5, -42], { round: 2 });
  pen.dot(FIGURE_HEX.bloodOld, 0, -50, 7.6, 2);
  for (const [x, h] of [[-34, 13], [-27, 8], [26, 9], [33, 14], [20, 6]] as const) {
    slab(pen, PAPER, x - 2, -40, 4, h, 1);
    pen.dot(PROP_HEX.paper, x, -39.6, 3.6, 1.4, 0.7);
    if (!used) flame(pen, x, -40 - h, 9, m);
  }
}, { width: 120, height: 100, originX: 60, originY: 76 });

/** Ring of old stone that opens on somewhere else. */
export const ARCH = prop<PropLook>('arch', 118, [PROP_GLOW_HEX.rune], (pen, m) => {
  const hole: number[] = [];
  for (let i = 0; i <= 12; i++) {
    const a = Math.PI + (i / 12) * Math.PI;
    hole.push(Math.cos(a) * 31, -62 + Math.sin(a) * 36);
  }
  pen.shape(HOLE, [...hole, 31, -8, -31, -8], { round: 1, edge: false });
  for (let k = 0; k < 4; k++) {
    const r = 27 - k * 6.4;
    const pts: number[] = [];
    for (let i = 0; i <= 14; i++) {
      const a = i * 0.42 + k * 1.9 + m.breath * 0.24;
      pts.push(Math.cos(a) * r, -50 + Math.sin(a) * r * 1.35);
    }
    pen.line(PROP_GLOW_HEX.rune, 2.6 - k * 0.4, pts, 0.85 - k * 0.12);
  }
  for (let i = 0; i < 9; i++) {
    const a = Math.PI + ((i + 0.5) / 9) * Math.PI;
    const b0 = a - 0.165;
    const b1 = a + 0.165;
    const p = (ang: number, rx: number, ry: number): [number, number] => [Math.cos(ang) * rx, -62 + Math.sin(ang) * ry];
    pen.shape(i % 2 ? STONE : STONE_DARK, [...p(b0, 32, 37), ...p(b0, 48, 53), ...p(b1, 48, 53), ...p(b1, 32, 37)], { round: 1.2 });
  }
  for (const x of [-48, 32]) {
    for (let i = 0; i < 3; i++) slab(pen, i % 2 ? STONE_DARK : STONE, x, -6 - i * 18.6, 16, 18.6, 1.2);
    pen.line(PROP_GLOW_HEX.rune, 1.6, [x + 8, -14, x + 5, -22, x + 11, -28, x + 8, -36], 0.9);
  }
  box(pen, STONE_DARK, -56, 4, 112, 9, 6);
}, { width: 140, height: 150, originX: 70, originY: 126 });

/** Bronze bell in a timber frame. */
export const BELL = prop<PropLook>('bell', 100, [], (pen) => {
  for (const x of [-40, 32]) slab(pen, WOOD_DARK, x, 2, 9, 92, 1);
  pen.limb(WOOD, [-36, -30, -20, -84], 6, 6);
  pen.limb(WOOD, [36, -30, 20, -84], 6, 6);
  box(pen, WOOD, -48, -86, 97, 10, 4);
  slab(pen, IRON, -4, -76, 8, 11, 1);
  pen.shape(BRASS, [-9, -78, 9, -78, 14, -66, 17, -44, 27, -32, -27, -32, -17, -44, -14, -66], { round: 4 });
  pen.line(INK, 1.2, [-16, -46, 16, -46], 0.6);
  pen.line(PROP_HEX.paper, 1, [-12, -64, -14, -48], 0.5);
  pen.line(INK, 1.6, [6, -32, 3, -42, 7, -49, 4, -56], 0.85);
  pen.oval(IRON_DARK, 0, -29, 5, 5);
  pen.wire(PROP_HEX.sand, 1.4, [0, -25, 3, -8, 0, 2]);
}, { width: 120, height: 130, originX: 60, originY: 108 });

/** Reel to reel recorder on a stool, still turning. */
export const RECORDER = prop<PropLook>('recorder', 56, [PROP_GLOW_HEX.flame, PROP_GLOW_HEX.shut], (pen, m) => {
  for (const x of [-22, 16]) slab(pen, WOOD_DARK, x, 2, 6, 20, 0.6);
  box(pen, WOOD, -28, -16, 56, 5, 7);
  box(pen, IRON, -25, -25, 50, 25, 5);
  for (const x of [-12, 12]) {
    pen.oval(IRON_DARK, x, -40, 9, 9);
    pen.oval(COPPER, x, -40, 6.6, 6.6);
    for (let i = 0; i < 3; i++) pen.line(INK, 2, [x, -40, x + Math.cos(i * 2.09 + m.breath) * 5.6, -40 + Math.sin(i * 2.09 + m.breath) * 5.6]);
  }
  pen.line(PROP_HEX.copper, 1, [-12, -31, 12, -31]);
  for (const x of [-18, -12, -6]) slab(pen, PAPER, x, -26.4, 4, 3, 0.4);
  pen.dot(PROP_GLOW_HEX.shut, 17, -28.4, 1.8);
});

/** Upright stone, older than the war, with a cut that still gives light. */
export const STANDING_STONE = prop<PropLook>('stone', 86, [PROP_GLOW_HEX.rift], (pen, _m, { used }) => {
  pen.shape(STONE, [-18, 0, -23, -44, -13, -78, 4, -86, 17, -70, 22, -30, 19, 0], { round: 3 });
  pen.shape(STONE_DARK, [4, -86, 17, -70, 22, -30, 19, 0, 8, 0, 9, -40], { round: 2 });
  pen.line(used ? INK : PROP_GLOW_HEX.rift, 2.4, [-4, -72, 1, -58, -7, -46, 0, -34, -5, -18]);
  pen.line(used ? INK : PROP_GLOW_HEX.rift, 1.6, [-7, -46, -14, -40]);
  pen.line(used ? INK : PROP_GLOW_HEX.rift, 1.6, [0, -34, 6, -30]);
  for (const [x, y, r] of [[-24, 2, 8], [21, 3, 9], [-6, 6, 7], [33, 0, 5]] as const) pen.oval(STONE_DARK, x, y, r, r * 0.65);
}, { width: 100, height: 120, originX: 50, originY: 98 });

/** Thick pipe with its wheel and a pressure gauge. */
export const VALVE = prop<PropLook>('valve', 66, [PROP_GLOW_HEX.flame], (pen, _m, { used }) => {
  slab(pen, COPPER, -56, -14, 112, 17, 4);
  for (const x of [-46, 38]) slab(pen, IRON, x, -11, 8, 23, 1);
  for (const x of [-42, 42]) slab(pen, IRON_DARK, x - 3, 2, 6, 14, 0.6);
  slab(pen, IRON, -10, -8, 20, 30, 1.4);
  slab(pen, IRON_DARK, -3, -38, 6, 12, 0.6);
  pen.oval(CLOTH, 0, -54, 17, 11);
  pen.oval(HOLE, 0, -54, 11.6, 6.8);
  for (let i = 0; i < 4; i++) pen.line(PROP_HEX.cloth, 3, [0, -54, Math.cos(i * 1.57 + (used ? 0.8 : 0)) * 14, -54 + Math.sin(i * 1.57 + (used ? 0.8 : 0)) * 9]);
  pen.oval(BRASS, 0, -54, 3.4, 3);
  slab(pen, IRON_DARK, 25, -31, 5, 10, 0.4);
  pen.oval(BRASS, 27.5, -46, 8, 8);
  pen.oval(PAPER, 27.5, -46, 5.8, 5.8, 0.7);
  pen.line(PROP_HEX.drum, 1.2, [27.5, -46, used ? 24 : 31, -49]);
  pen.dot(PROP_GLOW_HEX.flame, -34, -22.6, 2.2);
}, { width: 130, height: 100, originX: 65, originY: 80 });

export interface LeverLook {
  readonly thrown: boolean;
}

/** Points lever: iron frame bolted to the floor, long handle with a worn grip, and the light of its state. */
export const LEVER = prop<LeverLook>('lever', 66, [PROP_GLOW_HEX.ready, PROP_GLOW_HEX.flame], (pen, _m, { thrown }) => {
  box(pen, IRON_DARK, -26, 3, 52, 6, 9);
  pen.rivets(FIGURE_HEX.noiseBone, [-21, 0, 21, 0, -20, -9, 20, -9], 1.2);
  const side = thrown ? 1 : -1;
  pen.limb(IRON, [side * 2, -14, side * 25, -53], 5, 4);
  pen.limb(CLOTH, [side * 21.5, -47, side * 29, -60], 7, 7);
  pen.shape(IRON, [-17, -5, -14, -20, -7, -27, 7, -27, 14, -20, 17, -5], { round: 3 });
  for (let i = 0; i < 5; i++) {
    const a = Math.PI + (0.24 + i * 0.13) * Math.PI;
    pen.line(INK, 1.2, [Math.cos(a) * 11, -7 + Math.sin(a) * 14, Math.cos(a) * 14, -7 + Math.sin(a) * 18], 0.7);
  }
  pen.oval(BRASS, 0, -13, 4.6, 4.6);
  pen.dot(thrown ? PROP_GLOW_HEX.ready : PROP_GLOW_HEX.flame, 0, -22, 2.4);
}, { width: 90, height: 90, originX: 45, originY: 72 });

/** Fuel drum: rolled ribs, a burnt stencil and a cap. */
export const DRUM = prop<PropLook>('drum', 48, [], (pen) => {
  slab(pen, { ...RUST, light: PROP_HEX.copper, mid: PROP_HEX.drum, dark: FIGURE_HEX.noiseRustDark }, -16, 2, 32, 40, 5);
  for (const y of [-11, -25]) {
    pen.line(INK, 1.4, [-15.4, y, 15.4, y], 0.75);
    pen.line(PROP_HEX.paper, 0.8, [-15, y - 1.4, 9, y - 1.4], 0.4);
  }
  pen.oval(RUST, 0, -39, 16, 6);
  pen.oval(IRON_DARK, 0, -39.4, 12.4, 4.2, 0.8);
  pen.oval(BRASS, 6, -40, 2.6, 1.3, 0.6);
  pen.flat(PROP_HEX.yellow, [0, -27, 8, -18, 0, -9, -8, -18]);
  pen.flat(INK, [-1.6, -15, -2.6, -19, 0, -23.6, 2.8, -19, 1.8, -15], 0.9);
}, { width: 60, height: 70, originX: 30, originY: 52 });

/** Loose wooden crate. */
export const LOOSE_CRATE = prop<PropLook>('loose_crate', 40, [], (pen) => {
  box(pen, WOOD, -18, 3, 36, 28, 11);
  for (const y of [-6, -16]) pen.line(INK, 0.9, [-17, y, 17, y], 0.7);
  pen.limb(WOOD_DARK, [-14, 0, 14, -22], 4, 4);
  for (const x of [-18, 13]) slab(pen, WOOD_DARK, x, 3, 5, 28, 0.4);
  pen.rivets(FIGURE_HEX.noiseBone, [-15.5, 0, 15.5, 0, -15.5, -22, 15.5, -22], 0.8);
}, { width: 60, height: 70, originX: 30, originY: 52 });

/** Three standards that never flew together. */
export const STANDARDS = prop<PropLook>('standards', 100, [], (pen, m) => {
  ([[-34, CLOTH, -4], [2, OLIVE, -9], [38, COPPER, -4]] as const).forEach(([x, cloth, y], i) => {
    pen.oval(STONE_DARK, x, y, 11, 6);
    slab(pen, WOOD, x - 2, y, 4, 88, 0.6);
    const s = m.breath * (i % 2 ? -1.4 : 1.4);
    pen.shape(cloth, [x + 2, y - 86, x + 28 + s, y - 82, x + 25 - s, y - 62, x + 28 + s, y - 42, x + 17, y - 47, x + 2, y - 44], { round: 2 });
    pen.line(PROP_HEX.shell, 1.8, [x + 8, y - 70, x + 15, y - 60, x + 21, y - 70], 0.8);
    pen.oval(BRASS, x, y - 89, 3, 3.4);
  });
}, { width: 160, height: 130, originX: 75, originY: 110 });
