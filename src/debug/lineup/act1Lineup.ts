/**
 * Debug lineup sheet (`?lineup=act1`): each row of the Act 1 cast in colour with the same row in greyscale below it,
 * on the real Bastion floor. It replaces the React app, starts no run and writes no save. Flat light: the hybrid
 * backend's deferred lighting is not applied. Sizes and values are also left in `window.__lineup`.
 */
import { AESTHETIC_THEMES, BIOME_PALETTES } from '../../core/config';
import { FEEL } from '../../data/feel';
import { getPalette } from '../../data/visualPalette';
import { drawBakedRoomArchitecture } from '../../renderer/depth/biomeArchitectureBake';
import { ACT1_CAST, createLineupStage, type CastMember, type LineupStage } from './act1Cast';
import { LINEUP_POSES, type LineupPose, type LineupRequest } from './lineupRequest';
import { measureBody, toGreyscale, type BodyMetrics } from './lineupMetrics';

export interface LineupReport {
  readonly floorL: number;
  readonly bodies: Readonly<Record<string, BodyMetrics | null>>;
}

const COLUMNS = 8;
const CELL_W = 132;
const CELL_H = 124;
/** Feet sit well below the middle: bodies grow upwards and plates sit over them. */
const ORIGIN_Y = 86;
const LABEL_SCREEN_PX = 40;
const MEASURE_SCALE = 4;

const POSE_LABELS: Readonly<Record<LineupPose, string>> = {
  idle: 'Quieto',
  move: 'Moverse',
  charge: 'Cargar',
  hit: 'Golpe',
  hurt: 'Herido',
  fall: 'Caer',
};

function createSurface(width: number, height: number): CanvasRenderingContext2D {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Lineup: canvas 2D is not available');
  return ctx;
}

function drawFloor(ctx: CanvasRenderingContext2D, { world }: LineupStage): void {
  const palette = BIOME_PALETTES[world.room.biomeIndex % BIOME_PALETTES.length];
  drawBakedRoomArchitecture(ctx, world.room, palette, AESTHETIC_THEMES[world.resolveAesthetic()], 0);
}

/** Paints one cell with its top-left corner at (px, py) device px. */
function withCell(ctx: CanvasRenderingContext2D, stage: LineupStage, px: number, py: number, scale: number, paint: () => void): void {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, px, py);
  ctx.beginPath();
  ctx.rect(0, 0, Math.round(CELL_W * scale), Math.round(CELL_H * scale));
  ctx.clip();
  ctx.scale(scale, scale);
  ctx.translate(CELL_W / 2 - stage.x, ORIGIN_Y - stage.y);
  paint();
  ctx.restore();
}

/** Body only: text and ellipses (floor shadows, allied rings) are skipped, translucent overlays are filtered out. */
function measureMember(member: CastMember, stage: LineupStage, clock: number): BodyMetrics | null {
  const w = CELL_W * MEASURE_SCALE;
  const h = CELL_H * MEASURE_SCALE;
  const ctx = createSurface(w, h);
  const skip = (): void => undefined;
  ctx.fillText = skip;
  ctx.strokeText = skip;
  ctx.ellipse = skip;
  withCell(ctx, stage, 0, 0, MEASURE_SCALE, () => member.draw(ctx, stage, 'idle', clock, true));
  const fromRow = member.bodyTopPx === undefined ? 0 : (ORIGIN_Y - member.bodyTopPx) * MEASURE_SCALE;
  return measureBody(ctx.getImageData(0, 0, w, h), MEASURE_SCALE, fromRow);
}

function measureCast(stage: LineupStage, clock: number): LineupReport {
  const floor = createSurface(CELL_W, CELL_H);
  withCell(floor, stage, 0, 0, 1, () => drawFloor(floor, stage));
  const bodies: Record<string, BodyMetrics | null> = {};
  for (const member of ACT1_CAST) bodies[member.id] = measureMember(member, stage, clock);
  return { floorL: measureBody(floor.getImageData(0, 0, CELL_W, CELL_H), 1)?.meanL ?? 0, bodies };
}

function drawSheet(ctx: CanvasRenderingContext2D, stage: LineupStage, report: LineupReport, pose: LineupPose, clock: number, scale: number, dpr: number): void {
  const pal = getPalette(stage.world.room.biomeId);
  const cellW = Math.round(CELL_W * scale);
  const cellH = Math.round(CELL_H * scale);
  const labelH = Math.round(LABEL_SCREEN_PX * dpr);
  const blockH = cellH * 2 + labelH;
  ctx.fillStyle = pal.world;
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ACT1_CAST.forEach((member, i) => {
    const px = (i % COLUMNS) * cellW;
    const py = Math.floor(i / COLUMNS) * blockH;
    withCell(ctx, stage, px, py, scale, () => {
      drawFloor(ctx, stage);
      member.draw(ctx, stage, pose, clock);
    });
    const cell = ctx.getImageData(px, py, cellW, cellH);
    toGreyscale(cell);
    ctx.putImageData(cell, px, py + cellH);

    const body = report.bodies[member.id];
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = pal.ui;
    ctx.font = `700 ${11 * dpr}px ui-monospace, monospace`;
    ctx.fillText(member.label, px + cellW / 2, py + cellH * 2 + 15 * dpr, cellW - 6 * dpr);
    ctx.font = `${10 * dpr}px ui-monospace, monospace`;
    const numbers = body ? `${body.widthPx.toFixed(0)}×${body.heightPx.toFixed(0)} px · L ${body.meanL.toFixed(0)}` : 'sin dibujo';
    ctx.fillText(`${member.kind} · ${numbers}`, px + cellW / 2, py + cellH * 2 + 30 * dpr, cellW - 6 * dpr);
  });
}

function buildHeader(request: LineupRequest, floorL: number): HTMLElement {
  const header = document.createElement('div');
  header.style.cssText = 'display:flex;flex-wrap:wrap;gap:14px;padding:8px 12px;font:12px ui-monospace,monospace';
  const title = document.createElement('strong');
  title.textContent = `Acto 1 · Elenco · suelo L ${floorL.toFixed(0)}`;
  header.append(title);
  for (const pose of LINEUP_POSES) {
    const params = new URLSearchParams(window.location.search);
    params.set('pose', pose);
    const link = document.createElement('a');
    link.href = `?${params.toString()}`;
    link.textContent = POSE_LABELS[pose];
    link.style.textDecoration = pose === request.pose ? 'underline' : 'none';
    header.append(link);
  }
  return header;
}

export function mountAct1Lineup(root: HTMLElement, request: LineupRequest): void {
  const stage = createLineupStage();
  const report = measureCast(stage, request.clockSec);
  (window as unknown as { __lineup?: LineupReport }).__lineup = report;

  const dpr = Math.max(1, window.devicePixelRatio || 1);
  const scale = (request.zoom ?? FEEL.camera.baseZoom) * dpr;
  const rows = Math.ceil(ACT1_CAST.length / COLUMNS);
  const width = Math.round(CELL_W * scale) * COLUMNS;
  const height = rows * (Math.round(CELL_H * scale) * 2 + Math.round(LABEL_SCREEN_PX * dpr));
  const ctx = createSurface(width, height);
  ctx.canvas.style.cssText = `display:block;width:${width / dpr}px;height:${height / dpr}px`;

  const page = document.createElement('div');
  page.id = 'lineup';
  page.style.cssText = 'width:100%;height:100%;overflow:auto';
  page.append(buildHeader(request, report.floorL), ctx.canvas);
  root.replaceChildren(page);

  const paint = (clock: number): void => drawSheet(ctx, stage, report, request.pose, clock, scale, dpr);
  paint(request.clockSec);
  if (!request.animate) return;
  const startMs = performance.now();
  const step = (nowMs: number): void => {
    paint(request.clockSec + (nowMs - startMs) / 1000);
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
