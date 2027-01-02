/**
 * Living physical storytelling props for Amarra (City Hub):
 * Mara's Infirmary Wing (6 vs 7 cots + Bed 7 warm indent & ally dog tag glint), Brun's Station
 * (supply desk vs sealed crate with two folded blankets), Amarra Bell Tower (damped sway),
 * Reyes's open red-ink notebook, Residential Quarter overhangs & laundry, and Kids Helmet Square.
 * Strictly palette-driven (`src/data/visualPalette.ts`, zero hardcoded hex) and GpuPen-safe.
 */
import type { NarrativeMemory } from '../../core/narrative/narrativeMemory';
import { evaluateAmarraLivingState } from '../../systems/amarraLivingHub';
import { getListeners } from '../../systems/listeningTable';
import { whoCalls } from '../../systems/radioVoices';
import {
  ACT1_LAMP_AMBER_HEX,
  ACT1_LAMP_HOT_HEX,
  ELEMENTAL_LIGHT_HEX,
  FIGURE_HEX,
  HIT_FLASH_HEX,
  PICKUP_ROLE_HEX,
} from '../../data/visualPalette';
import { drawHubResidentFigure } from '../figures/hubResidents';
import { COT, SHIP_HOUSE } from '../figures/props/amarraProps';
import { LISTENING_TABLE } from '../figures/props/callerProps';
import { drawSurvivor, type SurvivorId } from '../figures/survivorFigures';
import { BELL } from '../figures/props/machineProps';
import { drawRegionProp } from '../layers/regionPropDraw';
import { drawAnchoredShadow } from './depth25DMetrics';

export type AmarraQuarterState = 'default' | 'lit_laundry' | 'untouched_laundry';
export type AmarraBrunState = 'absent' | 'desk' | 'sealed_crate';
export type AmarraIlsaSquareState = 'absent' | 'postman_letter' | 'mila_asking' | 'present';

/** Structural visual contract matching `AmarraLivingState` 1:1 with safe optional defaults. */
export interface AmarraVisualProps {
  readonly postCentinela?: boolean;
  readonly bellShouldRingNow?: boolean;
  readonly bellRung?: boolean;
  readonly bellSwayTimer?: number;
  readonly bedCount?: 6 | 7;
  readonly bed7HasAllyTag?: boolean;
  readonly bed7SacrificedAllyId?: 'ilsa' | 'teo' | null;
  readonly quarterState?: AmarraQuarterState;
  readonly brunState?: AmarraBrunState;
  readonly ilsaSquareState?: AmarraIlsaSquareState;
  readonly candelaGreets?: boolean;
  readonly reyesNotebookVisible?: boolean;
  readonly serenArrivedWithSuitcases?: boolean;
  readonly kidsHelmetJoyActive?: boolean;
  readonly ilsaCheats?: boolean;
  /** Whoever works at the listening table, and whether there is anybody on the air. */
  readonly listeners?: readonly { readonly id: SurvivorId; readonly name: string }[];
  readonly isAirBusy?: boolean;
  readonly playerX?: number;
  readonly playerY?: number;
}

export const AMARRA_PROP_ANCHORS = {
  infirmary: { x: 1126, y: 196 },
  mementos: { x: 1122, y: 322 },
  brunStation: { x: 420, y: 185 },
  bellTower: { x: 548, y: 74 },
  reyesNotebook: { x: 512, y: 298 },
  residentialLeft: { x: 126, y: 64 },
  residentialRight: { x: 760, y: 64 },
  kidsSquare: { x: 660, y: 585 },
  westSquare: { x: 182, y: 518 },
  eastSquare: { x: 1135, y: 520 },
  northBench: { x: 862, y: 198 },
  listeningTable: { x: 566, y: 432 },
} as const;

function box(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, fill: string, stroke?: string, lw = 1): void {
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w, h);
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.strokeRect(x, y, w, h); }
}

function seg(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, color: string, lw = 1): void {
  ctx.strokeStyle = color; ctx.lineWidth = lw;
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
}

/** Single-source-of-truth derivation from `evaluateAmarraLivingState(memory)` for Amarra props. */
export function deriveAmarraVisualPropsFromMemory(
  memory: NarrativeMemory,
  player?: { readonly x: number; readonly y: number } | null,
): AmarraVisualProps {
  const living = evaluateAmarraLivingState(memory);
  return {
    postCentinela: living.postCentinela,
    bellShouldRingNow: living.bellShouldRingNow,
    bellRung: living.bellRung,
    bedCount: living.bedCount,
    bed7HasAllyTag: living.bed7HasAllyTag,
    bed7SacrificedAllyId: living.bed7SacrificedAllyId,
    quarterState: living.quarterState,
    brunState: living.brunState,
    ilsaSquareState: living.ilsaSquareState,
    candelaGreets: living.candelaGreets,
    reyesNotebookVisible: living.reyesNotebookVisible,
    serenArrivedWithSuitcases: living.serenArrivedWithSuitcases,
    kidsHelmetJoyActive: living.kidsHelmetJoyActive,
    ilsaCheats: living.ilsaCheats,
    listeners: getListeners().map((v) => ({ id: v.id as SurvivorId, name: v.name.split(' ')[0] })),
    isAirBusy: ([1, 2, 3, 4, 5] as const).some((act) => whoCalls(act).living !== null),
    playerX: player?.x,
    playerY: player?.y,
  };
}

function drawHospitalCot(
  ctx: CanvasRenderingContext2D, x: number, y: number, isBed7: boolean, hasAllyTag: boolean, allyId: 'ilsa' | 'teo' | null, clock: number,
): void {
  const w = 34; const h = 18;
  ctx.save();
  drawAnchoredShadow(ctx, x + w * 0.5, y + h + 2, w * 0.54, 5.5, 0, 0.65);
  drawRegionProp(ctx, COT, { warm: isBed7 }, isBed7 ? '1' : '0', x + w * 0.5, y + h);
  if (isBed7) {
    // Still warm («Está tibia.»)
    ctx.fillStyle = ACT1_LAMP_AMBER_HEX; ctx.globalAlpha = 0.24 + 0.08 * Math.sin(clock * 2.4);
    ctx.beginPath(); ctx.ellipse(x + 19, y + h * 0.5, 11, 6.2, 0, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    if (hasAllyTag) {
      const tagHex = allyId === 'ilsa' ? ELEMENTAL_LIGHT_HEX.frost : allyId === 'teo' ? PICKUP_ROLE_HEX : ACT1_LAMP_HOT_HEX;
      seg(ctx, x + 9, y + 4, x + 12.5, y + 6.5, FIGURE_HEX.brass, 0.9);
      box(ctx, x + 11.5, y + 5.5, 4.2, 2.8, tagHex);
      ctx.globalAlpha = 0.62 + 0.36 * Math.sin(clock * 4.4);
      box(ctx, x + 12.2, y + 6.0, 1.8, 1.4, HIT_FLASH_HEX);
      ctx.globalAlpha = 1;
    }
  }
  ctx.restore();
}

function drawInfirmaryWing(ctx: CanvasRenderingContext2D, props: AmarraVisualProps, clock: number): void {
  const { x, y } = AMARRA_PROP_ANCHORS.infirmary;
  ctx.save();
  for (let i = 0; i < 6; i++) drawHospitalCot(ctx, x + (i % 3) * 40, y + Math.floor(i / 3) * 32, false, false, null, clock);
  if (props.bedCount === 7) {
    drawHospitalCot(ctx, x + 80, y + 64, true, Boolean(props.bed7HasAllyTag), props.bed7SacrificedAllyId ?? null, clock);
  }
  ctx.restore();
  drawHubResidentFigure(ctx, 'mara', x - 24, y + 36, clock, { facing: 0, label: 'Mara' });
}

function drawBrunStationProp(ctx: CanvasRenderingContext2D, state: AmarraBrunState, clock: number): void {
  if (state === 'absent') return;
  const { x, y } = AMARRA_PROP_ANCHORS.brunStation;
  ctx.save();
  if (state === 'desk') {
    const dx = x + 36; const dy = y - 8;
    drawAnchoredShadow(ctx, dx + 19, dy + 22, 24, 7, 0, 0.7);
    box(ctx, dx, dy, 38, 18, FIGURE_HEX.crateWood);
    box(ctx, dx, dy + 14, 38, 6, FIGURE_HEX.leather);
    ctx.strokeStyle = FIGURE_HEX.ink; ctx.lineWidth = 1.2; ctx.strokeRect(dx, dy, 38, 20);
    box(ctx, dx + 6, dy + 3, 15, 10, FIGURE_HEX.noisePaper);
    seg(ctx, dx + 13.5, dy + 3, dx + 13.5, dy + 13, FIGURE_HEX.noiseSteelDark, 0.8);
    ctx.fillStyle = ACT1_LAMP_AMBER_HEX; ctx.globalAlpha = 0.78 + 0.16 * Math.sin(clock * 3.1);
    ctx.beginPath(); ctx.arc(dx + 30, dy + 6, 3.2, 0, Math.PI * 2); ctx.fill();
  } else {
    drawAnchoredShadow(ctx, x, y + 12, 22, 7.5, 0, 0.72);
    box(ctx, x - 18, y - 10, 36, 20, FIGURE_HEX.crateWood);
    box(ctx, x - 18, y - 2, 36, 3, FIGURE_HEX.gunmetal);
    box(ctx, x - 13, y - 10, 3, 20, FIGURE_HEX.gunmetal);
    box(ctx, x + 10, y - 10, 3, 20, FIGURE_HEX.gunmetal);
    ctx.strokeStyle = FIGURE_HEX.ink; ctx.lineWidth = 1.2; ctx.strokeRect(x - 18, y - 10, 36, 20);
    // Two neatly folded blankets stacked on top of the sealed crate
    box(ctx, x - 13, y - 16, 26, 6, FIGURE_HEX.brunTrousers, FIGURE_HEX.ink, 1.1);
    box(ctx, x - 11, y - 21, 22, 5.5, FIGURE_HEX.ilsaApron, FIGURE_HEX.ink, 1.1);
  }
  ctx.restore();
}

function drawBellTowerProp(ctx: CanvasRenderingContext2D, props: AmarraVisualProps, clock: number): void {
  const { x, y } = AMARRA_PROP_ANCHORS.bellTower;
  const imp = props.bellSwayTimer !== undefined ? Math.max(0, Math.min(1, props.bellSwayTimer)) : props.bellShouldRingNow ? 0.85 : 0;
  const sway = imp > 0 ? Math.sin(clock * 6.4) * Math.exp(-((clock % 4) * 0.45)) * 0.24 * imp : 0;
  ctx.save();
  drawAnchoredShadow(ctx, x, y + 18, 30, 9, 0, 0.6);
  // It hangs from its own post: the whole of it leans with the stroke.
  drawRegionProp(ctx, BELL, { used: false }, '', x + sway * 14, y + 20, clock);
  if (imp > 0.15) {
    const wave = (clock * 1.4) % 1;
    ctx.strokeStyle = ACT1_LAMP_HOT_HEX; ctx.globalAlpha = (1 - wave) * 0.45 * imp; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(x, y + 4, 14 + wave * 20, 0.25, Math.PI - 0.25); ctx.stroke();
  }
  ctx.restore();
}

function drawReyesOpenNotebookProp(ctx: CanvasRenderingContext2D, visible: boolean): void {
  if (!visible) return;
  const { x, y } = AMARRA_PROP_ANCHORS.reyesNotebook;
  ctx.save();
  drawAnchoredShadow(ctx, x, y + 9, 16, 5, 0, 0.65);
  box(ctx, x - 14, y - 7, 28, 15, FIGURE_HEX.leather, FIGURE_HEX.ink, 1);
  box(ctx, x - 12, y - 6, 11, 13, FIGURE_HEX.noisePaper);
  box(ctx, x + 1, y - 6, 11, 13, FIGURE_HEX.noisePaper);
  for (const row of [-3, 0, 3]) {
    seg(ctx, x - 10, y + row, x - 3, y + row, FIGURE_HEX.noiseSteelDark, 0.8);
    seg(ctx, x + 3, y + row, x + 10, y + row, FIGURE_HEX.noiseSteelDark, 0.8);
  }
  // Faint red margin marks & red stub pencil
  ctx.globalAlpha = 0.85;
  seg(ctx, x + 9.5, y - 5, x + 9.5, y + 5.5, FIGURE_HEX.reyesPencil, 1.1);
  seg(ctx, x - 10.5, y + 4.5, x - 7.5, y + 4.5, FIGURE_HEX.reyesPencil, 1.1);
  ctx.globalAlpha = 1;
  seg(ctx, x + 7, y - 9, x + 15, y - 1, FIGURE_HEX.reyesPencil, 1.7);
  ctx.restore();
}

function drawResidentialOverhangBlock(
  ctx: CanvasRenderingContext2D, x: number, y: number, w: number, state: AmarraQuarterState,
): void {
  const lit = state === 'lit_laundry';
  const washing = state === 'untouched_laundry' ? 'left' : 'fresh';
  drawAnchoredShadow(ctx, x + w * 0.5, y + 10, w * 0.52, 9, 0, 0.6);
  drawRegionProp(ctx, SHIP_HOUSE, { lit, washing }, `${lit ? 1 : 0}${washing}`, x + w * 0.5, y + 18);
}

function drawKidsHelmetSquare(ctx: CanvasRenderingContext2D, props: AmarraVisualProps, clock: number): void {
  if (props.kidsHelmetJoyActive === false) return;
  const { x, y } = AMARRA_PROP_ANCHORS.kidsSquare;
  const px = props.playerX; const py = props.playerY;
  const playerNear = px !== undefined && py !== undefined && Math.hypot(px - x, py - y) <= 118;
  const ilsaCheats = Boolean(props.ilsaCheats);
  const customPass = playerNear || ilsaCheats;

  drawHubResidentFigure(ctx, 'children', x, y, clock, { omitHelmetBall: customPass });
  if (ilsaCheats) drawHubResidentFigure(ctx, 'ilsa', x + 48, y - 4, clock + 0.3, { facing: Math.PI, label: 'Ilsa' });
  if (!customPass) return;

  const cycle = (clock * 1.35) % 1;
  const ping = cycle < 0.5 ? cycle * 2 : (1 - cycle) * 2;
  const targetX = playerNear && px !== undefined ? x + (px - x) * 0.58 : x + 36;
  const targetY = playerNear && py !== undefined ? y + (py - y) * 0.58 : y - 2;
  const bx = x - 16 + (targetX - (x - 16)) * ping;
  const by = y + 6 + (targetY - (y + 6)) * ping;
  const hop = Math.sin(cycle * Math.PI) * (ilsaCheats ? 10 : 7);

  ctx.save();
  drawAnchoredShadow(ctx, bx, by + 4, 6.5, 2.8, hop, 0.65);
  ctx.translate(bx, by - hop); ctx.rotate(clock * 3.4);
  ctx.fillStyle = FIGURE_HEX.gunmetal;
  ctx.beginPath(); ctx.arc(0, 0, 5.2, Math.PI, 0); ctx.lineTo(5.2, 2.2); ctx.lineTo(-5.2, 2.2); ctx.closePath(); ctx.fill();
  seg(ctx, -3.2, -1.8, 2.4, -2.6, FIGURE_HEX.noiseRust, 1.2);
  ctx.restore();
}

function drawLivingPlazaResidents(ctx: CanvasRenderingContext2D, props: AmarraVisualProps, clock: number): void {
  const west = AMARRA_PROP_ANCHORS.westSquare;
  if (props.ilsaSquareState === 'postman_letter') {
    drawHubResidentFigure(ctx, 'ilsa', west.x - 16, west.y, clock, { facing: 0, label: 'Ilsa' });
    drawHubResidentFigure(ctx, 'postman', west.x + 22, west.y, clock + 0.5, { facing: Math.PI });
    box(ctx, west.x - 1, west.y - 12, 8, 5.5, FIGURE_HEX.noisePaper, FIGURE_HEX.ink, 0.8);
  } else if (props.ilsaSquareState === 'mila_asking') {
    drawHubResidentFigure(ctx, 'mila', west.x, west.y, clock, { facing: 0, label: 'Mila' });
  }
  if (props.postCentinela) {
    const east = AMARRA_PROP_ANCHORS.eastSquare;
    drawHubResidentFigure(ctx, 'candela', east.x, east.y, clock + 0.7, {
      facing: props.candelaGreets === false ? 0 : Math.PI, label: 'Candela',
    });
    if (props.bed7SacrificedAllyId !== 'teo') {
      const bench = AMARRA_PROP_ANCHORS.northBench;
      drawHubResidentFigure(ctx, 'teo', bench.x, bench.y, clock + 0.2, { facing: Math.PI, label: 'Teo' });
    }
  }
}

/** Round the table: the first ones with a headset on, close to the sets; the rest wherever there is room. */
const LISTENER_SPOTS = [
  [-94, -3, false], [95, -2, true], [-52, 22, false], [56, 23, true], [-122, -32, false],
  [124, -31, true], [-152, 48, false], [92, 50, true], [-150, 4, false], [152, 16, true],
] as const;

function drawListeningTable(ctx: CanvasRenderingContext2D, props: AmarraVisualProps, clock: number): void {
  const { x, y } = AMARRA_PROP_ANCHORS.listeningTable;
  const people = (props.listeners ?? []).map((who, i) => ({ who, i, at: LISTENER_SPOTS[i % LISTENER_SPOTS.length] }));
  const draw = ({ who, i, at: [dx, dy, mirrored] }: (typeof people)[number]): void => {
    drawSurvivor(ctx, who.id, x + dx, y + dy, clock + i * 0.31, { phones: i < 3, mirrored });
    if (props.playerX === undefined || props.playerY === undefined || Math.hypot(props.playerX - x - dx, props.playerY - y - dy) > 74) return;
    ctx.save();
    ctx.textAlign = 'center'; ctx.font = 'bold 9px monospace'; ctx.fillStyle = FIGURE_HEX.allyRim; ctx.globalAlpha = 0.9;
    ctx.fillText(who.name, x + dx, y + dy - 62);
    ctx.restore();
  };
  people.filter((p) => p.at[1] < 0).forEach(draw);
  drawAnchoredShadow(ctx, x, y + 3, 84, 12, 0, 0.7);
  drawRegionProp(ctx, LISTENING_TABLE, { busy: Boolean(props.isAirBusy) }, props.isAirBusy ? '1' : '0', x, y);
  people.filter((p) => p.at[1] >= 0).forEach(draw);
}

/** Renders all living Amarra physical storytelling props cleanly and deterministically. */
export function drawAmarraLivingProps(ctx: CanvasRenderingContext2D, props: AmarraVisualProps, clock: number): void {
  const quarter: AmarraQuarterState = props.quarterState ?? 'default';
  const brun: AmarraBrunState = props.brunState ?? 'absent';
  drawResidentialOverhangBlock(ctx, AMARRA_PROP_ANCHORS.residentialLeft.x, AMARRA_PROP_ANCHORS.residentialLeft.y, 152, quarter);
  drawResidentialOverhangBlock(ctx, AMARRA_PROP_ANCHORS.residentialRight.x, AMARRA_PROP_ANCHORS.residentialRight.y, 180, quarter);
  drawBellTowerProp(ctx, props, clock);
  drawInfirmaryWing(ctx, props, clock);
  drawBrunStationProp(ctx, brun, clock);
  drawReyesOpenNotebookProp(ctx, Boolean(props.reyesNotebookVisible));
  drawListeningTable(ctx, props, clock);
  drawKidsHelmetSquare(ctx, props, clock);
  drawLivingPlazaResidents(ctx, props, clock);
}
