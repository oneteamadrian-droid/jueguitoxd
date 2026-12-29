/**
 * Living physical storytelling props for Amarra (City Hub):
 * Mara's Infirmary Wing (6 vs 7 cots + Bed 7 warm indent & ally dog tag glint), Brun's Station
 * (supply desk vs sealed crate with two folded blankets), Amarra Bell Tower (damped sway),
 * Reyes's open red-ink notebook, Residential Quarter overhangs & laundry, and Kids Helmet Square.
 * Strictly palette-driven (`src/data/visualPalette.ts`, zero hardcoded hex) and GpuPen-safe.
 */
import type { NarrativeMemory } from '../../core/narrative/narrativeMemory';
import {
  ACT1_LAMP_AMBER_HEX,
  ACT1_LAMP_HOT_HEX,
  ELEMENTAL_LIGHT_HEX,
  FIGURE_HEX,
  getPalette,
  HIT_FLASH_HEX,
  LOCKER_HEX,
  PICKUP_ROLE_HEX,
  UI_ROLE_HEX,
} from '../../data/visualPalette';
import { drawHubResidentFigure } from '../figures/hubResidents';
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
  readonly playerX?: number;
  readonly playerY?: number;
}

export const AMARRA_PROP_ANCHORS = {
  infirmary: { x: 1126, y: 196 },
  brunStation: { x: 420, y: 185 },
  bellTower: { x: 548, y: 74 },
  reyesNotebook: { x: 512, y: 298 },
  residentialLeft: { x: 126, y: 64 },
  residentialRight: { x: 760, y: 64 },
  kidsSquare: { x: 660, y: 585 },
  westSquare: { x: 182, y: 518 },
  eastSquare: { x: 1135, y: 520 },
  northBench: { x: 862, y: 198 },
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

/** Safe fallback derivation from NarrativeMemory so Amarra props render cleanly before & after PR 5 wiring. */
export function deriveAmarraVisualPropsFromMemory(
  memory: NarrativeMemory,
  player?: { readonly x: number; readonly y: number } | null,
): AmarraVisualProps {
  const has = (id: string): boolean => memory.facts.includes(id);
  const postCentinela = has('act1.boss.defeated');
  const sacrificed = has('act1.gate.sacrificed');
  const sacrificedId = memory.act1GateSacrificedAllyId ?? null;
  const ilsaLost = sacrificed && sacrificedId !== 'teo';
  const brunState: AmarraBrunState = has('act1.brun.saved') ? 'desk' : has('act1.brun.lure') ? 'sealed_crate' : 'absent';
  const quarterState: AmarraQuarterState = has('act1.gate.preserved')
    ? 'untouched_laundry'
    : sacrificed || has('act1.gate.batteries') ? 'lit_laundry' : 'default';
  const ilsaSquareState: AmarraIlsaSquareState = !postCentinela
    ? 'absent' : ilsaLost ? 'mila_asking' : has('act1.letter.read') ? 'postman_letter' : 'present';
  return {
    postCentinela, bellShouldRingNow: postCentinela, bedCount: postCentinela ? 7 : 6,
    bed7HasAllyTag: sacrificed, bed7SacrificedAllyId: sacrificedId, quarterState, brunState, ilsaSquareState,
    candelaGreets: !has('act1.gate.preserved'), reyesNotebookVisible: has('act1.reyes.fallen'),
    serenArrivedWithSuitcases: postCentinela, kidsHelmetJoyActive: true, ilsaCheats: !ilsaLost,
    playerX: player?.x, playerY: player?.y,
  };
}

function drawHospitalCot(
  ctx: CanvasRenderingContext2D, x: number, y: number, isBed7: boolean, hasAllyTag: boolean, allyId: 'ilsa' | 'teo' | null, clock: number,
): void {
  const w = 34; const h = 18;
  ctx.save();
  drawAnchoredShadow(ctx, x + w * 0.5, y + h + 2, w * 0.54, 5.5, 0, 0.65);
  box(ctx, x - 1, y - 2, w + 2, h + 4, FIGURE_HEX.noiseSteelDark);
  box(ctx, x - 2, y - 3, 3, h + 6, FIGURE_HEX.gunmetal);
  box(ctx, x + w - 1, y - 3, 3, h + 6, FIGURE_HEX.gunmetal);
  box(ctx, x + 2, y + 1, w - 4, h - 2, FIGURE_HEX.bandage);
  box(ctx, x + 3, y + 3, 7, h - 6, UI_ROLE_HEX);
  box(ctx, x + 11, y + 2, w - 14, h - 4, isBed7 ? FIGURE_HEX.ilsaApron : FIGURE_HEX.sahriCloth);
  if (isBed7) {
    // Warm rumpled blanket indent («Está tibia.»)
    ctx.fillStyle = FIGURE_HEX.noiseCoatBrown; ctx.globalAlpha = 0.42;
    ctx.beginPath(); ctx.ellipse(x + 19, y + h * 0.5, 7.5, 4.2, -0.15, 0, Math.PI * 2); ctx.fill();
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
  ctx.strokeStyle = FIGURE_HEX.ink; ctx.lineWidth = 1; ctx.strokeRect(x + 1, y, w - 2, h);
  ctx.restore();
}

function drawInfirmaryWing(ctx: CanvasRenderingContext2D, props: AmarraVisualProps, clock: number): void {
  const { x, y } = AMARRA_PROP_ANCHORS.infirmary;
  const palette = getPalette('tech');
  ctx.save();
  ctx.globalAlpha = 0.62; box(ctx, x - 14, y - 10, 136, 98, LOCKER_HEX.body);
  ctx.globalAlpha = 0.4; ctx.strokeStyle = palette.ui; ctx.lineWidth = 1.2; ctx.strokeRect(x - 14, y - 10, 136, 98);
  ctx.globalAlpha = 1;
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
  box(ctx, x - 22, y - 18, 8, 34, FIGURE_HEX.storeroomWall);
  box(ctx, x + 14, y - 18, 8, 34, FIGURE_HEX.storeroomWall);
  box(ctx, x - 25, y - 22, 50, 6, FIGURE_HEX.storeroomFrame, FIGURE_HEX.ink, 1.2);
  seg(ctx, x + 9, y - 15, x + 10 + sway * 10, y + 18, FIGURE_HEX.crateWood, 1.4);
  ctx.save();
  ctx.translate(x, y - 15); ctx.rotate(sway);
  ctx.fillStyle = FIGURE_HEX.noiseSteelDark; ctx.strokeStyle = FIGURE_HEX.noiseSteelPale; ctx.lineWidth = 1.1;
  ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(6, 0); ctx.lineTo(11, 18); ctx.lineTo(-11, 18); ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = FIGURE_HEX.brass; ctx.beginPath(); ctx.arc(sway * 10, 19.5, 2.6, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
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
  ctx: CanvasRenderingContext2D, x: number, y: number, w: number, state: AmarraQuarterState, clock: number,
): void {
  const isLit = state === 'lit_laundry';
  const isUntouched = state === 'untouched_laundry';
  ctx.save();
  box(ctx, x, y - 16, w, 20, isLit ? FIGURE_HEX.noiseCoatBrown : FIGURE_HEX.noiseSteelDark, FIGURE_HEX.ink, 1.2);
  box(ctx, x - 4, y - 18, w + 8, 6, isLit ? FIGURE_HEX.noiseRust : FIGURE_HEX.storeroomWall);
  for (let i = 0; i < 3; i++) {
    const wx = x + 18 + i * ((w - 48) / 2);
    box(ctx, wx, y - 10, 14, 9, isLit ? ACT1_LAMP_AMBER_HEX : isUntouched ? FIGURE_HEX.hollow : FIGURE_HEX.noiseSteel, FIGURE_HEX.ink, 1);
    if (isLit) {
      ctx.globalAlpha = 0.72 + 0.14 * Math.sin(clock * 2.1 + i);
      box(ctx, wx + 2, y - 8, 10, 5, ACT1_LAMP_HOT_HEX);
      ctx.globalAlpha = 1;
    }
  }
  const lineY = y + 12;
  ctx.strokeStyle = FIGURE_HEX.noiseBone; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(x + 6, lineY - 2); ctx.quadraticCurveTo(x + w * 0.5, lineY + 4, x + w - 6, lineY - 2); ctx.stroke();
  const colors = [FIGURE_HEX.bandage, FIGURE_HEX.ilsaCoat, FIGURE_HEX.ilsaApron, FIGURE_HEX.sahriCape];
  const amp = isUntouched ? 0 : isLit ? 2.8 : 1.1;
  for (let i = 0; i < 4; i++) {
    const lx = x + 22 + i * ((w - 52) / 3);
    const sway = amp > 0 ? Math.sin(clock * 2.4 + i * 1.1) * amp : 0;
    ctx.fillStyle = isUntouched ? FIGURE_HEX.noiseSteel : colors[i]; ctx.globalAlpha = isUntouched ? 0.55 : 0.9;
    ctx.beginPath(); ctx.moveTo(lx - 5, lineY); ctx.lineTo(lx + 5, lineY); ctx.lineTo(lx + 5 + sway, lineY + 12); ctx.lineTo(lx - 5 + sway, lineY + 12); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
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

/** Renders all living Amarra physical storytelling props cleanly and deterministically. */
export function drawAmarraLivingProps(ctx: CanvasRenderingContext2D, props: AmarraVisualProps, clock: number): void {
  const quarter: AmarraQuarterState = props.quarterState ?? 'default';
  const brun: AmarraBrunState = props.brunState ?? 'absent';
  drawResidentialOverhangBlock(ctx, AMARRA_PROP_ANCHORS.residentialLeft.x, AMARRA_PROP_ANCHORS.residentialLeft.y, 152, quarter, clock);
  drawResidentialOverhangBlock(ctx, AMARRA_PROP_ANCHORS.residentialRight.x, AMARRA_PROP_ANCHORS.residentialRight.y, 180, quarter, clock);
  drawBellTowerProp(ctx, props, clock);
  drawInfirmaryWing(ctx, props, clock);
  drawBrunStationProp(ctx, brun, clock);
  drawReyesOpenNotebookProp(ctx, Boolean(props.reyesNotebookVisible));
  drawKidsHelmetSquare(ctx, props, clock);
  drawLivingPlazaResidents(ctx, props, clock);
}
