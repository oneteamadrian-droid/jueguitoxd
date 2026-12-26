/**
 * Single-pass PixiJS v8 Cinematic Atmosphere Filter (`hybrid-cinematic-atmosphere`).
 * Combines 5-biome dark color grading (smooth 0.6s crossfade), animated film grain,
 * damage chromatic aberration, reactive vignette, low-HP crimson-dark edge tension,
 * and subtle `lava`/`void` heat-rift shimmer with zero per-frame allocations.
 */
import { Filter, UniformGroup } from 'pixi.js';
import { DAMAGE_FRINGE } from '../../data/combatReadability';
import { createHybridGlProgram, glslFloat } from './hybridGlProgram';
import type { BiomeId } from '../../core/types';
import type { BloomQuality } from '../../data/visualPalette';
import { isCosmeticFeatureEnabled } from '../../systems/atmosphereAndCamera';

export interface BiomeCinematicGrade {
  readonly shadowTint: readonly [number, number, number];
  readonly highlightTint: readonly [number, number, number];
  readonly contrast: number;
  readonly saturation: number;
}

export const CINEMATIC_ATMOSPHERE_DEFAULTS = {
  crossfadeSec: 0.6,
  grainHigh: 0.042,
  grainLow: 0.020,
  grainOff: 0.0,
  shimmerHigh: 0.0018,
  vignetteRadius: 0.52,
  vignetteStrength: 0.38,
} as const;

export const BIOME_CINEMATIC_GRADING: Record<BiomeId, BiomeCinematicGrade> = {
  tech: {
    shadowTint: [0.02, 0.047, 0.094],
    highlightTint: [1.03, 1.01, 0.98],
    contrast: 1.22,
    saturation: 0.94,
  },
  lava: {
    shadowTint: [0.11, 0.03, 0.02],
    highlightTint: [1.06, 0.94, 0.86],
    contrast: 1.09,
    saturation: 1.06,
  },
  ice: {
    shadowTint: [0.02, 0.07, 0.13],
    highlightTint: [0.92, 1.0, 1.06],
    contrast: 1.05,
    saturation: 0.94,
  },
  toxic: {
    shadowTint: [0.03, 0.09, 0.04],
    highlightTint: [0.98, 1.04, 0.88],
    contrast: 1.08,
    saturation: 1.02,
  },
  void: {
    shadowTint: [0.07, 0.02, 0.12],
    highlightTint: [1.02, 0.92, 1.08],
    contrast: 1.12,
    saturation: 1.04,
  },
};

export function resolveCinematicGrainStrength(quality: BloomQuality): number {
  if (quality === 'off') return CINEMATIC_ATMOSPHERE_DEFAULTS.grainOff;
  return quality === 'low' ? CINEMATIC_ATMOSPHERE_DEFAULTS.grainLow : CINEMATIC_ATMOSPHERE_DEFAULTS.grainHigh;
}

export function resolveCinematicShimmerStrength(
  biomeId: BiomeId,
  quality: BloomQuality,
  degradeTier: number,
): number {
  if (quality !== 'high') return 0;
  if (biomeId !== 'lava' && biomeId !== 'void') return 0;
  if (!isCosmeticFeatureEnabled(degradeTier, 'heat_shimmer')) return 0;
  return CINEMATIC_ATMOSPHERE_DEFAULTS.shimmerHigh;
}

const CINEMATIC_ATMOSPHERE_FRAG = `
in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform vec4 uInputSize;
uniform vec4 uOutputFrame;
uniform float uTime;
uniform float uChromatic;
uniform float uVignetteRadius;
uniform float uVignetteStrength;
uniform vec3 uShadowTint;
uniform vec3 uHighlightTint;
uniform float uContrast;
uniform float uSaturation;
uniform float uGrainStrength;
uniform float uShimmerStrength;
uniform float uLowHpTension;

float filmHash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

vec3 acesFilmic(vec3 x) {
  const float a = 2.51;
  const float b = 0.03;
  const float c = 2.43;
  const float d = 0.59;
  const float e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

void main(void) {
  vec2 maxUv = max(uOutputFrame.zw * uInputSize.zw, vec2(0.0001));
  vec2 normUv = vTextureCoord / maxUv;
  vec2 sampleUv = vTextureCoord;

  // 1. Subtle edge-weighted heat / void-rift shimmer
  if (uShimmerStrength > 0.00001) {
    float edgeMask = smoothstep(0.22, 0.95, length(normUv - vec2(0.5)) * 1.41421356);
    float waveX = sin(normUv.y * 28.0 + uTime * 3.1) * 0.6 + sin(normUv.y * 54.0 - uTime * 2.2) * 0.4;
    float waveY = cos(normUv.x * 24.0 + uTime * 2.4) * 0.5;
    vec2 shimOffset = vec2(waveX, waveY) * uShimmerStrength * edgeMask * maxUv;
    sampleUv = clamp(sampleUv + shimOffset, vec2(0.0), maxUv);
  }

  vec4 base = texture(uTexture, sampleUv);
  vec3 rgb = base.rgb;

  // 2. Damage colour split: only at the edges, in px, with the middle of the screen untouched (see fringeWeightAt)
  vec2 fromCenter = normUv - vec2(0.5);
  float fringe = uChromatic * smoothstep(${glslFloat(DAMAGE_FRINGE.cleanHalfAxis)}, 1.0, max(abs(fromCenter.x), abs(fromCenter.y)) * 2.0);
  if (fringe > 0.0001) {
    vec2 shift = normalize(fromCenter) * (fringe * ${glslFloat(DAMAGE_FRINGE.maxOffsetPx / 2)}) * uInputSize.zw;
    vec2 uvR = clamp(sampleUv + shift, vec2(0.0), maxUv);
    vec2 uvB = clamp(sampleUv - shift, vec2(0.0), maxUv);
    rgb = vec3(texture(uTexture, uvR).r, base.g, texture(uTexture, uvB).b);
  }

  // 3. ACES-inspired filmic tone curve + per-biome split-tone cinema grading
  vec3 filmic = acesFilmic(max(rgb, vec3(0.0)) * 1.18);
  float lum = dot(filmic, vec3(0.2126, 0.7152, 0.0722));
  vec3 graded = mix(vec3(lum), filmic, uSaturation);
  graded = (graded - vec3(0.5)) * mix(1.0, uContrast, 0.72) + vec3(0.5);
  float shadowMask = clamp(1.0 - smoothstep(0.05, 0.62, lum), 0.0, 1.0);
  float highlightMask = clamp(smoothstep(0.45, 0.95, lum), 0.0, 1.0);
  graded = mix(graded, graded + uShadowTint * 0.48, shadowMask * 0.72);
  graded = mix(graded, graded * uHighlightTint, highlightMask * 0.55);

  // 4. Reactive vignette + low-HP crimson-dark edge tension
  float dist = length(normUv - vec2(0.5)) * 1.41421356;
  float vigMask = smoothstep(uVignetteRadius, 1.15, dist);
  float vig = 1.0 - vigMask * uVignetteStrength;
  graded *= vig;
  if (uLowHpTension > 0.001) {
    float hpEdge = smoothstep(0.48, 1.08, dist) * uLowHpTension;
    graded = mix(graded, vec3(0.42, 0.03, 0.07), hpEdge * 0.42);
  }

  // 5. Highlight-attenuated animated film grain
  if (uGrainStrength > 0.0001) {
    float g = filmHash(normUv * 380.0 + vec2(fract(uTime * 13.7) * 97.0, fract(uTime * 7.3) * 53.0)) - 0.5;
    float lumAtten = 1.0 - smoothstep(0.65, 1.0, lum) * 0.7;
    graded += g * uGrainStrength * lumAtten;
  }

  finalColor = vec4(clamp(graded, 0.0, 1.0), base.a);
}
`;

export interface CinematicAtmosphereOptions {
  readonly quality: BloomQuality;
  readonly vignetteRadius?: number;
  readonly vignetteStrength?: number;
  readonly initialBiomeId?: BiomeId;
}

export interface CinematicAtmosphereFrameInput {
  readonly dtSec: number;
  readonly timeSec: number;
  readonly biomeId: BiomeId;
  readonly quality: BloomQuality;
  readonly chromatic01: number;
  readonly lowHpRatio01: number;
  readonly degradeTier: number;
}

export interface CinematicAtmosphereFilterHandle {
  readonly filter: Filter;
  update(input: CinematicAtmosphereFrameInput): void;
  setChromatic(intensity01: number): void;
  dispose(): void;
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

export function createCinematicAtmosphereFilter(
  options: CinematicAtmosphereOptions,
): CinematicAtmosphereFilterHandle {
  const initialGrade = BIOME_CINEMATIC_GRADING[options.initialBiomeId ?? 'tech'] ?? BIOME_CINEMATIC_GRADING.tech;
  const shadowVec = new Float32Array(initialGrade.shadowTint);
  const highlightVec = new Float32Array(initialGrade.highlightTint);

  const uniforms = new UniformGroup({
    uTime: { value: 0, type: 'f32' },
    uChromatic: { value: 0, type: 'f32' },
    uVignetteRadius: { value: options.vignetteRadius ?? CINEMATIC_ATMOSPHERE_DEFAULTS.vignetteRadius, type: 'f32' },
    uVignetteStrength: { value: options.vignetteStrength ?? CINEMATIC_ATMOSPHERE_DEFAULTS.vignetteStrength, type: 'f32' },
    uShadowTint: { value: shadowVec, type: 'vec3<f32>' },
    uHighlightTint: { value: highlightVec, type: 'vec3<f32>' },
    uContrast: { value: initialGrade.contrast, type: 'f32' },
    uSaturation: { value: initialGrade.saturation, type: 'f32' },
    uGrainStrength: { value: resolveCinematicGrainStrength(options.quality), type: 'f32' },
    uShimmerStrength: { value: 0, type: 'f32' },
    uLowHpTension: { value: 0, type: 'f32' },
  });

  const filter = new Filter({
    glProgram: createHybridGlProgram('hybrid-cinematic-atmosphere', CINEMATIC_ATMOSPHERE_FRAG),
    resources: { cinematicUniforms: uniforms },
    resolution: 1,
  });

  let curContrast = initialGrade.contrast;
  let curSaturation = initialGrade.saturation;

  return {
    filter,
    setChromatic(intensity01: number): void {
      uniforms.uniforms.uChromatic = clamp01(intensity01);
    },
    update(input: CinematicAtmosphereFrameInput): void {
      const target = BIOME_CINEMATIC_GRADING[input.biomeId] ?? BIOME_CINEMATIC_GRADING.tech;
      const dt = Number.isFinite(input.dtSec) && input.dtSec > 0 ? Math.min(0.1, input.dtSec) : 0;
      const blend = dt > 0 ? 1 - Math.exp((-dt * 4.5) / CINEMATIC_ATMOSPHERE_DEFAULTS.crossfadeSec) : 1;

      shadowVec[0] += (target.shadowTint[0] - shadowVec[0]) * blend;
      shadowVec[1] += (target.shadowTint[1] - shadowVec[1]) * blend;
      shadowVec[2] += (target.shadowTint[2] - shadowVec[2]) * blend;

      highlightVec[0] += (target.highlightTint[0] - highlightVec[0]) * blend;
      highlightVec[1] += (target.highlightTint[1] - highlightVec[1]) * blend;
      highlightVec[2] += (target.highlightTint[2] - highlightVec[2]) * blend;

      curContrast += (target.contrast - curContrast) * blend;
      curSaturation += (target.saturation - curSaturation) * blend;

      const lowHp = clamp01(input.lowHpRatio01);
      const pulse = lowHp > 0 ? 0.6 + 0.4 * Math.sin(input.timeSec * 5.7) : 0;
      const vigBase = options.vignetteStrength ?? CINEMATIC_ATMOSPHERE_DEFAULTS.vignetteStrength;

      uniforms.uniforms.uTime = input.timeSec;
      uniforms.uniforms.uChromatic = clamp01(input.chromatic01);
      uniforms.uniforms.uContrast = curContrast;
      uniforms.uniforms.uSaturation = curSaturation;
      uniforms.uniforms.uGrainStrength = resolveCinematicGrainStrength(input.quality);
      uniforms.uniforms.uShimmerStrength = resolveCinematicShimmerStrength(input.biomeId, input.quality, input.degradeTier);
      uniforms.uniforms.uLowHpTension = lowHp * pulse;
      uniforms.uniforms.uVignetteStrength = vigBase + lowHp * 0.1 * pulse;
    },
    dispose(): void {
      filter.destroy();
    },
  };
}
