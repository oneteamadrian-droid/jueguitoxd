/**
 * Deferred Hub & LDtk World Region Visual Overhaul:
 * - Elevates the City Hub and LDtk World Regions to the dark-commercial deferred PBR standard
 * - Deepened near-black flagstones, beveled plates, recessed glowing conduits, and multi-band AO
 * - Zero-allocation deferred Normal Map hooks (100% opaque RGB) & Emissive Buffer hooks for
 *   both City Hub stations/portals/lamps and LDtk cover/wall/conduit/hazard/gate tiles
 * - Zero-allocation Hub dynamic light pool injector so deferred lighting works from second 1.
 */
import { paintHub, portholesOf } from '../regionArt/hubGround';
import { getFurnaceFate } from '../../systems/furnace';
import { hubLightsFor, hubWindowGlow } from './hubFurnaceLight';
import { clearRoomChannels, getRoomChannel, paintRoom } from '../regionArt/yardBake';
import { getCityHubState, type CityHubState } from '../../core/hub/cityHubState';
import type { World } from '../../core/World';
import { getCampaignActById } from '../../data/campaignActs';
import { ORDER_9_NODE_ID } from '../../data/act1CentinelaData';
import { LOCKER_ACCENT_HEX, PROP_GLOW_HEX, UI_ROLE_HEX } from '../../data/visualPalette';
import { getActiveWorldRegion } from '../../systems/worldRegionRuntime';
import { drawOrder9PlaqueEmissive } from '../layers/order9PlaqueLayer';
import { MAX_DYNAMIC_LIGHTS, type PooledDynamicLightBuffer } from '../layers/lightingLayer';
import type { DynamicLightCategory } from '../rendererContract';
import { DEPTH_25D } from './depth25DMetrics';

const NORMAL_NEUTRAL = 'rgb(128, 128, 255)';
const NORMAL_SOUTH = 'rgb(128, 230, 165)';
const NORMAL_NORTH = 'rgb(128, 40, 215)';
const NORMAL_LEFT = 'rgb(48, 128, 215)';
const NORMAL_RIGHT = 'rgb(208, 128, 215)';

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

/** Zero-allocation Hub dynamic light pool writer so Hub casts deferred specular/Fresnel light from second 1. */
export function collectHubDynamicLightsPooled(hub: CityHubState, pulseClock: number, pool: PooledDynamicLightBuffer): number {
  const act = getCampaignActById(hub.selectedActId);
  let count = 0;
  const push = (x: number, y: number, radius: number, color: string, alpha: number, priority: number, category: DynamicLightCategory): void => {
    if (count >= MAX_DYNAMIC_LIGHTS) return;
    const s = pool.slots[count++];
    s.x = x; s.y = y; s.radius = radius; s.color = color; s.alpha = alpha; s.priority = priority; s.category = category;
  };
  const lights = hubLightsFor(hub, getFurnaceFate());
  for (let i = 0; i < lights.length; i++) {
    const l = lights[i];
    if (l.intensity <= 0) continue;
    const flick = 1 + Math.sin(pulseClock * 5.2 + i * 1.9) * 0.05;
    push(l.x, l.y, l.radius * 1.15 * flick, i === 0 ? act.accentColor : l.color, Math.min(0.32, l.intensity * 0.55), 55 - i, i === 0 ? 'portal' : 'station');
  }
  for (let i = 0; i < hub.obstacles.length; i++) {
    const ob = hub.obstacles[i];
    const flick = 1 + Math.sin(pulseClock * 8.4 + i * 2.3) * 0.07;
    push(ob.x + ob.w * 0.5 + 22, ob.y + ob.h - 50, 190 * flick, PROP_GLOW_HEX.flame, 0.24, 40 - i, 'brazier');
  }
  pool.count = count;
  return count;
}

/** Bakes 100% opaque tangent-space normal map for the City Hub (flagstones, conduits, columns, stations). */
export function bakeHubNormalMapToContext(ctx: CanvasRenderingContext2D, hub: CityHubState): void {
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  paintHub(ctx, hub, 'normal');
  for (let i = 0; i < hub.obstacles.length; i++) {
    const ob = hub.obstacles[i];
    drawOpaqueVolumeNormal(ctx, ob.x, ob.y - DEPTH_25D.hubColumnExtrudeH, ob.w, ob.h + DEPTH_25D.hubColumnExtrudeH, DEPTH_25D.hubColumnExtrudeH, 4);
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

/** Light behind the portholes of the hulls. */
export function renderHubEmissivePass(ctx: CanvasRenderingContext2D, world: World): boolean {
  const hub = getCityHubState(world);
  if (!hub) return false;
  ctx.save(); ctx.globalCompositeOperation = 'lighter';

  // Stations bring their own light from their pictures
  const fate = getFurnaceFate();
  ctx.globalAlpha = 0.5;
  for (const x of portholesOf(hub)) {
    const glow = hubWindowGlow(x, fate, hub);
    if (glow === null) continue;
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, 35, 7, 0, Math.PI * 2);
    ctx.fill();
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
