/** What the floor of each place does to whoever steps on it. Centre of the trap at (0, -44). */
import type { BiomeTrapKind } from '../../../core/types';
import { FIGURE_HEX, PROP_GLOW_HEX, PROP_HEX, TILE_HEX } from '../../../data/visualPalette';
import type { Figure } from '../../atlas/figureBodies';
import { material, type Material, type Pen } from '../figureKit';
import { BRASS, HOLE, INK, IRON, IRON_DARK, PAPER, RUST, STONE_DARK, WOOD_DARK, prop, slab } from './propKit';

export type TrapPhase = 'rest' | 'warn' | 'live';
export interface TrapLook {
  readonly phase: TrapPhase;
}

const BASALT = material(TILE_HEX.slag, 'rust', 1, 0.5);
const MOLTEN = material(PROP_GLOW_HEX.flame, null, 0.4);
const RIME = material(PROP_HEX.linen, null, 0.5);
const ICE = material(TILE_HEX.frost, null, 1);
const ACID = material(TILE_HEX.stalks, null, 1.2);
const CARPET = material(TILE_HEX.carpet, 'cloth', 0.8);
const CELL = { width: 140, height: 130, originX: 70, originY: 108 };
const CY = -44;

/** Uneven ring of points around the centre. */
function blob(r: number, squash: number, n: number, seed: number, rough = 0.12): number[] {
  const pts: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const k = r * (1 - rough + rough * 2 * Math.abs(Math.sin(i * 2.7 + seed)));
    pts.push(Math.cos(a) * k, CY + Math.sin(a) * k * squash);
  }
  return pts;
}

function spike(pen: Pen, x: number, y: number, h: number): void {
  pen.shape(IRON, [x - 5, y, x - 1, y - h, x + 1, y - h, x + 5, y], { round: 0.6 });
  pen.line(PROP_HEX.linen, 1, [x - 1, y - h + 2, x - 2.6, y - 3], 0.8);
  pen.line(FIGURE_HEX.noiseRust, 1.4, [x + 1, y - h * 0.4, x + 3, y - 2], 0.7);
}

/** A trench grating with bayonets on a frame under it. */
const SPIKES = prop<TrapLook>('trap_spikes', 60, [], (pen, _m, { phase }) => {
  pen.shape(IRON_DARK, [-40, -82, 40, -82, 43, -8, -43, -8], { round: 3 });
  pen.shape(HOLE, [-34, -76, 34, -76, 36, -15, -36, -15], { round: 1, edge: false });
  pen.rivets(PROP_HEX.rim, [-37, -79, 0, -79, 37, -79, -39, -44, 39, -44, -39, -11, 0, -11, 39, -11], 1.3);
  for (const y of [-64, -44, -24]) {
    slab(pen, RUST, -35, y + 2, 70, 4, 0.6);
    for (const x of [-24, 0, 24]) {
      pen.oval(HOLE, x, y + 5, 7, 4.4);
      if (phase !== 'rest') spike(pen, x, y + 6, phase === 'live' ? 27 : 9);
      else pen.dot(PROP_HEX.rim, x, y + 4, 1.4);
    }
  }
  for (const x of [-12, 12]) slab(pen, IRON, x - 2, -13, 4, 64, 0.6);
}, CELL);

/** The slag crust gives way over the furnace. */
const VENT = prop<TrapLook>('trap_vent', 60, [PROP_GLOW_HEX.flame, PROP_GLOW_HEX.flameCore], (pen, _m, { phase }) => {
  pen.shape(STONE_DARK, blob(43, 0.86, 13, 1), { round: 3 });
  pen.shape(BASALT, blob(35, 0.84, 11, 3), { round: 2 });
  if (phase === 'live') {
    pen.shape(MOLTEN, blob(27, 0.8, 10, 5), { round: 4 });
    pen.dot(PROP_GLOW_HEX.flameCore, 0, CY, 17, 13, 0.9);
    for (const [x, h] of [[-15, 22], [-2, 34], [13, 26]] as const) pen.flat(PROP_GLOW_HEX.flame, [x - 7, CY + 4, x - 3, CY - h * 0.6, x + 1, CY - h, x + 4, CY - h * 0.5, x + 7, CY + 4], 0.85);
  }
  const hot = phase === 'rest' ? 0.5 : 1;
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05 + 0.3;
    const x = Math.cos(a);
    const y = Math.sin(a) * 0.84;
    const crack = [x * 6, CY + y * 6, x * 17 + y * 4, CY + y * 17, x * 25 - y * 3, CY + y * 25, x * 35, CY + y * 35];
    pen.line(INK, 4.6, crack);
    pen.line(PROP_GLOW_HEX.flame, phase === 'rest' ? 1.4 : 2.8, crack, hot);
  }
  for (const [x, y, r] of [[-24, -66, 6], [27, -58, 7], [20, -20, 6], [-28, -26, 5]] as const) pen.oval(BASALT, x, y, r, r * 0.7);
}, CELL);

/** Black ice where the snow has been blown away: it lies there, always. */
const ICE_PATCH = prop<TrapLook>('trap_ice', 60, [], (pen) => {
  pen.shape(RIME, blob(56, 0.8, 15, 2, 0.08), { round: 6 });
  pen.shape(ICE, blob(48, 0.78, 13, 4, 0.08), { round: 5, edge: false });
  for (const s of [[-30, -58, -8, -66, 12, -62], [-8, -30, 14, -36, 34, -32], [-38, -42, -30, -45]]) pen.line(PROP_HEX.linen, 2, s, 0.7);
  pen.line(INK, 1.1, [-16, -74, -4, -52, -14, -36, 2, -14], 0.6);
  pen.line(INK, 1, [-4, -52, 18, -48, 40, -56], 0.5);
  pen.line(PROP_HEX.linen, 0.8, [-15, -74, -3, -52, -13, -36, 3, -14], 0.5);
  // A glove that nobody could pull out.
  pen.soft(material(PROP_HEX.leather, 'cloth', 0.7), [16, -28, 22, -31, 29, -27, 27, -21, 18, -21]);
}, CELL);

/** What the refinery threw into the fields. */
const ACID_POOL = prop<TrapLook>('trap_acid', 60, [PROP_GLOW_HEX.ready], (pen) => {
  pen.shape(material(TILE_HEX.furrow, 'rust', 0.8), blob(56, 0.8, 15, 6), { round: 6 });
  pen.shape(ACID, blob(47, 0.76, 14, 8), { round: 6, edge: false });
  pen.dot(PROP_GLOW_HEX.ready, -9, CY + 3, 30, 19, 0.16);
  for (const s of [[-34, -52, -14, -60, 6, -58], [2, -28, 20, -31, 33, -38], [-24, -34, -14, -30]]) pen.line(FIGURE_HEX.noiseBone, 1.8, s, 0.6);
  pen.shape(RUST, [18, -60, 36, -66, 40, -54, 22, -47], { round: 2 });
  pen.line(INK, 1.4, [24, -61, 28, -50]);
  pen.line(PROP_HEX.straw, 2.2, [-38, -24, -26, -31, -18, -28]);
  pen.soft(WOOD_DARK, [-26, -50, -14, -53, -12, -47, -25, -44]);
}, CELL);

/** The carpet of the house opens along a straight seam: there is nothing under it. */
const RIFT = prop<TrapLook>('trap_rift', 60, [PROP_GLOW_HEX.rift], (pen, _m, { phase }) => {
  const open: Record<TrapPhase, number> = { rest: 4, warn: 11, live: 22 };
  const w = open[phase];
  pen.shape(BRASS, [-37, -80, 37, -80, 40, -9, -40, -9], { round: 2 });
  pen.shape(CARPET, [-34, -77, 34, -77, 37, -12, -37, -12], { round: 1 });
  for (const s of [-1, 1]) {
    pen.line(PROP_HEX.shell, 1.4, [s * 28, -72, s * 30, -17], 0.7);
    for (const y of [-64, -44, -24]) pen.flat(PROP_HEX.shell, [s * 25, y - 5, s * 28, y, s * 25, y + 5, s * 22, y], 0.6);
  }
  const seam = [0, -78, w * 0.7, -62, w * 0.6, -54, w, -42, w * 0.7, -26, 0, -10, -w * 0.6, -27, -w, -45, -w * 0.5, -58, -w * 0.7, -66];
  pen.shape(HOLE, seam, { round: 1 });
  if (phase === 'rest') return;
  pen.line(PROP_GLOW_HEX.rift, phase === 'live' ? 2.4 : 1.4, [...seam, 0, -78]);
  if (phase !== 'live') return;
  // Hands of paper: the letters that never arrived.
  for (const [x, y, t] of [[-6, -34, -0.3], [7, -48, 0.4], [-2, -62, 0.1]] as const) pen.at(x, y, t, () => slab(pen, PAPER, -4, 0, 8, 13, 0.6));
}, CELL);

export const TRAPS: Readonly<Record<BiomeTrapKind, Figure<TrapLook>>> = { spikes: SPIKES, lava_vent: VENT, ice_patch: ICE_PATCH, acid_pool: ACID_POOL, void_rift: RIFT };
export const TRAP_CENTRE_PX = -CY;
