/**
 * Painted 640 x 360 stage for Mara's table on the title screen.
 * `paintTitleStill` paints the hull wall, porthole view, lamp, chair, table and static props once into a cached canvas.
 * `paintTitleLive` composites animated weather, steam, subtle lamp breathing and menu-focus reactions at <= 30 fps.
 */
import type { CampaignActId } from '../../data/campaignActs';
import type { TitleActView } from '../../data/titleTable';
import {
  ACT1_LAMP_AMBER_HEX, ACT1_LAMP_HOT_HEX, BREATH_HEX, FIGURE_HEX, PIT_HEX, PROP_GLOW_HEX, PROP_HEX, TILE_ACCENT_HEX,
  TILE_HEX,
} from '../../data/visualPalette';
import type { TitleOptionId } from '../../ui/title/titleMenu';
import { FIELD_POST } from '../epilogue/firstPlates';
import { flicker, glow, grain, PLATE_H, PLATE_W, poly, put, shadow, stroke, vignette, wash } from '../epilogue/plateKit';
import { mixHex } from '../figures/figureColor';
import {
  dot, drawDogTags, paintCoopLive, paintNotebookTurnAndPencil, paintPortholeFrame, paintRadioAntenna, paintRadioLive,
  paintSteam, TITLE_COAT_CHAIR, TITLE_ENAMEL_MUG, TITLE_FIELD_RADIO, TITLE_HANGING_LAMP, TITLE_LAYOUT, TITLE_NOTEBOOK,
} from './titleObjects';

export const TITLE_STAGE_W = PLATE_W;
export const TITLE_STAGE_H = PLATE_H;
export const TITLE_FOCUS_DURATION_SEC = 0.35;

export interface TableTraces {
  /** Soldier's dog tags along the near edge of the table: people whose name the player has brought back. */
  readonly plates: number;
  /** Red pencil strokes in the notebook: one for each completed Act (0..5). */
  readonly corrections: number;
  /** A suspended expedition is waiting, so the coffee is still hot. */
  readonly hotCoffee: boolean;
}

export interface TitleSceneState { readonly view: TitleActView; readonly traces: TableTraces }
export type TitleFocusWeights = Record<TitleOptionId, number>;
export interface TitleFocusState { readonly raw: TitleFocusWeights; readonly eased: TitleFocusWeights }
export interface TitleLiveFrame { readonly clock: number; readonly weights: TitleFocusWeights }
export interface CoverTransform { readonly scale: number; readonly ox: number; readonly oy: number }

const FOCUS_IDS: readonly TitleOptionId[] = ['continue', 'new_campaign', 'coop', 'settings'];
const HULL_BASE = mixHex(TILE_HEX.ironwall, FIGURE_HEX.hollow, 0.56);
const HULL_DEEP = mixHex(TILE_HEX.hull, FIGURE_HEX.hollow, 0.72);
const HULL_RIB = mixHex(TILE_HEX.ironwall, FIGURE_HEX.hollow, 0.36);
const HULL_RUST = mixHex(FIGURE_HEX.noiseRustDark, FIGURE_HEX.hollow, 0.45);
const WOOD_FAR = mixHex(TILE_HEX.plank, FIGURE_HEX.ink, 0.28);
const WOOD_NEAR = mixHex(PROP_HEX.woodDark, FIGURE_HEX.hollow, 0.52);
const WOOD_MID = mixHex(PROP_HEX.wood, FIGURE_HEX.ink, 0.34);
const COFFEE_RING = mixHex(PROP_HEX.woodDark, FIGURE_HEX.hollow, 0.62);
const SKY_NIGHT = mixHex(FIGURE_HEX.noiseCoatBlue, FIGURE_HEX.hollow, 0.52);
const SKY_FROST = mixHex(TILE_HEX.frost, FIGURE_HEX.hollow, 0.46);
const SKY_VEIL_LOW = mixHex(FIGURE_HEX.nameInk, FIGURE_HEX.noiseCoatBlue, 0.52);
const VEIL_TOWER = mixHex(FIGURE_HEX.nameCloth, FIGURE_HEX.noiseCoatBlue, 0.45);
const VEIL_TOWER_FAR = mixHex(FIGURE_HEX.noiseRim, FIGURE_HEX.noiseCoatBlue, 0.58);
const ASH_SKY_TOP = mixHex(TILE_HEX.basalt, FIGURE_HEX.hollow, 0.4);
const ASH_SKY_LOW = mixHex(TILE_HEX.ash, FIGURE_HEX.ink, 0.34);
const ASH_DUST = TILE_ACCENT_HEX.ash ?? FIGURE_HEX.noiseBone;
const DAWN_SKY = mixHex(PROP_HEX.linen, FIGURE_HEX.noiseRim, 0.32);
const DAWN_PLAIN = mixHex(PROP_HEX.linen, FIGURE_HEX.noiseRim, 0.18);
const DAWN_PLAIN_NEAR = mixHex(FIGURE_HEX.noiseRim, FIGURE_HEX.noiseCoatBlue, 0.32);

const smoothstep = (t: number): number => t * t * (3 - 2 * t);

/** Cover-scales the 640 x 360 stage to fill any canvas size, centred on `focusX` (0.60) and `focusY` (0.50). */
export function computeCoverTransform(canvasW: number, canvasH: number, focusX = 0.6, focusY = 0.5): CoverTransform {
  const safeW = Math.max(1, canvasW);
  const safeH = Math.max(1, canvasH);
  const scale = Math.max(safeW / TITLE_STAGE_W, safeH / TITLE_STAGE_H);
  return { scale, ox: (safeW - TITLE_STAGE_W * scale) * focusX, oy: (safeH - TITLE_STAGE_H * scale) * focusY };
}

export function createFocusState(initial: TitleOptionId): TitleFocusState {
  const raw: TitleFocusWeights = { continue: 0, new_campaign: 0, coop: 0, settings: 0 };
  const eased: TitleFocusWeights = { continue: 0, new_campaign: 0, coop: 0, settings: 0 };
  raw[initial] = 1;
  eased[initial] = 1;
  return { raw, eased };
}

/** Advances focus weights smoothly over `TITLE_FOCUS_DURATION_SEC` (0.35 s). Returns true when any weight moved. */
export function stepFocusState(state: TitleFocusState, target: TitleOptionId, dtSec: number, instant = false): boolean {
  let changed = false;
  const step = instant ? 1 : Math.max(0, dtSec) / TITLE_FOCUS_DURATION_SEC;
  for (const id of FOCUS_IDS) {
    const goal = id === target ? 1 : 0;
    const prev = state.raw[id];
    const next = prev < goal ? Math.min(goal, prev + step) : Math.max(goal, prev - step);
    if (next !== prev) {
      state.raw[id] = next;
      state.eased[id] = smoothstep(next);
      changed = true;
    }
  }
  return changed;
}

// ---------------------------------------------------------------- ship hull, porthole & table

function paintHullWall(ctx: CanvasRenderingContext2D): void {
  const { tableY } = TITLE_LAYOUT;
  wash(ctx, HULL_DEEP, HULL_BASE, 0, tableY);
  grain(ctx, 'metal', 0, 0, TITLE_STAGE_W, tableY, 0.36);
  grain(ctx, 'rust', 0, 0, TITLE_STAGE_W, tableY, 0.28);

  for (const seamY of [52, 128, 196]) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, seamY - 5);
    ctx.quadraticCurveTo(360, seamY + 4, TITLE_STAGE_W, seamY - 7);
    ctx.lineTo(TITLE_STAGE_W, seamY + 4);
    ctx.quadraticCurveTo(360, seamY + 13, 0, seamY + 4);
    ctx.closePath();
    ctx.fillStyle = FIGURE_HEX.hollow;
    ctx.globalAlpha = 0.28;
    ctx.fill();
    ctx.restore();
    stroke(ctx, FIGURE_HEX.ink, 1.5, [0, seamY - 4, 220, seamY + 1, 440, seamY + 1, TITLE_STAGE_W, seamY - 6], 0.85);
    stroke(ctx, PROP_HEX.rim, 0.9, [260, seamY + 2.4, 440, seamY + 2.4, 620, seamY - 3], 0.16);
    for (let rx = 186; rx < TITLE_STAGE_W; rx += 26) {
      const ry = seamY - 2 + Math.sin((rx / TITLE_STAGE_W) * Math.PI) * 3;
      ctx.fillStyle = HULL_RUST;
      ctx.globalAlpha = 0.22;
      ctx.fillRect(rx - 1.2, ry + 3, 2.4, 7 + ((rx * 7) % 10));
      ctx.globalAlpha = 1;
      dot(ctx, rx + 0.6, ry + 0.8, 1.6, FIGURE_HEX.ink, 0.85);
      dot(ctx, rx, ry, 1.2, FIGURE_HEX.noiseSteel, 0.85);
    }
  }

  for (const baseX of [178, 266, 464, 578]) {
    const lean = baseX > 360 ? -9 : 7;
    poly(ctx, FIGURE_HEX.hollow, [baseX - 9, tableY, baseX - 9 + lean, 0, baseX + 12 + lean, 0, baseX + 12, tableY], 0.42);
    poly(ctx, HULL_RIB, [baseX - 5, tableY, baseX - 5 + lean, 0, baseX + 6 + lean, 0, baseX + 6, tableY], 0.92);
    stroke(ctx, FIGURE_HEX.ink, 1.4, [baseX - 5, tableY, baseX - 5 + lean, 0], 0.9);
    stroke(ctx, FIGURE_HEX.ink, 1.4, [baseX + 6, tableY, baseX + 6 + lean, 0], 0.9);
    const rimSide = baseX > TITLE_LAYOUT.lamp.x ? -4.2 : 5.2;
    stroke(ctx, PROP_HEX.rim, 1, [baseX + rimSide, tableY, baseX + rimSide + lean, 0], 0.24);
    for (let y = 16; y < tableY - 6; y += 22) {
      const rx = baseX + lean * (1 - y / tableY) + 0.5;
      dot(ctx, rx + 0.5, y + 0.6, 1.6, FIGURE_HEX.ink);
      dot(ctx, rx, y, 1.15, FIGURE_HEX.noiseSteelPale, 0.55);
    }
  }
}

function paintActPortholeStill(ctx: CanvasRenderingContext2D, actId: CampaignActId, litWindows: number): void {
  const { cx, cy, glassR } = TITLE_LAYOUT.porthole;
  const x0 = cx - glassR;
  const y0 = cy - glassR;
  const y1 = cy + glassR;

  if (actId === 'act_1_bastion') {
    wash(ctx, SKY_NIGHT, SKY_FROST, y0, y1);
    poly(ctx, mixHex(FIGURE_HEX.noiseCoatBlue, FIGURE_HEX.hollow, 0.72), [
      x0, y1, x0, cy + 12, cx - 32, cy + 6, cx - 22, cy + 16, cx - 8, cy + 14, cx - 4, cy - 10,
      cx + 16, cy - 10, cx + 18, cy + 4, cx + 30, cy - 2, cx + 44, cy + 8, cx + glassR, cy + 4, cx + glassR, y1,
    ]);
    poly(ctx, FIGURE_HEX.hollow, [
      x0, y1, x0, cy + 24, cx - 18, cy + 18, cx - 4, cy + 26, cx + 10, cy + 14, cx + 34, cy + 20, cx + glassR, cy + 16, cx + glassR, y1,
    ], 0.85);
    const windows = [[cx + 2, cy - 2], [cx + 10, cy + 2], [cx - 28, cy + 14]] as const;
    for (let i = 0; i < Math.min(litWindows, windows.length); i++) {
      const [wx, wy] = windows[i];
      glow(ctx, wx + 2, wy + 2, 11, ACT1_LAMP_AMBER_HEX, 0.35);
      ctx.fillStyle = ACT1_LAMP_HOT_HEX;
      ctx.fillRect(wx, wy, 3.6, 4.8);
    }
    return;
  }

  if (actId === 'act_2_crucible') {
    wash(ctx, FIGURE_HEX.hollow, mixHex(PIT_HEX.melt, FIGURE_HEX.hollow, 0.32), y0, y1);
    glow(ctx, cx, y1 - 8, 56, PROP_GLOW_HEX.flame, 0.45);
    poly(ctx, FIGURE_HEX.hollow, [
      x0, y1, x0, cy + 18, cx - 34, cy + 12, cx - 31, cy - 22, cx - 24, cy - 22, cx - 22, cy + 10,
      cx - 8, cy + 8, cx - 5, cy - 30, cx + 3, cy - 30, cx + 6, cy + 6,
      cx + 20, cy + 10, cx + 23, cy - 18, cx + 29, cy - 18, cx + 32, cy + 14, cx + glassR, cy + 18, cx + glassR, y1,
    ]);
    ctx.fillStyle = PROP_GLOW_HEX.flame;
    ctx.fillRect(cx - 16, cy + 24, 7, 3.5);
    ctx.fillRect(cx + 12, cy + 22, 7, 3.5);
    return;
  }

  if (actId === 'act_3_veil') {
    wash(ctx, SKY_NIGHT, SKY_VEIL_LOW, y0, y1);
    for (const [tx, tw, th, tone] of [
      [cx - 32, 13, 56, VEIL_TOWER_FAR], [cx - 12, 16, 72, VEIL_TOWER],
      [cx + 10, 14, 62, VEIL_TOWER_FAR], [cx + 26, 12, 48, VEIL_TOWER],
    ] as const) {
      poly(ctx, tone, [tx - tw / 2, y1, tx - tw / 2 + 2, y1 - th, tx, y1 - th - 14, tx + tw / 2 - 2, y1 - th, tx + tw / 2, y1], 0.82);
      stroke(ctx, FIGURE_HEX.ink, 0.9, [tx - tw / 2 + 2, y1 - th, tx, y1 - th - 14, tx + tw / 2 - 2, y1 - th], 0.45);
    }
    const fog = ctx.createLinearGradient(0, cy - 6, 0, y1);
    fog.addColorStop(0, `${PROP_HEX.linen}00`);
    fog.addColorStop(0.55, `${PROP_HEX.linen}66`);
    fog.addColorStop(1, `${PROP_HEX.linen}a6`);
    ctx.fillStyle = fog;
    ctx.fillRect(x0, cy - 6, glassR * 2, glassR + 8);
    return;
  }

  if (actId === 'act_4_ashes') {
    wash(ctx, ASH_SKY_TOP, ASH_SKY_LOW, y0, y1);
    const ridge = [x0, cy + 16, cx - 26, cy + 12, cx - 10, cy + 20, cx + 12, cy + 14, cx + 36, cy + 18, cx + glassR, cy + 12];
    poly(ctx, mixHex(TILE_HEX.furrow, FIGURE_HEX.hollow, 0.45), [x0, y1, ...ridge, cx + glassR, y1]);
    stroke(ctx, ASH_DUST, 2, ridge, 0.55);
    ctx.save();
    ctx.translate(cx - 10, cy + 28);
    ctx.rotate(0.14);
    put(ctx, FIELD_POST, { hung: false }, 0, 0, { scale: 0.34 });
    ctx.restore();
    ctx.save();
    ctx.strokeStyle = FIGURE_HEX.ink;
    ctx.lineWidth = 1.1;
    ctx.globalAlpha = 0.7;
    ctx.beginPath();
    ctx.moveTo(x0, cy - 16);
    ctx.quadraticCurveTo(cx - 26, cy - 10, cx - 10, cy - 26);
    ctx.stroke();
    ctx.restore();
    return;
  }

  // Act 5: almost dawn, clean white plain and one solitary far door, nobody.
  const horizonY = cy + 6;
  wash(ctx, SKY_NIGHT, DAWN_SKY, y0, horizonY);
  stroke(ctx, mixHex(PROP_HEX.sand, PROP_HEX.linen, 0.45), 2, [x0, horizonY, cx + glassR, horizonY], 0.72);
  wash(ctx, DAWN_PLAIN, DAWN_PLAIN_NEAR, horizonY, y1);
  const dx = cx + 8;
  const dy = horizonY + 11;
  poly(ctx, mixHex(FIGURE_HEX.noiseCoatBlue, FIGURE_HEX.hollow, 0.45), [dx - 4.5, dy, dx + 4.5, dy, dx - 18, dy + 14, dx - 28, dy + 12], 0.35);
  poly(ctx, FIGURE_HEX.ink, [dx - 4.5, dy, dx - 4.5, dy - 16, dx + 4.5, dy - 16, dx + 4.5, dy]);
  poly(ctx, DAWN_SKY, [dx - 2.6, dy - 0.5, dx - 2.6, dy - 14, dx + 2.6, dy - 14, dx + 2.6, dy - 0.5], 0.78);
}

function paintPorthole(ctx: CanvasRenderingContext2D, view: TitleActView): void {
  const { cx, cy, outerR, glassR } = TITLE_LAYOUT.porthole;
  dot(ctx, cx - 4, cy + 5, outerR + 3, FIGURE_HEX.hollow, 0.65);
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, glassR, 0, Math.PI * 2);
  ctx.clip();
  paintActPortholeStill(ctx, view.id, view.litWindows);
  const recess = ctx.createRadialGradient(cx, cy, glassR - 11, cx, cy, glassR + 1);
  recess.addColorStop(0, `${FIGURE_HEX.hollow}00`);
  recess.addColorStop(1, `${FIGURE_HEX.hollow}cc`);
  ctx.fillStyle = recess;
  ctx.fillRect(cx - glassR, cy - glassR, glassR * 2, glassR * 2);
  stroke(ctx, PROP_HEX.linen, 3, [cx - 28, cy - 30, cx - 10, cy - 14], 0.08);
  stroke(ctx, PROP_HEX.linen, 1.4, [cx - 34, cy - 18, cx - 22, cy - 7], 0.06);
  ctx.restore();
  paintPortholeFrame(ctx);
}

function paintTable(ctx: CanvasRenderingContext2D): void {
  const { tableY } = TITLE_LAYOUT;
  wash(ctx, WOOD_FAR, WOOD_NEAR, tableY, TITLE_STAGE_H);
  grain(ctx, 'rust', 0, tableY, TITLE_STAGE_W, TITLE_STAGE_H - tableY, 0.34);

  const vx = 382;
  const vy = 84;
  for (let i = 0; i < 9; i++) {
    const topX0 = 150 + (i / 9) * 520;
    const topX1 = 150 + ((i + 1) / 9) * 520;
    const botX0 = vx + (topX0 - vx) * ((TITLE_STAGE_H - vy) / (tableY - vy));
    const botX1 = vx + (topX1 - vx) * ((TITLE_STAGE_H - vy) / (tableY - vy));
    const tone = i % 3 === 0 ? WOOD_MID : i % 3 === 1 ? WOOD_FAR : mixHex(WOOD_FAR, WOOD_NEAR, 0.4);
    poly(ctx, tone, [topX0, tableY, topX1, tableY, botX1, TITLE_STAGE_H, botX0, TITLE_STAGE_H], 0.28);
    stroke(ctx, FIGURE_HEX.ink, 1.5, [topX0, tableY, botX0, TITLE_STAGE_H], 0.65);
    stroke(ctx, PROP_HEX.paper, 0.8, [topX0 + 1.4, tableY + 2, botX0 + 2.2, TITLE_STAGE_H], 0.12);
  }
  poly(ctx, mixHex(PROP_HEX.woodDark, FIGURE_HEX.ink, 0.45), [0, tableY - 2, TITLE_STAGE_W, tableY - 2, TITLE_STAGE_W, tableY + 3, 0, tableY + 3]);
  stroke(ctx, FIGURE_HEX.ink, 1.8, [0, tableY - 2, TITLE_STAGE_W, tableY - 2], 0.9);
  stroke(ctx, ACT1_LAMP_AMBER_HEX, 1.4, [258, tableY - 0.5, 616, tableY - 0.5], 0.42);

  for (const pts of [
    [324, 294, 344, 304], [332, 289, 348, 298], [318, 309, 336, 314],
    [474, 248, 496, 253], [480, 256, 494, 260], [452, 316, 474, 323],
  ] as const) {
    stroke(ctx, FIGURE_HEX.ink, 1.3, pts, 0.62);
    stroke(ctx, PROP_HEX.sand, 0.7, [pts[0], pts[1] + 1.1, pts[2], pts[3] + 1.1], 0.22);
  }
  ctx.save();
  ctx.strokeStyle = COFFEE_RING;
  ctx.lineWidth = 2.1;
  for (const [rx, ry, r1, r2, a] of [[312, 282, 16, 6.2, 0.36], [324, 294, 15, 5.8, 0.26], [294, 268, 13, 4.8, 0.22]] as const) {
    ctx.globalAlpha = a;
    ctx.beginPath();
    ctx.ellipse(rx, ry, r1, r2, 0.08, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  ctx.save();
  ctx.translate(432, 272);
  ctx.scale(1, 0.46);
  const pool = ctx.createRadialGradient(0, 0, 12, 0, 0, 205);
  pool.addColorStop(0, `${ACT1_LAMP_AMBER_HEX}66`);
  pool.addColorStop(0.55, `${ACT1_LAMP_AMBER_HEX}24`);
  pool.addColorStop(1, `${ACT1_LAMP_AMBER_HEX}00`);
  ctx.globalCompositeOperation = 'screen';
  ctx.fillStyle = pool;
  ctx.fillRect(-210, -210, 420, 420);
  ctx.restore();
}

function paintLampCone(ctx: CanvasRenderingContext2D, alpha: number): void {
  const { x, shadeY } = TITLE_LAYOUT.lamp;
  const g = ctx.createLinearGradient(x, shadeY, x, 315);
  g.addColorStop(0, `${ACT1_LAMP_AMBER_HEX}55`);
  g.addColorStop(0.55, `${ACT1_LAMP_AMBER_HEX}1c`);
  g.addColorStop(1, `${ACT1_LAMP_AMBER_HEX}00`);
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.fillStyle = g;
  // Several cones one inside the other: together they have no edge.
  const layers = 7;
  ctx.globalAlpha = (alpha * 1.5) / layers;
  for (let i = 1; i <= layers; i++) {
    const k = 0.45 + (i / layers) * 0.75;
    ctx.beginPath();
    ctx.moveTo(x - 36, shadeY);
    ctx.lineTo(x + 36, shadeY);
    ctx.lineTo(x + 210 * k, 315);
    ctx.lineTo(x - 185 * k, 315);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/** Paints the static composition once into a cached canvas sized to the viewport backing store. */
export function paintTitleStill(canvas: HTMLCanvasElement, state: TitleSceneState): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const { scale, ox, oy } = computeCoverTransform(canvas.width, canvas.height);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(scale, 0, 0, scale, ox, oy);

  paintHullWall(ctx);
  paintPorthole(ctx, state.view);

  put(ctx, TITLE_COAT_CHAIR, null, TITLE_LAYOUT.coatChair.x, TITLE_LAYOUT.coatChair.footY, { scale: 1 });
  poly(ctx, FIGURE_HEX.hollow, [412, 134, 526, 134, 526, TITLE_LAYOUT.tableY, 412, TITLE_LAYOUT.tableY], 0.16);

  stroke(ctx, FIGURE_HEX.ink, 4.4, [TITLE_LAYOUT.lamp.x, 0, TITLE_LAYOUT.lamp.x, TITLE_LAYOUT.lamp.shadeY - 26]);
  stroke(ctx, PROP_HEX.iron, 2, [TITLE_LAYOUT.lamp.x, 0, TITLE_LAYOUT.lamp.x, TITLE_LAYOUT.lamp.shadeY - 26], 0.85);
  paintLampCone(ctx, 0.72);
  put(ctx, TITLE_HANGING_LAMP, null, TITLE_LAYOUT.lamp.x, TITLE_LAYOUT.lamp.shadeY, { scale: 1 });

  paintTable(ctx);

  shadow(ctx, TITLE_LAYOUT.mug.x - 7, TITLE_LAYOUT.mug.footY + 2, 26, 8, 0.62);
  put(ctx, TITLE_ENAMEL_MUG, null, TITLE_LAYOUT.mug.x, TITLE_LAYOUT.mug.footY, { scale: 1 });
  shadow(ctx, TITLE_LAYOUT.notebook.x - 5, TITLE_LAYOUT.notebook.footY + 2, 68, 13, 0.56);
  put(ctx, TITLE_NOTEBOOK, { corrections: state.traces.corrections }, TITLE_LAYOUT.notebook.x, TITLE_LAYOUT.notebook.footY, { scale: 1 });
  shadow(ctx, TITLE_LAYOUT.radio.x - 6, TITLE_LAYOUT.radio.footY + 2, 62, 12, 0.68);
  paintRadioAntenna(ctx);
  put(ctx, TITLE_FIELD_RADIO, null, TITLE_LAYOUT.radio.x, TITLE_LAYOUT.radio.footY, { scale: 1 });
  drawDogTags(ctx, state.traces.plates);

  // Keep the left 38% (x <= 243) nearly black for menu legibility without veiling the mug.
  const leftMask = ctx.createLinearGradient(0, 0, 278, 0);
  leftMask.addColorStop(0, FIGURE_HEX.hollow);
  leftMask.addColorStop(0.72, `${FIGURE_HEX.hollow}f5`);
  leftMask.addColorStop(0.88, `${FIGURE_HEX.hollow}ba`);
  leftMask.addColorStop(1, `${FIGURE_HEX.hollow}00`);
  ctx.fillStyle = leftMask;
  ctx.fillRect(0, 0, 278, TITLE_STAGE_H);
  vignette(ctx, 0.4);
}

function paintPortholeLive(ctx: CanvasRenderingContext2D, actId: CampaignActId, clock: number): void {
  const { cx, cy, glassR } = TITLE_LAYOUT.porthole;
  const x0 = cx - glassR;
  const y0 = cy - glassR;
  const d = glassR * 2;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, glassR, 0, Math.PI * 2);
  ctx.clip();

  if (actId === 'act_1_bastion') {
    ctx.strokeStyle = BREATH_HEX;
    ctx.lineWidth = 1.1;
    ctx.globalAlpha = 0.42;
    ctx.beginPath();
    for (let i = 0; i < 34; i++) {
      const px = x0 + ((i * 37.3 + clock * 14) % (d + 16));
      const py = y0 + ((i * 29.1 + clock * (240 + (i % 4) * 32)) % (d + 24)) - 14;
      ctx.moveTo(px, py);
      ctx.lineTo(px - 3.2, py + 12);
    }
    ctx.stroke();
  } else if (actId === 'act_2_crucible') {
    glow(ctx, cx, cy + glassR - 6, 52, PROP_GLOW_HEX.flame, 0.28 * flicker(clock, 0.8));
    ctx.fillStyle = FIGURE_HEX.hollow;
    for (let i = 0; i < 9; i++) {
      const t = (clock * 0.14 + i / 9) % 1;
      ctx.globalAlpha = 0.34 * Math.sin(t * Math.PI);
      ctx.beginPath();
      ctx.ellipse(cx - 28 + (i % 3) * 27 + Math.sin(t * 4 + i) * 6, cy - 16 - t * 44, 5 + t * 9, 3.5 + t * 6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 18; i++) {
      const t = (clock * (0.22 + (i % 4) * 0.05) + i * 0.17) % 1;
      ctx.globalAlpha = 0.82 * Math.sin(t * Math.PI);
      ctx.fillStyle = i % 3 === 0 ? PROP_GLOW_HEX.flameCore : PROP_GLOW_HEX.flame;
      ctx.fillRect(x0 + 8 + ((i * 41.7) % (d - 16)) + Math.sin(clock * 2.1 + i * 1.9) * 5, cy + glassR - t * (d + 8), 1.8, 2.2);
    }
  } else if (actId === 'act_3_veil') {
    for (let band = 0; band < 4; band++) {
      ctx.globalAlpha = 0.18 + band * 0.04;
      ctx.fillStyle = band % 2 === 0 ? PROP_HEX.linen : FIGURE_HEX.nameCloth;
      ctx.beginPath();
      ctx.ellipse(cx + Math.sin(clock * (0.28 + band * 0.07) + band * 1.7) * 24, cy - 4 + band * 14, 54 + band * 6, 11 + band * 2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (actId === 'act_4_ashes') {
    for (let i = 0; i < 28; i++) {
      const t = (clock * (0.09 + (i % 5) * 0.015) + i * 0.13) % 1;
      const ax = x0 + ((i * 43.1 + Math.sin(clock * 0.9 + i) * 14) % d + d) % d;
      ctx.globalAlpha = 0.45 + (i % 3) * 0.14;
      ctx.fillStyle = i % 2 === 0 ? PROP_HEX.linen : ASH_DUST;
      ctx.beginPath();
      ctx.ellipse(ax, y0 - 4 + t * (d + 10), 1.7 + (i % 2) * 0.6, 1.2, 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    for (let i = 0; i < 4; i++) {
      dot(ctx, cx - 28 + i * 19 + Math.sin(clock * 0.25 + i * 1.8) * 4, cy - 16 + (i % 2) * 14 + Math.cos(clock * 0.2 + i) * 2, 1.1, PROP_HEX.linen, 0.14);
    }
  }
  ctx.restore();
}

/** Composites the cached still canvas and all live elements (porthole weather, steam, lamp breath, focus reactions). */
export function paintTitleLive(
  ctx: CanvasRenderingContext2D,
  still: HTMLCanvasElement,
  state: TitleSceneState,
  frame: TitleLiveFrame,
): void {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(still, 0, 0);

  const { scale, ox, oy } = computeCoverTransform(still.width, still.height);
  ctx.setTransform(scale, 0, 0, scale, ox, oy);

  paintPortholeLive(ctx, state.view.id, frame.clock);
  paintCoopLive(ctx, frame.weights.coop, frame.clock, state.traces.hotCoffee);
  paintNotebookTurnAndPencil(ctx, frame.weights.new_campaign);
  paintRadioLive(ctx, frame.clock, frame.weights.continue, frame.weights.settings);
  if (state.traces.hotCoffee) paintSteam(ctx, TITLE_LAYOUT.mug.steamX, TITLE_LAYOUT.mug.steamY, frame.clock, 0.95, 0.18);

  const breath = Math.max(0, (flicker(frame.clock) - 0.8) * 0.45);
  paintLampCone(ctx, breath * 0.45);
  glow(ctx, TITLE_LAYOUT.lamp.x, TITLE_LAYOUT.lamp.bulbY, 96, ACT1_LAMP_AMBER_HEX, 0.24 + breath * 0.35);
}
