/**
 * Deferred Hub & LDtk World Region Visual Overhaul:
 * - Elevates the City Hub and LDtk World Regions to the dark-commercial deferred PBR standard
 * - Deepened near-black flagstones, beveled plates, recessed glowing conduits, and multi-band AO
 * - Zero-allocation deferred Normal Map hooks (100% opaque RGB) & Emissive Buffer hooks for
 *   both City Hub stations/portals/lamps and LDtk cover/wall/conduit/hazard/gate tiles
 * - Zero-allocation Hub dynamic light pool injector so deferred lighting works from second 1.
 */
import { clearRoomChannels, getRoomChannel, paintRoom } from '../regionArt/yardBake';
import { getCityHubState, type CityHubState } from '../../core/hub/cityHubState';
import type { World } from '../../core/World';
import { getCampaignActById } from '../../data/campaignActs';
import { ORDER_9_NODE_ID } from '../../data/act1CentinelaData';
import { LOCKER_ACCENT_HEX, UI_ROLE_HEX } from '../../data/visualPalette';
import { getActiveWorldRegion } from '../../systems/worldRegionRuntime';
import { drawOrder9PlaqueEmissive } from '../layers/order9PlaqueLayer';
import { MAX_DYNAMIC_LIGHTS, type PooledDynamicLightBuffer } from '../layers/lightingLayer';
import type { DynamicLightCategory } from '../rendererContract';
import { drawMultiBandRectAO } from './allBiomesMaterialBake';
import { DEPTH_25D, hashUnitFloat, hashVisual32 } from './depth25DMetrics';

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

export function clearHubRegionDeferredCaches(): void {
  cachedHubNormalKey = ''; cachedHubNormalCanvas = null;
  clearRoomChannels();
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

/** Relief of the active room of the connected maps (100% opaque RGB). Cover brings its own from the atlas. */
export function renderWorldRegionNormalPass(ctx: CanvasRenderingContext2D, world: World): boolean {
  const active = getActiveWorldRegion(world);
  if (!active) return false;
  const normals = getRoomChannel(active.sector, active.state, 'normal');
  if (normals) ctx.drawImage(normals, 0, 0);
  else paintRoom(ctx, active.sector, 'normal', active.state);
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

/** Molten metal, embers, live rails and the engraved plate give their own light. */
export function renderWorldRegionEmissivePass(ctx: CanvasRenderingContext2D, world: World, timeSec: number): boolean {
  const active = getActiveWorldRegion(world);
  if (!active) return false;
  const { sector, state } = active;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const glow = getRoomChannel(sector, state, 'glow');
  if (glow) {
    ctx.globalAlpha = 0.72 + 0.14 * Math.sin(timeSec * 1.7);
    ctx.drawImage(glow, 0, 0);
  }
  ctx.globalAlpha = 1;
  // Doors, levers, lamps and objects bring their own light from their pictures
  const plate = sector.interactables.find((n) => n.nodeId === ORDER_9_NODE_ID);
  if (plate) drawOrder9PlaqueEmissive(ctx, plate);
  ctx.restore();
  return true;
}
