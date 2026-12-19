/**
 * 2.5D Extruded Rendering for all 5 Tactical Interactable Room Prop families:
 * collapsible_pillar, elemental_relay, conduit_switch, risk_altar, destructible_barricade.
 * Includes high-contrast crimson-gold telegraphs, [E] proximity tags, and Z-axis rubble collapse.
 */
import type { BiomePalette } from '../../core/config';
import type { TacticalPropEntity } from '../../core/world/tacticalRoomProps';
import { getPalette } from '../../data/visualPalette';
import {
  computeExtrudedBoxGeometry,
  drawExtrudedBlueprintBlock,
  EXTRUSION_HEIGHTS,
  getExtrudedArchitectureColors,
} from '../layers/architectExtrusionLayer';
import {
  drawArchitectShrinePedestal,
  drawArchitectTerminalChassis,
} from '../layers/architectPropsPrimitives';
import { computeRubbleFallZ, DEPTH_25D, drawAnchoredShadow } from './depth25DMetrics';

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

function drawCollapsiblePillar(
  ctx: CanvasRenderingContext2D,
  prop: TacticalPropEntity,
  palette: BiomePalette,
  occluded: boolean,
  clock: number,
): void {
  const { x, y, radius } = prop;
  if (prop.state === 'collapsed') {
    const z = computeRubbleFallZ(prop.collapseAnimTimer, 0.45);
    const cos = Math.cos(prop.dirAngle);
    const sin = Math.sin(prop.dirAngle);
    ctx.save();
    for (let i = 0; i < 4; i++) {
      const dist = 16 + i * 28;
      const rx = x + cos * dist;
      const ry = y + sin * dist;
      const sz = 13 - i * 1.5;
      drawAnchoredShadow(ctx, rx, ry + 5, sz * 1.1, sz * 0.5, z * (1 - i * 0.12), 0.55);
      const archColors = getExtrudedArchitectureColors(prop.biomeId);
      ctx.fillStyle = archColors.topFillHex;
      ctx.strokeStyle = archColors.rimStrokeHex;
      ctx.lineWidth = 1.2;
      ctx.fillRect(rx - sz, ry - sz * 0.6 - z * 0.7, sz * 2, sz * 1.2);
      ctx.strokeRect(rx - sz, ry - sz * 0.6 - z * 0.7, sz * 2, sz * 1.2);
    }
    ctx.restore();
    return;
  }

  // Directional crimson-gold collapse telegraph corridor
  if (prop.state === 'telegraph') {
    const progress = 1 - Math.max(0, prop.telegraphTimer / Math.max(0.05, prop.maxTelegraphTimer));
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(prop.dirAngle);
    ctx.fillStyle = 'rgba(217, 38, 56, 0.22)';
    ctx.fillRect(0, -34, 148, 68);
    ctx.fillStyle = 'rgba(251, 191, 36, 0.34)';
    ctx.fillRect(0, -34, 148 * progress, 68);
    ctx.strokeStyle = '#d92638';
    ctx.lineWidth = 3;
    ctx.strokeRect(0, -34, 148, 68);
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(3, -31, 142, 62);
    ctx.restore();
  }

  const extrudeH = EXTRUSION_HEIGHTS.pillar;
  const dmgRatio = 1 - Math.max(0, prop.hp / Math.max(1, prop.maxHp));
  const shake = prop.state === 'telegraph' ? Math.sin(clock * 60) * 3 : 0;
  const pal = getPalette(prop.biomeId);
  const archColors = getExtrudedArchitectureColors(prop.biomeId);

  const bx = x - radius + shake;
  const by = y - radius * 0.65;
  const bw = radius * 2;
  const bh = radius * 1.3;
  const geom = computeExtrudedBoxGeometry(bx, by, bw, bh, extrudeH);

  drawExtrudedBlueprintBlock(ctx, geom, prop.biomeId, {
    occluded,
    hitFlash: prop.hitFlashTimer > 0,
    heavyHatch: true,
    rimOverrideHex: prop.state === 'telegraph' ? pal.danger : undefined,
  });

  // Structural fracture lines glowing brighter as pillar weakens
  ctx.save();
  if (occluded) ctx.globalAlpha = DEPTH_25D.occlusionAlpha;
  ctx.strokeStyle = prop.state === 'telegraph' || dmgRatio > 0.4 ? pal.danger : archColors.rimStrokeHex;
  ctx.lineWidth = prop.state === 'telegraph' ? 2 : 1.2;
  ctx.beginPath();
  ctx.moveTo(x - 10 + shake, geom.topRect.y + 6);
  ctx.lineTo(x + 2 + shake, geom.topRect.y + bh * 0.55);
  ctx.lineTo(x - 6 + shake, geom.frontFaceRect.y + extrudeH - 3);
  if (dmgRatio > 0.25 || prop.state === 'telegraph') {
    ctx.moveTo(x + 12 + shake, geom.topRect.y + 8);
    ctx.lineTo(x + 2 + shake, geom.topRect.y + bh * 0.55);
    ctx.lineTo(x + 9 + shake, geom.frontFaceRect.y + extrudeH - 2);
  }
  ctx.stroke();
  ctx.restore();
  void palette;
}

function drawElementalRelay(
  ctx: CanvasRenderingContext2D,
  prop: TacticalPropEntity,
  isNear: boolean,
  clock: number,
): void {
  const { x, y, radius, biomeId } = prop;
  const color =
    biomeId === 'lava'
      ? '#f97316'
      : biomeId === 'ice'
        ? '#38bdf8'
        : biomeId === 'toxic'
          ? '#b8cc2e'
          : biomeId === 'void'
            ? '#e879f9'
            : '#38bdf8';
  const active = prop.state === 'intact' || prop.state === 'telegraph';

  ctx.save();
  if (prop.state === 'telegraph') {
    const p = 1 - Math.max(0, prop.telegraphTimer / Math.max(0.05, prop.maxTelegraphTimer));
    const r = biomeId === 'void' ? 210 : 158;
    ctx.strokeStyle = '#d92638';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, Math.max(12, r * p), 0, Math.PI * 2);
    ctx.stroke();
  }

  drawArchitectShrinePedestal(ctx, x, y, biomeId, clock, {
    active,
    near: isNear,
    width: 36,
    height: 24,
    heightPx: EXTRUSION_HEIGHTS.plinth,
    coreColor: prop.hitFlashTimer > 0 ? '#ffffff' : active ? color : undefined,
  });

  if (prop.state === 'cooldown') {
    const ratio = 1 - Math.max(0, prop.cooldownTimer / Math.max(0.1, prop.maxCooldownTimer));
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, radius + 6, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * ratio);
    ctx.stroke();
  }
  ctx.restore();

  if (isNear && prop.state === 'intact') {
    const lbl = biomeId === 'lava' ? '[E] BRASERO' : biomeId === 'ice' ? '[E] PRISMA' : biomeId === 'toxic' ? '[E] BULBO' : biomeId === 'void' ? '[E] ANCLA' : '[E] ARCO VOLTAICO';
    drawPromptTag(ctx, x, y - 42, lbl, color);
  }
}

function drawConduitSwitch(
  ctx: CanvasRenderingContext2D,
  prop: TacticalPropEntity,
  isNear: boolean,
  clock: number,
): void {
  const { x, y } = prop;
  const active = prop.state === 'intact';
  const beamCol = prop.biomeId === 'lava' ? '#f97316' : prop.biomeId === 'ice' ? '#38bdf8' : prop.biomeId === 'toxic' ? '#b8cc2e' : prop.biomeId === 'void' ? '#e879f9' : '#fbbf24';

  ctx.save();
  if (prop.state === 'telegraph') {
    const endX = x + Math.cos(prop.dirAngle) * 330;
    const endY = y + Math.sin(prop.dirAngle) * 330;
    ctx.strokeStyle = getPalette(prop.biomeId).danger;
    ctx.lineWidth = 3;
    ctx.setLineDash([12, 6]);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(endX, endY);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  drawArchitectTerminalChassis(ctx, x, y, prop.biomeId, clock, {
    active,
    near: isNear,
    width: 34,
    height: 24,
    heightPx: EXTRUSION_HEIGHTS.console,
    stripColor: beamCol,
  });

  // Emitter nozzle pointing along discharge direction
  ctx.save();
  ctx.translate(x, y - EXTRUSION_HEIGHTS.console);
  ctx.rotate(prop.dirAngle);
  ctx.fillStyle = active ? beamCol : '#334155';
  ctx.fillRect(4, -3, 14, 6);
  ctx.restore();
  ctx.restore();

  if (isNear && active) drawPromptTag(ctx, x, y - 36, '[E] CONDUCTO', beamCol);
}

function drawRiskAltar(ctx: CanvasRenderingContext2D, prop: TacticalPropEntity, isNear: boolean, clock: number): void {
  const { x, y } = prop;
  const intact = prop.state === 'intact';
  const pal = getPalette(prop.biomeId);

  drawArchitectShrinePedestal(ctx, x, y, prop.biomeId, clock, {
    active: intact,
    near: isNear,
    width: 44,
    height: 24,
    heightPx: EXTRUSION_HEIGHTS.plinth,
    coreColor: pal.pickup,
  });

  if (isNear && intact) drawPromptTag(ctx, x, y - 54, '[E] ALTAR DE RIESGO', pal.pickup);
}

function drawDestructibleBarricade(
  ctx: CanvasRenderingContext2D,
  prop: TacticalPropEntity,
  palette: BiomePalette,
  occluded: boolean,
): void {
  const { x, y } = prop;
  const horiz = Math.abs(Math.sin(prop.dirAngle)) > 0.5;
  const bw = horiz ? 52 : 24;
  const bh = horiz ? 20 : 46;

  if (prop.state === 'collapsed') {
    const z = computeRubbleFallZ(prop.collapseAnimTimer, 0.35);
    ctx.save();
    const archColors = getExtrudedArchitectureColors(prop.biomeId);
    for (let i = -1; i <= 1; i++) {
      const rx = x + i * 14;
      const ry = y + (i === 0 ? 4 : -3);
      drawAnchoredShadow(ctx, rx, ry + 5, 9, 4, z, 0.48);
      ctx.fillStyle = archColors.topFillHex;
      ctx.strokeStyle = archColors.rimStrokeHex;
      ctx.lineWidth = 1.1;
      ctx.fillRect(rx - 7, ry - 4 - z * 0.6, 14, 8);
      ctx.strokeRect(rx - 7, ry - 4 - z * 0.6, 14, 8);
    }
    ctx.restore();
    return;
  }

  const geom = computeExtrudedBoxGeometry(x - bw * 0.5, y - bh * 0.5, bw, bh, EXTRUSION_HEIGHTS.barrier);
  drawExtrudedBlueprintBlock(ctx, geom, prop.biomeId, {
    occluded,
    hitFlash: prop.hitFlashTimer > 0,
  });
  void palette;
}

export function drawTacticalProp25D(
  ctx: CanvasRenderingContext2D,
  prop: TacticalPropEntity,
  palette: BiomePalette,
  isNear: boolean,
  occluded: boolean,
  clock: number,
): void {
  if (prop.kind === 'collapsible_pillar') drawCollapsiblePillar(ctx, prop, palette, occluded, clock);
  else if (prop.kind === 'elemental_relay') drawElementalRelay(ctx, prop, isNear, clock);
  else if (prop.kind === 'conduit_switch') drawConduitSwitch(ctx, prop, isNear, clock);
  else if (prop.kind === 'risk_altar') drawRiskAltar(ctx, prop, isNear, clock);
  else drawDestructibleBarricade(ctx, prop, palette, occluded);
}
