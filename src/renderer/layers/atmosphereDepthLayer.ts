/**
 * 2.5D Grounded Depth, Light-Aware Shadows, Sub-Biome Color Grading, Systemic Weather & Directional Wipe Layer:
 * - Light-aware contact shadows beneath players, enemies, bosses, mortar shells, and destructible cover/pillars.
 * - Wall top-edge lip on IntGrid 1/5, deep recess shading on IntGrid 2 pits, silhouette outline behind cover/pillars.
 * - Pre-baked cached tint/vignette per sub-biome family (`bastion`, `foundry`, `crown`) cross-faded over 0.6s.
 * - Zero-alloc weather particles (<= 0.35 opacity), furnace heat shimmer, water lightning flash, 260ms N/S/E/W wipe.
 */
import { fitInTopStrip } from '../../data/hudLayout';
import { isHiddenInDark } from '../../data/stalkRoom';
import type { World } from '../../core/World';
import { REGION_CELL, TERRAIN_SURFACE_CODE } from '../../core/worldRegion/worldRegionTypes';
import {
  ATMOSPHERE_CONFIG,
  isCosmeticFeatureEnabled,
  type AtmosphereRuntimeState,
  type SubBiomeGradingId,
} from '../../systems/atmosphereAndCamera';
import { getActiveSectorLookup, getRegionCoverHp, getRegionSecretWallHits } from '../../systems/worldRegionCollision';
import type { DynamicLight2D, DynamicLightsSnapshot } from '../rendererContract';
import { lerp } from './drawUtils';

export interface ShadowVector {
  readonly ox: number;
  readonly oy: number;
  readonly scaleX: number;
  readonly scaleY: number;
}

const DEFAULT_SHADOW: ShadowVector = { ox: 4, oy: 6, scaleX: 1.0, scaleY: 0.42 };

/** Computes light-aware shadow lean away from the strongest light affecting `(x, y)`. */
export function computeLightAwareShadowOffset(x: number, y: number, lights: readonly DynamicLight2D[], enabled: boolean): ShadowVector {
  if (!enabled || lights.length === 0) return DEFAULT_SHADOW;
  let bestScore = 0; let bestDx = 0; let bestDy = 0; let bestRatio = 0;
  for (let i = 0; i < lights.length; i++) {
    const l = lights[i];
    const maxD = Math.max(40, l.radius) * 1.45;
    const dx = x - l.x; const dy = y - l.y;
    const dist = Math.hypot(dx, dy);
    if (dist > maxD || dist < 1) continue;
    const falloff = 1 - dist / maxD;
    const score = falloff * (0.4 + l.alpha * 1.8) * (0.5 + l.priority * 0.01);
    if (score > bestScore) { bestScore = score; bestDx = dx / dist; bestDy = dy / dist; bestRatio = Math.min(1, falloff); }
  }
  if (bestScore <= 0.02) return DEFAULT_SHADOW;
  const len = 4 + bestRatio * 10;
  return { ox: +(bestDx * len).toFixed(2), oy: +(bestDy * len * 0.7 + 4).toFixed(2), scaleX: +(1 + bestRatio * 0.28).toFixed(2), scaleY: 0.44 };
}

function drawContactEllipse(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, v: ShadowVector, alpha: number): void {
  ctx.beginPath();
  ctx.ellipse(x + v.ox, y + v.oy, Math.max(4, r * v.scaleX), Math.max(2.5, r * v.scaleY), 0, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(3, 5, 10, ${alpha.toFixed(3)})`;
  ctx.fill();
}

/** Grounded, light-aware contact shadows beneath players, enemies, bosses, mortar shells, and destructible cover/pillars. */
export function drawGroundedContactShadows(
  ctx: CanvasRenderingContext2D,
  world: World,
  lightsSnapshot: DynamicLightsSnapshot,
  atmo: AtmosphereRuntimeState,
  alpha: number,
): void {
  const useLight = lightsSnapshot.enabled && !lightsSnapshot.lowQuality && isCosmeticFeatureEnabled(atmo.budgetGuard.degradeTier, 'light_aware_shadows');
  const lights = lightsSnapshot.lights;
  ctx.save();
  for (let i = 0; i < world.room.obstacles.length; i++) {
    const o = world.room.obstacles[i];
    const v = computeLightAwareShadowOffset(o.x + o.w * 0.5, o.y + o.h, lights, useLight);
    ctx.fillStyle = 'rgba(4, 6, 12, 0.34)';
    ctx.fillRect(o.x + v.ox * 0.85, o.y + v.oy * 0.85, o.w + 2, o.h + 2);
  }
  const active = getActiveSectorLookup(world);
  if (active) {
    const { sector, state } = active;
    const ts = sector.tileSize;
    for (let r = 0; r < sector.rows; r++) {
      for (let c = 0; c < sector.cols; c++) {
        if (sector.collisionGrid[r * sector.cols + c] !== REGION_CELL.COVER || getRegionCoverHp(sector, state, c, r) <= 0) continue;
        const v = computeLightAwareShadowOffset((c + 0.5) * ts, (r + 0.85) * ts, lights, useLight);
        ctx.fillStyle = 'rgba(4, 6, 12, 0.38)';
        ctx.fillRect(c * ts + 6 + v.ox * 0.65, r * ts + 10 + v.oy * 0.65, ts - 12, ts - 16);
      }
    }
  }
  for (let i = 0; i < world.mortarTelegraphs.length; i++) {
    const m = world.mortarTelegraphs[i];
    const ratio = m.maxTimer > 0 ? Math.max(0, Math.min(1, 1 - m.timer / m.maxTimer)) : 0.5;
    const v = computeLightAwareShadowOffset(m.x, m.y, lights, useLight);
    drawContactEllipse(ctx, m.x, m.y, 7 + ratio * 11, { ox: v.ox * 0.4, oy: v.oy * 0.4, scaleX: 1, scaleY: 0.45 }, 0.24 + ratio * 0.28);
  }
  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    if (e.dying || isHiddenInDark(e)) continue;
    const ex = lerp(e.prevX, e.x, alpha); const ey = lerp(e.prevY, e.y, alpha);
    const lurkAlpha = e.lurk ? e.lurk.shown : 1;
    drawContactEllipse(ctx, ex, ey + e.radius * 0.72, e.radius * (e.isBoss ? 1.18 : 0.96), computeLightAwareShadowOffset(ex, ey, lights, useLight), (e.isBoss ? 0.52 : 0.42) * lurkAlpha);
  }
  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    if (p.hp <= 0 && !p.downed) continue;
    const px = lerp(p.prevX, p.x, alpha); const py = lerp(p.prevY, p.y, alpha);
    drawContactEllipse(ctx, px, py + p.radius * 0.75, p.radius * 1.02, computeLightAwareShadowOffset(px, py, lights, useLight), 0.46);
  }
  ctx.restore();
}

/** 2.5D wall top-edge lip on IntGrid 1/5 and deep multi-step recess shading on IntGrid 2 pits. */
export function drawWorldRegionDepthAccents(ctx: CanvasRenderingContext2D, world: World): void {
  const active = getActiveSectorLookup(world);
  if (!active) return;
  const { sector, state } = active;
  const { tileSize: ts, cols, rows, collisionGrid: grid } = sector;
  ctx.save();
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cell = grid[r * cols + c];
      const x = c * ts; const y = r * ts;
      if (cell === REGION_CELL.WALL || (cell === REGION_CELL.SECRET_WALL && getRegionSecretWallHits(sector, state, c, r) < 3)) {
        const northWall = r > 0 && (grid[(r - 1) * cols + c] === REGION_CELL.WALL || grid[(r - 1) * cols + c] === REGION_CELL.SECRET_WALL);
        const southFloor = r + 1 < rows && grid[(r + 1) * cols + c] !== REGION_CELL.WALL && grid[(r + 1) * cols + c] !== REGION_CELL.SECRET_WALL;
        if (!northWall) {
          ctx.fillStyle = cell === REGION_CELL.SECRET_WALL ? 'rgba(251, 191, 36, 0.24)' : 'rgba(226, 232, 240, 0.22)';
          ctx.fillRect(x + 2, y + 1, ts - 4, 4);
        }
        if (southFloor) {
          ctx.fillStyle = 'rgba(2, 4, 9, 0.56)'; ctx.fillRect(x, y + ts - 10, ts, 10);
          ctx.fillStyle = 'rgba(2, 4, 9, 0.34)'; ctx.fillRect(x, y + ts, ts, 9);
        }
      } else if (cell === REGION_CELL.PIT) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.72)'; ctx.fillRect(x + 2, y + 2, ts - 4, 11);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.45)'; ctx.fillRect(x + 2, y + 13, ts - 4, 10);
        ctx.fillStyle = 'rgba(2, 6, 14, 0.85)'; ctx.fillRect(x + 11, y + 14, ts - 22, ts - 22);
      }
    }
  }
  ctx.restore();
}

/** Crisp silhouette outlines behind cover/pillars — NEVER degraded by the Frame-Budget Guard. */
export function drawOccludedActorSilhouettes(ctx: CanvasRenderingContext2D, world: World, alpha: number): void {
  const active = getActiveSectorLookup(world);
  const isOccluded = (ax: number, ay: number, r: number): boolean => {
    for (let i = 0; i < world.room.obstacles.length; i++) {
      const o = world.room.obstacles[i];
      if (ax + r > o.x && ax - r < o.x + o.w && ay < o.y + o.h && ay > o.y - 36) return true;
    }
    if (active) {
      const { sector, state } = active;
      const col = Math.floor(ax / sector.tileSize);
      const row = Math.floor((ay + r * 0.8) / sector.tileSize);
      if (col >= 0 && col < sector.cols && row >= 0 && row < sector.rows && sector.collisionGrid[row * sector.cols + col] === REGION_CELL.COVER) {
        return getRegionCoverHp(sector, state, col, row) > 0;
      }
    }
    return false;
  };
  ctx.save();
  ctx.lineWidth = 2;
  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    if (p.hp <= 0) continue;
    const px = lerp(p.prevX, p.x, alpha); const py = lerp(p.prevY, p.y, alpha);
    if (!isOccluded(px, py, p.radius)) continue;
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.72)'; ctx.beginPath(); ctx.arc(px, py, p.radius + 2, 0, Math.PI * 2); ctx.stroke();
  }
  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    if (e.dying || isHiddenInDark(e)) continue;
    const ex = lerp(e.prevX, e.x, alpha); const ey = lerp(e.prevY, e.y, alpha);
    if (!isOccluded(ex, ey, e.radius)) continue;
    ctx.globalAlpha = e.lurk ? e.lurk.shown : 1;
    ctx.strokeStyle = e.isBoss ? 'rgba(251, 191, 36, 0.75)' : 'rgba(248, 113, 113, 0.65)';
    ctx.beginPath(); ctx.arc(ex, ey, e.radius + 2, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
}

/** Pooled weather particles (<= 0.35 opacity), furnace heat shimmer, and water lightning flash (strictly BELOW telegraphs). */
export function drawSystemicWeatherLayer(ctx: CanvasRenderingContext2D, atmo: AtmosphereRuntimeState, world: World, pulseClock: number): void {
  const pool = atmo.weatherPool;
  ctx.save();
  if (atmo.weatherKind === 'foundry_embers' && !atmo.reduceMotion && isCosmeticFeatureEnabled(atmo.budgetGuard.degradeTier, 'heat_shimmer')) {
    const active = getActiveSectorLookup(world);
    if (active) {
      const { sector } = active; const ts = sector.tileSize;
      ctx.fillStyle = 'rgba(251, 146, 60, 0.08)';
      for (let r = 0; r < sector.rows; r += 2) {
        for (let c = 0; c < sector.cols; c += 2) {
          if (sector.terrainSurfaceGrid[r * sector.cols + c] !== TERRAIN_SURFACE_CODE.embers) continue;
          ctx.fillRect(c * ts + Math.sin(pulseClock * 5.2 + c * 1.1 + r * 0.7) * 5, r * ts + 8, ts * 1.5, 4);
        }
      }
    }
  }
  const maxOp = ATMOSPHERE_CONFIG.weatherMaxOpacity;
  if (atmo.activeParticleCount > 0) {
    for (let i = 0; i < pool.length; i++) {
      const p = pool[i];
      if (!p.active) continue;
      if (atmo.weatherKind === 'humid_drizzle') {
        ctx.strokeStyle = '#bae6fd'; ctx.lineWidth = 1.2; ctx.globalAlpha = Math.min(maxOp, p.alpha);
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - 4.5, p.y + 13 + p.size * 3); ctx.stroke();
      } else if (atmo.weatherKind === 'foundry_embers') {
        ctx.fillStyle = i % 3 === 0 ? '#fde047' : '#fb923c'; ctx.globalAlpha = Math.min(maxOp, p.alpha);
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
      } else if (atmo.weatherKind === 'obsidian_ash') {
        ctx.fillStyle = i % 2 === 0 ? '#c084fc' : '#f43f5e'; ctx.globalAlpha = Math.min(maxOp, p.alpha);
        ctx.fillRect(p.x, p.y, p.size * 1.3, p.size * 0.9);
      } else if (atmo.weatherKind === 'bastion_dust') {
        ctx.fillStyle = '#cbd5e1'; ctx.globalAlpha = Math.min(maxOp * 0.65, p.alpha);
        ctx.fillRect(p.x, p.y, p.size, p.size);
      } else if (atmo.weatherKind === 'voltaic_storm') {
        ctx.strokeStyle = i % 2 === 0 ? '#7dd3fc' : '#c084fc'; ctx.lineWidth = 1.4; ctx.globalAlpha = Math.min(maxOp, p.alpha);
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + p.vx * 0.03, p.y + p.vy * 0.04); ctx.stroke();
      }
    }
  }
  if (atmo.waterLightningFlashSec > 0) {
    const ratio = Math.min(1, atmo.waterLightningFlashSec / 0.22);
    const rad = 115 + (1 - ratio) * 45;
    const grad = ctx.createRadialGradient(atmo.waterLightningX, atmo.waterLightningY, 8, atmo.waterLightningX, atmo.waterLightningY, rad);
    grad.addColorStop(0, `rgba(186, 230, 253, ${(0.34 * ratio).toFixed(3)})`);
    grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(atmo.waterLightningX, atmo.waterLightningY, rad, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

const gradingCache = new Map<string, HTMLCanvasElement>();

function getPrebakedGradingCanvas(gradingId: SubBiomeGradingId): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const cached = gradingCache.get(gradingId);
  if (cached) return cached;
  const c = document.createElement('canvas'); c.width = 256; c.height = 144;
  const gctx = c.getContext('2d');
  if (!gctx) return null;
  const grad = gctx.createRadialGradient(128, 72, 24, 128, 72, 144);
  if (gradingId === 'bastion') { grad.addColorStop(0, 'rgba(148, 163, 184, 0.03)'); grad.addColorStop(1, 'rgba(15, 23, 42, 0.24)'); }
  else if (gradingId === 'foundry') { grad.addColorStop(0, 'rgba(251, 146, 60, 0.05)'); grad.addColorStop(1, 'rgba(67, 20, 7, 0.24)'); }
  else if (gradingId === 'voltaic') { grad.addColorStop(0, 'rgba(56, 189, 248, 0.05)'); grad.addColorStop(1, 'rgba(15, 23, 62, 0.28)'); }
  else { grad.addColorStop(0, 'rgba(192, 38, 211, 0.05)'); grad.addColorStop(1, 'rgba(59, 7, 100, 0.28)'); }
  gctx.fillStyle = grad; gctx.fillRect(0, 0, 256, 144);
  gradingCache.set(gradingId, c);
  return c;
}

/** Pre-baked sub-biome color grading cross-faded over 0.6s (strictly BELOW telegraphs). */
export function drawSubBiomeColorGrading(ctx: CanvasRenderingContext2D, atmo: AtmosphereRuntimeState, viewW: number, viewH: number): void {
  const curImg = getPrebakedGradingCanvas(atmo.gradingId);
  if (!curImg) return;
  const clarityMult = atmo.gradingId === 'crown' && atmo.corruptionClarityTimer > 0 ? 0.28 : 1;
  const riftBoost = atmo.gradingId === 'crown' ? 1 + atmo.riftPressure * 0.08 : 1;
  const baseAlpha = Math.min(0.65, 0.52 * clarityMult * riftBoost);
  ctx.save();
  if (atmo.gradingCrossfadeRemainingSec > 0 && atmo.prevGradingId !== atmo.gradingId) {
    const t = 1 - atmo.gradingCrossfadeRemainingSec / ATMOSPHERE_CONFIG.gradingCrossfadeSec;
    const prevImg = getPrebakedGradingCanvas(atmo.prevGradingId);
    if (prevImg) { ctx.globalAlpha = baseAlpha * (1 - t); ctx.drawImage(prevImg, 0, 0, viewW, viewH); }
    ctx.globalAlpha = baseAlpha * t; ctx.drawImage(curImg, 0, 0, viewW, viewH);
  } else {
    ctx.globalAlpha = baseAlpha; ctx.drawImage(curImg, 0, 0, viewW, viewH);
  }
  ctx.restore();
}

/** 260ms organic directional sector wipe (N/S/E/W) + one-line sector & boss reveal toasts. */
export function drawDirectionalWipeAndToasts(ctx: CanvasRenderingContext2D, atmo: AtmosphereRuntimeState, viewW: number, viewH: number, showToasts: boolean): void {
  ctx.save();
  if (atmo.wipeRemainingSec > 0 && !atmo.reduceMotion) {
    const progress = 1 - atmo.wipeRemainingSec / ATMOSPHERE_CONFIG.sectorWipeDurationSec;
    const alpha = Math.sin(progress * Math.PI) * 0.78;
    const span = 0.42; const pos = -span + progress * (1 + span * 2);
    const isVert = atmo.wipeEdge === 'N' || atmo.wipeEdge === 'S';
    const pNorm = (atmo.wipeEdge === 'N' || atmo.wipeEdge === 'W') ? 1 - pos : pos;
    const grad = isVert
      ? ctx.createLinearGradient(0, (pNorm - span) * viewH, 0, (pNorm + span) * viewH)
      : ctx.createLinearGradient((pNorm - span) * viewW, 0, (pNorm + span) * viewW, 0);
    grad.addColorStop(0, 'rgba(6, 8, 14, 0)');
    grad.addColorStop(0.5, `rgba(6, 8, 14, ${alpha.toFixed(3)})`);
    grad.addColorStop(1, 'rgba(6, 8, 14, 0)');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, viewW, viewH);
  }
  const toastText = atmo.bossRevealToast ?? atmo.wipeToast;
  const toastTimer = atmo.bossRevealToast ? atmo.bossRevealToastTimer : atmo.wipeToastTimer;
  if (showToasts && toastText && toastTimer > 0) {
    const isBoss = Boolean(atmo.bossRevealToast);
    const w = Math.min(360, Math.max(210, toastText.length * 10 + 48));
    const h = 30; const x = (viewW - w) * 0.5; const y = fitInTopStrip(isBoss ? 42 : 44, h, viewH);
    ctx.globalAlpha = Math.min(1, toastTimer / 0.35);
    ctx.fillStyle = 'rgba(7, 9, 15, 0.84)'; ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = isBoss ? '#f59e0b' : '#38bdf8'; ctx.lineWidth = 1.5; ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    ctx.fillStyle = isBoss ? '#fde047' : '#e2e8f0'; ctx.font = 'bold 12px monospace';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(toastText.toUpperCase(), viewW * 0.5, y + h * 0.5);
  }
  ctx.restore();
}
