/**
 * Things of the rooms of a run that can be used or broken: the support that falls, the charge of the place, the conduit,
 * the altar of risk and the barricade, with their warnings, their labels and what is left of them.
 */
import type { TacticalPropEntity } from '../../core/world/tacticalRoomProps';
import type { CoverSet } from '../../data/regionThemes';
import { PLAYER_THREAT_HEX, PROP_GLOW_HEX } from '../../data/visualPalette';
import { BARRICADE, CHARGE, CONDUIT, SUPPORT, SUPPORT_REMAINS, type Heading } from '../figures/props/arenaProps';
import { ALTAR } from '../figures/props/machineProps';
import { type DangerShape, drawDangerFloor, drawDangerOutline } from '../layers/diegeticTelegraphPrimitives';
import { drawRegionProp } from '../layers/regionPropDraw';
import { computeRubbleFallZ, DEPTH_25D, drawAnchoredShadow } from './depth25DMetrics';

/** What the charge of each place is called. */
const CHARGE_LABEL: Readonly<Record<CoverSet, string>> = {
  war: 'BATERÍA', foundry: 'BRASERO', stone: 'BRASERO', glass: 'PRISMA', road: 'BULBO', home: 'CANDELABRO', table: 'CANDELABRO',
  front: 'BATERÍA', hospital: 'BATERÍA', port: 'BRASERO', ancient: 'BRASERO',
};

function headingOf(angle: number): Heading {
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  if (Math.abs(c) > Math.abs(s)) return c > 0 ? 'e' : 'w';
  return s > 0 ? 's' : 'n';
}

const flashOf = (prop: TacticalPropEntity): number => (prop.hitFlashTimer > 0 ? 1 : 0);

function drawWarning(ctx: CanvasRenderingContext2D, prop: TacticalPropEntity, shape: DangerShape): void {
  const progress = 1 - Math.max(0, prop.telegraphTimer / Math.max(0.05, prop.maxTelegraphTimer));
  drawDangerFloor(ctx, shape, progress, PLAYER_THREAT_HEX, true);
  drawDangerOutline(ctx, shape, progress, PLAYER_THREAT_HEX, true, progress > 0.84);
}

function laneOf({ x, y, dirAngle }: TacticalPropEntity, length: number, width: number): DangerShape {
  return { kind: 'line', x1: x, y1: y, x2: x + Math.cos(dirAngle) * length, y2: y + Math.sin(dirAngle) * length, width };
}

function drawPromptTag(ctx: CanvasRenderingContext2D, x: number, y: number, text: string, color: string): void {
  ctx.save();
  ctx.font = 'bold 10px "JetBrains Mono", ui-monospace, monospace';
  const w = Math.max(82, ctx.measureText(text).width + 14);
  ctx.fillStyle = 'rgba(7, 8, 12, 0.9)';
  ctx.fillRect(x - w * 0.5, y - 10, w, 18);
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.6;
  ctx.strokeRect(x - w * 0.5, y - 10, w, 18);
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y - 0.5);
  ctx.restore();
}

function drawRemains(ctx: CanvasRenderingContext2D, place: CoverSet, x: number, y: number, z: number): void {
  drawAnchoredShadow(ctx, x, y, 20, 8, z, 0.5);
  drawRegionProp(ctx, SUPPORT_REMAINS, { place }, place, x, y - z * 0.6);
}

function drawSupport(ctx: CanvasRenderingContext2D, prop: TacticalPropEntity, place: CoverSet, occluded: boolean, clock: number): void {
  const { x, y, radius, state } = prop;
  if (state === 'collapsed') {
    const z = computeRubbleFallZ(prop.collapseAnimTimer, 0.45);
    for (let i = 0; i < 4; i++) {
      const far = 14 + i * 30;
      drawRemains(ctx, place, x + Math.cos(prop.dirAngle) * far, y + Math.sin(prop.dirAngle) * far + 6, z * (1 - i * 0.12));
    }
    return;
  }
  const falling = state === 'telegraph';
  if (falling) drawWarning(ctx, prop, laneOf(prop, 148, 64));
  const left = prop.hp / Math.max(1, prop.maxHp);
  const worn = falling || left < 0.45 ? 2 : left < 0.99 ? 1 : 0;
  ctx.save();
  if (occluded) ctx.globalAlpha = DEPTH_25D.occlusionAlpha;
  drawAnchoredShadow(ctx, x + 5, y + radius * 0.65, radius * 1.3, radius * 0.5, 0, 0.7);
  drawRegionProp(ctx, SUPPORT, { place, worn }, `${place}${worn}`, x + (falling ? Math.sin(clock * 60) * 3 : 0), y + radius * 0.8, 0, flashOf(prop));
  ctx.restore();
}

function drawCharge(ctx: CanvasRenderingContext2D, prop: TacticalPropEntity, place: CoverSet, isNear: boolean, clock: number): void {
  const { x, y, radius, state } = prop;
  const ready = state === 'intact' || state === 'telegraph';
  if (state === 'telegraph') drawWarning(ctx, prop, { kind: 'circle', x, y, radius: prop.biomeId === 'void' ? 210 : 158 });
  drawAnchoredShadow(ctx, x, y + radius * 0.6, radius * 1.15, radius * 0.45, 0, 0.65);
  drawRegionProp(ctx, CHARGE, { place, ready }, `${place}${ready ? 1 : 0}`, x, y + 14, clock, flashOf(prop));
  if (state === 'cooldown') {
    const ratio = 1 - Math.max(0, prop.cooldownTimer / Math.max(0.1, prop.maxCooldownTimer));
    ctx.save();
    ctx.strokeStyle = PROP_GLOW_HEX.flame;
    ctx.globalAlpha = 0.7;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(x, y + 10, radius + 8, (radius + 8) * 0.5, 0, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * ratio);
    ctx.stroke();
    ctx.restore();
  }
  if (isNear && state === 'intact') drawPromptTag(ctx, x, y - 64, `[E] ${CHARGE_LABEL[place]}`, PROP_GLOW_HEX.flame);
}

function drawConduit(ctx: CanvasRenderingContext2D, prop: TacticalPropEntity, isNear: boolean): void {
  const { x, y, state } = prop;
  const ready = state === 'intact';
  const heading = headingOf(prop.dirAngle);
  if (state === 'telegraph') drawWarning(ctx, prop, laneOf(prop, 330, 18));
  drawAnchoredShadow(ctx, x, y + 11, 23, 8, 0, 0.64);
  drawRegionProp(ctx, CONDUIT, { heading, ready }, `${heading}${ready ? 1 : 0}`, x, y + 12, 0, flashOf(prop));
  if (isNear && ready) drawPromptTag(ctx, x, y - 44, '[E] CONDUCTO', PROP_GLOW_HEX.flame);
}

function drawRiskAltar(ctx: CanvasRenderingContext2D, prop: TacticalPropEntity, isNear: boolean, clock: number): void {
  const { x, y } = prop;
  const used = prop.state !== 'intact';
  drawAnchoredShadow(ctx, x, y + 13, 46, 13, 0, 0.68);
  drawRegionProp(ctx, ALTAR, { used }, used ? '1' : '0', x, y + 16, clock);
  if (isNear && !used) drawPromptTag(ctx, x, y - 58, '[E] ALTAR DE RIESGO', PROP_GLOW_HEX.flame);
}

function drawBarricade(ctx: CanvasRenderingContext2D, prop: TacticalPropEntity, place: CoverSet, occluded: boolean): void {
  const { x, y } = prop;
  if (prop.state === 'collapsed') {
    const z = computeRubbleFallZ(prop.collapseAnimTimer, 0.35);
    for (const dx of [-17, 15]) drawRemains(ctx, place, x + dx, y + 8, z);
    return;
  }
  const wide = Math.abs(Math.sin(prop.dirAngle)) > 0.5;
  ctx.save();
  if (occluded) ctx.globalAlpha = DEPTH_25D.occlusionAlpha;
  drawAnchoredShadow(ctx, x + 4, y + (wide ? 9 : 20), wide ? 32 : 17, 9, 0, 0.64);
  drawRegionProp(ctx, BARRICADE, { place, wide }, `${place}${wide ? 1 : 0}`, x, y + 8, 0, flashOf(prop));
  ctx.restore();
}

export function drawTacticalProp25D(ctx: CanvasRenderingContext2D, prop: TacticalPropEntity, place: CoverSet, isNear: boolean, occluded: boolean, clock: number): void {
  if (prop.kind === 'collapsible_pillar') drawSupport(ctx, prop, place, occluded, clock);
  else if (prop.kind === 'elemental_relay') drawCharge(ctx, prop, place, isNear, clock);
  else if (prop.kind === 'conduit_switch') drawConduit(ctx, prop, isNear);
  else if (prop.kind === 'risk_altar') drawRiskAltar(ctx, prop, isNear, clock);
  else drawBarricade(ctx, prop, place, occluded);
}
