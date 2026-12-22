/**
 * Dramatic Atmospheric Lighting Pass & Directional Grounded Cast Shadows:
 * - Reusable low-res offscreen lightmap (`scale = 0.33`, zero per-frame canvas allocations)
 *   carved by hero proximity aura, aim-aligned tactical light cone, and dynamic room/combat lights.
 * - Deterministic trigonometric flicker (zero `Math.random()`).
 * - Restrained additive colored light-spill pass (`lighter`, capped alpha `<= 0.22`).
 * - Directional cast shadows anchored to the nearest dominant light (or biome key light angle).
 */
import { getCityHubState } from '../../core/hub/cityHubState';
import type { BiomeId } from '../../core/types';
import type { World } from '../../core/World';
import { REGION_CELL } from '../../core/worldRegion/worldRegionTypes';
import type { Camera } from '../../engine/Camera';
import type { PointerState } from '../../engine/InputManager';
import { isCosmeticFeatureEnabled, type AtmosphereRuntimeState } from '../../systems/atmosphereAndCamera';
import { getActiveSectorLookup, getRegionCoverHp } from '../../systems/worldRegionCollision';
import type { DynamicLight2D, DynamicLightsSnapshot } from '../rendererContract';
import { lerp } from './drawUtils';
import { resolveRoomLightingMood, type RoomLightingMood } from './roomAtmosphere';
import {
  applyDynamicLightShadowOcclusion,
  applyHeroConeShadowOcclusion,
  collectRoomShadowOccluders,
  createShadowOccluderPool,
} from './shadowOcclusion2D';

export const LIGHTMAP_SCALE = 0.33;
export const HERO_AURA_RADIUS_PX = 155;
export const HERO_CONE_RANGE_PX = 420;
export const MAX_LIGHT_SPILL_ALPHA = 0.28;

const sharedOccluderPool = createShadowOccluderPool();

export interface BiomeLightingProfile {
  readonly biomeId: BiomeId;
  readonly darknessTint: string;
  readonly baseDarkness: { readonly dramatic: number; readonly balanced: number; readonly bright_atrium: number };
  readonly heroConeTint: string;
  readonly rimFeel: string;
  readonly keyLightAngleRad: number;
}

export const BIOME_LIGHTING_PROFILES: Record<BiomeId, BiomeLightingProfile> = {
  tech: { biomeId: 'tech', darknessTint: '#03060d', baseDarkness: { dramatic: 0.80, balanced: 0.72, bright_atrium: 0.52 }, heroConeTint: '#7dd3fc', rimFeel: 'Cold dark-industrial tactical beam', keyLightAngleRad: -Math.PI * 0.68 },
  lava: { biomeId: 'lava', darknessTint: '#140504', baseDarkness: { dramatic: 0.70, balanced: 0.58, bright_atrium: 0.42 }, heroConeTint: '#ffd4a3', rimFeel: 'Deep volcanic char + ember glow', keyLightAngleRad: -Math.PI * 0.58 },
  ice: { biomeId: 'ice', darknessTint: '#040d18', baseDarkness: { dramatic: 0.64, balanced: 0.52, bright_atrium: 0.37 }, heroConeTint: '#d6f3ff', rimFeel: 'Crisp glacial blue shadow', keyLightAngleRad: -Math.PI * 0.72 },
  toxic: { biomeId: 'toxic', darknessTint: '#050f07', baseDarkness: { dramatic: 0.70, balanced: 0.58, bright_atrium: 0.42 }, heroConeTint: '#d2f5b0', rimFeel: 'Heavy corroded gloom', keyLightAngleRad: -Math.PI * 0.62 },
  void: { biomeId: 'void', darknessTint: '#070311', baseDarkness: { dramatic: 0.76, balanced: 0.62, bright_atrium: 0.46 }, heroConeTint: '#e4ccff', rimFeel: 'Oppressive abyssal contrast', keyLightAngleRad: -Math.PI * 0.5 },
};

export interface EffectiveDarknessParams {
  readonly biomeId: BiomeId;
  readonly mood: RoomLightingMood;
  readonly localPlayerHp: number;
  readonly corruptionClarityTimer?: number;
  readonly isHub?: boolean;
  readonly degradeTier?: number;
  readonly deferredLightingActive?: boolean;
  readonly cameraView?: { readonly aimX: number; readonly aimY: number; readonly zoom: number; readonly shakeX: number; readonly shakeY: number } | null;
}

/** Pure helper computing effective room darkness opacity with low-HP, clarity, and Hub easing. */
export function computeEffectiveDarknessAlpha(params: EffectiveDarknessParams): number {
  const profile = BIOME_LIGHTING_PROFILES[params.biomeId] ?? BIOME_LIGHTING_PROFILES.tech;
  let alpha = profile.baseDarkness[params.mood] ?? profile.baseDarkness.balanced;
  if (params.isHub) alpha *= 0.58;
  if (params.localPlayerHp > 0 && params.localPlayerHp <= 2) alpha *= 0.72;
  if ((params.corruptionClarityTimer ?? 0) > 0) alpha *= 0.68;
  return alpha < 0 ? 0 : alpha > 0.85 ? 0.85 : alpha;
}

export interface DramaticLightmapState {
  canvas: HTMLCanvasElement | null;
  ctx: CanvasRenderingContext2D | null;
  width: number;
  height: number;
  readonly scale: number;
}

export function createDramaticLightmapState(): DramaticLightmapState {
  return { canvas: null, ctx: null, width: 0, height: 0, scale: LIGHTMAP_SCALE };
}

export function disposeDramaticLightmapState(state: DramaticLightmapState): void {
  state.canvas = null; state.ctx = null; state.width = 0; state.height = 0;
}

function ensureLightmapSurface(state: DramaticLightmapState, viewW: number, viewH: number): CanvasRenderingContext2D | null {
  if (typeof document === 'undefined') return null;
  const targetW = Math.max(1, Math.round(viewW * state.scale));
  const targetH = Math.max(1, Math.round(viewH * state.scale));
  if (!state.canvas) {
    const c = document.createElement('canvas');
    c.width = targetW; c.height = targetH;
    state.canvas = c; state.ctx = c.getContext('2d');
    state.width = targetW; state.height = targetH;
    return state.ctx;
  }
  if (state.width !== targetW || state.height !== targetH) {
    state.canvas.width = targetW; state.canvas.height = targetH;
    state.width = targetW; state.height = targetH;
  }
  return state.ctx;
}

let cachedCutoutSprite: HTMLCanvasElement | null = null;
let cachedConeCutoutSprite: HTMLCanvasElement | null = null;
const coloredConeCache = new Map<string, HTMLCanvasElement>();
const lightSpillCache = new Map<string, HTMLCanvasElement>();
const MAX_CONE_CACHE = 8;
const MAX_SPILL_CACHE = 48;
const CONE_SIZE = 256;
const CONE_ORIGIN_X = 16;
const CONE_ORIGIN_Y = 128;
const CONE_LENGTH = 232;

function makeRadialSprite(size: number, color: string, midStop: number, midColor: string): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const half = size * 0.5;
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const gctx = c.getContext('2d');
  if (!gctx) return null;
  const grad = gctx.createRadialGradient(half, half, 2, half, half, half);
  grad.addColorStop(0, color);
  grad.addColorStop(midStop, midColor);
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  gctx.fillStyle = grad;
  gctx.fillRect(0, 0, size, size);
  return c;
}

function getRadialCutoutSprite(): HTMLCanvasElement | null {
  if (!cachedCutoutSprite) {
    cachedCutoutSprite = makeRadialSprite(128, 'rgba(255, 255, 255, 1)', 0.55, 'rgba(255, 255, 255, 0.68)');
  }
  return cachedCutoutSprite;
}

function buildConeSprite(color: string, innerAlpha: number, outerAlpha: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = CONE_SIZE; c.height = CONE_SIZE;
  const gctx = c.getContext('2d');
  if (!gctx) return null;

  const drawWedge = (halfDeg: number, alphaAtOrigin: number, midStop: number, midAlpha: number): void => {
    const halfRad = (halfDeg * Math.PI) / 180;
    const grad = gctx.createRadialGradient(CONE_ORIGIN_X, CONE_ORIGIN_Y, 4, CONE_ORIGIN_X, CONE_ORIGIN_Y, CONE_LENGTH);
    grad.addColorStop(0, color); grad.addColorStop(midStop, color); grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    gctx.save();
    gctx.globalAlpha = alphaAtOrigin;
    gctx.beginPath(); gctx.moveTo(CONE_ORIGIN_X, CONE_ORIGIN_Y);
    gctx.arc(CONE_ORIGIN_X, CONE_ORIGIN_Y, CONE_LENGTH, -halfRad, halfRad);
    gctx.closePath(); gctx.fillStyle = grad; gctx.fill();
    gctx.restore();
    gctx.save();
    gctx.globalAlpha = midAlpha;
    gctx.beginPath(); gctx.moveTo(CONE_ORIGIN_X, CONE_ORIGIN_Y);
    gctx.arc(CONE_ORIGIN_X, CONE_ORIGIN_Y, CONE_LENGTH * 0.86, -halfRad * 0.78, halfRad * 0.78);
    gctx.closePath(); gctx.fillStyle = grad; gctx.fill();
    gctx.restore();
  };
  // Outer soft ~54° cone (±27°) and inner crisp ~26° beam (±13°)
  drawWedge(27, outerAlpha, 0.52, outerAlpha * 0.35);
  drawWedge(13, innerAlpha, 0.45, innerAlpha * 0.4);
  return c;
}

function getCached(map: Map<string, HTMLCanvasElement>, key: string, max: number, build: () => HTMLCanvasElement | null): HTMLCanvasElement | null {
  const hit = map.get(key);
  if (hit) return hit;
  if (map.size >= max) {
    const first = map.keys().next().value;
    if (first !== undefined) map.delete(first);
  }
  const built = build();
  if (built) map.set(key, built);
  return built;
}

function getTacticalConeCutoutSprite(): HTMLCanvasElement | null {
  if (!cachedConeCutoutSprite) cachedConeCutoutSprite = buildConeSprite('#ffffff', 0.92, 0.58);
  return cachedConeCutoutSprite;
}

function drawCutoutDisc(lctx: CanvasRenderingContext2D, sprite: HTMLCanvasElement, x: number, y: number, r: number, a: number): void {
  if (r <= 1 || a <= 0.005) return;
  lctx.globalAlpha = a > 1 ? 1 : a;
  lctx.drawImage(sprite, x - r, y - r, r * 2, r * 2);
}

function drawOrientedCone(target: CanvasRenderingContext2D, sprite: HTMLCanvasElement, ox: number, oy: number, angle: number, rangePx: number, a: number): void {
  if (a <= 0.004 || rangePx <= 4) return;
  const s = rangePx / CONE_LENGTH;
  target.save();
  target.translate(ox, oy); target.rotate(angle); target.scale(s, s);
  target.globalAlpha = a > 1 ? 1 : a;
  target.drawImage(sprite, -CONE_ORIGIN_X, -CONE_ORIGIN_Y);
  target.restore();
}

export interface DramaticLightingPassParams {
  readonly world: World;
  readonly camera: Camera;
  readonly pointer: PointerState;
  readonly viewportWidth: number;
  readonly viewportHeight: number;
  readonly dpr: number;
  readonly alpha: number;
  readonly pulseClock: number;
  readonly lowQuality: boolean;
  readonly lightsSnapshot: DynamicLightsSnapshot;
  readonly corruptionClarityTimer?: number;
  readonly isHub?: boolean;
  readonly degradeTier?: number;
  readonly deferredLightingActive?: boolean;
  readonly cameraView?: { readonly aimX: number; readonly aimY: number; readonly zoom: number; readonly shakeX: number; readonly shakeY: number } | null;
}

/**
 * Renders the reusable offscreen carved darkness mask and a restrained additive colored light-spill pass.
 * Strictly invoked AFTER Y-sorted world geometry and strictly BEFORE telegraphs, projectiles, and reticle.
 */
export function drawDramaticLightingPass(
  ctx: CanvasRenderingContext2D,
  lightmapState: DramaticLightmapState,
  params: DramaticLightingPassParams,
): void {
  const lctx = ensureLightmapSurface(lightmapState, params.viewportWidth, params.viewportHeight);
  const lmCanvas = lightmapState.canvas;
  const cutout = getRadialCutoutSprite();
  if (!lctx || !lmCanvas || !cutout) return;

  const { world, camera, pointer, viewportWidth, viewportHeight, dpr, pulseClock } = params;
  const isHub = Boolean(params.isHub);
  const biomeId: BiomeId = isHub ? 'tech' : world.room.biomeId;
  const profile = BIOME_LIGHTING_PROFILES[biomeId] ?? BIOME_LIGHTING_PROFILES.tech;
  const mood: RoomLightingMood = isHub ? 'balanced' : resolveRoomLightingMood(world.room);
  const me = world.getLocalPlayer();
  let effectiveAlpha = computeEffectiveDarknessAlpha({
    biomeId, mood, localPlayerHp: me.hp, corruptionClarityTimer: params.corruptionClarityTimer, isHub,
  });
  if (params.lowQuality) effectiveAlpha *= 0.6;
  if (effectiveAlpha <= 0.01) return;

  const lmW = lightmapState.width;
  const lmH = lightmapState.height;
  const cv = params.cameraView;
  const zoom = Math.max(0.5, cv ? cv.zoom : camera.zoom);
  const camX = cv ? cv.aimX : camera.x; const camY = cv ? cv.aimY : camera.y;
  const camShakeX = cv ? cv.shakeX : camera.shakeX; const camShakeY = cv ? cv.shakeY : camera.shakeY;
  const heroX = lerp(me.prevX, me.x, params.alpha);
  const heroY = lerp(me.prevY, me.y, params.alpha);
  const coneActive = me.hp > 0 && (!isHub || pointer.inside);
  const aimAngle = pointer.inside ? Math.atan2(pointer.worldY - heroY, pointer.worldX - heroX) : me.aimAngle;
  const castShadows = !params.lowQuality && isCosmeticFeatureEnabled(params.degradeTier ?? 0, 'light_aware_shadows');
  const lights = params.lightsSnapshot.lights;

  // Deferred GPU lighting active: skip flat room-wide darkness & Canvas2D light spill (zero double-darkening),
  // applying ONLY sharp 2D raycast pillar shadow occlusion wedges carved around hero proximity aura.
  if (params.deferredLightingActive) {
    if (!castShadows || isHub) return;
    collectRoomShadowOccluders(world, sharedOccluderPool, heroX, heroY);
    if (sharedOccluderPool.count === 0) return;

    lctx.save();
    lctx.setTransform(1, 0, 0, 1, 0, 0);
    lctx.clearRect(0, 0, lmW, lmH);
    lctx.scale(lmW / viewportWidth, lmH / viewportHeight);
    lctx.translate(viewportWidth * 0.5 + camShakeX * zoom, viewportHeight * 0.5 + camShakeY * zoom);
    lctx.scale(zoom, zoom);
    lctx.translate(-camX, -camY);
    if (coneActive) {
      applyHeroConeShadowOcclusion(lctx, heroX, heroY, aimAngle, HERO_CONE_RANGE_PX, sharedOccluderPool, profile.darknessTint, effectiveAlpha * 0.92, lightmapState.scale, camX, camY);
    }
    applyDynamicLightShadowOcclusion(lctx, lights, sharedOccluderPool, profile.darknessTint, effectiveAlpha * 0.85, heroX, heroY);
    lctx.globalCompositeOperation = 'destination-out';
    drawCutoutDisc(lctx, cutout, heroX, heroY, HERO_AURA_RADIUS_PX * 0.72, 0.96);
    lctx.restore();

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const prevSmooth = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = true;
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.drawImage(lmCanvas, 0, 0, viewportWidth, viewportHeight);
    ctx.imageSmoothingEnabled = prevSmooth;
    ctx.restore();
    return;
  }

  // 1. Fill low-res offscreen lightmap with biome darkness tint
  lctx.save();
  lctx.setTransform(1, 0, 0, 1, 0, 0);
  lctx.clearRect(0, 0, lmW, lmH);
  lctx.globalCompositeOperation = 'source-over';
  lctx.globalAlpha = effectiveAlpha;
  lctx.fillStyle = profile.darknessTint;
  lctx.fillRect(0, 0, lmW, lmH);

  // 2. Transform into world space and carve real dynamic light pools
  lctx.scale(lmW / viewportWidth, lmH / viewportHeight);
  lctx.translate(viewportWidth * 0.5 + camShakeX * zoom, viewportHeight * 0.5 + camShakeY * zoom);
  lctx.scale(zoom, zoom);
  lctx.translate(-camX, -camY);
  lctx.globalCompositeOperation = 'destination-out';

  // Dynamic combat & room lights with deterministic flicker (zero Math.random)
  for (let i = 0; i < lights.length; i++) {
    const l = lights[i];
    if (l.category === 'player') continue;
    const isFlicker = l.category === 'brazier' || l.category === 'portal' || l.category === 'thermal_zone';
    const freq = l.category === 'brazier' ? 7.8 : l.category === 'portal' ? 4.2 : 5.6;
    const amp = l.category === 'brazier' ? 0.06 : 0.035;
    const flicker = isFlicker ? 1 + Math.sin(pulseClock * freq + l.x * 0.037 + l.y * 0.053 + i * 1.7) * amp : 1;
    drawCutoutDisc(lctx, cutout, l.x, l.y, l.radius * 1.2 * flicker, Math.min(0.96, 0.46 + l.alpha * 1.9));
  }

  if (coneActive) {
    const coneCutout = getTacticalConeCutoutSprite();
    if (coneCutout) drawOrientedCone(lctx, coneCutout, heroX, heroY, aimAngle, HERO_CONE_RANGE_PX, isHub ? 0.62 : me.hp <= 2 ? 0.98 : 0.94);
  }

  // Real-time 2D shadow occlusion wedges re-darkened behind geometry (skipped on lowQuality/degraded tier)
  if (castShadows) {
    collectRoomShadowOccluders(world, sharedOccluderPool, heroX, heroY);
    if (coneActive) {
      applyHeroConeShadowOcclusion(lctx, heroX, heroY, aimAngle, HERO_CONE_RANGE_PX, sharedOccluderPool, profile.darknessTint, effectiveAlpha, lightmapState.scale, camX, camY);
    }
    applyDynamicLightShadowOcclusion(lctx, lights, sharedOccluderPool, profile.darknessTint, effectiveAlpha, heroX, heroY);
  }

  // Hero proximity self-aura & Hub beacons carved AFTER shadow wedges so hero space stays crisp
  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    if (p.hp <= 0 && !p.downed) continue;
    const isLocal = p.slot === world.localSlot;
    drawCutoutDisc(lctx, cutout, lerp(p.prevX, p.x, params.alpha), lerp(p.prevY, p.y, params.alpha), isLocal ? HERO_AURA_RADIUS_PX : 132, isLocal ? 0.98 : 0.88);
  }
  if (isHub) {
    const hub = getCityHubState(world);
    if (hub) {
      drawCutoutDisc(lctx, cutout, hub.spawnPoint.x, hub.spawnPoint.y, 220, 0.72);
      for (let i = 0; i < hub.stations.length; i++) {
        const st = hub.stations[i];
        drawCutoutDisc(lctx, cutout, st.x, st.y, 165 * (1 + Math.sin(pulseClock * 2.8 + i * 1.4) * 0.04), 0.76);
      }
    }
  }
  lctx.restore();

  // 3. Composite carved darkness mask onto main canvas in screen space
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const prevSmooth = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = true;
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  ctx.drawImage(lmCanvas, 0, 0, viewportWidth, viewportHeight);
  ctx.imageSmoothingEnabled = prevSmooth;
  ctx.restore();

  if (params.lowQuality) return;

  // 4. Restrained additive colored light-spill pass (`lighter`, capped alpha <= 0.28)
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  if (coneActive) {
    const coloredCone = getCached(coloredConeCache, profile.heroConeTint, MAX_CONE_CACHE, () => buildConeSprite(profile.heroConeTint, 0.86, 0.38));
    if (coloredCone) drawOrientedCone(ctx, coloredCone, heroX, heroY, aimAngle, HERO_CONE_RANGE_PX * 0.96, isHub ? 0.05 : biomeId === 'tech' ? 0.09 : 0.105);
  }
  for (let i = 0; i < lights.length; i++) {
    const l = lights[i];
    if (l.category === 'player' || l.alpha <= 0.01) continue;
    const spill = getCached(lightSpillCache, l.color, MAX_SPILL_CACHE, () => makeRadialSprite(128, l.color, 0.35, l.color));
    if (!spill) continue;
    ctx.globalAlpha = Math.min(MAX_LIGHT_SPILL_ALPHA, l.alpha * 0.88);
    const r = l.radius * 1.08;
    ctx.drawImage(spill, l.x - r, l.y - r, r * 2, r * 2);
  }
  ctx.restore();
}

const shadowScratch = { ox: 0, oy: 0, scaleX: 1, scaleY: 0.44, angle: 0 };

function computeDominantCastVector(x: number, y: number, lights: readonly DynamicLight2D[], fallbackAngle: number, skipPlayer: boolean): void {
  let bestScore = 0;
  let bestDx = Math.cos(fallbackAngle);
  let bestDy = Math.sin(fallbackAngle);
  let bestFalloff = 0.42;
  for (let i = 0; i < lights.length; i++) {
    const l = lights[i];
    if (skipPlayer && l.category === 'player') continue;
    const maxD = Math.max(80, l.radius * 1.75);
    const dx = x - l.x; const dy = y - l.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 4 || dist > maxD) continue;
    const falloff = 1 - dist / maxD;
    const score = falloff * (0.45 + l.alpha * 2.1) * (0.55 + l.priority * 0.008);
    if (score > bestScore) { bestScore = score; bestDx = dx / dist; bestDy = dy / dist; bestFalloff = falloff; }
  }
  const len = 8 + bestFalloff * 14;
  shadowScratch.ox = bestDx * len;
  shadowScratch.oy = bestDy * len * 0.78 + 3;
  shadowScratch.scaleX = 1.15 + bestFalloff * 0.35;
  shadowScratch.angle = Math.atan2(bestDy, bestDx);
}

/** Projects soft directional ground cast shadows anchored to the nearest dominant dynamic light (or biome key angle). */
export function drawDirectionalCastShadows(
  ctx: CanvasRenderingContext2D,
  world: World,
  lightsSnapshot: DynamicLightsSnapshot,
  atmo: AtmosphereRuntimeState,
  alpha: number,
  lowQualityLighting: boolean,
): void {
  if (lowQualityLighting || !isCosmeticFeatureEnabled(atmo.budgetGuard.degradeTier, 'light_aware_shadows')) return;
  const profile = BIOME_LIGHTING_PROFILES[world.room.biomeId] ?? BIOME_LIGHTING_PROFILES.tech;
  const keyAngle = profile.keyLightAngleRad + Math.PI;
  const lights = lightsSnapshot.lights;

  ctx.save();
  ctx.fillStyle = 'rgba(2, 4, 9, 0.24)';
  for (let i = 0; i < world.room.obstacles.length; i++) {
    const o = world.room.obstacles[i];
    computeDominantCastVector(o.x + o.w * 0.5, o.y + o.h, lights, keyAngle, false);
    ctx.beginPath();
    ctx.moveTo(o.x, o.y + o.h); ctx.lineTo(o.x + o.w, o.y + o.h);
    ctx.lineTo(o.x + o.w + shadowScratch.ox * 1.4, o.y + o.h + shadowScratch.oy * 1.5);
    ctx.lineTo(o.x + shadowScratch.ox * 1.4, o.y + o.h + shadowScratch.oy * 1.5);
    ctx.closePath(); ctx.fill();
  }

  const active = getActiveSectorLookup(world);
  if (active) {
    const { sector, state } = active;
    const ts = sector.tileSize;
    for (let r = 0; r < sector.rows; r++) {
      for (let c = 0; c < sector.cols; c++) {
        if (sector.collisionGrid[r * sector.cols + c] !== REGION_CELL.COVER || getRegionCoverHp(sector, state, c, r) <= 0) continue;
        const x = c * ts + 4; const y = r * ts + ts - 4;
        computeDominantCastVector(x + (ts - 8) * 0.5, y, lights, keyAngle, false);
        ctx.fillRect(x + shadowScratch.ox * 0.9, y - 6 + shadowScratch.oy * 0.85, ts - 8, 12);
      }
    }
  }

  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    if (e.dying) continue;
    const ex = lerp(e.prevX, e.x, alpha); const ey = lerp(e.prevY, e.y, alpha);
    computeDominantCastVector(ex, ey, lights, keyAngle, false);
    ctx.fillStyle = e.isBoss ? 'rgba(2, 4, 9, 0.30)' : 'rgba(2, 4, 9, 0.22)';
    ctx.beginPath();
    ctx.ellipse(ex + shadowScratch.ox, ey + e.radius * 0.72 + shadowScratch.oy * 0.6, e.radius * shadowScratch.scaleX, Math.max(4, e.radius * shadowScratch.scaleY), shadowScratch.angle * 0.35, 0, Math.PI * 2);
    ctx.fill();
  }

  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    if (p.hp <= 0 && !p.downed) continue;
    const px = lerp(p.prevX, p.x, alpha); const py = lerp(p.prevY, p.y, alpha);
    computeDominantCastVector(px, py, lights, keyAngle, true);
    ctx.fillStyle = 'rgba(2, 4, 9, 0.24)';
    ctx.beginPath();
    ctx.ellipse(px + shadowScratch.ox, py + p.radius * 0.75 + shadowScratch.oy * 0.6, p.radius * shadowScratch.scaleX, Math.max(4, p.radius * shadowScratch.scaleY), shadowScratch.angle * 0.35, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
