/**
 * Shared pieces of the painted objects of the maps: boxes with a lid, planks, flames and lamps. Objects are `Figure`s
 * of kind `prop`, so they bake once and get relief, light and shade like the characters. Feet at y = 0, up is negative.
 */
import { FIGURE_HEX, PROP_GLOW_HEX, PROP_HEX } from '../../../data/visualPalette';
import type { BodyCell } from '../../atlas/bakedBody';
import type { Figure } from '../../atlas/figureBodies';
import { mixHex } from '../figureColor';
import { material, type Material, type Pen } from '../figureKit';
import type { Motion } from '../figurePose';

export const INK = FIGURE_HEX.ink;
export const WOOD = material(PROP_HEX.wood, 'rust', 0.9, 0.7);
export const WOOD_DARK = material(PROP_HEX.woodDark, 'rust', 0.9, 0.7);
export const IRON = material(PROP_HEX.iron, 'metal', 0.9);
export const IRON_DARK = material(PROP_HEX.ironDark, 'metal', 0.8);
export const RUST = material(FIGURE_HEX.noiseRust, 'rust', 0.9);
export const OLIVE = material(PROP_HEX.olive, 'rust', 0.8, 0.6);
export const CANVAS = material(PROP_HEX.canvas, 'cloth', 0.9);
export const CANVAS_DARK = material(PROP_HEX.canvasDark, 'cloth', 0.9);
export const STONE = material(PROP_HEX.stone, 'rust', 0.8, 0.45);
export const STONE_DARK = material(PROP_HEX.stoneDark, 'rust', 0.8, 0.45);
export const BRICK = material(PROP_HEX.brick, 'rust', 0.8);
export const SAND = material(PROP_HEX.sand, 'cloth', 0.9);
export const BRASS = material(PROP_HEX.shell, 'metal', 1);
export const COPPER = material(PROP_HEX.copper, 'rust', 0.9);
export const CLOTH = material(PROP_HEX.cloth, 'cloth', 0.9);
export const PAPER = material(PROP_HEX.paper, null, 0.6);
export const HOLE = material(FIGURE_HEX.hollow, null, 0.4);

/** Wide enough for a tent or a gate. */
export const PROP_CELL: BodyCell = { width: 200, height: 190, originX: 100, originY: 140 };
export const PROP_RADIUS = 14;
/** Cells are measured from the feet, and the bake from the middle of the body. */
const FOOT_ROOM = 14;

export const FLAME_GLOW: readonly string[] = [PROP_GLOW_HEX.flame, PROP_GLOW_HEX.flameCore];

/** `used`: already opened, claimed or spent. */
export interface PropLook {
  readonly used: boolean;
}

export function prop<K>(id: string, height: number, glow: readonly string[], body: (pen: Pen, m: Motion, look: K) => void, cell: BodyCell = PROP_CELL): Figure<K> {
  return { id: `prop_${id}`, kind: 'prop', height, radius: PROP_RADIUS, pen: { rim: PROP_HEX.rim, ink: INK, rimWidth: 0.8 }, glow, cell: { ...cell, height: cell.height + FOOT_ROOM }, body };
}

export function lighter(m: Material, amount = 0.2): Material {
  return { ...m, light: mixHex(m.light, '#ffffff', amount), mid: mixHex(m.mid, '#ffffff', amount), dark: mixHex(m.dark, '#ffffff', amount * 0.7) };
}

/** Front side of a box, from its lower left corner. */
export function slab(pen: Pen, m: Material, x: number, y: number, w: number, h: number, round = 1): void {
  pen.shape(m, [x, y - h, x + w, y - h, x + w, y, x, y], { round });
}

/** A box seen from above and in front: the lid goes back `d` px and catches the light. */
export function box(pen: Pen, m: Material, x: number, y: number, w: number, h: number, d: number): void {
  pen.shape(lighter(m), [x + 2, y - h - d, x + w - 2, y - h - d, x + w, y - h, x, y - h], { round: 0.6 });
  slab(pen, m, x, y, w, h, 0.8);
}

/** Boards of a wooden side. */
export function boards(pen: Pen, x: number, y: number, w: number, h: number, rows: number): void {
  for (let i = 1; i < rows; i++) {
    pen.line(INK, 0.9, [x + 1, y - (h * i) / rows, x + w - 1, y - (h * i) / rows], 0.75);
    pen.line(PROP_HEX.paper, 0.5, [x + 1, y - (h * i) / rows + 0.9, x + w - 1, y - (h * i) / rows + 0.9], 0.25);
  }
}

/** Wooden ammunition crate with iron bands. */
export function crate(pen: Pen, x: number, y: number, w: number, h: number, d: number, m: Material = WOOD): void {
  box(pen, m, x, y, w, h, d);
  boards(pen, x, y, w, h, Math.max(2, Math.round(h / 7)));
  const band = Math.max(2, w * 0.07);
  for (const bx of [x + w * 0.14, x + w * 0.86 - band]) {
    slab(pen, IRON_DARK, bx, y, band, h, 0.2);
    pen.line(PROP_HEX.ironDark, band, [bx + band / 2, y - h, bx + band / 2, y - h - d + 1], 0.9);
    pen.rivets(FIGURE_HEX.noiseBone, [bx + band / 2, y - 2.4, bx + band / 2, y - h + 2.4], 0.6);
  }
}

export function flame(pen: Pen, x: number, y: number, size: number, m: Motion): void {
  const lean = m.breath * size * 0.12;
  pen.flat(PROP_GLOW_HEX.flame, [x - size * 0.42, y, x - size * 0.4, y - size * 0.45, x - size * 0.12 + lean, y - size * (1.05 + m.breath * 0.12), x + size * 0.12, y - size * 0.62, x + size * 0.3 + lean, y - size * 0.86, x + size * 0.42, y - size * 0.3, x + size * 0.36, y]);
  pen.flat(PROP_GLOW_HEX.flameCore, [x - size * 0.2, y, x - size * 0.18, y - size * 0.32, x + lean * 0.6, y - size * 0.62, x + size * 0.2, y - size * 0.26, x + size * 0.17, y]);
}

/** Storm lantern: base, glass with its cage, cap and handle. */
export function lantern(pen: Pen, x: number, y: number, lit = true, size = 1): void {
  const s = size;
  pen.wire(PROP_HEX.iron, 1, [x - 4 * s, y - 13 * s, x - 3 * s, y - 19 * s, x + 3 * s, y - 19 * s, x + 4 * s, y - 13 * s]);
  slab(pen, IRON_DARK, x - 4.6 * s, y - 3 * s, 9.2 * s, 10 * s, 2);
  pen.flat(lit ? PROP_GLOW_HEX.flame : PROP_HEX.ironDark, [x - 3.2 * s, y - 4 * s, x - 3.2 * s, y - 12 * s, x + 3.2 * s, y - 12 * s, x + 3.2 * s, y - 4 * s]);
  if (lit) pen.dot(PROP_GLOW_HEX.flameCore, x, y - 7.4 * s, 1.8 * s, 2.8 * s);
  pen.line(INK, 0.8, [x, y - 4 * s, x, y - 12 * s], 0.6);
  slab(pen, IRON, x - 5.4 * s, y, 10.8 * s, 3.4 * s, 0.8);
  slab(pen, IRON, x - 4 * s, y - 13 * s, 8 * s, 2.4 * s, 0.8);
}

/** Sandbags in a row, from left to right. */
export function sandbags(pen: Pen, x: number, y: number, count: number, w = 17): void {
  for (let i = 0; i < count; i++) {
    const bx = x + i * (w - 2);
    const dy = (i % 2) * 0.8;
    pen.soft(SAND, [bx, y - 9 + dy, bx + w, y - 9.6 + dy, bx + w + 1, y - 0.6 + dy, bx + w * 0.5, y + 0.4 + dy, bx - 1, y + dy]);
    pen.line(INK, 0.7, [bx + 2, y - 4.6 + dy, bx + w - 2, y - 5 + dy], 0.45);
  }
}

/** Artillery shell standing on its base. */
export function shell(pen: Pen, x: number, y: number, h: number, w = 6): void {
  pen.shape(IRON, [x - w / 2, y - h * 0.6, x, y - h, x + w / 2, y - h * 0.6], { round: 1.6 });
  slab(pen, BRASS, x - w / 2, y, w, h * 0.62, 0.8);
  pen.line(PROP_HEX.copper, 1.3, [x - w / 2 + 0.5, y - h * 0.62, x + w / 2 - 0.5, y - h * 0.62]);
}
