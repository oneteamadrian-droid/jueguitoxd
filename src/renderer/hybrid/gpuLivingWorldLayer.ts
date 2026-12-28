/**
 * Native PixiJS v8 Foreground GPU Living-World Atmosphere (`gpuLivingWorldLayer.ts`).
 * Mounted above `baseSprite` in `HybridRenderer` (zero per-frame allocs, zero `Math.random()`):
 * - `1.06x` camera parallax biome-specific airborne particles (`56` `'high'`, `24` `'low'`, `0` `'off'`).
 * - `1.03x` parallax volumetric diagonal god-rays (`'high'` only) with deterministic breathing intensity.
 * - Auto-attenuates foreground haze (`* 0.45`) at `<= 2 HP` so diegetic telegraphs stay razor-sharp.
 * - Exposes a zero-alloc emissive hook so hot sparks/embers/spores bloom via `emissiveBufferPass`.
 */
import { CanvasSource, Container, Sprite, Texture } from 'pixi.js';
import type { BiomeId } from '../../core/types';
import type { BloomQuality } from '../../data/visualPalette';
import { hashString32, hashUnitFloat } from '../depth/depth25DMetrics';

export const MAX_GPU_PARTICLES_HIGH = 56;
export const MAX_GPU_PARTICLES_LOW = 24;
export const GPU_PARTICLE_PARALLAX = 1.06;
export const GPU_GOD_RAY_PARALLAX = 1.03;
export const LOW_HP_HAZE_MULTIPLIER = 0.45;
const GOD_RAY_COUNT = 2;

export interface BiomeLivingWorldProfile {
  readonly biomeId: BiomeId;
  readonly primaryTint: number;
  readonly secondaryTint: number;
  readonly primaryHex: string;
  readonly secondaryHex: string;
  readonly rayTint: number;
  readonly rayAngleRad: number;
  readonly vxBase: number;
  readonly vyBase: number;
  readonly driftAmp: number;
  readonly driftFreq: number;
  readonly shardRatio: number;
  readonly hotRatio: number;
  readonly scaleMin: number;
  readonly scaleMax: number;
  readonly motionMode: 'tech_weld' | 'lava_cinder' | 'ice_needle' | 'toxic_spore' | 'void_shard';
}

export const BIOME_LIVING_WORLD_PROFILES: Record<BiomeId, BiomeLivingWorldProfile> = {
  tech: {
    biomeId: 'tech', primaryTint: 0x7dd3fc, secondaryTint: 0xfb923c, primaryHex: '#7dd3fc', secondaryHex: '#fb923c',
    rayTint: 0x7dd3fc, rayAngleRad: 0.34, vxBase: 14, vyBase: 16, driftAmp: 12, driftFreq: 1.4,
    shardRatio: 0.32, hotRatio: 0.28, scaleMin: 0.28, scaleMax: 0.68, motionMode: 'tech_weld',
  },
  lava: {
    biomeId: 'lava', primaryTint: 0xfb923c, secondaryTint: 0xfde047, primaryHex: '#fb923c', secondaryHex: '#fde047',
    rayTint: 0xfb923c, rayAngleRad: 0.28, vxBase: 8, vyBase: -42, driftAmp: 22, driftFreq: 2.1,
    shardRatio: 0.25, hotRatio: 0.65, scaleMin: 0.26, scaleMax: 0.72, motionMode: 'lava_cinder',
  },
  ice: {
    biomeId: 'ice', primaryTint: 0xbae6fd, secondaryTint: 0xffffff, primaryHex: '#bae6fd', secondaryHex: '#ffffff',
    rayTint: 0xbae6fd, rayAngleRad: 0.42, vxBase: 36, vyBase: 26, driftAmp: 14, driftFreq: 1.8,
    shardRatio: 0.72, hotRatio: 0.35, scaleMin: 0.3, scaleMax: 0.74, motionMode: 'ice_needle',
  },
  toxic: {
    biomeId: 'toxic', primaryTint: 0xa3e635, secondaryTint: 0xd9f99d, primaryHex: '#a3e635', secondaryHex: '#d9f99d',
    rayTint: 0xa3e635, rayAngleRad: 0.3, vxBase: 6, vyBase: -16, driftAmp: 28, driftFreq: 1.15,
    shardRatio: 0.08, hotRatio: 0.48, scaleMin: 0.34, scaleMax: 0.85, motionMode: 'toxic_spore',
  },
  void: {
    biomeId: 'void', primaryTint: 0xc084fc, secondaryTint: 0xfde68a, primaryHex: '#c084fc', secondaryHex: '#fde68a',
    rayTint: 0xc084fc, rayAngleRad: 0.24, vxBase: -6, vyBase: -24, driftAmp: 20, driftFreq: 1.25,
    shardRatio: 0.55, hotRatio: 0.52, scaleMin: 0.28, scaleMax: 0.76, motionMode: 'void_shard',
  },
};

export function resolveGpuParticleBudget(quality: BloomQuality): number {
  if (quality === 'off') return 0;
  return quality === 'low' ? MAX_GPU_PARTICLES_LOW : MAX_GPU_PARTICLES_HIGH;
}

export function computeForegroundHazeAttenuation(localPlayerHp: number): number {
  return localPlayerHp > 0 && localPlayerHp <= 2 ? LOW_HP_HAZE_MULTIPLIER : 1.0;
}

function buildRadialGlowCanvas(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas'); c.width = 32; c.height = 32;
  const ctx = c.getContext('2d'); if (!ctx) return null;
  const g = ctx.createRadialGradient(16, 16, 1, 16, 16, 15);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,0.72)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 32, 32);
  return c;
}

function buildShardCanvas(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas'); c.width = 24; c.height = 8;
  const ctx = c.getContext('2d'); if (!ctx) return null;
  const g = ctx.createLinearGradient(0, 4, 24, 4);
  g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, 4); ctx.lineTo(12, 1); ctx.lineTo(24, 4); ctx.lineTo(12, 7); ctx.closePath(); ctx.fill();
  return c;
}

function buildGodRayCanvas(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas'); c.width = 128; c.height = 256;
  const ctx = c.getContext('2d'); if (!ctx) return null;
  const hx = ctx.createLinearGradient(0, 0, 128, 0);
  hx.addColorStop(0, 'rgba(255,255,255,0)'); hx.addColorStop(0.32, 'rgba(255,255,255,0.65)');
  hx.addColorStop(0.5, 'rgba(255,255,255,1)'); hx.addColorStop(0.68, 'rgba(255,255,255,0.65)'); hx.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = hx; ctx.fillRect(0, 0, 128, 256);
  ctx.globalCompositeOperation = 'destination-in';
  const vy = ctx.createLinearGradient(0, 0, 0, 256);
  vy.addColorStop(0, 'rgba(255,255,255,0.92)'); vy.addColorStop(0.58, 'rgba(255,255,255,0.52)'); vy.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = vy; ctx.fillRect(0, 0, 128, 256);
  return c;
}

export interface GpuLivingWorldUpdateInput {
  readonly biomeId: BiomeId;
  readonly camX: number;
  readonly camY: number;
  readonly timeSec: number;
  readonly quality: BloomQuality;
  readonly visible: boolean;
  readonly localPlayerHp: number;
  /** True when room lamps are out: suppresses volumetric god-rays while keeping airborne particles. */
  readonly lampsOut?: boolean;
}

export interface GpuLivingWorldLayerHandle {
  readonly container: Container;
  /** God rays, apart from the particles: they are light, so they go under every silhouette. */
  readonly rays: Container;
  readonly activeParticleCount: number;
  readonly activeGodRayCount: number;
  readonly lastGodRayAlpha: number;
  resize(width: number, height: number): void;
  setVisible(visible: boolean): void;
  update(input: GpuLivingWorldUpdateInput): void;
  drawEmissiveSparks(ctx: CanvasRenderingContext2D, scale: number): void;
  dispose(): void;
}

function wrapMod(val: number, span: number): number {
  const r = val % span;
  return r < 0 ? r + span : r;
}

export function createGpuLivingWorldLayer(initialWidth = 1280, initialHeight = 720): GpuLivingWorldLayerHandle {
  const container = new Container(); container.label = 'hybrid_gpu_living_world';
  const rayContainer = new Container(); rayContainer.label = 'gpu_volumetric_god_rays';
  const particleContainer = new Container(); particleContainer.label = 'gpu_foreground_particles';
  container.addChild(particleContainer);

  const glowCanvas = buildRadialGlowCanvas();
  const shardCanvas = buildShardCanvas();
  const rayCanvas = buildGodRayCanvas();
  const glowSource = glowCanvas ? new CanvasSource({ resource: glowCanvas, resolution: 1, autoDensity: false }) : null;
  const shardSource = shardCanvas ? new CanvasSource({ resource: shardCanvas, resolution: 1, autoDensity: false }) : null;
  const raySource = rayCanvas ? new CanvasSource({ resource: rayCanvas, resolution: 1, autoDensity: false }) : null;
  const glowTex = glowSource ? new Texture({ source: glowSource }) : Texture.WHITE;
  const shardTex = shardSource ? new Texture({ source: shardSource }) : Texture.WHITE;
  const rayTex = raySource ? new Texture({ source: raySource }) : Texture.WHITE;

  let viewW = Math.max(1, initialWidth);
  let viewH = Math.max(1, initialHeight);
  let currentBiome: BiomeId = 'tech';
  let activeParticles = 0; let activeRays = 0; let lastRayAlpha = 0; let lastVisible = false;

  const raySprites: Sprite[] = [];
  const rayAnchorFrac = new Float32Array(GOD_RAY_COUNT);
  const rayWidthScale = new Float32Array(GOD_RAY_COUNT);
  const rayPhase = new Float32Array(GOD_RAY_COUNT);
  for (let i = 0; i < GOD_RAY_COUNT; i++) {
    const sp = new Sprite(rayTex);
    sp.anchor.set(0.5, 0); sp.blendMode = 'add'; sp.visible = false;
    rayContainer.addChild(sp); raySprites.push(sp);
    rayAnchorFrac[i] = 0.14 + (i / GOD_RAY_COUNT) * 0.86;
    rayWidthScale[i] = 1.35 + (i % 2) * 0.55;
    rayPhase[i] = i * 1.73 + 0.4;
  }

  const pSprites: Sprite[] = [];
  const pBaseX = new Float32Array(MAX_GPU_PARTICLES_HIGH);
  const pBaseY = new Float32Array(MAX_GPU_PARTICLES_HIGH);
  const pSpeed = new Float32Array(MAX_GPU_PARTICLES_HIGH);
  const pPhase = new Float32Array(MAX_GPU_PARTICLES_HIGH);
  const pScale = new Float32Array(MAX_GPU_PARTICLES_HIGH);
  const pIsHot = new Uint8Array(MAX_GPU_PARTICLES_HIGH);
  const pIsSecondary = new Uint8Array(MAX_GPU_PARTICLES_HIGH);
  const pIsShard = new Uint8Array(MAX_GPU_PARTICLES_HIGH);
  const pScreenX = new Float32Array(MAX_GPU_PARTICLES_HIGH);
  const pScreenY = new Float32Array(MAX_GPU_PARTICLES_HIGH);
  const pLiveAlpha = new Float32Array(MAX_GPU_PARTICLES_HIGH);
  const pLiveRadius = new Float32Array(MAX_GPU_PARTICLES_HIGH);

  const seed = hashString32('gpu-living-world-pool-v1');
  for (let i = 0; i < MAX_GPU_PARTICLES_HIGH; i++) {
    const sp = new Sprite(glowTex);
    sp.anchor.set(0.5, 0.5); sp.blendMode = 'add'; sp.visible = false;
    particleContainer.addChild(sp); pSprites.push(sp);
    pBaseX[i] = hashUnitFloat(seed, i * 7 + 1);
    pBaseY[i] = hashUnitFloat(seed, i * 7 + 2);
    pSpeed[i] = 0.65 + hashUnitFloat(seed, i * 7 + 3) * 0.95;
    pPhase[i] = hashUnitFloat(seed, i * 7 + 4) * Math.PI * 2;
    pScale[i] = hashUnitFloat(seed, i * 7 + 5);
    pIsSecondary[i] = hashUnitFloat(seed, i * 7 + 6) < 0.34 ? 1 : 0;
  }

  let configuredBiome: BiomeId | null = null;
  const applyBiomeProfile = (biomeId: BiomeId): void => {
    const profile = BIOME_LIVING_WORLD_PROFILES[biomeId] ?? BIOME_LIVING_WORLD_PROFILES.tech;
    configuredBiome = biomeId;
    const bSeed = hashString32(`gpu-lw:${biomeId}`);
    for (let i = 0; i < GOD_RAY_COUNT; i++) { raySprites[i].tint = profile.rayTint; raySprites[i].rotation = profile.rayAngleRad; }
    for (let i = 0; i < MAX_GPU_PARTICLES_HIGH; i++) {
      const sp = pSprites[i];
      const useShard = hashUnitFloat(bSeed, i * 3 + 1) < profile.shardRatio ? 1 : 0;
      const isHot = hashUnitFloat(bSeed, i * 3 + 2) < profile.hotRatio ? 1 : 0;
      pIsShard[i] = useShard; pIsHot[i] = isHot;
      sp.texture = useShard ? shardTex : glowTex;
      const isAsh = profile.motionMode === 'lava_cinder' && !isHot && pIsSecondary[i] === 0 && (i & 3) === 0;
      sp.blendMode = isAsh ? 'normal' : 'add';
      sp.tint = isAsh ? 0x57534e : pIsSecondary[i] ? profile.secondaryTint : profile.primaryTint;
    }
  };

  return {
    container,
    rays: rayContainer,
    get activeParticleCount(): number { return activeParticles; },
    get activeGodRayCount(): number { return activeRays; },
    get lastGodRayAlpha(): number { return lastRayAlpha; },
    resize(width: number, height: number): void { viewW = Math.max(1, width); viewH = Math.max(1, height); },
    setVisible(visible: boolean): void {
      lastVisible = visible; container.visible = visible;
      if (!visible) rayContainer.visible = false;
      if (!visible) { activeParticles = 0; activeRays = 0; lastRayAlpha = 0; }
    },
    update(input: GpuLivingWorldUpdateInput): void {
      const budget = input.visible ? resolveGpuParticleBudget(input.quality) : 0;
      if (budget <= 0) {
        lastVisible = false; container.visible = false; rayContainer.visible = false; activeParticles = 0; activeRays = 0; lastRayAlpha = 0;
        return;
      }
      lastVisible = true; container.visible = true; currentBiome = input.biomeId;
      if (configuredBiome !== input.biomeId) applyBiomeProfile(input.biomeId);

      const profile = BIOME_LIVING_WORLD_PROFILES[input.biomeId] ?? BIOME_LIVING_WORLD_PROFILES.tech;
      const hpAtten = computeForegroundHazeAttenuation(input.localPlayerHp);
      const t = input.timeSec;

      const showRays = input.quality === 'high' && !input.lampsOut;
      rayContainer.visible = showRays;
      activeRays = showRays ? GOD_RAY_COUNT : 0;
      if (showRays) {
        const spanW = viewW + 320; const rayH = viewH * 1.38; let avgAlpha = 0;
        for (let i = 0; i < GOD_RAY_COUNT; i++) {
          const sp = raySprites[i];
          const sx = wrapMod(rayAnchorFrac[i] * spanW - input.camX * GPU_GOD_RAY_PARALLAX * 0.35, spanW) - 160;
          const sy = -viewH * 0.14 - wrapMod(input.camY * GPU_GOD_RAY_PARALLAX * 0.08, 48);
          const alpha = (0.045 + 0.03 * (0.5 + 0.5 * Math.sin(t * 0.85 + rayPhase[i]))) * hpAtten;
          sp.visible = true; sp.position.set(sx, sy);
          sp.width = Math.max(96, viewW * 0.11) * rayWidthScale[i]; sp.height = rayH; sp.alpha = alpha;
          avgAlpha += alpha;
        }
        lastRayAlpha = avgAlpha / GOD_RAY_COUNT;
      } else {
        for (let i = 0; i < GOD_RAY_COUNT; i++) raySprites[i].visible = false;
        lastRayAlpha = 0;
      }

      activeParticles = budget;
      const pad = 48; const wrapW = viewW + pad * 2; const wrapH = viewH + pad * 2;
      const camPxX = input.camX * GPU_PARTICLE_PARALLAX; const camPxY = input.camY * GPU_PARTICLE_PARALLAX;
      for (let i = 0; i < MAX_GPU_PARTICLES_HIGH; i++) {
        const sp = pSprites[i];
        if (i >= budget) { sp.visible = false; pLiveAlpha[i] = 0; continue; }
        sp.visible = true;
        const spd = pSpeed[i]; const ph = pPhase[i];
        const isWeld = profile.motionMode === 'tech_weld' && pIsSecondary[i] === 1 && pIsHot[i] === 1;
        const vx = isWeld ? profile.vxBase * 2.2 : profile.vxBase;
        const vy = isWeld ? 115 * spd : profile.vyBase * spd;
        const swayX = Math.sin(t * profile.driftFreq * spd + ph) * profile.driftAmp;
        const swayY = Math.cos(t * profile.driftFreq * 0.8 * spd + ph) * (profile.driftAmp * 0.45);
        const sx = wrapMod(pBaseX[i] * wrapW + t * vx + swayX - camPxX, wrapW) - pad;
        const sy = wrapMod(pBaseY[i] * wrapH + t * vy + swayY - camPxY, wrapH) - pad;
        const scale = profile.scaleMin + pScale[i] * (profile.scaleMax - profile.scaleMin);
        const flicker = 0.55 + 0.45 * Math.sin(t * (isWeld ? 9.5 : 2.8) + ph * 2.1);
        const alpha = (pIsHot[i] ? 0.42 : 0.2) * flicker * (pIsHot[i] ? (0.65 + 0.35 * hpAtten) : hpAtten);

        sp.position.set(sx, sy); sp.scale.set(scale); sp.alpha = alpha;
        sp.rotation = pIsShard[i]
          ? (profile.motionMode === 'ice_needle' ? 0.62 + Math.sin(t * 1.4 + ph) * 0.25 : profile.motionMode === 'void_shard' ? t * 0.9 * spd + ph : Math.atan2(vy, vx + 0.001))
          : 0;
        pScreenX[i] = sx; pScreenY[i] = sy; pLiveAlpha[i] = alpha; pLiveRadius[i] = (pIsShard[i] ? 4.2 : 5.2) * scale;
      }
    },
    drawEmissiveSparks(ctx: CanvasRenderingContext2D, scale: number): void {
      if (!lastVisible || activeParticles <= 0) return;
      const profile = BIOME_LIVING_WORLD_PROFILES[currentBiome] ?? BIOME_LIVING_WORLD_PROFILES.tech;
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.scale(scale, scale); ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < activeParticles; i++) {
        if (!pIsHot[i] || pLiveAlpha[i] <= 0.08) continue;
        ctx.fillStyle = pIsSecondary[i] ? profile.secondaryHex : profile.primaryHex;
        ctx.globalAlpha = pLiveAlpha[i] * 0.72;
        ctx.beginPath(); ctx.arc(pScreenX[i], pScreenY[i], Math.max(1.8, pLiveRadius[i]), 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    },
    dispose(): void {
      for (let i = 0; i < raySprites.length; i++) raySprites[i].texture = Texture.EMPTY;
      for (let i = 0; i < pSprites.length; i++) pSprites[i].texture = Texture.EMPTY;
      if (glowSource) { glowTex.destroy(false); glowSource.destroy(); }
      if (shardSource) { shardTex.destroy(false); shardSource.destroy(); }
      if (raySource) { rayTex.destroy(false); raySource.destroy(); }
      container.destroy({ children: true });
      rayContainer.destroy({ children: true });
    },
  };
}
