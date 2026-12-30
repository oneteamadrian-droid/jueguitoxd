/**
 * Centrepiece props for the eight route rooms (`src/data/routeRoomScenes.ts`).
 * Four inhabited homes (orilla) and four listening rooms (umbral). Feet at y = 0, up is negative.
 */
import { PROP_HEX } from '../../../data/visualPalette';
import type { Figure } from '../../atlas/figureBodies';
import { material, type Pen } from '../figureKit';
import {
  BRASS, CANVAS, CLOTH, HOLE, INK, IRON, IRON_DARK, OLIVE, PAPER, SAND,
  STONE, STONE_DARK, WOOD, WOOD_DARK, box, lighter, prop, slab,
} from './propKit';

const ROOM_CELL = { width: 180, height: 140, originX: 90, originY: 112 };
const room = (sectorId: string, height: number, body: (pen: Pen) => void): Figure<unknown> =>
  prop<unknown>(`route_${sectorId}`, height, [], body, ROOM_CELL);

const LEATHER = material(PROP_HEX.leather, 'cloth', 0.9);
const LINEN = material(PROP_HEX.linen, 'cloth', 0.8);
const GLASS = material(PROP_HEX.glass, 'metal', 0.75);

/** Draws a clock face with hour and minute hands given in 12-hour clock units. */
function clockFace(pen: Pen, cx: number, cy: number, r: number, hour: number, minute: number): void {
  pen.oval(BRASS, cx, cy, r + 1.8, r + 1.8);
  pen.oval(PAPER, cx, cy, r, r);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
    const inner = i % 3 === 0 ? r * 0.72 : r * 0.84;
    pen.line(INK, i % 3 === 0 ? 1.3 : 0.8, [cx + Math.cos(a) * inner, cy + Math.sin(a) * inner, cx + Math.cos(a) * (r - 0.8), cy + Math.sin(a) * (r - 0.8)], 0.85);
  }
  const ha = (((hour % 12) + minute / 60) / 12) * Math.PI * 2 - Math.PI / 2;
  const ma = (minute / 60) * Math.PI * 2 - Math.PI / 2;
  pen.line(INK, Math.max(1.5, r * 0.16), [cx, cy, cx + Math.cos(ha) * r * 0.54, cy + Math.sin(ha) * r * 0.54]);
  pen.line(INK, Math.max(1.1, r * 0.11), [cx, cy, cx + Math.cos(ma) * r * 0.76, cy + Math.sin(ma) * r * 0.76]);
  pen.dot(PROP_HEX.ironDark, cx, cy, Math.max(1.2, r * 0.1));
}

function gasMask(pen: Pen, x: number, y: number): void {
  pen.wire(PROP_HEX.iron, 1.4, [x, y - 3, x, y + 3]);
  pen.soft(OLIVE, [x - 6, y + 2, x + 6, y + 2, x + 7, y + 14, x, y + 18, x - 7, y + 14]);
  pen.oval(GLASS, x - 2.6, y + 8.5, 2.2, 2.2);
  pen.oval(GLASS, x + 2.6, y + 8.5, 2.2, 2.2);
  slab(pen, IRON_DARK, x - 3.2, y + 23, 6.4, 7, 1.4);
  pen.line(PROP_HEX.rim, 0.8, [x - 2.2, y + 19, x + 2.2, y + 19], 0.7);
}

export const ROUTE_PROPS: Readonly<Record<string, Figure<unknown>>> = {
  // Laid table for one, note under the plate, chopped wood stacked underneath.
  ruta2_orilla: room('ruta2_orilla', 66, (pen) => {
    for (const x of [-52, 46]) slab(pen, WOOD_DARK, x, -4, 6, 38, 0.6);
    // Chopped firewood stacked neatly under the table.
    for (let row = 0; row < 2; row++) {
      for (let i = 0; i < 6; i++) {
        const lx = -38 + i * 14 + (row % 2) * 5;
        const ly = 4 - row * 9;
        pen.oval(WOOD_DARK, lx, ly, 7.5, 5);
        pen.oval(SAND, lx + 2.5, ly, 4.2, 3.8);
        pen.line(INK, 0.7, [lx + 1, ly - 2, lx + 4, ly + 2], 0.6);
      }
    }
    for (const x of [-62, 56]) slab(pen, WOOD_DARK, x, 8, 6, 36, 0.6);
    // Table top and front apron.
    pen.shape(WOOD, [-64, -52, 64, -52, 70, -32, -70, -32], { round: 1 });
    for (const y of [-46, -39]) pen.line(INK, 0.8, [-64, y, 64, y], 0.5);
    slab(pen, WOOD_DARK, -70, -26, 140, 6, 0.8);
    // Note peeking out from under the single plate.
    pen.shape(PAPER, [-10, -47, 22, -48, 25, -36, -8, -35], { round: 0.6 });
    pen.line(INK, 0.9, [8, -44, 20, -44], 0.7);
    pen.line(INK, 0.9, [8, -40, 19, -40], 0.65);
    // Plate, knife, cup and loaf of bread.
    pen.oval(LINEN, -4, -42, 14, 6);
    pen.oval(PAPER, -4, -42, 9.5, 3.8, 0.6);
    pen.line(PROP_HEX.rim, 1.8, [-23, -46, -21, -37]);
    slab(pen, IRON, 32, -37, 10, 12, 1.5);
    pen.wire(PROP_HEX.iron, 1.6, [42, -46, 46, -44, 46, -40, 42, -39]);
    pen.oval(HOLE, 37, -49, 4.5, 1.8);
    pen.soft(SAND, [-54, -42, -40, -51, -28, -48, -30, -38, -52, -38]);
    for (const x of [-46, -38]) pen.line(PROP_HEX.woodDark, 1.1, [x, -48, x - 3, -42], 0.75);
  }),

  // Boat upside down on two trestles as a roof, made bed below, oar hanging with a net.
  ruta3_orilla: room('ruta3_orilla', 82, (pen) => {
    // Two wooden trestles supporting the boat.
    for (const tx of [-58, 56]) {
      pen.limb(WOOD_DARK, [tx - 12, 8, tx, -48], 5, 4.5);
      pen.limb(WOOD_DARK, [tx + 12, 8, tx, -48], 5, 4.5);
      pen.limb(WOOD, [tx - 10, -18, tx + 10, -18], 4, 4);
    }
    // Made bed tucked underneath.
    box(pen, WOOD_DARK, -46, 8, 90, 12, 10);
    pen.soft(OLIVE, [-42, -16, 42, -16, 44, -4, -44, -4]);
    pen.soft(LINEN, [-40, -17, -14, -17, -12, -8, -42, -8]);
    pen.soft(PAPER, [-42, -23, -22, -24, -20, -16, -42, -15]);
    pen.line(INK, 0.9, [-12, -14, 38, -12], 0.5);
    // Upside-down boat hull forming the roof.
    pen.shape(HOLE, [-72, -46, 72, -46, 66, -38, -66, -38], { round: 1, edge: false });
    pen.soft(WOOD, [-78, -46, -58, -72, 0, -82, 58, -72, 78, -46]);
    pen.line(PROP_HEX.woodDark, 3, [-54, -73, 0, -81, 54, -73]);
    for (const y of [-54, -63, -71]) pen.line(INK, 0.9, [-66 + Math.abs(y + 54) * 1.1, y, 66 - Math.abs(y + 54) * 1.1, y], 0.55);
    // Hanging oar and draped fishing net on the right.
    pen.limb(WOOD, [26, -50, 74, -2], 4, 3.6);
    pen.shape(WOOD, [62, -14, 72, -20, 82, 2, 72, 8], { round: 2 });
    for (let i = 0; i < 5; i++) {
      const nx = 34 + i * 8;
      pen.wire(PROP_HEX.sand, 1, [nx, -46, nx + 10, -24, nx + 4, -10]);
      pen.wire(PROP_HEX.sand, 1, [nx + 10, -44, nx - 2, -24, nx + 8, -12]);
    }
  }),

  // Kitchen cupboard with plates in rows and four aprons hanging beside, the last very small.
  ruta4_orilla: room('ruta4_orilla', 88, (pen) => {
    // Cupboard base and upper plate shelves.
    box(pen, WOOD, -74, 8, 68, 34, 8);
    pen.line(INK, 1, [-40, -24, -40, 6], 0.7);
    for (const x of [-45, -35]) pen.dot(PROP_HEX.shell, x, -10, 2);
    slab(pen, WOOD_DARK, -72, -28, 64, 58, 1);
    pen.shape(HOLE, [-68, -82, -12, -82, -12, -32, -68, -32], { round: 0.5, edge: false });
    slab(pen, WOOD, -76, -84, 72, 6, 1);
    // Two rows of upright plates on shelves.
    for (const sy of [-60, -36]) {
      for (let i = 0; i < 5; i++) {
        const px = -60 + i * 10.5;
        pen.oval(LINEN, px, sy - 9, 5.2, 8);
        pen.oval(PAPER, px, sy - 9, 3.2, 5.2, 0.5);
      }
      slab(pen, WOOD, -70, sy, 60, 4, 0.5);
    }
    // Wall peg rail and four aprons, the fourth very small.
    slab(pen, WOOD_DARK, -2, -60, 78, 6, 1);
    const aprons: readonly (readonly [number, number, number, typeof LINEN])[] = [
      [10, 14, 42, LINEN],
      [29, 14, 44, CANVAS],
      [48, 14, 40, CLOTH],
      [66, 9, 20, PAPER],
    ];
    for (const [ax, w, h, mat] of aprons) {
      pen.dot(PROP_HEX.shell, ax, -63, 2);
      pen.wire(PROP_HEX.linen, 1.4, [ax - w * 0.28, -56, ax, -63, ax + w * 0.28, -56]);
      pen.soft(mat, [ax - w * 0.4, -56, ax + w * 0.4, -56, ax + w * 0.55, -56 + h, ax - w * 0.55, -56 + h]);
      pen.line(INK, 0.8, [ax - w * 0.35, -56 + h * 0.45, ax + w * 0.35, -56 + h * 0.45], 0.55);
      pen.shape(lighter(mat, 0.08), [ax - w * 0.25, -56 + h * 0.55, ax + w * 0.25, -56 + h * 0.55, ax + w * 0.25, -56 + h * 0.8, ax - w * 0.25, -56 + h * 0.8], { round: 0.6 });
    }
  }),

  // Treadle sewing machine with half a tunic under the needle, two tunics on one hanger behind.
  ruta5_orilla: room('ruta5_orilla', 86, (pen) => {
    // Coat rack behind holding two army tunics (OLIVE and CLOTH) on the same hanger.
    slab(pen, WOOD_DARK, 40, 6, 6, 86, 1);
    box(pen, WOOD_DARK, 28, 8, 30, 6, 6);
    pen.wire(PROP_HEX.wood, 2.4, [14, -68, 43, -78, 72, -68]);
    pen.wire(PROP_HEX.iron, 1.6, [43, -78, 43, -84, 47, -85]);
    // Left tunic (OLIVE) and right tunic (CLOTH) side by side on the one hanger.
    pen.soft(OLIVE, [14, -68, 43, -72, 43, -24, 16, -24, 12, -46]);
    pen.limb(OLIVE, [16, -66, 10, -48, 8, -32], 8, 6.5);
    pen.rivets(PROP_HEX.shell, [35, -62, 35, -52, 35, -42], 1.2);
    pen.soft(CLOTH, [43, -72, 72, -68, 74, -46, 70, -24, 43, -24]);
    pen.limb(CLOTH, [70, -66, 76, -48, 78, -32], 8, 6.5);
    pen.rivets(PROP_HEX.shell, [51, -62, 51, -52, 51, -42], 1.2);
    // Cast-iron treadle base in front-left.
    for (const lx of [-66, -10]) {
      slab(pen, IRON_DARK, lx, 8, 6, 40, 1);
      pen.line(PROP_HEX.rim, 1, [lx + 3, -28, lx + 3, 4], 0.45);
    }
    pen.wire(PROP_HEX.ironDark, 2.2, [-62, -16, -8, -16]);
    pen.shape(IRON, [-46, -2, -24, -6, -22, 4, -48, 6], { round: 1 });
    pen.oval(IRON_DARK, -14, -14, 11, 11);
    pen.oval(HOLE, -14, -14, 7.5, 7.5);
    // Wooden table and classic curved sewing machine head.
    box(pen, WOOD, -74, -30, 74, 7, 10);
    pen.shape(IRON_DARK, [-54, -40, -14, -40, -14, -64, -52, -64, -52, -48, -46, -48, -46, -57, -23, -57, -23, -44, -54, -44], { round: 2 });
    pen.oval(IRON, -12, -59, 6, 6);
    slab(pen, PAPER, -26, -64, 4, 7, 0.6);
    pen.wire(PROP_HEX.rim, 1.4, [-49, -48, -49, -40]);
    // Half a tunic draped under the needle with fresh stitch line.
    pen.soft(OLIVE, [-76, -10, -72, -38, -44, -42, -40, -34, -58, -26, -62, -8]);
    pen.line(PROP_HEX.paper, 1.2, [-66, -36, -44, -38], 0.9);
  }),

  // Massive old stone bench for two, one side worn with a thimble, open book on the other.
  ruta2_umbral: room('ruta2_umbral', 58, (pen) => {
    // Carved stone legs and low moss at the base.
    box(pen, STONE_DARK, -62, 8, 22, 26, 10);
    box(pen, STONE_DARK, 40, 8, 22, 26, 10);
    for (const [x, y] of [[-62, 7], [-44, 9], [42, 8], [60, 6]] as const) pen.dot(PROP_HEX.moss, x, y, 5, 2.4, 0.7);
    // Heavy stone backrest and seat with a worn dip on the left half.
    pen.shape(STONE_DARK, [-74, -56, 74, -56, 76, -32, -76, -32], { round: 2 });
    pen.shape(lighter(STONE, 0.1), [-76, -34, -54, -34, -34, -29, -12, -34, 76, -34, 78, -20, -78, -20], { round: 1.5 });
    slab(pen, STONE, -78, -14, 156, 9, 1);
    // Weather cracks across the old stone.
    pen.line(INK, 1.1, [-50, -56, -44, -42, -48, -34], 0.65);
    pen.line(INK, 1, [14, -54, 18, -36], 0.6);
    pen.line(INK, 1.1, [-8, -24, -4, -14], 0.7);
    // Worn sheen + brass thimble and thread on the left worn side.
    pen.oval(lighter(STONE, 0.2), -34, -26, 20, 4.5, 0);
    pen.shape(BRASS, [-38, -26, -37, -37, -31, -37, -30, -26], { round: 2 });
    pen.rivets(INK, [-35.5, -34, -32.5, -34, -34, -31], 0.6);
    pen.wire(PROP_HEX.paper, 1, [-30, -27, -22, -25, -18, -28]);
    // Open book lying flat on the right side.
    pen.shape(LEATHER, [16, -24, 58, -24, 60, -34, 14, -34], { round: 1 });
    pen.soft(PAPER, [17, -26, 19, -37, 36, -35, 37, -25]);
    pen.soft(PAPER, [37, -25, 38, -35, 55, -37, 57, -26]);
    pen.line(INK, 1.1, [37, -35, 37, -24], 0.8);
    for (const dy of [-33, -30, -27.5]) {
      pen.line(INK, 0.7, [21, dy, 33, dy], 0.6);
      pen.line(INK, 0.7, [41, dy, 53, dy], 0.6);
    }
  }),

  // Tall standing clock stopped at ten to six, with four small stopped clocks around it.
  ruta3_umbral: room('ruta3_umbral', 96, (pen) => {
    // Low dark wall panel behind so the four small clocks hang cleanly.
    slab(pen, WOOD_DARK, -74, 4, 148, 86, 1);
    for (const x of [-44, 44]) pen.line(INK, 0.9, [x, -80, x, 2], 0.45);
    // Four small stopped clocks at other hours (3:05, 8:20, 1:40, 10:15).
    const small: readonly (readonly [number, number, number, number, number])[] = [
      [-54, -64, 11, 3, 5],
      [-52, -30, 10, 8, 20],
      [54, -64, 11, 1, 40],
      [52, -30, 10, 10, 15],
    ];
    for (const [cx, cy, r, h, m] of small) {
      pen.wire(PROP_HEX.iron, 1.2, [cx, cy - r - 6, cx, cy - r]);
      pen.oval(IRON_DARK, cx, cy, r + 3, r + 3);
      clockFace(pen, cx, cy, r, h, m);
    }
    // Tall standing grandfather clock in the centre.
    box(pen, WOOD_DARK, -26, 8, 52, 16, 8);
    box(pen, WOOD, -19, -8, 38, 44, 7);
    pen.shape(HOLE, [-10, -48, 10, -48, 10, -14, -10, -14], { round: 1, edge: false });
    pen.wire(PROP_HEX.shell, 1.5, [0, -48, 0, -24]);
    pen.oval(BRASS, 0, -22, 5.5, 5.5);
    box(pen, WOOD_DARK, -23, -52, 46, 36, 8);
    pen.shape(WOOD_DARK, [-25, -88, 0, -96, 25, -88], { round: 1.5 });
    // Main dial clearly stopped at 5:50 (ten to six).
    clockFace(pen, 0, -70, 15.5, 5, 50);
  }),

  // Wall rack of hooks with gas masks in two rows, one hook empty with a paper tag.
  ruta4_umbral: room('ruta4_umbral', 86, (pen) => {
    // Rack frame and dark plank backing.
    for (const x of [-74, 68]) slab(pen, IRON_DARK, x, 8, 6, 88, 1);
    box(pen, WOOD_DARK, -70, -10, 140, 72, 4);
    for (const y of [-68, -34]) slab(pen, IRON, -72, y, 144, 5, 0.8);
    // Two rows of 7 hooks: 13 gas masks, 1 empty hook with a paper tag.
    for (let row = 0; row < 2; row++) {
      const y = row === 0 ? -68 : -34;
      for (let col = 0; col < 7; col++) {
        const x = -57 + col * 19;
        // Small name label above each hook.
        pen.flat(PROP_HEX.paper, [x - 5, y - 9, x + 5, y - 9, x + 5, y - 5.5, x - 5, y - 5.5], 0.85);
        if (row === 1 && col === 4) {
          // Empty hook with hanging paper tag ("La mía la lleva Nuria").
          pen.wire(PROP_HEX.rim, 2, [x, y - 1, x, y + 6, x + 3, y + 8]);
          pen.shape(PAPER, [x - 6, y + 8, x + 8, y + 9, x + 7, y + 22, x - 7, y + 21], { round: 0.8 });
          pen.line(INK, 0.9, [x - 4, y + 13, x + 5, y + 13.5], 0.75);
          pen.line(INK, 0.9, [x - 4, y + 17, x + 4, y + 17.5], 0.7);
        } else {
          gasMask(pen, x, y);
        }
      }
    }
  }),

  // Chair facing away beside a small table with two plates, one covered, made iron bed behind.
  ruta5_umbral: room('ruta5_umbral', 78, (pen) => {
    // Made iron bed behind on the left.
    pen.wire(PROP_HEX.ironDark, 3.2, [-74, 0, -74, -72, -32, -72, -32, -24]);
    for (const x of [-64, -54, -44]) pen.wire(PROP_HEX.iron, 1.8, [x, -72, x, -42]);
    pen.wire(PROP_HEX.ironDark, 3, [14, -4, 14, -46]);
    box(pen, IRON_DARK, -74, -12, 88, 12, 12);
    pen.soft(OLIVE, [-70, -40, 12, -40, 14, -22, -72, -22]);
    pen.soft(LINEN, [-70, -42, -42, -42, -40, -30, -72, -30]);
    pen.soft(PAPER, [-70, -49, -50, -50, -48, -40, -71, -40]);
    pen.line(INK, 0.9, [-40, -34, 8, -32], 0.55);
    // Small wooden table on the right with two plates (one covered with a cloth).
    for (const x of [18, 66]) slab(pen, WOOD_DARK, x, 8, 5, 34, 0.6);
    pen.shape(WOOD, [12, -44, 72, -44, 76, -24, 8, -24], { round: 1 });
    slab(pen, WOOD_DARK, 8, -19, 68, 5, 0.8);
    // Uncovered plate.
    pen.oval(LINEN, 28, -35, 11, 4.8);
    pen.oval(PAPER, 28, -35, 7, 3, 0.5);
    // Second plate covered with a draped cloth.
    pen.oval(LINEN, 56, -31, 11, 4.8);
    pen.soft(PAPER, [43, -31, 48, -42, 64, -42, 69, -30, 56, -27]);
    pen.line(INK, 0.9, [50, -38, 48, -30], 0.6);
    pen.line(INK, 0.9, [60, -38, 63, -30], 0.6);
    // Chair facing away in the foreground (solid slatted back toward the viewer).
    for (const x of [-24, 2]) slab(pen, WOOD_DARK, x, 12, 5, 52, 0.8);
    slab(pen, WOOD, -26, -34, 34, 7, 1.2);
    for (const x of [-16, -9, -2]) slab(pen, WOOD, x, -14, 4, 22, 0.6);
    box(pen, WOOD_DARK, -24, -10, 31, 5, 7);
  }),
};
