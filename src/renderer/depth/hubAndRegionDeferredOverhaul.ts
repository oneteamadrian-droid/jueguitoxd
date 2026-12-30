/**
 * Deferred Hub & LDtk World Region Visual Overhaul:
 * - Elevates the City Hub and LDtk World Regions to the dark-commercial deferred PBR standard
 * - Deepened near-black flagstones, beveled plates, recessed glowing conduits, and multi-band AO
 * - Zero-allocation deferred Normal Map hooks (100% opaque RGB) & Emissive Buffer hooks for
 *   both City Hub stations/portals/lamps and LDtk cover/wall/conduit/hazard/gate tiles
 * - Zero-allocation Hub dynamic light pool injector so deferred lighting works from second 1.
 */
import type { BiomePalette } from '../../core/config';
import { getCityHubState, type CityHubState } from '../../core/hub/cityHubState';
import type { World } from '../../core/World';
import {
  REGION_CELL,
  TERRAIN_SURFACE_BY_CODE,
  type TerrainSurfaceFlag,
  type WorldRegionRuntimeState,
  type WorldSectorIR,
} from '../../core/worldRegion/worldRegionTypes';
import { getCampaignActById } from '../../data/campaignActs';
import { ORDER_9_NODE_ID } from '../../data/act1CentinelaData';
import { LOCKER_ACCENT_HEX, UI_ROLE_HEX } from '../../data/visualPalette';
import { getRegionCoverHp } from '../../systems/worldRegionCollision';
import { getActiveWorldRegion, isRegionGateUnlocked } from '../../systems/worldRegionRuntime';
import { drawOrder9PlaqueEmissive } from '../layers/order9PlaqueLayer';
import { MAX_DYNAMIC_LIGHTS, type PooledDynamicLightBuffer } from '../layers/lightingLayer';
import type { DynamicLightCategory } from '../rendererContract';
import { drawMultiBandRectAO } from './allBiomesMaterialBake';
import { DEPTH_25D, hashUnitFloat, hashVisual32 } from './depth25DMetrics';
import { isStoryOwnedNode } from '../../systems/story/storyBeatDriver';

const NORMAL_NEUTRAL = 'rgb(128, 128, 255)';
const NORMAL_SOUTH = 'rgb(128, 230, 165)';
const NORMAL_NORTH = 'rgb(128, 40, 215)';
const NORMAL_LEFT = 'rgb(48, 128, 215)';
const NORMAL_RIGHT = 'rgb(208, 128, 215)';
const NORMAL_SOFT_N = 'rgb(128, 86, 245)';
const NORMAL_SOFT_S = 'rgb(128, 174, 245)';
const NORMAL_SOFT_W = 'rgb(86, 128, 245)';
const NORMAL_SOFT_E = 'rgb(174, 128, 245)';

let cachedHubNormalKey = '';
let cachedHubNormalCanvas: HTMLCanvasElement | null = null;
let cachedRegionNormalKey = '';
let cachedRegionNormalCanvas: HTMLCanvasElement | null = null;

export function clearHubRegionDeferredCaches(): void {
  cachedHubNormalKey = ''; cachedHubNormalCanvas = null;
  cachedRegionNormalKey = ''; cachedRegionNormalCanvas = null;
}

function drawOpaqueVolumeNormal(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, facadeH: number, chamfer = 4): void {
  const capH = Math.max(4, h - facadeH);
  const ch = Math.min(chamfer, Math.floor(w * 0.25));
  ctx.fillStyle = NORMAL_NEUTRAL; ctx.fillRect(x, y, w, capH);
  ctx.fillStyle = NORMAL_NORTH; ctx.fillRect(x, y, w, Math.min(chamfer, capH));
  if (ch >= 1) { ctx.fillStyle = NORMAL_LEFT; ctx.fillRect(x, y, ch, h); ctx.fillStyle = NORMAL_RIGHT; ctx.fillRect(x + w - ch, y, ch, h); }
  if (facadeH > 0) {
    const fy = y + capH; const iw = Math.max(1, w - ch * 2);
    ctx.fillStyle = NORMAL_SOUTH; ctx.fillRect(x + ch, fy, iw, facadeH);
    ctx.fillStyle = NORMAL_NORTH; ctx.fillRect(x + ch, fy - 2, iw, 2);
  }
}

/** Bakes deep dark-commercial flagstones, recessed glowing conduits, monumental parapet & AO for the City Hub. */
export function bakeCitadelPlazaDarkMateriality(ctx: CanvasRenderingContext2D, hub: CityHubState): void {
  const { width, height, wallThickness: wt } = hub;
  const act = getCampaignActById(hub.selectedActId);
  const cx = hub.spawnPoint.x; const cy = hub.spawnPoint.y;
  const innerW = width - wt * 2; const innerH = height - wt * 2;
  const tile = 64;

  ctx.fillStyle = '#06080d'; ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#0b0f17'; ctx.fillRect(wt, wt, innerW, innerH);
  ctx.save(); ctx.beginPath(); ctx.rect(wt, wt, innerW, innerH); ctx.clip();

  for (let sy = wt; sy < height - wt; sy += tile) {
    for (let sx = wt; sx < width - wt; sx += tile) {
      const h = hashVisual32(sx, sy, 771 + hub.evolutionTier);
      const raised = (((sx - wt) / tile + (sy - wt) / tile) & 1) === 1;
      ctx.fillStyle = raised ? '#101622' : '#0a0e16'; ctx.fillRect(sx + 2, sy + 2, tile - 4, tile - 4);
      if ((h & 7) === 0) { ctx.fillStyle = 'rgba(2, 4, 9, 0.34)'; ctx.fillRect(sx + 2, sy + 2, tile - 4, tile - 4); }
      else if ((h & 7) === 2) { ctx.fillStyle = 'rgba(148, 163, 184, 0.045)'; ctx.fillRect(sx + 2, sy + 2, tile - 4, tile - 4); }
      ctx.fillStyle = 'rgba(3, 5, 10, 0.92)'; ctx.fillRect(sx, sy, tile, 3); ctx.fillRect(sx, sy, 3, tile);
      ctx.fillStyle = 'rgba(148, 163, 184, 0.20)'; ctx.fillRect(sx + 3, sy + 3, tile - 5, 1.2); ctx.fillRect(sx + 3, sy + 3, 1.2, tile - 5);
    }
  }
  for (let i = 0; i < 6; i++) {
    const mx = wt + hashUnitFloat(4411, i * 7 + 1) * innerW; const my = wt + hashUnitFloat(4411, i * 11 + 3) * innerH;
    const mr = 160 + hashUnitFloat(4411, i * 13 + 5) * 140;
    const rg = ctx.createRadialGradient(mx, my, 12, mx, my, mr);
    rg.addColorStop(0, 'rgba(2, 4, 9, 0.34)'); rg.addColorStop(1, 'rgba(2, 4, 9, 0)');
    ctx.fillStyle = rg; ctx.fillRect(mx - mr, my - mr, mr * 2, mr * 2);
  }
  for (let i = 0; i < hub.stations.length; i++) {
    const st = hub.stations[i];
    ctx.strokeStyle = '#04060b'; ctx.lineWidth = 9;
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(st.x, st.y); ctx.stroke();
    ctx.strokeStyle = st.id === 'expedition_portal' ? act.accentColor : st.accentColor;
    ctx.globalAlpha = 0.42; ctx.lineWidth = 2.2; ctx.stroke(); ctx.globalAlpha = 1;
  }
  ctx.fillStyle = '#070a11'; ctx.beginPath(); ctx.arc(cx, cy, 92, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = hub.evolutionTier >= 2 ? 'rgba(251, 191, 36, 0.52)' : 'rgba(125, 211, 252, 0.34)';
  ctx.lineWidth = 2.2; ctx.beginPath(); ctx.arc(cx, cy, 88, 0, Math.PI * 2); ctx.arc(cx, cy, 134, 0, Math.PI * 2); ctx.stroke();

  const nAO = ctx.createLinearGradient(0, wt, 0, wt + 46);
  nAO.addColorStop(0, 'rgba(2, 4, 9, 0.84)'); nAO.addColorStop(0.5, 'rgba(2, 4, 9, 0.36)'); nAO.addColorStop(1, 'rgba(2, 4, 9, 0)');
  ctx.fillStyle = nAO; ctx.fillRect(wt, wt, innerW, 46);
  const wAO = ctx.createLinearGradient(wt, 0, wt + 30, 0); wAO.addColorStop(0, 'rgba(2, 4, 9, 0.68)'); wAO.addColorStop(1, 'rgba(2, 4, 9, 0)');
  ctx.fillStyle = wAO; ctx.fillRect(wt, wt, 30, innerH);
  const eAO = ctx.createLinearGradient(width - wt, 0, width - wt - 30, 0); eAO.addColorStop(0, 'rgba(2, 4, 9, 0.64)'); eAO.addColorStop(1, 'rgba(2, 4, 9, 0)');
  ctx.fillStyle = eAO; ctx.fillRect(width - wt - 30, wt, 30, innerH);
  const sAO = ctx.createLinearGradient(0, height - wt, 0, height - wt - 28); sAO.addColorStop(0, 'rgba(2, 4, 9, 0.64)'); sAO.addColorStop(1, 'rgba(2, 4, 9, 0)');
  ctx.fillStyle = sAO; ctx.fillRect(wt, height - wt - 28, innerW, 28);

  for (let i = 0; i < hub.obstacles.length; i++) {
    const ob = hub.obstacles[i]; drawMultiBandRectAO(ctx, ob.x, ob.y, ob.w, ob.h, 28, 0.72, '2, 4, 9');
  }
  for (let i = 0; i < hub.stations.length; i++) {
    const st = hub.stations[i]; drawMultiBandRectAO(ctx, st.x - st.radius, st.y - st.radius * 0.6, st.radius * 2, st.radius * 1.2, 24, 0.62, '2, 4, 9');
  }
  ctx.restore();

  const parapetH = Math.max(18, Math.round(wt * 0.46));
  const facadeH = wt - parapetH;
  ctx.fillStyle = '#090c14';
  ctx.fillRect(0, 0, width, wt); ctx.fillRect(0, height - wt, width, wt); ctx.fillRect(0, 0, wt, height); ctx.fillRect(width - wt, 0, wt, height);
  ctx.fillStyle = '#182030';
  ctx.fillRect(0, 0, width, parapetH); ctx.fillRect(0, height - wt + 4, width, wt - 4); ctx.fillRect(0, 0, wt - 6, height); ctx.fillRect(width - wt + 6, 0, wt - 6, height);

  const fg = ctx.createLinearGradient(0, parapetH, 0, wt);
  fg.addColorStop(0, '#101725'); fg.addColorStop(0.5, '#080c14'); fg.addColorStop(1, '#03050a');
  ctx.fillStyle = fg; ctx.fillRect(wt - 6, parapetH, innerW + 12, facadeH);
  for (let ax = wt + 88; ax < width - wt - 60; ax += 132) {
    ctx.fillStyle = '#05070c'; ctx.beginPath(); ctx.arc(ax, wt - 2, 22, Math.PI, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fbbf24'; ctx.fillRect(ax - 5, parapetH + 5, 10, 3);
    ctx.fillStyle = '#fef08a'; ctx.fillRect(ax - 2.5, parapetH + 5.6, 5, 1.8);
  }
  ctx.fillStyle = 'rgba(125, 211, 252, 0.62)'; ctx.fillRect(wt - 6, parapetH - 1.5, innerW + 12, 1.6);
  ctx.fillStyle = act.accentColor; ctx.globalAlpha = 0.85; ctx.fillRect(cx - 180, parapetH - 4, 360, 3); ctx.globalAlpha = 1;
  ctx.fillStyle = 'rgba(2, 4, 9, 0.9)'; ctx.fillRect(wt, wt - 1, innerW, 2);
}

/** Sculpted 2.5D Citadel column with stepped plinth, chamfered cap & ember sconce (zero INK box). */
export function drawSculptedHubColumn25D(
  ctx: CanvasRenderingContext2D, ob: { x: number; y: number; w: number; h: number }, occluded: boolean, clock: number,
): void {
  const extrudeH = DEPTH_25D.hubColumnExtrudeH;
  const topY = ob.y - extrudeH; const facadeTop = ob.y + ob.h - extrudeH;
  ctx.save();
  ctx.fillStyle = 'rgba(2, 4, 9, 0.62)'; ctx.fillRect(ob.x - 4, ob.y + ob.h - 5, ob.w + 16, 13);
  if (occluded) ctx.globalAlpha = DEPTH_25D.occlusionAlpha;
  ctx.fillStyle = '#090d16'; ctx.fillRect(ob.x - 3, ob.y + ob.h - 6, ob.w + 6, 6);
  const fg = ctx.createLinearGradient(0, facadeTop, 0, ob.y + ob.h);
  fg.addColorStop(0, '#131b2b'); fg.addColorStop(0.55, '#080c14'); fg.addColorStop(1, '#03050a');
  ctx.fillStyle = fg; ctx.fillRect(ob.x, facadeTop, ob.w, extrudeH);
  ctx.fillStyle = '#1b2436'; ctx.fillRect(ob.x, topY, ob.w, ob.h);
  ctx.fillStyle = '#121826'; ctx.fillRect(ob.x + 4, topY + 4, ob.w - 8, ob.h - 8);

  const flame = Math.sin(clock * 9 + ob.x * 0.04) * 1.6;
  const bx = ob.x + ob.w * 0.5; const by = facadeTop + extrudeH * 0.48;
  ctx.fillStyle = '#ea580c'; ctx.beginPath(); ctx.arc(bx, by, 5.4 + flame * 0.25, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fef08a'; ctx.fillRect(bx - 2, by - 2, 4, 4);
  ctx.fillStyle = 'rgba(125, 211, 252, 0.65)'; ctx.fillRect(ob.x, topY, ob.w, 1.5); ctx.fillRect(ob.x, facadeTop - 1.5, ob.w, 1.5);
  ctx.fillStyle = 'rgba(2, 4, 9, 0.9)'; ctx.fillRect(ob.x + ob.w - 1.5, topY, 1.5, ob.h + extrudeH);
  ctx.restore();
}

/** Zero-allocation Hub dynamic light pool writer so Hub casts deferred specular/Fresnel light from second 1. */
export function collectHubDynamicLightsPooled(hub: CityHubState, pulseClock: number, pool: PooledDynamicLightBuffer): number {
  const act = getCampaignActById(hub.selectedActId);
  let count = 0;
  const push = (x: number, y: number, radius: number, color: string, alpha: number, priority: number, category: DynamicLightCategory): void => {
    if (count >= MAX_DYNAMIC_LIGHTS) return;
    const s = pool.slots[count++];
    s.x = x; s.y = y; s.radius = radius; s.color = color; s.alpha = alpha; s.priority = priority; s.category = category;
  };
  for (let i = 0; i < hub.lights.length; i++) {
    const l = hub.lights[i];
    const flick = 1 + Math.sin(pulseClock * 5.2 + i * 1.9) * 0.05;
    push(l.x, l.y, l.radius * 1.15 * flick, i === 0 ? act.accentColor : l.color, Math.min(0.32, l.intensity * 0.55), 55 - i, i === 0 ? 'portal' : 'station');
  }
  for (let i = 0; i < hub.obstacles.length; i++) {
    const ob = hub.obstacles[i];
    const flick = 1 + Math.sin(pulseClock * 8.4 + i * 2.3) * 0.07;
    push(ob.x + ob.w * 0.5, ob.y + ob.h * 0.5, 165 * flick, '#fb923c', 0.22, 40 - i, 'brazier');
  }
  pool.count = count;
  return count;
}

/** Deepened dark-commercial LDtk tile renderer (flagstones, ember fissures, 2.5D walls/cover/conduits). */
export function drawWorldRegionDarkTile(
  ctx: CanvasRenderingContext2D, col: number, row: number, x: number, y: number, ts: number,
  surf: TerrainSurfaceFlag, rawCell: number, coverHp: number, secretHits: number, _palette: BiomePalette, pulseClock: number,
): void {
  const raised = ((col + row) & 1) === 0;
  ctx.fillStyle = surf === 'embers' ? (raised ? '#120808' : '#190b0a') : surf === 'shallow_water' ? (raised ? '#071420' : '#0b1e2e') : raised ? '#0b0f17' : '#101622';
  ctx.fillRect(x, y, ts, ts);
  ctx.fillStyle = 'rgba(3, 5, 10, 0.88)'; ctx.fillRect(x, y, ts, 2); ctx.fillRect(x, y, 2, ts);
  ctx.fillStyle = 'rgba(148, 163, 184, 0.14)'; ctx.fillRect(x + 2, y + 2, ts - 4, 1); ctx.fillRect(x + 2, y + 2, 1, ts - 4);

  if (surf === 'embers') {
    const glow = 0.58 + 0.24 * Math.sin(pulseClock * 3.5 + col + row);
    ctx.fillStyle = `rgba(234, 88, 12, ${glow.toFixed(2)})`; ctx.fillRect(x + 10, y + 28, ts - 20, 4);
    ctx.fillStyle = '#fde047'; ctx.fillRect(x + 16, y + 29.2, ts - 32, 1.6);
  } else if (surf === 'shallow_water') {
    ctx.fillStyle = 'rgba(125, 211, 252, 0.24)'; ctx.fillRect(x + 10 + Math.sin(pulseClock * 2.6 + col * 0.9) * 3, y + 22, ts - 22, 2);
  }

  if (rawCell === REGION_CELL.WALL || (rawCell === REGION_CELL.SECRET_WALL && secretHits < 3)) {
    const faceH = Math.round(ts * 0.34);
    ctx.fillStyle = '#182030'; ctx.fillRect(x, y, ts, ts - faceH);
    ctx.fillStyle = '#111724'; ctx.fillRect(x + 4, y + 4, ts - 8, ts - faceH - 8);
    ctx.fillStyle = '#070a11'; ctx.fillRect(x, y + ts - faceH, ts, faceH);
    ctx.fillStyle = '#1e293b'; ctx.fillRect(x + 12, y + ts - faceH + 1, 4, faceH - 2); ctx.fillRect(x + ts - 16, y + ts - faceH + 1, 4, faceH - 2);
    ctx.fillStyle = 'rgba(125, 211, 252, 0.58)'; ctx.fillRect(x, y + ts - faceH - 1.5, ts, 1.5);
    if (rawCell === REGION_CELL.SECRET_WALL) {
      ctx.strokeStyle = secretHits > 0 ? '#fde047' : 'rgba(251, 191, 36, 0.42)'; ctx.lineWidth = secretHits > 0 ? 2 : 1.3;
      ctx.beginPath(); ctx.moveTo(x + 14, y + 10); ctx.lineTo(x + 30, y + 28); ctx.lineTo(x + 24, y + 44); ctx.moveTo(x + 30, y + 28); ctx.lineTo(x + 48, y + 36); ctx.stroke();
    }
  } else if (rawCell === REGION_CELL.SECRET_WALL) {
    ctx.fillStyle = 'rgba(253, 224, 71, 0.16)'; ctx.fillRect(x + 6, y + 6, ts - 12, ts - 12);
    ctx.fillStyle = '#1a1f2b'; ctx.fillRect(x + 10, y + 12, 14, 9); ctx.fillRect(x + 38, y + 40, 16, 11);
  } else if (rawCell === REGION_CELL.PIT) {
    ctx.fillStyle = '#030408'; ctx.fillRect(x + 2, y + 2, ts - 4, ts - 4);
    ctx.fillStyle = 'rgba(244, 63, 94, 0.42)'; ctx.fillRect(x + 3, y + 3, ts - 6, 2); ctx.fillRect(x + 3, y + ts - 5, ts - 6, 2);
  } else if (rawCell === REGION_CELL.BRIDGE) {
    ctx.fillStyle = '#1a2230'; ctx.fillRect(x + 2, y + 2, ts - 4, ts - 4);
    ctx.fillStyle = '#253042'; ctx.fillRect(x + 6, y + 6, ts - 12, ts - 12);
    ctx.fillStyle = 'rgba(148, 163, 184, 0.45)'; ctx.fillRect(x + 3, y + 3, ts - 6, 1.5);
  } else if (rawCell === REGION_CELL.COVER) {
    if (coverHp === 0) {
      ctx.fillStyle = 'rgba(30, 36, 48, 0.65)'; ctx.fillRect(x + 12, y + 18, 16, 10); ctx.fillRect(x + 34, y + 36, 18, 12);
    } else {
      ctx.fillStyle = 'rgba(2, 4, 9, 0.62)'; ctx.fillRect(x + 4, y + ts - 10, ts - 4, 12);
      ctx.fillStyle = coverHp === 1 ? '#291512' : '#1b2230'; ctx.fillRect(x + 6, y + 6, ts - 12, ts - 22);
      ctx.fillStyle = '#090d16'; ctx.fillRect(x + 6, y + ts - 16, ts - 12, 12);
      ctx.fillStyle = coverHp === 1 ? '#fb923c' : 'rgba(148, 163, 184, 0.55)'; ctx.fillRect(x + 6, y + 6, ts - 12, 1.6); ctx.fillRect(x + 6, y + ts - 16, ts - 12, 1.5);
      if (coverHp === 1) {
        ctx.strokeStyle = '#fde047'; ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.moveTo(x + 14, y + 12); ctx.lineTo(x + 32, y + 32); ctx.lineTo(x + 48, y + 20); ctx.stroke();
      }
    }
  } else if (rawCell === REGION_CELL.VOLTAIC_CONDUIT) {
    ctx.fillStyle = '#060c14'; ctx.fillRect(x + 4, y + 4, ts - 8, ts - 8);
    ctx.fillStyle = '#38bdf8'; ctx.fillRect(x + 10, y + ts * 0.5 - 3, ts - 20, 6);
    ctx.fillStyle = '#e0f2fe'; ctx.fillRect(x + 14, y + ts * 0.5 - 1.2, ts - 28, 2.4);
  } else if (rawCell === REGION_CELL.PHASE_GATE) {
    ctx.fillStyle = '#0d071a'; ctx.fillRect(x + 4, y + 4, ts - 8, ts - 8);
    ctx.fillStyle = '#a855f7'; ctx.fillRect(x + 6, y + 6, 9, 9); ctx.fillRect(x + ts - 15, y + ts - 15, 9, 9);
    ctx.fillStyle = '#fde68a'; ctx.fillRect(x + 8, y + 8, 5, 5); ctx.fillRect(x + ts - 13, y + ts - 13, 5, 5);
  }
}

/** Stamps grounded contact AO southward from LDtk walls & intact cover tiles onto adjacent floor cells. */
export function drawWorldRegionContactAO(ctx: CanvasRenderingContext2D, sector: WorldSectorIR, state: WorldRegionRuntimeState): void {
  const ts = sector.tileSize;
  ctx.fillStyle = 'rgba(2, 4, 9, 0.52)';
  for (let row = 0; row < sector.rows - 1; row++) {
    for (let col = 0; col < sector.cols; col++) {
      const cell = sector.collisionGrid[row * sector.cols + col];
      const below = sector.collisionGrid[(row + 1) * sector.cols + col];
      if (below === REGION_CELL.WALL || below === REGION_CELL.PIT) continue;
      if (cell === REGION_CELL.WALL || (cell === REGION_CELL.COVER && getRegionCoverHp(sector, state, col, row) > 0)) {
        ctx.fillRect(col * ts, (row + 1) * ts, ts, 16);
      }
    }
  }
}

/** Bakes 100% opaque tangent-space normal map for the City Hub (flagstones, conduits, columns, stations). */
export function bakeHubNormalMapToContext(ctx: CanvasRenderingContext2D, hub: CityHubState): void {
  const { width, height, wallThickness: wt } = hub;
  const tile = 64;
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  ctx.fillStyle = NORMAL_NEUTRAL; ctx.fillRect(0, 0, width, height);
  for (let x = wt; x < width - wt; x += tile) { ctx.fillStyle = NORMAL_SOFT_W; ctx.fillRect(x, wt, 2, height - wt * 2); ctx.fillStyle = NORMAL_SOFT_E; ctx.fillRect(x + 2, wt, 2, height - wt * 2); }
  for (let y = wt; y < height - wt; y += tile) { ctx.fillStyle = NORMAL_SOFT_N; ctx.fillRect(wt, y, width - wt * 2, 2); ctx.fillStyle = NORMAL_SOFT_S; ctx.fillRect(wt, y + 2, width - wt * 2, 2); }

  const parapetH = Math.max(18, Math.round(wt * 0.46));
  ctx.fillStyle = NORMAL_NORTH; ctx.fillRect(wt - 6, parapetH - 3, width - wt * 2 + 12, 3);
  ctx.fillStyle = NORMAL_SOUTH; ctx.fillRect(wt - 6, parapetH, width - wt * 2 + 12, wt - parapetH);
  ctx.fillStyle = NORMAL_RIGHT; ctx.fillRect(wt - 6, wt, 6, height - wt * 2);
  ctx.fillStyle = NORMAL_LEFT; ctx.fillRect(width - wt, wt, 6, height - wt * 2);
  for (let i = 0; i < hub.obstacles.length; i++) {
    const ob = hub.obstacles[i];
    drawOpaqueVolumeNormal(ctx, ob.x, ob.y - DEPTH_25D.hubColumnExtrudeH, ob.w, ob.h + DEPTH_25D.hubColumnExtrudeH, DEPTH_25D.hubColumnExtrudeH, 4);
  }
  for (let i = 0; i < hub.stations.length; i++) {
    const st = hub.stations[i];
    drawOpaqueVolumeNormal(ctx, st.x - st.radius, st.y - st.radius - 14, st.radius * 2, st.radius * 1.65 + 14, 22, 5);
  }
}

/** Stamps cached Hub opaque Normal Map into `ctx` (zero per-frame allocs). */
export function renderHubNormalPass(ctx: CanvasRenderingContext2D, world: World): boolean {
  const hub = getCityHubState(world);
  if (!hub) return false;
  const key = `${hub.width}x${hub.height}:${hub.stations.length}:${hub.obstacles.length}`;
  if (typeof document !== 'undefined') {
    if (cachedHubNormalKey !== key || !cachedHubNormalCanvas) {
      const c = document.createElement('canvas'); c.width = hub.width; c.height = hub.height;
      const octx = c.getContext('2d');
      if (octx) { bakeHubNormalMapToContext(octx, hub); cachedHubNormalCanvas = c; cachedHubNormalKey = key; }
    }
    if (cachedHubNormalCanvas) { ctx.drawImage(cachedHubNormalCanvas, 0, 0); return true; }
  }
  bakeHubNormalMapToContext(ctx, hub);
  return true;
}

/** Bakes static LDtk sector flagstone/wall/conduit normals + stamps live intact COVER normals (100% opaque RGB). */
export function renderWorldRegionNormalPass(ctx: CanvasRenderingContext2D, world: World): boolean {
  const active = getActiveWorldRegion(world);
  if (!active) return false;
  const { sector, state } = active;
  const ts = sector.tileSize;
  const key = `${sector.id}:${sector.cols}x${sector.rows}:${ts}`;

  const bakeStatic = (tctx: CanvasRenderingContext2D): void => {
    const w = sector.cols * ts; const h = sector.rows * ts;
    tctx.globalCompositeOperation = 'source-over'; tctx.globalAlpha = 1;
    tctx.fillStyle = NORMAL_NEUTRAL; tctx.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += ts) { tctx.fillStyle = NORMAL_SOFT_W; tctx.fillRect(x, 0, 2, h); tctx.fillStyle = NORMAL_SOFT_E; tctx.fillRect(x + 2, 0, 2, h); }
    for (let y = 0; y < h; y += ts) { tctx.fillStyle = NORMAL_SOFT_N; tctx.fillRect(0, y, w, 2); tctx.fillStyle = NORMAL_SOFT_S; tctx.fillRect(0, y + 2, w, 2); }
    const faceH = Math.round(ts * 0.34);
    for (let row = 0; row < sector.rows; row++) {
      for (let col = 0; col < sector.cols; col++) {
        const cell = sector.collisionGrid[row * sector.cols + col];
        const tx = col * ts; const ty = row * ts;
        if (cell === REGION_CELL.WALL || cell === REGION_CELL.SECRET_WALL) drawOpaqueVolumeNormal(tctx, tx, ty, ts, ts, faceH, 4);
        else if (cell === REGION_CELL.VOLTAIC_CONDUIT || cell === REGION_CELL.PHASE_GATE) {
          tctx.fillStyle = NORMAL_SOUTH; tctx.fillRect(tx + 4, ty + 4, ts - 8, 4);
          tctx.fillStyle = NORMAL_NORTH; tctx.fillRect(tx + 4, ty + ts - 8, ts - 8, 4);
        }
      }
    }
  };
  if (typeof document !== 'undefined') {
    if (cachedRegionNormalKey !== key || !cachedRegionNormalCanvas) {
      const c = document.createElement('canvas'); c.width = sector.cols * ts; c.height = sector.rows * ts;
      const octx = c.getContext('2d');
      if (octx) { bakeStatic(octx); cachedRegionNormalCanvas = c; cachedRegionNormalKey = key; }
    }
    if (cachedRegionNormalCanvas) ctx.drawImage(cachedRegionNormalCanvas, 0, 0);
  } else bakeStatic(ctx);

  for (let row = 0; row < sector.rows; row++) {
    for (let col = 0; col < sector.cols; col++) {
      if (sector.collisionGrid[row * sector.cols + col] !== REGION_CELL.COVER) continue;
      if (getRegionCoverHp(sector, state, col, row) <= 0) continue;
      drawOpaqueVolumeNormal(ctx, col * ts + 6, row * ts + 6, ts - 12, ts - 10, 12, 3);
    }
  }
  return true;
}

/** Renders Hub emissive portals, Forge furnace, Sanctuary/Contracts runes, lamps & conduits into Emissive Buffer. */
export function renderHubEmissivePass(ctx: CanvasRenderingContext2D, world: World, timeSec: number): boolean {
  const hub = getCityHubState(world);
  if (!hub) return false;
  const act = getCampaignActById(hub.selectedActId);
  const pulse = 0.72 + 0.28 * Math.sin(timeSec * 3.4);
  ctx.save(); ctx.globalCompositeOperation = 'lighter';

  for (let i = 0; i < hub.stations.length; i++) {
    const st = hub.stations[i];
    ctx.strokeStyle = st.id === 'expedition_portal' ? act.accentColor : st.accentColor;
    ctx.globalAlpha = 0.34; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(hub.spawnPoint.x, hub.spawnPoint.y); ctx.lineTo(st.x, st.y); ctx.stroke();

    if (st.id === 'expedition_portal') {
      ctx.fillStyle = act.accentColor; ctx.globalAlpha = 0.85 * pulse; ctx.beginPath(); ctx.arc(st.x, st.y - 6, st.radius * 0.78, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e0f2fe'; ctx.globalAlpha = 0.72; ctx.beginPath(); ctx.arc(st.x, st.y - 6, st.radius * 0.32, 0, Math.PI * 2); ctx.fill();
    } else if (st.id === 'blacksmith_forge') {
      ctx.fillStyle = '#ea580c'; ctx.globalAlpha = 0.92; ctx.fillRect(st.x - 22, st.y - 28, 44, 20);
      ctx.fillStyle = '#fef08a'; ctx.globalAlpha = 0.95; ctx.fillRect(st.x - 11, st.y - 22, 22, 10);
    } else if (st.id === 'cartographer_table') {
      ctx.fillStyle = '#38bdf8'; ctx.globalAlpha = 0.75; ctx.fillRect(st.x - 26, st.y - 26, 52, 18);
    } else if (st.id === 'contract_board') {
      ctx.fillStyle = '#fbbf24'; ctx.globalAlpha = 0.7; ctx.fillRect(st.x - 24, st.y - 34, 48, 22);
    } else if (st.id === 'name_wall') {
      ctx.fillStyle = UI_ROLE_HEX; ctx.globalAlpha = 0.36; ctx.fillRect(st.x - 36, st.y - 54, 72, 3);
    } else if (st.id === 'locker') {
      ctx.fillStyle = LOCKER_ACCENT_HEX; ctx.globalAlpha = 0.34; ctx.fillRect(st.x - 11, st.y - 53, 22, 3);
    } else {
      ctx.fillStyle = hub.dummy.shield > 0 ? '#38bdf8' : '#f43f5e'; ctx.globalAlpha = 0.78;
      ctx.beginPath(); ctx.arc(st.x, st.y - 10, 12, 0, Math.PI * 2); ctx.fill();
    }
  }
  for (let i = 0; i < hub.obstacles.length; i++) {
    const ob = hub.obstacles[i];
    ctx.fillStyle = '#f97316'; ctx.globalAlpha = 0.9; ctx.beginPath(); ctx.arc(ob.x + ob.w * 0.5, ob.y + ob.h * 0.45, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fef08a'; ctx.globalAlpha = 0.88; ctx.fillRect(ob.x + ob.w * 0.5 - 2.5, ob.y + ob.h * 0.45 - 2.5, 5, 5);
  }
  const parapetH = Math.max(18, Math.round(hub.wallThickness * 0.46));
  for (let ax = hub.wallThickness + 88; ax < hub.width - hub.wallThickness - 60; ax += 132) {
    ctx.fillStyle = '#fbbf24'; ctx.globalAlpha = 0.84; ctx.fillRect(ax - 6, parapetH + 4, 12, 4.5);
  }
  ctx.restore();
  return true;
}

/** Renders LDtk voltaic/phase conduits, ember tiles, sector gates, switches, interactables & torches into Emissive Buffer. */
export function renderWorldRegionEmissivePass(ctx: CanvasRenderingContext2D, world: World, timeSec: number): boolean {
  const active = getActiveWorldRegion(world);
  if (!active) return false;
  const { sector, state } = active;
  const ts = sector.tileSize;
  const pulse = 0.75 + 0.25 * Math.sin(timeSec * 4.2);
  ctx.save(); ctx.globalCompositeOperation = 'lighter';

  for (let row = 0; row < sector.rows; row++) {
    for (let col = 0; col < sector.cols; col++) {
      const idx = row * sector.cols + col;
      const x = col * ts; const y = row * ts;
      const surf = TERRAIN_SURFACE_BY_CODE[sector.terrainSurfaceGrid[idx]] ?? 'stone';
      const cell = sector.collisionGrid[idx];
      if (surf === 'embers') {
        ctx.fillStyle = '#ea580c'; ctx.globalAlpha = 0.65; ctx.fillRect(x + 10, y + 28, ts - 20, 4.5);
        ctx.fillStyle = '#fde047'; ctx.globalAlpha = 0.72; ctx.fillRect(x + 16, y + 29, ts - 32, 2);
      }
      if (cell === REGION_CELL.VOLTAIC_CONDUIT) {
        ctx.fillStyle = '#38bdf8'; ctx.globalAlpha = 0.85 * pulse; ctx.fillRect(x + 8, y + ts * 0.5 - 3.5, ts - 16, 7);
        ctx.fillStyle = '#e0f2fe'; ctx.globalAlpha = 0.8; ctx.fillRect(x + 14, y + ts * 0.5 - 1.5, ts - 28, 3);
      } else if (cell === REGION_CELL.PHASE_GATE) {
        ctx.fillStyle = '#a855f7'; ctx.globalAlpha = 0.88; ctx.fillRect(x + 6, y + 6, 10, 10); ctx.fillRect(x + ts - 16, y + ts - 16, 10, 10);
      } else if (cell === REGION_CELL.COVER && getRegionCoverHp(sector, state, col, row) === 1) {
        ctx.fillStyle = '#fb923c'; ctx.globalAlpha = 0.75; ctx.fillRect(x + 18, y + 18, ts - 36, 4);
      }
    }
  }
  for (let i = 0; i < sector.gates.length; i++) {
    const g = sector.gates[i]; const open = isRegionGateUnlocked(state, g.lockKey);
    ctx.fillStyle = open ? '#38bdf8' : '#ef4444'; ctx.globalAlpha = open ? 0.78 * pulse : 0.65;
    ctx.fillRect(g.x + 3, g.y + 3, Math.max(4, g.width - 6), Math.max(4, g.height - 6));
  }
  for (let i = 0; i < sector.switches.length; i++) {
    const sw = sector.switches[i];
    ctx.fillStyle = state.unlockedShortcuts.includes(sw.unlocksGateKey) ? '#34d399' : '#fbbf24'; ctx.globalAlpha = 0.85;
    ctx.beginPath(); ctx.arc(sw.x, sw.y, 10, 0, Math.PI * 2); ctx.fill();
  }
  for (let i = 0; i < sector.interactables.length; i++) {
    const n = sector.interactables[i];
    if (n.nodeId === ORDER_9_NODE_ID) { drawOrder9PlaqueEmissive(ctx, n); continue; }
    if (isStoryOwnedNode(world, n.nodeId)) continue;
    ctx.fillStyle = n.nodeKind === 'camp_forge' ? '#fb923c' : n.nodeKind === 'reactive_event' ? '#c084fc' : '#38bdf8'; ctx.globalAlpha = 0.82;
    ctx.beginPath(); ctx.arc(n.x, n.y, Math.max(10, n.radius * 0.45), 0, Math.PI * 2); ctx.fill();
  }
  for (let i = 0; i < sector.lights.length; i++) {
    const l = sector.lights[i];
    ctx.fillStyle = l.color; ctx.globalAlpha = 0.92; ctx.beginPath(); ctx.arc(l.x, l.y, 7.5, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  return true;
}
