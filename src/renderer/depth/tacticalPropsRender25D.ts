/**
 * 2.5D Extruded Rendering for all 5 Tactical Interactable Room Prop families:
 * collapsible_pillar, elemental_relay, conduit_switch, risk_altar, destructible_barricade.
 * Includes high-contrast crimson-gold telegraphs, [E] proximity tags, and Z-axis rubble collapse.
 */
import type { BiomePalette } from '../../core/config';
import type { TacticalPropEntity } from '../../core/world/tacticalRoomProps';
import { INK } from '../layers/drawUtils';
import { computeRubbleFallZ, DEPTH_25D, drawAnchoredShadow } from './depth25DMetrics';
import { drawTechPropMaterialOverlay } from './techArchitecture25D';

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
      ctx.fillStyle = palette.pillarFill;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.fillRect(rx - sz, ry - sz * 0.6 - z * 0.7, sz * 2, sz * 1.2);
      ctx.strokeRect(rx - sz, ry - sz * 0.6 - z * 0.7, sz * 2, sz * 1.2);
    }
    ctx.restore();
    return;
  }

  // Directional diegetic collapse telegraph corridor (restrained ground tint <= 0.14)
  if (prop.state === 'telegraph') {
    const progress = 1 - Math.max(0, prop.telegraphTimer / Math.max(0.05, prop.maxTelegraphTimer));
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(prop.dirAngle);
    ctx.fillStyle = 'rgba(220, 38, 38, 0.12)';
    ctx.fillRect(0, -34, 148, 68);
    ctx.strokeStyle = 'rgba(255, 107, 107, 0.52)';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(0, -34, 148, 68);
    ctx.strokeStyle = '#fff6b8';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(148 * progress, -30);
    ctx.lineTo(148 * progress, 30);
    ctx.stroke();
    ctx.restore();
  }

  const extrudeH = DEPTH_25D.pillarExtrudeH;
  const dmgRatio = 1 - Math.max(0, prop.hp / Math.max(1, prop.maxHp));
  const shake = prop.state === 'telegraph' ? Math.sin(clock * 60) * 3 : 0;

  ctx.save();
  if (occluded) ctx.globalAlpha = DEPTH_25D.occlusionAlpha;
  drawAnchoredShadow(ctx, x + 5, y + radius * 0.65, radius * 1.25, radius * 0.55, 0, 0.75);

  const bx = x - radius + shake;
  const by = y - radius * 0.65;
  const bw = radius * 2;
  const bh = radius * 1.3;

  // Front shaded stone shaft
  ctx.fillStyle = prop.hitFlashTimer > 0 ? '#ffffff' : palette.pillarFill;
  ctx.fillRect(bx, by - extrudeH, bw, bh + extrudeH);
  ctx.fillStyle = 'rgba(5, 6, 10, 0.42)';
  ctx.fillRect(bx, by, bw, bh);

  // Elevated top capital plane
  ctx.fillStyle = prop.hitFlashTimer > 0 ? '#ffffff' : palette.wallTop;
  ctx.fillRect(bx + 2, by - extrudeH + 2, bw - 4, bh * 0.88);
  ctx.fillStyle = 'rgba(229, 223, 210, 0.24)';
  ctx.fillRect(bx + 3, by - extrudeH + 2, bw - 6, 2);

  // Structural fracture cracks glowing brighter as pillar weakens
  const isTech = prop.biomeId === 'tech';
  ctx.strokeStyle = prop.state === 'telegraph' || dmgRatio > 0.4 ? '#f97316' : isTech ? '#0b1018' : INK;
  ctx.lineWidth = prop.state === 'telegraph' ? 2.6 : 1.8;
  ctx.beginPath();
  ctx.moveTo(x - 10, by - extrudeH + 8);
  ctx.lineTo(x + 2, by - extrudeH * 0.45);
  ctx.lineTo(x - 6, by + 6);
  if (dmgRatio > 0.25 || prop.state === 'telegraph') {
    ctx.moveTo(x + 12, by - extrudeH + 10);
    ctx.lineTo(x + 2, by - extrudeH * 0.45);
    ctx.lineTo(x + 9, by + 10);
  }
  ctx.stroke();

  if (isTech) {
    drawTechPropMaterialOverlay(ctx, bx, by - extrudeH, bw, bh + extrudeH, prop.state === 'telegraph' ? '#fb923c' : '#67e8f9', 0.72 + 0.28 * Math.sin(clock * 3.4 + prop.id));
  } else {
    ctx.strokeStyle = 'rgba(5, 8, 14, 0.6)';
    ctx.lineWidth = 1.1;
    ctx.strokeRect(bx, by - extrudeH, bw, bh + extrudeH);
  }
  ctx.restore();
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
  const hoverZ = active ? 8 + Math.sin(clock * 4.5 + prop.id) * 3 : 2;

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

  drawAnchoredShadow(ctx, x, y + radius * 0.6, radius * 1.15, radius * 0.5, 0, 0.72);
  // 2.5D Pedestal base
  const isTech = biomeId === 'tech';
  ctx.fillStyle = isTech ? '#161e2b' : '#1b1f29';
  ctx.fillRect(x - 18, y - 14, 36, 26);
  ctx.fillStyle = isTech ? '#232e40' : '#2d3344';
  ctx.fillRect(x - 15, y - 12, 30, 12);
  if (isTech) {
    drawTechPropMaterialOverlay(ctx, x - 18, y - 14, 36, 26, active ? color : '#334155', active ? 0.85 : 0.3);
  } else {
    ctx.strokeStyle = 'rgba(5, 8, 14, 0.6)';
    ctx.lineWidth = 1.1;
    ctx.strokeRect(x - 18, y - 14, 36, 26);
    ctx.fillStyle = 'rgba(148, 163, 184, 0.38)';
    ctx.fillRect(x - 18, y - 14, 36, 1.2);
  }

  // Floating biome elemental core
  const coreY = y - 16 - hoverZ;
  ctx.fillStyle = prop.hitFlashTimer > 0 ? '#ffffff' : active ? color : '#3f4552';
  ctx.beginPath();
  if (biomeId === 'ice' || biomeId === 'void') {
    ctx.moveTo(x, coreY - 14);
    ctx.lineTo(x + 11, coreY);
    ctx.lineTo(x, coreY + 12);
    ctx.lineTo(x - 11, coreY);
    ctx.closePath();
  } else {
    ctx.arc(x, coreY, 10.5, 0, Math.PI * 2);
  }
  ctx.fill();
  if (!isTech) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.stroke();
  } else if (active) {
    ctx.strokeStyle = 'rgba(226, 244, 255, 0.55)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  if (active) {
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(x, coreY - 2, 3.8, 0, Math.PI * 2);
    ctx.fill();
  } else if (prop.state === 'cooldown') {
    const ratio = 1 - Math.max(0, prop.cooldownTimer / Math.max(0.1, prop.maxCooldownTimer));
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.6;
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
    ctx.strokeStyle = '#ff6b6b';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(endX, endY);
    ctx.stroke();
    ctx.strokeStyle = '#fff6b8';
    ctx.lineWidth = 1.0;
    ctx.stroke();
  }

  drawAnchoredShadow(ctx, x, y + 12, 22, 9, 0, 0.68);
  const isTech = prop.biomeId === 'tech';
  ctx.fillStyle = isTech ? '#161e2b' : '#1c202a';
  ctx.fillRect(x - 17, y - 20, 34, 30);
  ctx.fillStyle = isTech ? '#232e40' : '#2d3444';
  ctx.fillRect(x - 14, y - 18, 28, 13);
  if (isTech) {
    drawTechPropMaterialOverlay(ctx, x - 17, y - 20, 34, 30, active ? beamCol : '#334155', active ? 0.78 : 0.25);
  } else {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.strokeRect(x - 17, y - 20, 34, 30);
  }

  // Emitter nozzle pointing along discharge direction
  ctx.save();
  ctx.translate(x, y - 8);
  ctx.rotate(prop.dirAngle);
  ctx.fillStyle = active ? beamCol : '#525866';
  ctx.fillRect(4, -4, 15, 8);
  if (!isTech) ctx.strokeRect(4, -4, 15, 8);
  ctx.restore();

  const blink = 0.55 + 0.45 * Math.sin(clock * 6);
  ctx.fillStyle = active ? beamCol : '#475569';
  ctx.globalAlpha = active ? blink : 0.7;
  ctx.beginPath();
  ctx.arc(x, y - 12, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  if (isNear && active) drawPromptTag(ctx, x, y - 36, '[E] CONDUCTO', beamCol);
}

function drawRiskAltar(ctx: CanvasRenderingContext2D, prop: TacticalPropEntity, isNear: boolean, clock: number): void {
  const { x, y } = prop;
  const intact = prop.state === 'intact';
  const hover = intact ? 7 + Math.sin(clock * 3.8 + prop.id) * 3 : 0;

  ctx.save();
  drawAnchoredShadow(ctx, x, y + 14, 26, 11, 0, 0.76);
  // Stepped 2.5D reliquary dais with 1px shaded edges + top specular bevel
  ctx.fillStyle = '#151924';
  ctx.strokeStyle = 'rgba(5, 8, 14, 0.6)';
  ctx.lineWidth = 1.0;
  ctx.fillRect(x - 22, y - 10, 44, 24);
  ctx.strokeRect(x - 22, y - 10, 44, 24);
  ctx.fillStyle = '#202636';
  ctx.fillRect(x - 16, y - 24, 32, 22);
  ctx.strokeRect(x - 16, y - 24, 32, 22);
  ctx.fillStyle = 'rgba(148, 163, 184, 0.45)';
  ctx.fillRect(x - 22, y - 10, 44, 1.3);
  ctx.fillRect(x - 16, y - 24, 32, 1.3);

  if (intact) {
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.moveTo(x, y - 38 - hover);
    ctx.lineTo(x + 9, y - 27 - hover);
    ctx.lineTo(x, y - 17 - hover);
    ctx.lineTo(x - 9, y - 27 - hover);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();

  if (isNear && intact) drawPromptTag(ctx, x, y - 54, '[E] ALTAR DE RIESGO', '#fbbf24');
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
    for (let i = -1; i <= 1; i++) {
      const rx = x + i * 14;
      const ry = y + (i === 0 ? 4 : -3);
      drawAnchoredShadow(ctx, rx, ry + 5, 9, 4, z, 0.48);
      ctx.fillStyle = palette.pillarFill;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.8;
      ctx.fillRect(rx - 7, ry - 4 - z * 0.6, 14, 8);
      ctx.strokeRect(rx - 7, ry - 4 - z * 0.6, 14, 8);
    }
    ctx.restore();
    return;
  }

  const extrudeH = DEPTH_25D.barricadeExtrudeH;
  ctx.save();
  if (occluded) ctx.globalAlpha = DEPTH_25D.occlusionAlpha;
  drawAnchoredShadow(ctx, x + 4, y + bh * 0.45, bw * 0.58, bh * 0.38, 0, 0.7);

  ctx.fillStyle = prop.hitFlashTimer > 0 ? '#ffffff' : '#2a2e38';
  ctx.fillRect(x - bw * 0.5, y - bh * 0.5 - extrudeH, bw, bh + extrudeH);
  ctx.fillStyle = prop.hitFlashTimer > 0 ? '#ffffff' : palette.wallTop;
  ctx.fillRect(x - bw * 0.5 + 2, y - bh * 0.5 - extrudeH + 2, bw - 4, bh * 0.78);
  ctx.fillStyle = palette.pillarHighlight;
  ctx.fillRect(x - bw * 0.35, y - bh * 0.5 - extrudeH + 5, bw * 0.7, 3);
  if (prop.biomeId === 'tech') {
    drawTechPropMaterialOverlay(ctx, x - bw * 0.5, y - bh * 0.5 - extrudeH, bw, bh + extrudeH, '#fbbf24', 0.8);
  } else {
    ctx.strokeStyle = 'rgba(5, 8, 14, 0.6)';
    ctx.lineWidth = 1.1;
    ctx.strokeRect(x - bw * 0.5, y - bh * 0.5 - extrudeH, bw, bh + extrudeH);
    ctx.fillStyle = 'rgba(148, 163, 184, 0.36)';
    ctx.fillRect(x - bw * 0.5, y - bh * 0.5 - extrudeH, bw, 1.3);
  }
  ctx.restore();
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
