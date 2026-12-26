/**
 * Living Arena Floor Surfaces & Interactive Environmental Life (`livingFloorSurfacesLayer.ts`).
 * Deterministic per-room layout (ZERO `Math.random()`, zero per-frame allocations):
 * - Animated sub-floor currents (Albedo + Emissive pass) tailored to all 5 biomes.
 * - Dynamic reflective floor pools mirroring `DynamicLightsSnapshot` + hero cone with scanline ripple.
 * - Swaying catenary cables/chains between pillars & perimeter walls excited by shockwaves/explosions.
 * - Periodic pressurized steam jets and electrical conduit spark bursts along room walls.
 */
import { ARENA_CONFIG } from '../../core/config';
import { FLOOR_DECOR_ALPHA } from '../../data/combatReadability';
import type { BiomeId, ObstacleRect, RoomLayout, ShockwaveEffect } from '../../core/types';
import type { World } from '../../core/World';
import { getRoomArchitectureDescriptor } from '../depth/biomeArchitectureBake';
import { DEPTH_25D, hashString32, hashUnitFloat } from '../depth/depth25DMetrics';
import type { DynamicLightsSnapshot } from '../rendererContract';

export const MAX_CABLES_PER_ROOM = 8;
export const MAX_CABLE_SPAN_PX = 240;
export const MAX_CABLE_SWAY_PX = 24;
const SEEN_SW_CAP = 20;

export interface FloorCurrentSegment {
  readonly x1: number; readonly y1: number; readonly x2: number; readonly y2: number;
  readonly width: number; readonly phase: number;
}
export interface ReflectiveFloorPool {
  readonly x: number; readonly y: number; readonly rx: number; readonly ry: number; readonly rotation: number;
}
export interface CatenaryCable {
  readonly x1: number; readonly y1: number; readonly x2: number; readonly y2: number;
  readonly baseSag: number; readonly thickness: number; readonly hasNode: boolean; readonly phase: number;
  swayAmp: number; swayVel: number;
}
export interface WallVentNozzle {
  readonly x: number; readonly y: number; readonly dirX: number; readonly dirY: number;
  readonly mode: 'steam' | 'spark'; readonly cycleRate: number; readonly cycleOffset: number; readonly length: number;
}
export interface LivingFloorRoomLayout {
  readonly key: string; readonly biomeId: BiomeId;
  readonly currents: readonly FloorCurrentSegment[]; readonly pools: readonly ReflectiveFloorPool[];
  readonly cables: CatenaryCable[]; readonly vents: readonly WallVentNozzle[];
}
export interface LivingFloorSurfacesState {
  layout: LivingFloorRoomLayout | null;
  readonly seenShockwaves: (ShockwaveEffect | null)[];
  seenCursor: number;
}

const layoutCache = new Map<string, LivingFloorRoomLayout>();
export function clearLivingFloorRoomCache(): void { layoutCache.clear(); }
export function createLivingFloorSurfacesState(): LivingFloorSurfacesState {
  return { layout: null, seenShockwaves: new Array<ShockwaveEffect | null>(SEEN_SW_CAP).fill(null), seenCursor: 0 };
}

function buildRoomKey(room: RoomLayout): string {
  return `${room.roomNumber}:${room.floorNumber}:${room.biomeId}:${room.shape}:${room.width}x${room.height}:${room.obstacles.length}:${room.wallBlocks.length}`;
}

function rectOverlapsCircle(r: ObstacleRect, cx: number, cy: number, rad: number): boolean {
  const nx = cx < r.x ? r.x : cx > r.x + r.w ? r.x + r.w : cx;
  const ny = cy < r.y ? r.y : cy > r.y + r.h ? r.y + r.h : cy;
  const dx = cx - nx; const dy = cy - ny;
  return dx * dx + dy * dy < rad * rad;
}

function isPoolPlacementClear(room: RoomLayout, cx: number, cy: number, rad: number): boolean {
  const wt = ARENA_CONFIG.wallThickness;
  if (cx - rad < wt + 24 || cx + rad > room.width - wt - 24 || cy - rad < wt + 24 || cy + rad > room.height - wt - 24) return false;
  const spDx = cx - room.playerSpawn.x; const spDy = cy - room.playerSpawn.y;
  if (spDx * spDx + spDy * spDy < (rad + 76) * (rad + 76)) return false;
  for (let i = 0; i < room.obstacles.length; i++) if (rectOverlapsCircle(room.obstacles[i], cx, cy, rad + 12)) return false;
  for (let i = 0; i < room.wallBlocks.length; i++) if (rectOverlapsCircle(room.wallBlocks[i], cx, cy, rad + 12)) return false;
  return true;
}

/** Deterministically generates sub-floor currents, reflective pools, cables, and wall vents for a room. */
export function buildLivingFloorRoomLayout(room: RoomLayout): LivingFloorRoomLayout {
  const key = buildRoomKey(room);
  const wt = ARENA_CONFIG.wallThickness;
  const innerW = Math.max(120, room.width - wt * 2);
  const innerH = Math.max(120, room.height - wt * 2);
  const seed = hashString32(`living-floor:${key}`);

  const currents: FloorCurrentSegment[] = [];
  const midX = Math.round(room.width * 0.5); const midY = Math.round(room.height * 0.5);
  if (room.biomeId === 'lava') {
    for (let i = 0; i < 3; i++) {
      const y = wt + 88 + hashUnitFloat(seed, 10 + i) * Math.max(40, innerH - 176);
      const x1 = wt + 58 + hashUnitFloat(seed, 20 + i) * (innerW * 0.28);
      const span = 140 + hashUnitFloat(seed, 30 + i) * Math.min(260, innerW * 0.36);
      currents.push({ x1, y1: y, x2: Math.min(room.width - wt - 58, x1 + span), y2: y + (i - 1) * 34, width: 12, phase: i * 1.9 });
    }
  } else if (room.biomeId === 'void') {
    currents.push(
      { x1: wt + 72, y1: midY, x2: midX - 64, y2: midY, width: 10, phase: 0.2 },
      { x1: midX + 64, y1: midY, x2: room.width - wt - 72, y2: midY, width: 10, phase: 1.8 },
      { x1: midX, y1: wt + 66, x2: midX, y2: room.height - wt - 66, width: 9, phase: 3.1 },
    );
  } else {
    currents.push(
      { x1: wt + 64, y1: Math.round(wt + innerH * 0.24), x2: room.width - wt - 64, y2: Math.round(wt + innerH * 0.24), width: 14, phase: 0.4 },
      { x1: wt + 64, y1: Math.round(wt + innerH * 0.76), x2: room.width - wt - 64, y2: Math.round(wt + innerH * 0.76), width: 14, phase: 2.3 },
    );
  }

  const pools: ReflectiveFloorPool[] = [];
  const targetPools = 2 + (seed % 3);
  for (let a = 0; a < 28 && pools.length < targetPools; a++) {
    const rx = 44 + hashUnitFloat(seed, 100 + a * 4) * 38;
    const ry = rx * (0.56 + hashUnitFloat(seed, 101 + a * 4) * 0.24);
    const cx = wt + 72 + hashUnitFloat(seed, 102 + a * 4) * Math.max(40, innerW - 144);
    const cy = wt + 72 + hashUnitFloat(seed, 103 + a * 4) * Math.max(40, innerH - 144);
    const rad = Math.max(rx, ry);
    if (!isPoolPlacementClear(room, cx, cy, rad)) continue;
    let clash = false;
    for (let j = 0; j < pools.length; j++) {
      if (Math.hypot(cx - pools[j].x, cy - pools[j].y) < rad + Math.max(pools[j].rx, pools[j].ry) + 24) { clash = true; break; }
    }
    if (!clash) pools.push({ x: cx, y: cy, rx, ry, rotation: (hashUnitFloat(seed, 160 + a) - 0.5) * 0.65 });
  }

  const cables: CatenaryCable[] = [];
  const anchorYOff = Math.round(DEPTH_25D.pillarExtrudeH * 0.46);
  const obs = room.obstacles;
  for (let i = 0; i < obs.length && cables.length < MAX_CABLES_PER_ROOM; i++) {
    const a = obs[i];
    const ax = a.x + a.w * 0.5; const ay = a.y + a.h * 0.35 - anchorYOff;
    let bestX = 0; let bestY = 0; let bestDist = MAX_CABLE_SPAN_PX + 1;
    for (let j = i + 1; j < obs.length; j++) {
      const b = obs[j]; const bx = b.x + b.w * 0.5; const by = b.y + b.h * 0.35 - anchorYOff;
      const d = Math.hypot(bx - ax, by - ay);
      if (d >= 56 && d <= MAX_CABLE_SPAN_PX && d < bestDist) { bestDist = d; bestX = bx; bestY = by; }
    }
    if (bestDist > MAX_CABLE_SPAN_PX) {
      const dN = a.y - wt; const dW = a.x - wt; const dE = room.width - wt - (a.x + a.w);
      if (dN >= 36 && dN <= MAX_CABLE_SPAN_PX && dN <= dW && dN <= dE) { bestDist = dN; bestX = ax; bestY = wt - 8; }
      else if (dW >= 36 && dW <= MAX_CABLE_SPAN_PX && dW <= dE) { bestDist = dW; bestX = wt; bestY = ay; }
      else if (dE >= 36 && dE <= MAX_CABLE_SPAN_PX) { bestDist = dE; bestX = room.width - wt; bestY = ay; }
    }
    if (bestDist <= MAX_CABLE_SPAN_PX) {
      cables.push({
        x1: ax, y1: ay, x2: bestX, y2: bestY, baseSag: 10 + Math.min(20, bestDist * 0.1),
        thickness: 1.6 + hashUnitFloat(seed, 300 + i) * 0.9, hasNode: hashUnitFloat(seed, 330 + i) < 0.65,
        phase: hashUnitFloat(seed, 360 + i) * Math.PI * 2, swayAmp: 0, swayVel: 0,
      });
    }
  }

  const vents: WallVentNozzle[] = [];
  const ventCount = 2 + (seed % 2);
  const gate = room.exitGate;
  for (let i = 0; i < ventCount; i++) {
    const side = (seed + i) % 3;
    let vx = wt + 110 + hashUnitFloat(seed, 400 + i) * Math.max(40, innerW - 220); let vy = wt;
    let dirX = 0; let dirY = 1;
    if (side === 1) { vx = wt; vy = wt + 100 + hashUnitFloat(seed, 420 + i) * Math.max(40, innerH - 200); dirX = 1; dirY = 0; }
    else if (side === 2) { vx = room.width - wt; vy = wt + 100 + hashUnitFloat(seed, 440 + i) * Math.max(40, innerH - 200); dirX = -1; dirY = 0; }
    if (gate && Math.hypot(vx - (gate.x + gate.width * 0.5), vy - (gate.y + gate.height * 0.5)) < 88) continue;
    const mode: 'steam' | 'spark' = room.biomeId === 'void' ? 'spark' : room.biomeId === 'tech' ? (i % 2 === 0 ? 'steam' : 'spark') : 'steam';
    vents.push({
      x: vx, y: vy, dirX, dirY, mode, cycleRate: mode === 'spark' ? 0.52 + i * 0.14 : 0.24 + i * 0.07,
      cycleOffset: hashUnitFloat(seed, 460 + i), length: mode === 'spark' ? 42 : 68,
    });
  }
  return { key, biomeId: room.biomeId, currents, pools, cables, vents };
}

function getOrBuildCachedLayout(room: RoomLayout): LivingFloorRoomLayout {
  const key = buildRoomKey(room);
  const cached = layoutCache.get(key);
  if (cached) return cached;
  const built = buildLivingFloorRoomLayout(room);
  if (layoutCache.size >= 4) { const first = layoutCache.keys().next().value; if (first) layoutCache.delete(first); }
  layoutCache.set(key, built);
  return built;
}

export function ensureLivingFloorStateForRoom(state: LivingFloorSurfacesState, room: RoomLayout): LivingFloorRoomLayout {
  const key = buildRoomKey(room);
  if (state.layout && state.layout.key === key) return state.layout;
  const built = buildLivingFloorRoomLayout(room);
  state.layout = built; state.seenShockwaves.fill(null); state.seenCursor = 0;
  return built;
}

/** Excites damped catenary cable sway from an explosion or shockwave origin (clamped finite). */
export function applyShockwaveImpulseToCables(
  state: LivingFloorSurfacesState, originX: number, originY: number, maxRadius: number, strength = 1.0,
): void {
  const layout = state.layout;
  if (!layout || !Number.isFinite(originX + originY + maxRadius + strength)) return;
  const reach = Math.max(140, maxRadius * 1.85);
  for (let i = 0; i < layout.cables.length; i++) {
    const c = layout.cables[i];
    const mx = (c.x1 + c.x2) * 0.5; const my = (c.y1 + c.y2) * 0.5;
    const dist = Math.hypot(mx - originX, my - originY);
    if (dist > reach) continue;
    const falloff = 1 - dist / reach;
    const sign = (mx - originX) + (my - originY) >= 0 ? 1 : -1;
    const deltaV = sign * (78 + 64 * falloff) * Math.min(2, Math.max(0.2, strength)) * falloff;
    c.swayVel = Math.max(-160, Math.min(160, c.swayVel + deltaV));
  }
}

/** Steps catenary cable harmonic spring dynamics and listens for new shockwaves (zero allocs). */
export function stepLivingFloorDynamics(state: LivingFloorSurfacesState, world: World, dtSec: number): void {
  const layout = ensureLivingFloorStateForRoom(state, world.room);
  const dt = Number.isFinite(dtSec) && dtSec > 0 ? Math.min(0.05, dtSec) : 0;
  for (let i = 0; i < world.shockwaves.length; i++) {
    const sw = world.shockwaves[i];
    let seen = false;
    for (let j = 0; j < SEEN_SW_CAP; j++) if (state.seenShockwaves[j] === sw) { seen = true; break; }
    if (!seen) {
      state.seenShockwaves[state.seenCursor] = sw;
      state.seenCursor = (state.seenCursor + 1) % SEEN_SW_CAP;
      applyShockwaveImpulseToCables(state, sw.x, sw.y, sw.maxRadius, Math.min(1.8, sw.maxRadius / 95));
    }
  }
  if (dt <= 0) return;
  for (let i = 0; i < layout.cables.length; i++) {
    const c = layout.cables[i];
    c.swayVel += (-26 * c.swayAmp - 3.2 * c.swayVel) * dt;
    c.swayAmp += c.swayVel * dt;
    if (c.swayAmp > MAX_CABLE_SWAY_PX) { c.swayAmp = MAX_CABLE_SWAY_PX; c.swayVel *= -0.35; }
    else if (c.swayAmp < -MAX_CABLE_SWAY_PX) { c.swayAmp = -MAX_CABLE_SWAY_PX; c.swayVel *= -0.35; }
    if (!Number.isFinite(c.swayAmp) || !Number.isFinite(c.swayVel)) { c.swayAmp = 0; c.swayVel = 0; }
  }
}

function resolveCurrentColors(biomeId: BiomeId, room: RoomLayout): readonly [string, string] {
  if (biomeId === 'tech') {
    const desc = getRoomArchitectureDescriptor(room);
    return (desc.theme === 'tech_maintenance_bay' || desc.theme === 'tech_outskirts_gate')
      ? ['#fb923c', '#fef08a'] : ['#38bdf8', '#e0f2fe'];
  }
  if (biomeId === 'lava') return ['#ff5a1f', '#fde047'];
  if (biomeId === 'ice') return ['#38bdf8', '#e0f2fe'];
  if (biomeId === 'toxic') return ['#84cc16', '#d9f99d'];
  return ['#a855f7', '#fde68a'];
}

function drawCurrentChannels(
  ctx: CanvasRenderingContext2D, layout: LivingFloorRoomLayout, room: RoomLayout, timeSec: number, emissiveOnly: boolean,
): void {
  const [mainCol, hotCol] = resolveCurrentColors(layout.biomeId, room);
  ctx.save(); ctx.lineCap = 'round';
  for (let i = 0; i < layout.currents.length; i++) {
    const seg = layout.currents[i];
    const dx = seg.x2 - seg.x1; const dy = seg.y2 - seg.y1; const len = Math.hypot(dx, dy);
    if (len < 12) continue;
    if (!emissiveOnly) {
      ctx.globalAlpha = FLOOR_DECOR_ALPHA;
      ctx.strokeStyle = 'rgba(5, 8, 14, 0.78)'; ctx.lineWidth = seg.width + 6;
      ctx.beginPath(); ctx.moveTo(seg.x1, seg.y1); ctx.lineTo(seg.x2, seg.y2); ctx.stroke();
    }
    const pulse = 0.55 + 0.35 * Math.sin(timeSec * 3.1 + seg.phase);
    ctx.strokeStyle = mainCol; ctx.lineWidth = emissiveOnly ? seg.width * 0.62 : seg.width * 0.52;
    ctx.globalAlpha = (emissiveOnly ? 0.58 : 0.42) * pulse * FLOOR_DECOR_ALPHA;
    ctx.beginPath(); ctx.moveTo(seg.x1, seg.y1); ctx.lineTo(seg.x2, seg.y2); ctx.stroke();

    const pulseCount = Math.max(2, Math.min(6, Math.floor(len / 130)));
    ctx.strokeStyle = hotCol; ctx.lineWidth = emissiveOnly ? 3.2 : 2.2; ctx.globalAlpha = (emissiveOnly ? 0.88 : 0.72) * FLOOR_DECOR_ALPHA;
    const ux = dx / len; const uy = dy / len;
    const speed = layout.biomeId === 'lava' ? 34 : layout.biomeId === 'toxic' ? 42 : 76;
    for (let p = 0; p < pulseCount; p++) {
      const t = (timeSec * speed + p * (len / pulseCount) + seg.phase * 40) % len;
      const segLen = Math.min(34, len - t);
      if (segLen < 6) continue;
      ctx.beginPath(); ctx.moveTo(seg.x1 + ux * t, seg.y1 + uy * t); ctx.lineTo(seg.x1 + ux * (t + segLen), seg.y1 + uy * (t + segLen)); ctx.stroke();
    }
    if (!emissiveOnly && (layout.biomeId === 'tech' || layout.biomeId === 'toxic')) {
      ctx.strokeStyle = 'rgba(26, 36, 52, 0.86)'; ctx.lineWidth = 3; ctx.globalAlpha = 0.9 * FLOOR_DECOR_ALPHA;
      const nx = -uy * (seg.width * 0.65); const ny = ux * (seg.width * 0.65);
      ctx.beginPath();
      for (let d = 14; d < len - 10; d += 18) {
        const gx = seg.x1 + ux * d; const gy = seg.y1 + uy * d;
        ctx.moveTo(gx - nx, gy - ny); ctx.lineTo(gx + nx, gy + ny);
      }
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** Draws animated sub-floor glowing currents and light-reflecting pools on the arena floor. */
export function drawLivingFloorSurfaces(
  ctx: CanvasRenderingContext2D, state: LivingFloorSurfacesState, world: World,
  lightsSnap: DynamicLightsSnapshot, timeSec: number, lowQuality: boolean,
): void {
  const layout = ensureLivingFloorStateForRoom(state, world.room);
  drawCurrentChannels(ctx, layout, world.room, timeSec, false);

  const poolBase = layout.biomeId === 'lava' ? 'rgba(24, 14, 16, 0.68)' : layout.biomeId === 'ice' ? 'rgba(18, 42, 68, 0.56)'
    : layout.biomeId === 'toxic' ? 'rgba(14, 30, 18, 0.66)' : layout.biomeId === 'void' ? 'rgba(20, 12, 36, 0.68)' : 'rgba(10, 18, 30, 0.66)';
  const poolRim = layout.biomeId === 'ice' ? 'rgba(186, 230, 253, 0.24)' : layout.biomeId === 'lava' ? 'rgba(251, 146, 60, 0.2)'
    : layout.biomeId === 'toxic' ? 'rgba(163, 230, 53, 0.22)' : layout.biomeId === 'void' ? 'rgba(192, 132, 252, 0.24)' : 'rgba(125, 211, 252, 0.22)';

  const hero = world.getLocalPlayer();
  const coneX = hero.x + Math.cos(hero.aimAngle) * 125; const coneY = hero.y + Math.sin(hero.aimAngle) * 125;

  for (let i = 0; i < layout.pools.length; i++) {
    const pool = layout.pools[i];
    ctx.save();
    ctx.beginPath(); ctx.ellipse(pool.x, pool.y, pool.rx, pool.ry, pool.rotation, 0, Math.PI * 2);
    ctx.globalAlpha = FLOOR_DECOR_ALPHA; ctx.fillStyle = poolBase; ctx.fill(); ctx.clip();

    ctx.globalCompositeOperation = 'lighter';
    const maxRef = lowQuality ? 4 : 10;
    for (let l = 0, drawn = 0; l < lightsSnap.lights.length && drawn < maxRef; l++) {
      const lt = lightsSnap.lights[l];
      const dx = lt.x - pool.x; const dy = lt.y - pool.y;
      const maxR = lt.radius * 1.45 + pool.rx;
      if (dx * dx + dy * dy > maxR * maxR) continue;
      const rx = pool.x + dx * 0.42; const ry = pool.y + dy * 0.42;
      const rip = Math.sin(ry * 0.25 + timeSec * 6) * 4.5;
      const blobR = Math.min(pool.rx * 0.9, Math.max(12, lt.radius * 0.34));
      ctx.fillStyle = lt.color; ctx.globalAlpha = Math.min(0.42, 0.14 + lt.alpha * 0.65) * FLOOR_DECOR_ALPHA;
      ctx.beginPath(); ctx.ellipse(rx + rip, ry, blobR, blobR * 0.46, 0, 0, Math.PI * 2); ctx.fill();
      if (!lowQuality) {
        ctx.globalAlpha *= 0.62;
        ctx.fillRect(rx - blobR * 0.7 - rip * 0.8, ry - 4, blobR * 1.4, 2.2);
        ctx.fillRect(rx - blobR * 0.5 + rip, ry + 3, blobR, 2);
      }
      drawn += 1;
    }
    if (hero.hp > 0 && Math.hypot(coneX - pool.x, coneY - pool.y) < 260) {
      const rip = Math.sin(pool.y * 0.25 + timeSec * 6) * 5;
      ctx.fillStyle = layout.biomeId === 'lava' ? '#fde68a' : '#7dd3fc'; ctx.globalAlpha = 0.2 * FLOOR_DECOR_ALPHA;
      ctx.beginPath(); ctx.ellipse(pool.x + (coneX - pool.x) * 0.28 + rip, pool.y + (coneY - pool.y) * 0.28, pool.rx * 0.55, pool.ry * 0.35, 0, 0, Math.PI * 2); ctx.fill();
    }
    if (!lowQuality) {
      ctx.fillStyle = poolRim; ctx.globalAlpha = 0.55 * FLOOR_DECOR_ALPHA;
      for (let sy = -pool.ry + 6; sy < pool.ry; sy += 9) {
        ctx.fillRect(pool.x - pool.rx * 0.45 + Math.sin((pool.y + sy) * 0.25 + timeSec * 6) * 7, pool.y + sy, pool.rx * 0.9, 1.2);
      }
    }
    ctx.restore();

    ctx.save(); ctx.globalAlpha = FLOOR_DECOR_ALPHA; ctx.strokeStyle = poolRim; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.ellipse(pool.x, pool.y, pool.rx, pool.ry, pool.rotation, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
}

function strokeCatenary(
  ctx: CanvasRenderingContext2D, x1: number, y1: number, mx: number, my: number, x2: number, y2: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  if (typeof ctx.quadraticCurveTo === 'function') {
    ctx.quadraticCurveTo(mx, my, x2, y2);
  } else {
    for (let s = 1; s <= 4; s++) {
      const t = s * 0.25; const inv = 1 - t;
      ctx.lineTo(inv * inv * x1 + 2 * inv * t * mx + t * t * x2, inv * inv * y1 + 2 * inv * t * my + t * t * y2);
    }
  }
  ctx.stroke();
}

/** Draws physically swaying catenary cables and pressurized wall steam/spark vents. */
export function drawLivingFloorOverhead(
  ctx: CanvasRenderingContext2D, state: LivingFloorSurfacesState, world: World, timeSec: number, lowQuality: boolean,
): void {
  const layout = ensureLivingFloorStateForRoom(state, world.room);
  const [accentCol, hotCol] = resolveCurrentColors(layout.biomeId, world.room);

  ctx.save();
  for (let i = 0; i < layout.cables.length; i++) {
    const c = layout.cables[i];
    const totalSway = c.swayAmp + Math.sin(timeSec * 1.45 + c.phase) * 1.8;
    const mx = (c.x1 + c.x2) * 0.5 + totalSway * 0.55;
    const my = (c.y1 + c.y2) * 0.5 + c.baseSag + Math.abs(totalSway) * 0.25;
    ctx.strokeStyle = '#090d16'; ctx.lineWidth = c.thickness + 0.8; ctx.globalAlpha = 0.86;
    strokeCatenary(ctx, c.x1, c.y1, mx, my, c.x2, c.y2);
    ctx.strokeStyle = 'rgba(186, 206, 232, 0.34)'; ctx.lineWidth = 0.9;
    strokeCatenary(ctx, c.x1, c.y1 - 0.8, mx, my - 0.9, c.x2, c.y2 - 0.8);
    if (c.hasNode) {
      ctx.fillStyle = accentCol; ctx.globalAlpha = 0.62 + 0.32 * Math.sin(timeSec * 4.2 + c.phase);
      ctx.beginPath(); ctx.arc(0.25 * c.x1 + 0.5 * mx + 0.25 * c.x2, 0.25 * c.y1 + 0.5 * my + 0.25 * c.y2, 2.3, 0, Math.PI * 2); ctx.fill();
    }
  }

  const steamCol = layout.biomeId === 'toxic' ? 'rgba(190, 242, 100, 0.22)' : layout.biomeId === 'lava' ? 'rgba(254, 215, 170, 0.2)'
    : layout.biomeId === 'ice' ? 'rgba(224, 242, 254, 0.24)' : 'rgba(203, 213, 225, 0.2)';
  for (let i = 0; i < layout.vents.length; i++) {
    const v = layout.vents[i];
    const cyc = (timeSec * v.cycleRate + v.cycleOffset) % 1;
    if (v.mode === 'steam') {
      if (cyc > 0.58) continue;
      const u = cyc / 0.58; ctx.fillStyle = steamCol;
      for (let p = 0; p < (lowQuality ? 2 : 4); p++) {
        const pu = (u + p * 0.22) % 1; const dist = pu * v.length;
        const spread = Math.sin(timeSec * 5 + p * 2.1 + i) * (4 + pu * 8);
        ctx.globalAlpha = Math.sin(pu * Math.PI) * 0.52;
        ctx.beginPath(); ctx.arc(v.x + v.dirX * dist + v.dirY * spread, v.y + v.dirY * dist + v.dirX * spread, 5 + pu * 14, 0, Math.PI * 2); ctx.fill();
      }
    } else if (cyc < 0.22) {
      const u = cyc / 0.22; ctx.strokeStyle = hotCol; ctx.lineWidth = 1.6;
      ctx.globalAlpha = (1 - u) * (Math.sin(timeSec * 58 + i * 9) > -0.25 ? 1 : 0.35) * 0.92;
      for (let s = 0; s < (lowQuality ? 2 : 3); s++) {
        const j1 = (s - 1) * 9 + Math.sin(timeSec * 36 + s * 4) * 5;
        ctx.beginPath(); ctx.moveTo(v.x, v.y);
        ctx.lineTo(v.x + v.dirX * v.length * 0.45 + v.dirY * j1, v.y + v.dirY * v.length * 0.45 + v.dirX * j1);
        ctx.lineTo(v.x + v.dirX * v.length + v.dirY * j1 * 1.6, v.y + v.dirY * v.length + v.dirX * j1 * 1.6);
        ctx.stroke();
      }
    }
  }
  ctx.restore();
}

/** Emissive-only pass wired into `emissiveBufferPass.ts` so floor currents & spark vents bloom. */
export function drawLivingFloorEmissives(ctx: CanvasRenderingContext2D, world: World, timeSec: number): void {
  const layout = getOrBuildCachedLayout(world.room);
  drawCurrentChannels(ctx, layout, world.room, timeSec, true);
  const [, hotCol] = resolveCurrentColors(layout.biomeId, world.room);
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < layout.vents.length; i++) {
    const v = layout.vents[i];
    if (v.mode !== 'spark') continue;
    const cyc = (timeSec * v.cycleRate + v.cycleOffset) % 1;
    if (cyc >= 0.22) continue;
    const u = cyc / 0.22;
    ctx.fillStyle = hotCol; ctx.globalAlpha = (1 - u) * 0.85;
    ctx.beginPath(); ctx.arc(v.x + v.dirX * 14, v.y + v.dirY * 14, 9 * (1 - u * 0.4), 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}
