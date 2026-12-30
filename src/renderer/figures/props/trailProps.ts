/**
 * What each person of a trail left (`src/data/roomTrails.ts`): three scenes and then them, and the sign that points the
 * way. Every scene is one thing that can be told from across the room; what is around it comes from the litter.
 */
import type { TrailPersonId } from '../../../data/roomTrails';
import { FIGURE_HEX, PROP_HEX } from '../../../data/visualPalette';
import type { Figure } from '../../atlas/figureBodies';
import { material, type Pen } from '../figureKit';
import { CANVAS, CLOTH, HOLE, IRON, IRON_DARK, OLIVE, PAPER, RUST, STONE_DARK, WOOD, WOOD_DARK, box, prop, slab } from './propKit';
import { BEARER, LAMPLIGHTER, TEACHER, VIOLIN } from './trailScenesRest';

export const TRAIL_CELL = { width: 180, height: 140, originX: 90, originY: 112 };
const SKIN = material(FIGURE_HEX.nameSkin, null, 0.7);
type Scenes = readonly [Figure<unknown>, Figure<unknown>, Figure<unknown>, Figure<unknown>];
const scene = (id: string, height: number, body: (pen: Pen) => void, glow: readonly string[] = []): Figure<unknown> => prop<unknown>(`trail_${id}`, height, glow, body, TRAIL_CELL);

// ---------------------------------------------------------------- Basilia Crespo, cook of the relief

function bowl(pen: Pen, x: number, y: number, spoon: boolean): void {
  pen.shape(IRON, [x - 9, y - 6, x + 9, y - 6, x + 5, y + 2, x - 5, y + 2], { round: 2 });
  pen.oval(HOLE, x, y - 6, 8.4, 3);
  if (spoon) pen.line(PROP_HEX.rim, 1.8, [x + 2, y - 7, x + 11, y - 13]);
}

function pot(pen: Pen, x: number, y: number): void {
  slab(pen, IRON_DARK, x - 24, y, 48, 32, 5);
  pen.oval(IRON, x, y - 32, 25, 8);
  pen.oval(HOLE, x, y - 32, 21, 6);
  for (const s of [-1, 1]) pen.wire(PROP_HEX.iron, 3, [x + s * 23, y - 24, x + s * 32, y - 21, x + s * 23, y - 15]);
  // Chalk on soot.
  for (const [dx, w] of [[-14, 12], [2, 11]] as const) pen.line(PROP_HEX.paper, 1.8, [x + dx, y - 17, x + dx + w, y - 18], 0.9);
  pen.line(PROP_HEX.paper, 1.4, [x - 10, y - 10, x + 9, y - 11], 0.8);
}

const COOK: Scenes = [
  scene('cook_pot', 60, (pen) => {
    pot(pen, -38, -12);
    for (let i = 0; i < 12; i++) bowl(pen, -62 + (i % 6) * 25, 8 + Math.floor(i / 6) * 13, i !== 11);
  }),
  scene('cook_apron', 80, (pen) => {
    for (const x of [-52, 48]) { pen.limb(WOOD_DARK, [x, 4, x + 2, -66], 6, 5); pen.oval(STONE_DARK, x, 4, 10, 4); }
    for (const y of [-58, -38, -18]) pen.wire(PROP_HEX.iron, 1.8, [-50, y, -18, y + 4, 16, y + 3, 49, y]);
    for (const x of [-36, -8, 30]) for (const y of [-55, -35]) { pen.line(PROP_HEX.rim, 1.4, [x - 3, y - 3, x + 3, y + 5]); pen.line(PROP_HEX.rim, 1.4, [x + 3, y - 3, x - 3, y + 5]); }
    pen.soft(PAPER, [-20, -58, 16, -57, 20, -34, 26, -6, 8, 2, -12, -2, -25, -8, -21, -34]);
    pen.soft(CANVAS, [-12, -30, 10, -30, 11, -14, -13, -14]);
    pen.wire(PROP_HEX.linen, 3, [-20, -56, -34, -60, -30, -50, -44, -46]);
    pen.dot(FIGURE_HEX.bloodOld, 12, -10, 7, 5, 0.85);
    for (const [x, y] of [[-30, 14], [-14, 17], [22, 15], [40, 12]] as const) pen.oval(HOLE, x, y, 6, 2.6);
  }),
  scene('cook_ladle', 74, (pen) => {
    slab(pen, RUST, -70, -28, 140, 17, 5);
    for (const x of [-46, 38]) slab(pen, IRON_DARK, x, -24, 9, 25, 1);
    for (const x of [-42, 42]) slab(pen, IRON_DARK, x - 4, 4, 8, 32, 1);
    for (const [x, y] of [[-12, -38], [-4, -41], [6, -37]] as const) pen.oval(HOLE, x, y, 4.4, 3);
    pen.limb(IRON, [20, -4, 6, -20, 10, -52], 4, 3.4);
    pen.oval(IRON, 22, 0, 12, 8);
    pen.oval(HOLE, 22, -2, 8.6, 5);
    for (let i = 0; i < 11; i++) { const x = -32 + i * 5.4 + Math.floor(i / 5) * 4; pen.line(PROP_HEX.paper, 2, i % 5 === 4 ? [x - 24, -2, x + 1, -13] : [x, -13, x + 0.6, -2], 0.9); }
  }),
  scene('cook_herself', 62, (pen) => {
    pot(pen, 44, 2);
    box(pen, WOOD, -34, 4, 44, 12, 9);
    // Sitting on a crate, bent over the bowl she did not eat.
    pen.limb(OLIVE, [-16, -12, 8, -16, 12, 6], 13, 9);
    pen.limb(CLOTH, [-12, -12, 0, -10, 2, 8], 12, 9);
    for (const x of [3, 14]) pen.shape(IRON_DARK, [x - 6, 3, x + 5, 3, x + 9, 9, x - 6, 9], { round: 2 });
    pen.soft(OLIVE, [-28, -10, -28, -34, -18, -46, -4, -44, 4, -30, 0, -10]);
    pen.soft(PAPER, [-12, -34, 2, -32, 8, -12, 12, 0, -4, 0, -13, -12]);
    pen.limb(OLIVE, [-14, -38, -2, -24, 14, -22], 9, 7);
    bowl(pen, 18, -18, true);
    pen.oval(SKIN, 0, -50, 10, 10);
    pen.shape(PAPER, [-10, -52, -9, -62, 6, -64, 11, -54, 4, -57], { round: 3 });
  }),
];

export const TRAIL_SCENES: Readonly<Record<TrailPersonId, Scenes>> = { cocinera: COOK, farolero: LAMPLIGHTER, maestra: TEACHER, camillero: BEARER, violin: VIOLIN };

/** Their sign, drawn on the floor with whatever they had at hand. Points to the right. */
export const TRAIL_MARKS: Readonly<Record<TrailPersonId, (pen: Pen) => void>> = {
  cocinera: (pen) => { pen.dot(PROP_HEX.paper, 9, 0, 6.4, 4.6, 0.9); pen.line(PROP_HEX.paper, 3, [3, 0, -15, 1.4], 0.9); },
  farolero: (pen) => { pen.line(PROP_HEX.paper, 2.6, [-14, 0, 2, 0], 0.9); for (const a of [-0.7, 0, 0.7]) pen.line(PROP_HEX.paper, 2.4, [5 + Math.cos(a) * 3, Math.sin(a) * 4, 5 + Math.cos(a) * 11, Math.sin(a) * 11], 0.9); },
  maestra: (pen) => { for (const x of [-13, -3, 7]) pen.line(PROP_HEX.paper, 2.2, [x, -4.5, x + 9, -4.5, x + 9, 4.5, x, 4.5, x, -4.5], 0.85); },
  camillero: (pen) => { for (const y of [-5, 5]) pen.line(PROP_HEX.paper, 2.6, [-16, y, 14, y], 0.8); pen.line(PROP_HEX.paper, 2.2, [6, -9, 16, 0, 6, 9], 0.8); },
  violin: (pen) => { for (const y of [-7, -3.5, 0, 3.5, 7]) pen.line(PROP_HEX.paper, 1.1, [-16, y, 15, y], 0.6); pen.dot(PROP_HEX.paper, 5, 3, 4.4, 3.2, 0.95); pen.line(PROP_HEX.paper, 2, [9, 2, 9, -13], 0.95); },
};
export const TRAIL_MARK = prop<{ readonly id: TrailPersonId; readonly turn: number }>('trail_mark', 16, [], (pen, _m, { id, turn }) => pen.at(0, 0, turn, () => {
  pen.ctx.scale(1.7, 1.7);
  TRAIL_MARKS[id](pen);
}), { width: 84, height: 84, originX: 42, originY: 42 });
