/** What each trade leaves in the room (`systems/skills/tradeTools.ts`): objects of sheet iron, brass and canvas. */
import { FIGURE_HEX, PROP_GLOW_HEX, PROP_HEX, TRADE_HEX } from '../../../data/visualPalette';
import { material } from '../figureKit';
import { BRASS, IRON, IRON_DARK, INK, lighter, PAPER, RUST, prop, sandbags, slab } from './propKit';

export const PARAPET_TURNS = 8;
const SHEET_H = 27;
const SMALL = { width: 80, height: 90, originX: 40, originY: 66 };

/** Tools are yours: they carry the same light contour as the one who left them. */
const tool: typeof prop = (id, height, glow, body, cell) => ({
  ...prop(id, height, glow, body, cell),
  pen: { rim: FIGURE_HEX.heroRim, ink: INK, rimWidth: 1.7, rimShade: 0.3 },
});

export interface ParapetLook {
  /** Which way the wall runs, in steps of half a turn over `PARAPET_TURNS`. */
  readonly turn: number;
  /** 0 new, 3 about to give way. */
  readonly worn: number;
}

const PAINT = material(TRADE_HEX.iron_vanguard, 'rust', 0.9);
const PENNANT = material(TRADE_HEX.sigil_acolyte, 'cloth', 0.9);
const JAW = lighter(material(FIGURE_HEX.nameMetal, 'metal', 1), 0.3);
const STICK = material(FIGURE_HEX.reyesPencil, 'cloth', 0.9);

/** Three sheets of corrugated iron nailed to stakes, with the bags that hold them. */
export const TOOL_PARAPET = tool<ParapetLook>('tool_parapet', 34, [], (pen, _m, { turn, worn }) => {
  const a = (turn * Math.PI) / PARAPET_TURNS;
  // Seen from the side the sheets overlap like a folding screen instead of becoming a stick.
  const side = Math.abs(Math.sin(a));
  const ux = Math.cos(a);
  const uy = Math.sin(a) * 0.8;
  const sheets = [-1, 0, 1].map((i) => ({ i, y: uy * i * 30 })).sort((p, q) => p.y - q.y);
  for (const { i } of sheets) {
    const fold = side ** 3 * 8 * (i === 0 ? -1 : 1);
    const [x0, y0, x1, y1] = [ux * (i * 30 - 16) - fold, uy * (i * 30 - 16), ux * (i * 30 + 16) + fold, uy * (i * 30 + 16)];
    const lean = i * 1.6 + (worn > 1 ? (i + 1) * 2.4 : 0);
    const h = SHEET_H + (i === 0 ? 3 : 0) - (worn > 2 && i !== 0 ? 6 : 0);
    // The edge of the sheet, for the walls seen almost from the side.
    const thick = 3 + Math.abs(uy) * 3;
    pen.shape(IRON_DARK, [x0 + thick, y0 - h + 1, x1 + thick, y1 - h + 1, x1 + thick, y1, x0 + thick, y0], { round: 0.8 });
    pen.shape(i === 0 ? RUST : IRON, [x0 + lean, y0 - h, x1 + lean, y1 - h, x1, y1, x0, y0], { round: 0.8 });
    for (let k = 1; k < 6; k++) {
      const t = k / 6;
      const x = x0 + (x1 - x0) * t;
      const y = y0 + (y1 - y0) * t;
      pen.line(INK, 1.1, [x + lean, y - h + 1.5, x, y - 1], 0.55);
    }
    pen.shape(PAINT, [x0 + lean, y0 - h, x1 + lean, y1 - h, x1 + lean * 0.8, y1 - h + 4.6, x0 + lean * 0.8, y0 - h + 4.6], { round: 0.5 });
    for (let k = 0; k < worn * 2; k++) {
      const t = 0.2 + ((k * 0.37 + (i + 1) * 0.19) % 0.65);
      pen.dot(FIGURE_HEX.heroVoid, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t - 8 - ((k * 7) % 13), 1.7);
    }
    slab(pen, IRON_DARK, x0 - 1.4, y0 + 1, 2.8, h + 5, 0.4);
  }
  sandbags(pen, -16, 7 + Math.abs(uy) * 8, 2);
}, { width: 150, height: 130, originX: 75, originY: 82 });

/** Box with a whip antenna, a pennant and one valve that blinks. */
export const TOOL_BEACON = tool<{ readonly on: boolean }>('tool_beacon', 46, [PROP_GLOW_HEX.flame], (pen, _m, { on }) => {
  for (const x of [-9, 0, 9]) pen.limb(IRON_DARK, [x * 0.3, -14, x, 3 - Math.abs(x) * 0.3], 2.4, 2);
  slab(pen, IRON, -9, -8, 18, 14, 1.6);
  pen.shape(PAPER, [-6.6, -19.6, 0.6, -19.6, 0.6, -12, -6.6, -12], { round: 0.6 });
  pen.line(INK, 0.8, [-5, -17.6, -1, -17.6]);
  pen.line(INK, 0.8, [-5, -14.8, -2, -14.8]);
  pen.dot(FIGURE_HEX.heroVoid, 5, -16, 2.8);
  pen.dot(on ? PROP_GLOW_HEX.flame : FIGURE_HEX.noiseRustDark, 5, -16, 1.9);
  pen.wire(FIGURE_HEX.noiseSteelPale, 1.5, [-2, -22, -3, -34, -1, -46]);
  pen.shape(PENNANT, [-2, -45, 13, -41, 8, -38, 14, -34, -2.6, -35], { round: 0.6 });
}, SMALL);

/** Leg trap: two toothed jaws, the plate in the middle and its chain. */
export const TOOL_SNARE = tool<{ readonly armed: boolean }>('tool_snare', 14, [], (pen, _m, { armed }) => {
  pen.wire(FIGURE_HEX.noiseSteelDark, 1.8, [12, 2, 19, 6, 25, 3]);
  slab(pen, IRON_DARK, 23, 5, 4, 7, 0.6);
  pen.oval(RUST, 0, 0, 16, 8);
  const open = armed ? 1 : 0.45;
  for (const s of [-1, 1]) {
    const y = s < 0 ? -7 * open : 6 * open;
    pen.shape(JAW, [-16, 0, -12, y * 0.8, 0, y * 1.25, 12, y * 0.8, 16, 0, 12, y * 0.45, 0, y * 0.8, -12, y * 0.45], { round: 1 });
    for (const x of [-10, -5, 0, 5, 10]) {
      const base = y * (1.05 - Math.abs(x) * 0.03);
      pen.shape(JAW, [x - 1.8, base, x, base - 6.4, x + 1.8, base], { round: 0.2 });
    }
  }
  pen.oval(BRASS, 0, 0, 5.4, 3);
  pen.dot(TRADE_HEX.abyss_stalker, 0, -0.3, 2.6, 1.4);
}, SMALL);

export const CHARGE_HOURS = 12;

/** Four sticks of dynamite taped to a brass dial, and the wires that nobody should touch. `hour` is how much is gone. */
export const TOOL_CHARGE = tool<{ readonly hour: number }>('tool_charge', 26, [], (pen, _m, { hour }) => {
  for (const x of [-9, 9]) pen.limb(IRON_DARK, [x * 0.8, -4, x * 1.3, 3], 3, 2.4);
  pen.wire(FIGURE_HEX.bloodOld, 1.5, [-8, -18, -3, -28, 7, -18]);
  pen.wire(PROP_HEX.copper, 1.5, [-4, -20, 4, -29, 10, -14]);
  for (const x of [-17, -11.4, 5.8, 11.4]) {
    pen.shape(STICK, [x, -20, x + 5.6, -20, x + 5.6, 2, x, 2], { round: 1.4 });
    pen.dot(INK, x + 2.8, -20, 1.2);
  }
  for (const y of [-15, -2]) pen.strap(FIGURE_HEX.bandage, 2.6, [-17, y, 17, y]);
  pen.oval(BRASS, 0, -11, 12.6, 12.6);
  pen.dot(INK, 0, -11, 9.4);
  pen.dot(FIGURE_HEX.bandage, 0, -11, 8.4);
  for (let i = 0; i < 12; i += 3) {
    const a = (i * Math.PI) / 6;
    pen.line(INK, 1, [Math.cos(a) * 6.4, -11 + Math.sin(a) * 6.4, Math.cos(a) * 8, -11 + Math.sin(a) * 8]);
  }
  const a = -Math.PI / 2 + (hour * Math.PI * 2) / CHARGE_HOURS;
  pen.line(FIGURE_HEX.bloodOld, 2, [0, -11, Math.cos(a) * 6.8, -11 + Math.sin(a) * 6.8]);
  pen.dot(INK, 0, -11, 1.5);
}, SMALL);

/** Iron stake that holds the cable of Relojería. */
export const TOOL_STAKE = tool<null>('tool_stake', 22, [], (pen) => {
  pen.dot(PROP_HEX.stoneDark, 0, 2, 5, 2.4, 0.8);
  slab(pen, IRON, -1.7, 2, 3.4, 23, 0.6);
  pen.shape(BRASS, [-3.4, -22, 3.4, -22, 2.4, -17, -2.4, -17], { round: 0.8 });
}, SMALL);
