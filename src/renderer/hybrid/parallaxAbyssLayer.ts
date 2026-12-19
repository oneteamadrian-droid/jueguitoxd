/**
 * Native PixiJS v8 3-Layer GPU Parallax Abyss (`parallaxAbyssLayer.ts`).
 * Mounted strictly behind `baseSprite` in `HybridRenderer` across all 5 biomes:
 * - Layer 0: Deep vertical abyss gradient + animated 2-octave GLSL `fbm` rising mist (`'high'`; static on `'low'`).
 * - Layer 1 (`0.22x` parallax): Tiled deterministic deep megastructures.
 * - Layer 2 (`0.48x` parallax): Mid-depth girders, cables, catwalks & pulsing warning beacons (skipped on `'low'`).
 */
import {
  CanvasSource,
  Container,
  defaultFilterVert,
  Filter,
  GlProgram,
  Sprite,
  Texture,
  TilingSprite,
  UniformGroup,
} from 'pixi.js';
import type { BiomeId } from '../../core/types';
import type { BloomQuality } from '../../data/visualPalette';
import { hashString32, hashUnitFloat } from '../depth/depth25DMetrics';

export interface BiomeAbyssProfile {
  readonly biomeId: BiomeId;
  readonly topRgb: readonly [number, number, number];
  readonly bottomRgb: readonly [number, number, number];
  readonly mistRgb: readonly [number, number, number];
  readonly megaSilhouetteHex: string;
  readonly megaAccentHex: string;
  readonly midGirderHex: string;
  readonly beaconHex: string;
  readonly beaconSecondaryHex: string;
  readonly mistSpeed: number;
  readonly mistDensity: number;
}

export const BIOME_ABYSS_PROFILES: Record<BiomeId, BiomeAbyssProfile> = {
  tech: {
    biomeId: 'tech', topRgb: [0.024, 0.039, 0.075], bottomRgb: [0.008, 0.014, 0.028], mistRgb: [0.14, 0.44, 0.68],
    megaSilhouetteHex: '#0b1220', megaAccentHex: '#38bdf8', midGirderHex: '#131d2e',
    beaconHex: '#38bdf8', beaconSecondaryHex: '#fbbf24', mistSpeed: 0.14, mistDensity: 0.42,
  },
  lava: {
    biomeId: 'lava', topRgb: [0.075, 0.022, 0.018], bottomRgb: [0.14, 0.035, 0.012], mistRgb: [0.95, 0.34, 0.1],
    megaSilhouetteHex: '#190b0a', megaAccentHex: '#ff5a1f', midGirderHex: '#231210',
    beaconHex: '#fb923c', beaconSecondaryHex: '#fde047', mistSpeed: 0.2, mistDensity: 0.52,
  },
  ice: {
    biomeId: 'ice', topRgb: [0.024, 0.058, 0.105], bottomRgb: [0.01, 0.025, 0.052], mistRgb: [0.42, 0.78, 0.96],
    megaSilhouetteHex: '#0d1d30', megaAccentHex: '#7dd3fc', midGirderHex: '#152a42',
    beaconHex: '#bae6fd', beaconSecondaryHex: '#38bdf8', mistSpeed: 0.12, mistDensity: 0.44,
  },
  toxic: {
    biomeId: 'toxic', topRgb: [0.024, 0.058, 0.028], bottomRgb: [0.012, 0.034, 0.014], mistRgb: [0.46, 0.78, 0.14],
    megaSilhouetteHex: '#0e1b10', megaAccentHex: '#84cc16', midGirderHex: '#162617',
    beaconHex: '#a3e635', beaconSecondaryHex: '#bef264', mistSpeed: 0.16, mistDensity: 0.48,
  },
  void: {
    biomeId: 'void', topRgb: [0.048, 0.02, 0.088], bottomRgb: [0.016, 0.008, 0.034], mistRgb: [0.62, 0.28, 0.92],
    megaSilhouetteHex: '#140c24', megaAccentHex: '#a855f7', midGirderHex: '#1d1233',
    beaconHex: '#c084fc', beaconSecondaryHex: '#fde68a', mistSpeed: 0.15, mistDensity: 0.5,
  },
};

export const PARALLAX_DEEP_FACTOR = 0.22;
export const PARALLAX_MID_FACTOR = 0.48;

/** Layer count scaling: 3 on `'high'` (PC), 1 on `'low'` (Google Play/mobile), 0 on `'off'`. */
export function resolveAbyssActiveLayerCount(quality: BloomQuality): number {
  if (quality === 'off') return 0;
  return quality === 'low' ? 1 : 3;
}

const ABYSS_MIST_FRAG = `
in vec2 vTextureCoord;
out vec4 finalColor;

uniform vec4 uInputSize;
uniform vec4 uOutputFrame;
uniform float uTime;
uniform vec2 uCamOffset;
uniform vec3 uTopColor;
uniform vec3 uBottomColor;
uniform vec3 uMistColor;
uniform float uMistDensity;
uniform float uMistSpeed;
uniform float uEnableMist;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float valueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x), mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm2(vec2 p) {
  return valueNoise(p) * 0.65 + valueNoise(p * 2.13 + vec2(17.4, 9.2)) * 0.35;
}
void main(void) {
  vec2 maxUv = max(uOutputFrame.zw * uInputSize.zw, vec2(0.0001));
  vec2 uv = clamp(vTextureCoord / maxUv, 0.0, 1.0);
  vec3 col = mix(uTopColor, uBottomColor, smoothstep(0.0, 1.0, uv.y));
  if (uEnableMist > 0.5) {
    vec2 drift = vec2(uCamOffset.x * 0.11 + uTime * uMistSpeed * 0.35, uCamOffset.y * 0.11 + uTime * uMistSpeed);
    float n1 = fbm2(uv * vec2(3.6, 2.4) + drift);
    float n2 = fbm2(uv * vec2(6.2, 4.1) - vec2(drift.x * 0.6, -drift.y * 1.25));
    float mist = smoothstep(0.28, 0.88, n1 * 0.62 + n2 * 0.38);
    float depthBand = 0.35 + 0.65 * smoothstep(0.15, 0.98, uv.y);
    col += uMistColor * mist * depthBand * uMistDensity * 0.42;
  }
  finalColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

interface BiomeTileTextures {
  readonly deep: Texture;
  readonly mid: Texture;
  readonly deepSource: CanvasSource;
  readonly midSource: CanvasSource;
}

function buildDeepMegastructureCanvas(profile: BiomeAbyssProfile): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  const seed = hashString32(`abyss-deep:${profile.biomeId}`);
  ctx.clearRect(0, 0, size, size);

  if (profile.biomeId === 'tech') {
    for (let i = 0; i < 4; i++) {
      const sx = 24 + i * 126 + Math.round(hashUnitFloat(seed, i * 5) * 18);
      const sw = 54 + Math.round(hashUnitFloat(seed, i * 7 + 1) * 30);
      ctx.fillStyle = profile.megaSilhouetteHex; ctx.fillRect(sx, 0, sw, size);
      ctx.fillStyle = 'rgba(148, 163, 184, 0.07)'; ctx.fillRect(sx, 0, 2, size);
      for (let vy = 42; vy < size; vy += 116) {
        ctx.fillStyle = '#04070d'; ctx.fillRect(sx + 10, vy, sw - 20, 18);
        ctx.fillStyle = profile.megaAccentHex; ctx.globalAlpha = 0.42;
        ctx.fillRect(sx + 14, vy + 7, sw - 28, 4); ctx.globalAlpha = 1;
      }
    }
    ctx.fillStyle = '#0d1626'; ctx.fillRect(0, 224, size, 28);
  } else if (profile.biomeId === 'lava') {
    for (let i = 0; i < 3; i++) {
      const ax = i * 172;
      ctx.fillStyle = profile.megaSilhouetteHex;
      ctx.beginPath(); ctx.moveTo(ax, size); ctx.lineTo(ax + 38, 60); ctx.lineTo(ax + 122, 60); ctx.lineTo(ax + 162, size); ctx.closePath(); ctx.fill();
      ctx.fillStyle = profile.megaAccentHex; ctx.globalAlpha = 0.46; ctx.fillRect(ax + 74, 0, 10, size);
      ctx.fillStyle = '#fde047'; ctx.globalAlpha = 0.35; ctx.fillRect(ax + 77, 0, 4, size); ctx.globalAlpha = 1;
    }
  } else if (profile.biomeId === 'ice') {
    for (let i = 0; i < 5; i++) {
      const cx = 48 + i * 102; const w = 36 + Math.round(hashUnitFloat(seed, i * 11) * 26);
      const tipY = 18 + (i % 2) * 56;
      ctx.fillStyle = profile.megaSilhouetteHex;
      ctx.beginPath(); ctx.moveTo(cx, tipY); ctx.lineTo(cx + w, size); ctx.lineTo(cx - w, size); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = profile.megaAccentHex; ctx.globalAlpha = 0.24; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(cx, tipY); ctx.lineTo(cx, size); ctx.stroke(); ctx.globalAlpha = 1;
    }
  } else if (profile.biomeId === 'toxic') {
    for (let i = 0; i < 4; i++) {
      const vx = 30 + i * 124;
      ctx.fillStyle = profile.megaSilhouetteHex; ctx.fillRect(vx, 34, 68, size - 34);
      ctx.fillStyle = profile.megaAccentHex; ctx.globalAlpha = 0.28; ctx.fillRect(vx + 10, 96 + (i % 2) * 140, 48, 86); ctx.globalAlpha = 1;
    }
  } else {
    ctx.strokeStyle = profile.megaSilhouetteHex; ctx.lineWidth = 22;
    ctx.beginPath(); ctx.arc(256, 256, 178, 0.2, Math.PI * 1.75); ctx.stroke();
    ctx.strokeStyle = profile.megaAccentHex; ctx.globalAlpha = 0.34; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(256, 256, 178, 0.2, Math.PI * 1.75); ctx.stroke(); ctx.globalAlpha = 1;
    ctx.fillStyle = profile.megaSilhouetteHex; ctx.fillRect(62, 74, 34, 210); ctx.fillRect(412, 180, 36, 240);
  }
  return c;
}

function buildMidDepthArchitectureCanvas(profile: BiomeAbyssProfile): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.clearRect(0, 0, size, size);

  ctx.strokeStyle = profile.midGirderHex; ctx.lineWidth = 10;
  ctx.beginPath(); ctx.moveTo(0, 128); ctx.lineTo(512, 384); ctx.moveTo(0, 384); ctx.lineTo(512, 128); ctx.stroke();

  ctx.fillStyle = profile.midGirderHex; ctx.fillRect(0, 248, 220, 14); ctx.fillRect(284, 248, 228, 14);
  ctx.fillStyle = 'rgba(226, 232, 240, 0.08)'; ctx.fillRect(0, 248, 220, 1.5); ctx.fillRect(284, 248, 228, 1.5);

  ctx.strokeStyle = 'rgba(10, 14, 22, 0.72)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(86, 0); ctx.quadraticCurveTo(132, 130, 178, 248);
  ctx.moveTo(340, 0); ctx.quadraticCurveTo(382, 118, 418, 248); ctx.stroke();

  const beacons = [
    { x: 112, y: 244, col: profile.beaconHex },
    { x: 386, y: 244, col: profile.beaconSecondaryHex },
    { x: 256, y: 256, col: profile.beaconHex },
  ];
  for (let i = 0; i < beacons.length; i++) {
    const b = beacons[i];
    ctx.fillStyle = b.col; ctx.globalAlpha = 0.22;
    ctx.beginPath(); ctx.arc(b.x, b.y, 13, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 0.92;
    ctx.beginPath(); ctx.arc(b.x, b.y, 3.2, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  return c;
}

export interface ParallaxAbyssUpdateInput {
  readonly biomeId: BiomeId;
  readonly camX: number;
  readonly camY: number;
  readonly timeSec: number;
  readonly quality: BloomQuality;
  readonly visible: boolean;
}

export interface ParallaxAbyssLayerHandle {
  readonly container: Container;
  readonly activeLayerCount: number;
  resize(width: number, height: number): void;
  update(input: ParallaxAbyssUpdateInput): void;
  dispose(): void;
}

export function createParallaxAbyssLayer(initialWidth = 1280, initialHeight = 720): ParallaxAbyssLayerHandle {
  const container = new Container();
  container.label = 'hybrid_parallax_abyss';

  const backdrop = new Sprite(Texture.WHITE);
  backdrop.width = initialWidth; backdrop.height = initialHeight;
  const deepLayer = new TilingSprite({ texture: Texture.EMPTY, width: initialWidth, height: initialHeight });
  const midLayer = new TilingSprite({ texture: Texture.EMPTY, width: initialWidth, height: initialHeight });
  deepLayer.alpha = 0.82; midLayer.alpha = 0.78;
  container.addChild(backdrop, deepLayer, midLayer);

  const topColorVec = new Float32Array(BIOME_ABYSS_PROFILES.tech.topRgb);
  const bottomColorVec = new Float32Array(BIOME_ABYSS_PROFILES.tech.bottomRgb);
  const mistColorVec = new Float32Array(BIOME_ABYSS_PROFILES.tech.mistRgb);
  const camOffsetVec = new Float32Array([0, 0]);

  const mistUniforms = new UniformGroup({
    uTime: { value: 0, type: 'f32' },
    uCamOffset: { value: camOffsetVec, type: 'vec2<f32>' },
    uTopColor: { value: topColorVec, type: 'vec3<f32>' },
    uBottomColor: { value: bottomColorVec, type: 'vec3<f32>' },
    uMistColor: { value: mistColorVec, type: 'vec3<f32>' },
    uMistDensity: { value: BIOME_ABYSS_PROFILES.tech.mistDensity, type: 'f32' },
    uMistSpeed: { value: BIOME_ABYSS_PROFILES.tech.mistSpeed, type: 'f32' },
    uEnableMist: { value: 1, type: 'f32' },
  });
  const mistFilter: Filter | null =
    typeof document !== 'undefined'
      ? new Filter({
          glProgram: GlProgram.from({ vertex: defaultFilterVert, fragment: ABYSS_MIST_FRAG, name: 'hybrid-abyss-fbm-mist' }),
          resources: { abyssMistUniforms: mistUniforms },
          resolution: 0.5,
        })
      : null;
  if (mistFilter) backdrop.filters = [mistFilter];

  const biomeTextures = new Map<BiomeId, BiomeTileTextures>();
  let currentBiome: BiomeId | null = null;
  let currentActiveLayers = 3;

  const ensureBiomeTextures = (biomeId: BiomeId): BiomeTileTextures | null => {
    const cached = biomeTextures.get(biomeId);
    if (cached) return cached;
    const profile = BIOME_ABYSS_PROFILES[biomeId] ?? BIOME_ABYSS_PROFILES.tech;
    const deepCanvas = buildDeepMegastructureCanvas(profile);
    const midCanvas = buildMidDepthArchitectureCanvas(profile);
    if (!deepCanvas || !midCanvas) return null;
    const deepSource = new CanvasSource({ resource: deepCanvas, resolution: 1, autoDensity: false });
    const midSource = new CanvasSource({ resource: midCanvas, resolution: 1, autoDensity: false });
    const entry: BiomeTileTextures = {
      deep: new Texture({ source: deepSource }), mid: new Texture({ source: midSource }), deepSource, midSource,
    };
    biomeTextures.set(biomeId, entry);
    return entry;
  };

  return {
    container,
    get activeLayerCount(): number { return currentActiveLayers; },
    resize(width: number, height: number): void {
      const w = Math.max(1, width); const h = Math.max(1, height);
      backdrop.width = w; backdrop.height = h;
      deepLayer.width = w; deepLayer.height = h;
      midLayer.width = w; midLayer.height = h;
    },
    update(input: ParallaxAbyssUpdateInput): void {
      const layers = input.visible ? resolveAbyssActiveLayerCount(input.quality) : 0;
      currentActiveLayers = layers;
      container.visible = layers > 0;
      if (layers === 0) return;

      const profile = BIOME_ABYSS_PROFILES[input.biomeId] ?? BIOME_ABYSS_PROFILES.tech;
      topColorVec.set(profile.topRgb);
      bottomColorVec.set(profile.bottomRgb);
      mistColorVec.set(profile.mistRgb);
      camOffsetVec[0] = input.camX * 0.0025;
      camOffsetVec[1] = input.camY * 0.0025;

      mistUniforms.uniforms.uTime = input.timeSec;
      mistUniforms.uniforms.uMistDensity = profile.mistDensity;
      mistUniforms.uniforms.uMistSpeed = profile.mistSpeed;
      mistUniforms.uniforms.uEnableMist = layers >= 3 ? 1 : 0;

      const showParallax = layers >= 3;
      deepLayer.visible = showParallax;
      midLayer.visible = showParallax;
      if (!showParallax) return;

      if (currentBiome !== input.biomeId) {
        currentBiome = input.biomeId;
        const tex = ensureBiomeTextures(input.biomeId);
        if (tex) { deepLayer.texture = tex.deep; midLayer.texture = tex.mid; }
      }
      deepLayer.tilePosition.set(-input.camX * PARALLAX_DEEP_FACTOR, -input.camY * PARALLAX_DEEP_FACTOR);
      midLayer.tilePosition.set(-input.camX * PARALLAX_MID_FACTOR, -input.camY * PARALLAX_MID_FACTOR);
      midLayer.alpha = 0.72 + 0.1 * Math.sin(input.timeSec * 2.4);
    },
    dispose(): void {
      backdrop.filters = [];
      mistFilter?.destroy();
      deepLayer.texture = Texture.EMPTY;
      midLayer.texture = Texture.EMPTY;
      for (const entry of biomeTextures.values()) {
        entry.deep.destroy(false); entry.mid.destroy(false);
        entry.deepSource.destroy(); entry.midSource.destroy();
      }
      biomeTextures.clear();
      container.destroy({ children: true });
    },
  };
}
