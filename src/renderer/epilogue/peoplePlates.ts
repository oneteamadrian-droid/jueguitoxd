/** Plates of the people (`docs/lore/ACTS.md`, "Epílogos"). What the player did is in the drawing, never explained. */
import { ACT1_LAMP_AMBER_HEX, FIGURE_HEX, PROP_GLOW_HEX, PROP_HEX, TILE_HEX } from '../../data/visualPalette';
import type { PlateId } from '../../data/epilogue';
import { NADIR_FIGURE } from '../figures/act2CastBodies';
import { mixHex } from '../figures/figureColor';
import { getHubResidentFigure } from '../figures/hubResidents';
import { MINER_FIGURE } from '../figures/minerFigure';
import { DINING_CHAIR } from '../figures/props/endingProps';
import { LEFT_LANTERN, TOWER_RUIN } from '../figures/props/lineProps';
import { HOUSE, houseLook, MUG, type FIRST_PLATES } from './firstPlates';
import {
  ANVIL, ARCHIVE_SHELF, BAR_STOOL, BLACKBOARD, BOAT_CRATE, CANTEEN, COLD_OVEN, CONTRACT_PAGE, CROOKED_SPOON,
  DESK_LAMP, FAR_TOWER, FILE_WITH_GLASSES, FORGE_HAMMER, FORGE_HEARTH, GROUND_LAMP, LECTERN, OPEN_BOOK,
  OPEN_DOORFRAME, PINNED_MAP, RED_INK_HEX, SALT_POST, SAPPER_DESK, TALLY_FRESH_HEX, TAVERN_COUNTER, TAVERN_GLASS,
  WATCHTOWER, WOOD_SIGN, WRITING_PEN,
} from './peopleObjects';
import {
  flicker, glow, grain, PLATE_H, PLATE_W, poly, put, rain, room, shadow, smoke, stroke, vignette, wash, windowAt,
  written, type PlatePainting,
} from './plateKit';

type PeoplePlateId = Exclude<PlateId, keyof typeof FIRST_PLATES>;

const NIGHT = mixHex(FIGURE_HEX.noiseCoatBlue, FIGURE_HEX.hollow, 0.55);
const DAWN = mixHex(PROP_HEX.sand, FIGURE_HEX.noiseCoatBlue, 0.25);
const COLD = mixHex(FIGURE_HEX.noiseCoatBlue, FIGURE_HEX.noiseSteel, 0.4);
const SNOW = mixHex(PROP_HEX.linen, FIGURE_HEX.noiseRim, 0.25);
const SNOW_SHADE = mixHex(FIGURE_HEX.noiseRim, FIGURE_HEX.noiseCoatBlue, 0.45);
const SEA_SALT = mixHex(FIGURE_HEX.noiseRim, FIGURE_HEX.noiseSteel, 0.45);
const DUSK_GLOW = mixHex(PROP_HEX.brick, FIGURE_HEX.noiseCoatBlue, 0.4);

function boatStage(ctx: CanvasRenderingContext2D, dusk: boolean): void {
  if (dusk) {
    wash(ctx, NIGHT, mixHex(NIGHT, PROP_HEX.brick, 0.45), 0, 152);
    wash(ctx, mixHex(SEA_SALT, FIGURE_HEX.hollow, 0.45), mixHex(NIGHT, FIGURE_HEX.hollow, 0.3), 152, 232);
  } else {
    wash(ctx, COLD, DAWN, 0, 146);
    wash(ctx, SEA_SALT, mixHex(SEA_SALT, FIGURE_HEX.ink, 0.35), 146, 232);
  }
  for (let i = 0; i < 9; i++) {
    const y = 160 + i * 8;
    const x = 40 + ((i * 83) % 360);
    stroke(ctx, PROP_HEX.linen, 1.1, [x, y, x + 74 + (i % 3) * 32, y], dusk ? 0.14 : 0.24);
  }
  const rail = dusk ? mixHex(PROP_HEX.woodDark, FIGURE_HEX.hollow, 0.4) : PROP_HEX.woodDark;
  for (let x = 28; x < PLATE_W; x += 88) poly(ctx, rail, [x, 176, x + 10, 176, x + 10, 234, x, 234]);
  for (const y of [178, 206]) {
    poly(ctx, rail, [0, y, PLATE_W, y, PLATE_W, y + 7, 0, y + 7]);
    stroke(ctx, FIGURE_HEX.ink, 1.2, [0, y, PLATE_W, y], 0.75);
  }
  const deck = dusk ? mixHex(TILE_HEX.deck, FIGURE_HEX.hollow, 0.4) : TILE_HEX.deck;
  wash(ctx, deck, mixHex(deck, FIGURE_HEX.ink, 0.65), 232, PLATE_H);
  for (let i = -8; i <= 8; i++) stroke(ctx, FIGURE_HEX.ink, 1.2, [320 + i * 44, 232, 320 + i * 94, PLATE_H], 0.45);
  stroke(ctx, FIGURE_HEX.ink, 1.4, [0, 232, PLATE_W, 232], 0.85);
}

function drawTallyMarks(ctx: CanvasRenderingContext2D): void {
  const scratch = mixHex(PROP_HEX.paper, FIGURE_HEX.noiseBone, 0.45);
  // 13 groups of 5 = 65 scratched tally marks across the forge wall.
  for (let g = 0; g < 13; g++) {
    const row = Math.floor(g / 5);
    const col = g % 5;
    const gx = 196 + col * 74 + (row % 2) * 14;
    const gy = 56 + row * 58;
    for (let k = 0; k < 4; k++) {
      const x = gx + k * 10;
      const lean = ((g + k) % 3) - 1;
      stroke(ctx, scratch, 2.2, [x + lean, gy + ((k * 3) % 4), x - lean * 0.5, gy + 36 - ((g + k) % 3)], 0.56);
    }
    stroke(ctx, scratch, 2.4, [gx - 5, gy + 30, gx + 37, gy + 8], 0.6);
  }
  // One extra mark, apart to the right, fresh and lighter.
  stroke(ctx, TALLY_FRESH_HEX, 3, [492, 174, 490, 212], 0.95);
}

function drawCordTail(ctx: CanvasRenderingContext2D, clock: number): void {
  const pts: number[] = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    const wave = Math.sin(clock * 3.4 - t * 4.4) * (10 * t + 3) + Math.sin(clock * 5.8 - t * 6.5) * (4 * t);
    pts.push(310 + t * 144, 196 + t * 16 + wave);
  }
  stroke(ctx, FIGURE_HEX.ink, 5.2, pts, 0.9);
  stroke(ctx, PROP_HEX.sand, 3.0, pts, 0.95);
  const ex = pts[pts.length - 2];
  const ey = pts[pts.length - 1];
  stroke(ctx, PROP_HEX.linen, 1.2, [ex, ey, ex + 10, ey - 3 + Math.sin(clock * 7) * 2], 0.75);
  stroke(ctx, PROP_HEX.sand, 1.2, [ex, ey, ex + 9, ey + 4 + Math.cos(clock * 6.5) * 2], 0.75);
}

export const PEOPLE_PLATES: Record<PeoplePlateId, PlatePainting> = {
  ilsa_rested: {
    still: (ctx) => {
      room(ctx, mixHex(TILE_HEX.wallpaper, FIGURE_HEX.ink, 0.35), 256);
      windowAt(ctx, 196, 56, 176, 138, () => {
        wash(ctx, COLD, DAWN, 50, 200);
        poly(ctx, mixHex(COLD, FIGURE_HEX.ink, 0.5), [190, 168, 230, 140, 262, 150, 300, 126, 330, 144, 380, 132, 380, 200, 190, 200]);
      });
      put(ctx, COLD_OVEN, null, 506, 290, { scale: 1.5 });
      shadow(ctx, 268, 316, 44);
      put(ctx, DINING_CHAIR, { back: false, set: true }, 262, 312, { scale: 2 });
      put(ctx, getHubResidentFigure('mila'), { variant: 1 }, 268, 300, { scale: 2.1, facing: 0 });
      put(ctx, OPEN_BOOK, null, 274, 304, { scale: 1.05 });
      glow(ctx, 284, 124, 240, PROP_HEX.straw, 0.36);
      vignette(ctx, 0.7);
    },
  },

  ilsa_unrested: {
    still: (ctx) => {
      room(ctx, mixHex(TILE_HEX.wallpaper, FIGURE_HEX.hollow, 0.58), 256, mixHex(TILE_HEX.plank, FIGURE_HEX.hollow, 0.45));
      windowAt(ctx, 196, 56, 176, 138, () => {
        wash(ctx, NIGHT, mixHex(NIGHT, PROP_HEX.brick, 0.42), 56, 194);
        poly(ctx, FIGURE_HEX.hollow, [196, 178, 372, 178, 372, 194, 196, 194]);
        for (const [x, tall] of [[216, 1], [258, 2], [302, 0], [348, 1]] as const) {
          put(ctx, HOUSE, houseLook(tall, 'none'), x, 186, { scale: 0.52 });
        }
      });
      put(ctx, COLD_OVEN, null, 506, 290, { scale: 1.5 });
      shadow(ctx, 284, 314, 42);
      put(ctx, DINING_CHAIR, { back: true, set: false }, 284, 310, { scale: 2.05 });
      glow(ctx, 284, 124, 210, DUSK_GLOW, 0.28);
      vignette(ctx, 0.86);
    },
  },

  teo_alive: {
    still: (ctx) => {
      room(ctx, mixHex(TILE_HEX.concrete, FIGURE_HEX.ink, 0.35), 258);
      put(ctx, BLACKBOARD, null, 242, 206, { scale: 1.4 });
      put(ctx, WOOD_SIGN, null, 496, 166, { scale: 1.2 });
      written(ctx, 'Se aceptan chistes.', 496, 126, 14, PROP_HEX.linen, -0.02, 0.92);
      written(ctx, 'Se corrigen.', 496, 147, 14, PROP_HEX.linen, -0.02, 0.92);
      shadow(ctx, 232, 336, 86);
      put(ctx, SAPPER_DESK, { sapper: true }, 232, 334, { scale: 1.38 });
      shadow(ctx, 434, 326, 36);
      put(ctx, getHubResidentFigure('teo'), { variant: 1 }, 434, 322, { scale: 1.9, facing: Math.PI });
      glow(ctx, 310, 40, 310, ACT1_LAMP_AMBER_HEX, 0.34);
      vignette(ctx, 0.72);
    },
  },

  teo_rested: {
    still: (ctx) => {
      room(ctx, mixHex(TILE_HEX.brick, FIGURE_HEX.hollow, 0.55), 258, mixHex(TILE_HEX.plank, FIGURE_HEX.hollow, 0.4));
      // Doorless opening showing night outside.
      ctx.save();
      ctx.beginPath();
      ctx.rect(424, 74, 112, 184);
      ctx.clip();
      wash(ctx, FIGURE_HEX.hollow, NIGHT, 74, 258);
      poly(ctx, FIGURE_HEX.hollow, [424, 210, 456, 188, 494, 198, 536, 180, 536, 258, 424, 258], 0.9);
      ctx.restore();
      put(ctx, OPEN_DOORFRAME, null, 480, 258, { scale: 1 });
      shadow(ctx, 206, 320, 122);
      put(ctx, TAVERN_COUNTER, null, 206, 318, { scale: 1.28 });
      put(ctx, TAVERN_GLASS, null, 192, 224, { scale: 1.4 });
      put(ctx, TAVERN_GLASS, null, 236, 224, { scale: 1.4 });
      shadow(ctx, 166, 346, 28);
      put(ctx, BAR_STOOL, null, 166, 344, { scale: 1.35 });
      shadow(ctx, 268, 346, 28);
      put(ctx, BAR_STOOL, null, 268, 344, { scale: 1.35 });
      glow(ctx, 215, 76, 260, ACT1_LAMP_AMBER_HEX, 0.38);
      vignette(ctx, 0.85);
    },
  },

  nadir: {
    still: (ctx) => {
      wash(ctx, mixHex(NIGHT, COLD, 0.55), DAWN, 0, 268);
      // Snow-covered roofs along the horizon.
      for (const [x, w, h] of [[0, 148, 54], [122, 134, 66], [390, 136, 62], [504, 140, 52]] as const) {
        poly(ctx, TILE_HEX.roof, [x, 282, x, 282 - h, x + w * 0.5, 282 - h - 28, x + w, 282 - h, x + w, 282]);
        poly(ctx, SNOW, [x - 2, 282 - h, x + w * 0.5, 282 - h - 30, x + w + 2, 282 - h, x + w - 8, 282 - h + 6, x + w * 0.5, 282 - h - 20, x + 8, 282 - h + 6]);
      }
      wash(ctx, SNOW, SNOW_SHADE, 276, PLATE_H);
      shadow(ctx, 320, 318, 66);
      put(ctx, WATCHTOWER, null, 320, 314, { scale: 1.4 });
      shadow(ctx, 290, 326, 26);
      put(ctx, NADIR_FIGURE, { braced: false, rangefinderUp: false }, 290, 322, { scale: 1.6, facing: 0 });
      glow(ctx, 520, 224, 240, PROP_HEX.straw, 0.34);
      vignette(ctx, 0.72);
    },
    live: (ctx, clock) => glow(ctx, 351, 84, 84, PROP_GLOW_HEX.flame, 0.42 * flicker(clock)),
  },

  // The tower nobody has raised again. There is no lamp on it.
  nadir_lost: {
    still: (ctx) => {
      wash(ctx, mixHex(NIGHT, COLD, 0.55), DAWN, 0, 268);
      wash(ctx, SNOW, SNOW_SHADE, 262, PLATE_H);
      shadow(ctx, 322, 306, 118);
      put(ctx, TOWER_RUIN, null, 320, 308, { scale: 2.3 });
      // The steps of whoever comes to relieve her, and stops.
      for (let i = 0; i < 7; i++) shadow(ctx, 604 - i * 24, 344 - i * 3 + (i % 2) * 7, 6);
      vignette(ctx, 0.76);
    },
  },

  // His place in the crater: the lantern out, and the gap after eight stones.
  anhel_lost: {
    still: (ctx) => {
      wash(ctx, NIGHT, mixHex(NIGHT, DAWN, 0.5), 0, 226);
      wash(ctx, mixHex(TILE_HEX.cobble, FIGURE_HEX.hollow, 0.35), FIGURE_HEX.hollow, 220, PLATE_H);
      grain(ctx, 'rust', 0, 226, PLATE_W, 130, 0.3);
      for (let i = 0; i < 9; i++) {
        if (i === 4) continue;
        const x = 96 + i * 56;
        shadow(ctx, x, 262, 18);
        poly(ctx, mixHex(TILE_HEX.ashlar, FIGURE_HEX.ink, 0.25), [x - 13, 260, x - 11, 232, x - 4, 224, x + 7, 226, x + 12, 236, x + 13, 260]);
      }
      shadow(ctx, 320, 318, 34);
      put(ctx, LEFT_LANTERN, null, 320, 318, { scale: 3 });
      glow(ctx, 320, 190, 260, COLD, 0.3);
      vignette(ctx, 0.78);
    },
  },

  anhel: {
    still: (ctx) => {
      room(ctx, mixHex(TILE_HEX.ashlar, FIGURE_HEX.ink, 0.45), 278, TILE_HEX.cobble);
      windowAt(ctx, 58, 34, 110, 178, () => wash(ctx, COLD, DAWN, 34, 212));
      shadow(ctx, 372, 356, 86);
      put(ctx, LECTERN, null, 372, 356, { scale: 1.55 });
      for (const [label, y, scribble] of [
        ['209', 147, true],
        ['210', 172, true],
        ['211', 197, true],
        ['212', 222, false],
      ] as const) {
        written(ctx, label, 304, y, 16, FIGURE_HEX.ink, 0, 0.92);
        if (scribble) {
          stroke(ctx, FIGURE_HEX.ink, 1.5, [332, y - 4, 362, y - 6, 394, y - 3, 428, y - 5], 0.8);
        }
      }
      glow(ctx, 186, 128, 320, PROP_HEX.linen, 0.34);
      vignette(ctx, 0.78);
    },
  },

  orin_rested: {
    still: (ctx) => {
      wash(ctx, mixHex(PROP_HEX.wood, FIGURE_HEX.ink, 0.35), mixHex(PROP_HEX.woodDark, FIGURE_HEX.ink, 0.48), 0, PLATE_H);
      for (let y = 36; y < PLATE_H; y += 44) stroke(ctx, FIGURE_HEX.ink, 1.3, [0, y, PLATE_W, y], 0.45);
      grain(ctx, 'rust', 0, 0, PLATE_W, PLATE_H, 0.34);
      put(ctx, PINNED_MAP, null, 320, 326, { scale: 1.55 });
      glow(ctx, 270, 54, 340, ACT1_LAMP_AMBER_HEX, 0.34);
      vignette(ctx, 0.72);
    },
  },

  orin_delivered: {
    still: (ctx) => {
      wash(ctx, COLD, mixHex(SNOW, COLD, 0.45), 0, 178);
      poly(ctx, mixHex(SNOW_SHADE, COLD, 0.35), [0, 176, 160, 164, 340, 174, 520, 162, 640, 176, 640, 190, 0, 190], 0.65);
      wash(ctx, SNOW, SNOW_SHADE, 176, PLATE_H);
      poly(ctx, mixHex(TILE_HEX.mud, SNOW_SHADE, 0.62), [424, 176, 438, 176, 332, 360, 148, 360], 0.68);
      put(ctx, FAR_TOWER, null, 431, 180, { scale: 0.92 });
      // Footprints along the snow edge leading from the canteens toward Orin.
      for (const [fx, fy, rx] of [[398, 342, 7], [364, 328, 6.4], [334, 314, 5.8], [302, 300, 5.2], [274, 290, 4.6]] as const) {
        shadow(ctx, fx, fy, rx, rx * 0.4, 0.42);
      }
      shadow(ctx, 248, 290, 26);
      put(ctx, getHubResidentFigure('npc_orin'), { variant: 1 }, 248, 286, { scale: 1.7, pose: 'move', facing: 0, clock: 0.25 });
      shadow(ctx, 448, 342, 30);
      put(ctx, CANTEEN, { tilted: false }, 448, 338, { scale: 1.85 });
      shadow(ctx, 512, 348, 32);
      put(ctx, CANTEEN, { tilted: true }, 512, 344, { scale: 1.85 });
      glow(ctx, 431, 168, 190, PROP_HEX.linen, 0.26);
      vignette(ctx, 0.72);
    },
    live: (ctx, clock) => glow(ctx, 431, 141, 44, PROP_GLOW_HEX.flame, 0.56 * flicker(clock, 2)),
  },

  korvus_spoon: {
    still: (ctx) => {
      room(ctx, mixHex(TILE_HEX.firebrick, FIGURE_HEX.hollow, 0.55), 248, TILE_HEX.ash);
      windowAt(ctx, 456, 36, 126, 114, () => wash(ctx, COLD, DAWN, 36, 150));
      put(ctx, FORGE_HEARTH, { lit: false }, 142, 256, { scale: 1.25 });
      shadow(ctx, 324, 336, 76);
      put(ctx, ANVIL, null, 324, 334, { scale: 1.65 });
      put(ctx, CROOKED_SPOON, null, 318, 181, { scale: 1.75 });
      shadow(ctx, 466, 330, 42);
      put(ctx, FORGE_HAMMER, null, 466, 326, { scale: 1.45 });
      glow(ctx, 492, 108, 290, PROP_HEX.linen, 0.34);
      vignette(ctx, 0.74);
    },
  },

  korvus_marks: {
    still: (ctx) => {
      room(ctx, mixHex(TILE_HEX.firebrick, FIGURE_HEX.hollow, 0.58), 266, TILE_HEX.slag);
      drawTallyMarks(ctx);
      put(ctx, FORGE_HEARTH, { lit: true }, 96, 294, { scale: 1.32 });
      shadow(ctx, 320, 346, 74);
      put(ctx, ANVIL, null, 320, 344, { scale: 1.55 });
      glow(ctx, 114, 218, 300, PROP_GLOW_HEX.flame, 0.4);
      vignette(ctx, 0.76);
    },
    live: (ctx, clock) => glow(ctx, 116, 214, 280, PROP_GLOW_HEX.flame, 0.28 * flicker(clock, 1)),
  },

  vex_contract: {
    still: (ctx) => {
      wash(ctx, mixHex(PROP_HEX.wood, FIGURE_HEX.ink, 0.35), mixHex(PROP_HEX.woodDark, FIGURE_HEX.ink, 0.55), 0, PLATE_H);
      for (let y = 48; y < PLATE_H; y += 52) stroke(ctx, FIGURE_HEX.ink, 1.3, [0, y, PLATE_W, y], 0.42);
      grain(ctx, 'rust', 0, 0, PLATE_W, PLATE_H, 0.34);
      put(ctx, CONTRACT_PAGE, null, 324, 338, { scale: 1.52 });
      written(ctx, 'firmados', 345, 189, 17, RED_INK_HEX, -0.05, 0.96);
      put(ctx, WRITING_PEN, { red: false }, 118, 306, { scale: 1.65 });
      put(ctx, WRITING_PEN, { red: true }, 534, 298, { scale: 1.65 });
      put(ctx, DESK_LAMP, { lit: true }, 94, 122, { scale: 1.35 });
      glow(ctx, 174, 86, 340, ACT1_LAMP_AMBER_HEX, 0.38);
      vignette(ctx, 0.72);
    },
  },

  seren_gone: {
    still: (ctx) => {
      room(ctx, mixHex(TILE_HEX.concrete, FIGURE_HEX.hollow, 0.45), 258, mixHex(TILE_HEX.plank, FIGURE_HEX.hollow, 0.35));
      for (const x of [118, 320, 522]) put(ctx, ARCHIVE_SHELF, null, x, 258, { scale: 1.24 });
      shadow(ctx, 324, 338, 118);
      put(ctx, SAPPER_DESK, { sapper: false }, 324, 334, { scale: 1.48 });
      put(ctx, DESK_LAMP, { lit: false }, 252, 244, { scale: 1.15 });
      put(ctx, FILE_WITH_GLASSES, null, 366, 254, { scale: 1.48 });
      shadow(ctx, 286, 350, 34);
      put(ctx, DINING_CHAIR, { back: true, set: false }, 286, 348, { scale: 1.68 });
      glow(ctx, 320, 18, 280, FIGURE_HEX.noiseRim, 0.22);
      vignette(ctx, 0.82);
    },
  },

  veyra_cups: {
    still: (ctx) => {
      boatStage(ctx, false);
      shadow(ctx, 320, 338, 86);
      put(ctx, BOAT_CRATE, null, 320, 336, { scale: 1.75 });
      put(ctx, MUG, { steam: true }, 290, 224, { scale: 2.1 });
      put(ctx, MUG, { steam: true }, 350, 224, { scale: 2.1, flip: true });
      glow(ctx, 470, 142, 280, PROP_HEX.straw, 0.38);
      vignette(ctx, 0.68);
    },
    live: (ctx, clock) => {
      smoke(ctx, 290, 186, clock, 0.78, 0.22);
      smoke(ctx, 350, 186, clock + 1.8, 0.78, 0.22);
    },
  },

  veyra_cord: {
    still: (ctx) => {
      boatStage(ctx, true);
      shadow(ctx, 286, 336, 48);
      put(ctx, SALT_POST, null, 286, 334, { scale: 1.55 });
      glow(ctx, 136, 148, 250, mixHex(PROP_HEX.brick, PROP_HEX.straw, 0.45), 0.3);
      vignette(ctx, 0.8);
    },
    live: (ctx, clock) => drawCordTail(ctx, clock),
  },

  nine: {
    still: (ctx) => {
      wash(ctx, FIGURE_HEX.hollow, NIGHT, 0, 236);
      poly(ctx, mixHex(TILE_HEX.basalt, FIGURE_HEX.hollow, 0.4), [0, 120, PLATE_W, 120, PLATE_W, 240, 0, 240]);
      wash(ctx, mixHex(TILE_HEX.cobble, FIGURE_HEX.hollow, 0.45), FIGURE_HEX.hollow, 236, PLATE_H);
      for (let i = 0; i < 9; i++) {
        const x = 44 + i * 60;
        shadow(ctx, x, 300, 30);
        put(ctx, MINER_FIGURE, { variant: i % 4 }, x, 294, { scale: 2.3, facing: 0 });
      }
      // Tenth place in the line: empty gap with only a lamp on the ground.
      shadow(ctx, 578, 300, 18);
      put(ctx, GROUND_LAMP, null, 578, 296, { scale: 1.7 });
      glow(ctx, 578, 280, 300, PROP_GLOW_HEX.flame, 0.42);
      vignette(ctx, 0.84);
    },
    live: (ctx, clock) => {
      rain(ctx, clock, 0.5);
      rain(ctx, clock * 1.27 + 0.4, 0.34);
      glow(ctx, 578, 280, 128, PROP_GLOW_HEX.flame, 0.24 * flicker(clock, 4));
    },
  },
};
