/** The plates that belong to an ending, and the first ones of the people: the pattern for `peoplePlates.ts`. */
import { ACT1_LAMP_AMBER_HEX, FIGURE_HEX, PROP_GLOW_HEX, PROP_HEX, TILE_HEX } from '../../data/visualPalette';
import type { PlateId } from '../../data/epilogue';
import { mixHex } from '../figures/figureColor';
import { material } from '../figures/figureKit';
import { getHubResidentFigure } from '../figures/hubResidents';
import { DINING_CHAIR } from '../figures/props/endingProps';
import { box, BRASS, CANVAS, CLOTH, COPPER, FLAME_GLOW, HOLE, INK, IRON, IRON_DARK, lantern, lighter, PAPER, prop, slab, STONE_DARK, WOOD, WOOD_DARK } from '../figures/props/propKit';
import { flicker, glow, grain, PLATE_H, PLATE_W, poly, put, rain, room, shadow, smoke, stroke, vignette, wash, windowAt, type PlatePainting } from './plateKit';

const SKIN = material(FIGURE_HEX.skinPale, null, 0.8);
const HAIR = material(FIGURE_HEX.hairAsh, null, 1);
const NIGHT = mixHex(FIGURE_HEX.noiseCoatBlue, FIGURE_HEX.hollow, 0.55);
const DAWN = mixHex(PROP_HEX.sand, FIGURE_HEX.noiseCoatBlue, 0.25);
const COLD = mixHex(FIGURE_HEX.noiseCoatBlue, FIGURE_HEX.noiseSteel, 0.4);

// ---------------------------------------------------------------- objects

/** Mara's table, close: board, edge and one leg. */
export const MARA_TABLE = prop<null>('plate_mara_table', 80, [], (pen) => {
  pen.shape(lighter(WOOD, 0.08), [-150, -62, 150, -62, 172, -30, -172, -30], { round: 1 });
  slab(pen, WOOD_DARK, -172, -18, 344, 12, 1);
  for (let i = 0; i < 6; i++) pen.line(INK, 0.9, [-150 + i * 60, -61, -166 + i * 66, -31], 0.4);
  for (const x of [-158, 146]) slab(pen, WOOD_DARK, x, 14, 12, 32, 1);
}, { width: 360, height: 110, originX: 180, originY: 84 });

export const MUG = prop<{ readonly steam: boolean }>('plate_mug', 20, [], (pen) => {
  pen.wire(PROP_HEX.rim, 2.4, [8, -13, 15, -12, 14, -4, 8, -4]);
  pen.shape(lighter(PAPER, 0.2), [-9, -17, 9, -17, 8, 0, -8, 0], { round: 2 });
  pen.oval(HOLE, 0, -17, 8.4, 3);
  pen.line(PROP_HEX.drum, 1.4, [-8.6, -11, 8.6, -11], 0.8);
}, { width: 44, height: 34, originX: 20, originY: 26 });

const SUGAR = prop<{ readonly open: boolean }>('plate_sugar', 24, [], (pen, _m, { open }) => {
  pen.shape(lighter(COPPER, 0.18), [-13, -16, 13, -16, 11, 0, -11, 0], { round: 3 });
  pen.oval(open ? PAPER : COPPER, 0, -16, 13, 4.6);
  if (open) {
    for (const [x, y] of [[-5, -18], [2, -19], [6, -16.6]] as const) slab(pen, lighter(PAPER, 0.7), x - 2.6, y + 3, 5.2, 4.6, 0.5);
    pen.oval(COPPER, 27, -3, 12, 4);
    pen.dot(PROP_HEX.shell, 27, -6, 2.2);
  } else pen.oval(BRASS, 0, -21, 3, 3);
}, { width: 80, height: 40, originX: 28, originY: 30 });

/** A glove that has opened a thousand sockets, looking for something small. */
export const SUGAR_HAND = prop<{ readonly closed: boolean }>('plate_hand', 30, [], (pen, _m, { closed }) => {
  pen.limb(IRON_DARK, [190, -96, 100, -52, 50, -30, 22, -16], 28, 17);
  pen.shape(IRON, [62, -52, 84, -58, 94, -36, 70, -24], { round: 3 });
  pen.limb(CANVAS, [32, -20, 18, -13], 18, 17);
  pen.soft(IRON_DARK, [22, -24, 4, -20, -3, -10, 4, -2, 20, -4]);
  if (closed) {
    for (let i = 0; i < 4; i++) pen.limb(IRON_DARK, [6 + i * 4, -18 + i, -4 + i * 2, -11 + i * 2, 2 + i * 2, -4 + i], 5.4, 4.6);
    slab(pen, lighter(PAPER, 0.7), -9, -4, 7, 6, 0.6);
    return;
  }
  for (const [x, y] of [[-20, -13], [-21, -8], [-18, -3], [-9, 2]] as const) pen.limb(IRON_DARK, [6, -13 + (y + 13) * 0.6, x * 0.5, y - 3, x, y + 2], 5.6, 4);
  pen.limb(IRON_DARK, [10, -20, 0, -23, -9, -19], 5.6, 4.4);
}, { width: 420, height: 130, originX: 200, originY: 112 });

export const FIELD_RADIO = prop<{ readonly on: boolean }>('plate_radio', 46, [PROP_GLOW_HEX.flame], (pen, _m, { on }) => {
  box(pen, IRON_DARK, -27, 0, 54, 31, 7);
  pen.oval(HOLE, -12, -16, 10, 10);
  for (let i = -3; i <= 3; i++) pen.line(PROP_HEX.rim, 0.8, [-12 + i * 2.6, -23, -12 + i * 2.6, -9], 0.55);
  slab(pen, BRASS, 5, -17, 17, 9, 0.8);
  pen.dot(on ? PROP_GLOW_HEX.flame : PROP_HEX.ironDark, 13, -21.4, 2.4);
  pen.oval(IRON, 9, -8, 3.4, 3.4);
  pen.oval(IRON, 19, -8, 3.4, 3.4);
  pen.wire(PROP_HEX.rim, 1.4, [22, -38, 27, -78]);
}, { width: 80, height: 100, originX: 38, originY: 88 });

/** Iron bed of the infirmary, from its foot: the pillow is at the far end. */
const BED = prop<{ readonly used: boolean }>('plate_bed', 96, [], (pen, _m, { used }) => {
  for (const x of [-19, 16]) slab(pen, IRON, x, -62, 3, 34, 1);
  for (const y of [-92, -80]) slab(pen, IRON, -19, y + 3, 38, 3, 1);
  pen.shape(lighter(PAPER, 0.2), [-19, -72, 19, -72, 27, -14, -27, -14], { round: 1 });
  pen.soft(lighter(PAPER, 0.5), [-14, -74, 14, -74, 15, -62, -15, -62]);
  if (used) {
    // Asleep on one side, for the first time in years.
    pen.oval(HAIR, 2, -70, 7.6, 7);
    pen.soft(SKIN, [-3, -70, 4, -72, 7, -66, 3, -61, -3, -63]);
    pen.soft(CLOTH, [-17, -60, -6, -66, 10, -65, 19, -58, 26, -16, -25, -16]);
    pen.line(INK, 1.1, [-4, -58, 6, -44, 2, -24], 0.5);
  } else {
    pen.shape(CANVAS, [-21, -54, 21, -54, 27, -14, -27, -14], { round: 1 });
    pen.flat(PROP_HEX.linen, [-21, -54, 21, -54, 22, -48, -22, -48], 0.85);
  }
  slab(pen, IRON_DARK, -28, -6, 56, 9, 1);
  for (const x of [-29, 25]) slab(pen, IRON, x, 4, 4, 34, 1.4);
  slab(pen, IRON, -29, -26, 58, 4, 1.4);
}, { width: 80, height: 116, originX: 40, originY: 102 });

export const FIELD_POST = prop<{ readonly hung: boolean }>('plate_post', 190, [], (pen, _m, { hung }) => {
  box(pen, STONE_DARK, -16, 6, 32, 7, 6);
  pen.shape(WOOD_DARK, [-6, -4, 6, -4, 5, -182, -4, -184], { round: 1 });
  pen.shape(WOOD, [-34, -160, 34, -166, 34, -157, -34, -151], { round: 1 });
  for (const x of [-28, 28]) slab(pen, PAPER, x - 3, -163, 6, 9, 1.6);
  pen.wire(PROP_HEX.ironDark, 1.6, [28, -170, 56, -161, 90, -157, 126, -160, 160, -168]);
  if (!hung) return;
  // The headset he wore for years, on a nail.
  pen.wire(PROP_HEX.rim, 4, [-15, -92, -14, -112, 1, -117, 15, -111, 15, -91]);
  pen.oval(HOLE, -15, -88, 7, 9);
  pen.oval(HOLE, 15, -88, 7, 9);
  pen.wire(INK, 1.8, [15, -80, 22, -58, 14, -34, 19, -18]);
}, { width: 220, height: 210, originX: 50, originY: 194 });

/** A house of Amarra: front, roof and two windows. */
export const HOUSE = prop<{ readonly tall: number; readonly light: 'lamp' | 'oil' | 'none' }>('plate_house', 150, FLAME_GLOW, (pen, _m, { tall, light }) => {
  const h = 74 + tall * 24;
  slab(pen, STONE_DARK, -37, 2, 74, h, 1);
  pen.shape(IRON_DARK, [-44, -h, -26, -h - 28, 26, -h - 28, 44, -h], { round: 1 });
  slab(pen, WOOD_DARK, -8, 2, 17, 31, 1);
  slab(pen, IRON, 14, -h - 14, 8, 26, 1);
  for (const [x, y] of [[-20, -h + 26], [20, -h + 26], [-22, -20], [23, -20]] as const) {
    slab(pen, HOLE, x - 8, y + 2, 16, 18, 1);
    if (light === 'lamp') pen.flat(PROP_GLOW_HEX.flame, [x - 6, y, x - 6, y - 14, x + 6, y - 14, x + 6, y], 0.95);
    if (light === 'oil' && x < 0 && y > -30) lantern(pen, x, y + 1, true, 1);
    pen.line(INK, 1.4, [x, y - 16, x, y + 2], 0.8);
  }
}, { width: 100, height: 200, originX: 50, originY: 186 });

export const houseLook = (tall: number, light: 'lamp' | 'oil' | 'none') => ({ tall, light });

const NAMES_WALL = prop<null>('plate_wall', 200, [], (pen) => {
  pen.shape(STONE_DARK, [-250, -196, 250, -204, 262, 4, -262, 4], { round: 2 });
  for (let row = 0; row < 15; row++) {
    for (let i = 0; i < 9; i++) {
      const x = -232 + i * 53 + (row % 2) * 6;
      const w = 22 + ((i * 7 + row * 13) % 21);
      pen.line(PROP_HEX.linen, 1.5, [x, -184 + row * 12, x + w, -184 + row * 12 - 0.6], 0.34 + ((i * 5 + row * 3) % 5) * 0.09);
    }
  }
  pen.line(INK, 1.8, [-120, -198, -104, -150, -117, -106, -98, -60], 0.6);
}, { width: 540, height: 230, originX: 270, originY: 214 });

const BOOTS = prop<null>('plate_boots', 18, [], (pen) => {
  for (const x of [-9, 3]) pen.shape(IRON_DARK, [x, -16, x + 6, -16, x + 6.4, -6, x + 12, -3, x + 12, 0, x, 0], { round: 1.6 });
}, { width: 40, height: 28, originX: 18, originY: 22 });

const BLANKET = prop<null>('plate_blanket', 26, [], (pen) => {
  pen.soft(CLOTH, [-17, -24, 2, -28, 20, -23, 24, -10, 21, -1, -13, -1, -18, -10]);
  for (const x of [-8, 2, 11]) pen.line(INK, 1, [x, -22, x + 3, -3], 0.45);
  pen.line(PROP_HEX.linen, 1.4, [-15, -5, 21, -5], 0.55);
}, { width: 60, height: 40, originX: 30, originY: 32 });

/** Bread oven, with what she forgot inside. */
const OVEN = prop<{ readonly burnt: boolean }>('plate_oven', 96, FLAME_GLOW, (pen, _m, { burnt }) => {
  box(pen, STONE_DARK, -48, 4, 96, 80, 14);
  pen.shape(HOLE, [-26, -14, -26, -44, -10, -58, 10, -58, 26, -44, 26, -14], { round: 6 });
  pen.flat(PROP_GLOW_HEX.flame, [-20, -16, -14, -26, -6, -20, 2, -30, 9, -20, 17, -27, 21, -16]);
  slab(pen, IRON, -31, -9, 62, 5, 1);
  for (const x of [-12, 11]) pen.oval(burnt ? HOLE : WOOD, x, -18, 10, 6);
  slab(pen, IRON_DARK, 22, -90, 16, 44, 1);
}, { width: 120, height: 170, originX: 60, originY: 146 });

// ---------------------------------------------------------------- pieces of a scene

function tableTop(ctx: CanvasRenderingContext2D, night: boolean): void {
  room(ctx, night ? NIGHT : mixHex(TILE_HEX.tilewall, FIGURE_HEX.ink, 0.35), 176);
  put(ctx, MARA_TABLE, null, 320, 330, { scale: 1.9 });
}

function street(ctx: CanvasRenderingContext2D, light: 'lamp' | 'oil' | 'none'): void {
  wash(ctx, light === 'none' ? FIGURE_HEX.hollow : NIGHT, light === 'none' ? NIGHT : mixHex(NIGHT, PROP_HEX.brick, 0.45), 0, 250);
  poly(ctx, FIGURE_HEX.hollow, [0, 176, 90, 150, 170, 166, 300, 132, 430, 158, 540, 140, 640, 168, 640, 260, 0, 260], 0.8);
  [[60, 1], [158, 2], [470, 2], [580, 0]].forEach(([x, tall]) => put(ctx, HOUSE, houseLook(tall, light), x, 262, { scale: 1.05 }));
  wash(ctx, TILE_HEX.cobble, FIGURE_HEX.hollow, 258, PLATE_H);
  for (let y = 264; y < PLATE_H; y += 12) for (let x = (y % 24) * 1.4; x < PLATE_W; x += 34) stroke(ctx, FIGURE_HEX.ink, 1, [x, y, x + 22, y + 1], 0.35);
  put(ctx, HOUSE, houseLook(1, light), 268, 276, { scale: 1.2 });
  put(ctx, HOUSE, houseLook(2, light), 372, 280, { scale: 1.25 });
}

const OIL_WINDOWS = [[38, 236], [134, 236], [243, 248], [346, 252], [446, 236], [556, 236]] as const;
const LIT_WINDOWS = [[52, 190], [150, 160], [252, 200], [356, 170], [462, 160], [574, 214]] as const;

function kael(isDry: boolean): PlatePainting {
  return {
    still: (ctx) => {
      if (isDry) wash(ctx, COLD, DAWN, 0, 236);
      else wash(ctx, FIGURE_HEX.hollow, NIGHT, 0, 236);
      poly(ctx, mixHex(COLD, FIGURE_HEX.ink, 0.55), [0, 210, 130, 190, 260, 214, 420, 186, 640, 206, 640, 250, 0, 250]);
      wash(ctx, TILE_HEX.furrow, FIGURE_HEX.hollow, 232, PLATE_H);
      poly(ctx, TILE_HEX.mud, [250, 232, 330, 232, 560, 360, 60, 360], 0.7);
      for (const [x, s, y] of [[430, 0.44, 250], [492, 0.32, 243], [530, 0.24, 239]] as const) put(ctx, FIELD_POST, { hung: false }, x, y, { scale: s });
      shadow(ctx, 236, 322, 44);
      put(ctx, FIELD_POST, { hung: true }, 236, 320, { scale: 1.42 });
      for (const [x, y, w] of [[380, 300, 46], [120, 340, 60], [470, 338, 38]] as const) {
        ctx.save();
        ctx.globalAlpha = isDry ? 0.55 : 0.8;
        ctx.fillStyle = isDry ? DAWN : COLD;
        ctx.beginPath();
        ctx.ellipse(x, y, w, w * 0.14, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      if (isDry) glow(ctx, 560, 214, 260, PROP_HEX.straw, 0.5);
      vignette(ctx);
    },
    live: isDry ? undefined : (ctx, clock) => rain(ctx, clock, 0.42),
  };
}

function amarra(light: 'lamp' | 'oil' | 'none'): PlatePainting {
  return {
    still: (ctx) => {
      street(ctx, light);
      vignette(ctx, light === 'none' ? 0.92 : 0.75);
    },
    live: (ctx, clock) => {
      if (light === 'none') return;
      (light === 'lamp' ? LIT_WINDOWS : OIL_WINDOWS).forEach(([x, y], i) => glow(ctx, x, y, light === 'lamp' ? 74 : 46, PROP_GLOW_HEX.flame, (light === 'lamp' ? 0.26 : 0.55) * flicker(light === 'lamp' ? clock * 0.2 : clock, i)));
    },
  };
}

function mara(beds: 6 | 7): PlatePainting {
  return {
    still: (ctx) => {
      room(ctx, mixHex(TILE_HEX.tilewall, FIGURE_HEX.ink, 0.25), 214, TILE_HEX.tile);
      windowAt(ctx, 262, 46, 116, 100, () => wash(ctx, COLD, DAWN, 40, 150));
      const step = beds === 7 ? 82 : 94;
      const x0 = 320 - ((beds - 1) * step) / 2;
      for (let i = 0; i < beds; i++) {
        shadow(ctx, x0 + i * step, 300, 34);
        // The seventh has somebody in it, and the boots are on the floor.
        put(ctx, BED, { used: beds === 7 ? i === 6 : false }, x0 + i * step, 296, { scale: 1.3 });
      }
      if (beds === 7) put(ctx, BOOTS, null, x0 + 6 * step - 6, 334, { scale: 1.5 });
      glow(ctx, 320, 96, 250, PROP_HEX.linen, 0.3);
      vignette(ctx, 0.7);
    },
  };
}

// ---------------------------------------------------------------- plates

export const FIRST_PLATES = {
  relief_sugar: {
    still: (ctx) => {
      tableTop(ctx, false);
      put(ctx, MUG, { steam: true }, 226, 272, { scale: 2.5 });
      put(ctx, SUGAR, { open: true }, 330, 262, { scale: 2.5 });
      glow(ctx, 250, 40, 330, ACT1_LAMP_AMBER_HEX, 0.42);
      vignette(ctx, 0.75);
    },
    live: (ctx, clock) => smoke(ctx, 226, 226, clock, 0.9, 0.2),
  },
  relief_night: {
    still: (ctx) => {
      tableTop(ctx, true);
      put(ctx, FIELD_RADIO, { on: true }, 330, 268, { scale: 2.1 });
      put(ctx, MUG, { steam: false }, 220, 282, { scale: 2.2 });
      put(ctx, DINING_CHAIR, { back: true, set: false }, 470, 356, { scale: 2.1 });
      vignette(ctx, 0.92);
    },
    live: (ctx, clock) => glow(ctx, 358, 224, 120, PROP_GLOW_HEX.flame, 0.3 * flicker(clock)),
  },
  count_wall: {
    still: (ctx) => {
      wash(ctx, COLD, DAWN, 0, 220);
      wash(ctx, TILE_HEX.cobble, FIGURE_HEX.hollow, 262, PLATE_H);
      put(ctx, NAMES_WALL, null, 320, 268, { scale: 1.16 });
      grain(ctx, 'rust', 20, 30, 600, 236, 0.3);
      glow(ctx, 80, 60, 330, PROP_HEX.straw, 0.42);
      vignette(ctx, 0.6);
    },
  },
  ilsa_alive: {
    still: (ctx) => {
      room(ctx, mixHex(TILE_HEX.wallpaper, FIGURE_HEX.ink, 0.35), 256);
      windowAt(ctx, 196, 56, 176, 138, () => {
        wash(ctx, COLD, DAWN, 50, 200);
        poly(ctx, mixHex(COLD, FIGURE_HEX.ink, 0.5), [190, 168, 230, 140, 262, 150, 300, 126, 330, 144, 380, 132, 380, 200, 190, 200]);
      });
      // The oven, with what she forgot inside.
      put(ctx, OVEN, { burnt: true }, 506, 290, { scale: 1.5 });
      shadow(ctx, 268, 316, 46);
      put(ctx, DINING_CHAIR, { back: false, set: true }, 262, 312, { scale: 2 });
      put(ctx, getHubResidentFigure('ilsa'), { variant: 1 }, 268, 300, { scale: 1.9, facing: 0 });
      // Her knees under a blanket: she is sitting down, and that is already news.
      put(ctx, BLANKET, null, 266, 316, { scale: 1.9 });
      glow(ctx, 284, 124, 230, PROP_HEX.straw, 0.4);
      vignette(ctx, 0.7);
    },
    live: (ctx, clock) => {
      glow(ctx, 500, 262, 86, PROP_GLOW_HEX.flame, 0.34 * flicker(clock));
      smoke(ctx, 500, 196, clock, 1.7, 0.36);
    },
  },
  kael_dry: kael(true),
  kael_rain: kael(false),
  amarra_lamps: amarra('lamp'),
  amarra_oil: amarra('oil'),
  amarra_dark: amarra('none'),
  mara_six: mara(6),
  mara_seven: mara(7),
} satisfies Partial<Record<PlateId, PlatePainting>>;
