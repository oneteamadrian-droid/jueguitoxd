import {
  BlurFilter,
  Container,
  defaultFilterVert,
  Filter,
  GlProgram,
  UniformGroup,
} from 'pixi.js';
import type { BloomQuality } from '../../data/visualPalette';
import {
  createArchitectShockwaveFilter,
  ShockwaveRingBuffer,
} from './architectShockwaveFilter';

export type { BloomQuality };

export interface PostFxBlurConfig {
  readonly strength: number;
  readonly quality: number;
  readonly resolution: number;
}

/** Shared post-FX tuning; calibrated at 0.62 so only bright energy, projectiles, telegraphs, and hit flashes bloom. */
export const POST_FX_DEFAULTS = {
  bloomThreshold: 0.62,
  bloomIntensityHigh: 0.85,
  bloomIntensityLow: 0.65,
  blurHigh: { strength: 8, quality: 3, resolution: 1 } as PostFxBlurConfig,
  blurLow: { strength: 5, quality: 1, resolution: 0.5 } as PostFxBlurConfig,
  chromaticMaxOffset: 0.012,
  vignetteRadius: 0.58,
  vignetteStrength: 0.28,
} as const;

export interface BloomQualityEnv {
  readonly reducedMotion?: boolean;
  readonly coarsePointer?: boolean;
  readonly maxTouchPoints?: number;
  readonly viewportMinSide?: number;
}

/**
 * Resolves the Steam-first default bloom quality from motion, pointer, and viewport signals.
 * - `reducedMotion === true` -> `'off'`
 * - `coarsePointer === true || (maxTouchPoints > 0 && viewportMinSide <= 900)` -> `'low'`
 * - otherwise (desktop default) -> `'high'`
 */
export function resolveDefaultBloomQuality(env?: BloomQualityEnv): BloomQuality {
  let reducedMotion = false;
  let coarsePointer = false;
  let maxTouchPoints = 0;
  let viewportMinSide = Number.POSITIVE_INFINITY;

  if (env !== undefined) {
    reducedMotion = env.reducedMotion ?? false;
    coarsePointer = env.coarsePointer ?? false;
    maxTouchPoints = env.maxTouchPoints ?? 0;
    viewportMinSide = env.viewportMinSide ?? Number.POSITIVE_INFINITY;
  } else if (typeof window !== 'undefined') {
    try {
      reducedMotion = Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    } catch {
      reducedMotion = false;
    }
    try {
      coarsePointer = Boolean(window.matchMedia?.('(pointer: coarse)').matches);
    } catch {
      coarsePointer = false;
    }
    if (typeof navigator !== 'undefined' && typeof navigator.maxTouchPoints === 'number') {
      maxTouchPoints = navigator.maxTouchPoints;
    }
    const minSide = Math.min(window.innerWidth || Number.POSITIVE_INFINITY, window.innerHeight || Number.POSITIVE_INFINITY);
    if (Number.isFinite(minSide) && minSide > 0) {
      viewportMinSide = minSide;
    }
  }

  if (reducedMotion) return 'off';
  if (coarsePointer || (maxTouchPoints > 0 && viewportMinSide <= 900)) return 'low';
  return 'high';
}

const BRIGHT_PASS_FRAG = `
in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform float uThreshold;
uniform float uIntensity;

void main(void) {
  vec4 color = texture(uTexture, vTextureCoord);
  float lum = dot(color.rgb, vec3(0.2126, 0.7152, 0.0722));
  float soft = max(0.08, uThreshold * 0.25);
  float weight = smoothstep(uThreshold - soft, uThreshold + soft, lum);
  vec3 bright = color.rgb * weight * uIntensity;
  float alpha = clamp(max(bright.r, max(bright.g, bright.b)), 0.0, 1.0);
  finalColor = vec4(bright, alpha);
}
`;

const CHROMATIC_VIGNETTE_FRAG = `
in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform vec4 uInputSize;
uniform vec4 uOutputFrame;
uniform float uChromatic;
uniform float uMaxOffset;
uniform float uVignetteRadius;
uniform float uVignetteStrength;

void main(void) {
  vec2 maxUv = max(uOutputFrame.zw * uInputSize.zw, vec2(0.0001));
  vec2 normUv = vTextureCoord / maxUv;
  vec4 base = texture(uTexture, vTextureCoord);
  vec3 rgb = base.rgb;

  if (uChromatic > 0.0001) {
    vec2 shift = (normUv - vec2(0.5)) * uChromatic * uMaxOffset * maxUv;
    vec2 uvR = clamp(vTextureCoord + shift, vec2(0.0), maxUv);
    vec2 uvB = clamp(vTextureCoord - shift, vec2(0.0), maxUv);
    rgb = vec3(texture(uTexture, uvR).r, base.g, texture(uTexture, uvB).b);
  }

  float dist = length(normUv - vec2(0.5)) * 1.41421356;
  float vig = 1.0 - smoothstep(uVignetteRadius, 1.15, dist) * uVignetteStrength;
  finalColor = vec4(rgb * vig, base.a);
}
`;

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

/** Returns the blur preset matching `bloomPipeline.ts`, or `null` when bloom is `'off'`. */
export function resolvePostFxBlurConfig(quality: BloomQuality): PostFxBlurConfig | null {
  if (quality === 'off') return null;
  return quality === 'low' ? POST_FX_DEFAULTS.blurLow : POST_FX_DEFAULTS.blurHigh;
}

function destroyFilters(filters: Filter[]): void {
  for (let i = 0; i < filters.length; i += 1) {
    filters[i].destroy();
  }
}

export interface HybridPostFxOptions {
  readonly quality?: BloomQuality;
  readonly bloomThreshold?: number;
  readonly chromaticMaxOffset?: number;
  readonly vignetteRadius?: number;
  readonly vignetteStrength?: number;
}

export interface HybridPostFxPipeline {
  readonly quality: BloomQuality;
  readonly bloomThreshold: number;
  readonly chromaticIntensity: number;
  readonly activeShockwaveCount: number;
  readonly shockwaveFilterEnabled: boolean;
  setQuality(quality: BloomQuality): void;
  setBloomThreshold(threshold: number): void;
  setChromaticIntensity(intensity01: number): void;
  triggerShockwave(screenNormX: number, screenNormY: number, intensity?: number): void;
  stepPostFx(dtSec: number): void;
  dispose(): void;
}

function createBrightPassFilter(threshold: number, intensity: number, resolution: number): Filter {
  const uniforms = new UniformGroup({
    uThreshold: { value: threshold, type: 'f32' },
    uIntensity: { value: intensity, type: 'f32' },
  });
  return new Filter({
    glProgram: GlProgram.from({ vertex: defaultFilterVert, fragment: BRIGHT_PASS_FRAG, name: 'hybrid-bright-pass' }),
    resources: { brightPassUniforms: uniforms },
    resolution,
  });
}

function createChromaticVignetteFilter(
  chromatic: number,
  maxOffset: number,
  vignetteRadius: number,
  vignetteStrength: number,
): Filter {
  const uniforms = new UniformGroup({
    uChromatic: { value: chromatic, type: 'f32' },
    uMaxOffset: { value: maxOffset, type: 'f32' },
    uVignetteRadius: { value: vignetteRadius, type: 'f32' },
    uVignetteStrength: { value: vignetteStrength, type: 'f32' },
  });
  return new Filter({
    glProgram: GlProgram.from({
      vertex: defaultFilterVert,
      fragment: CHROMATIC_VIGNETTE_FRAG,
      name: 'hybrid-chromatic-vignette',
    }),
    resources: { postFxUniforms: uniforms },
    resolution: 1,
  });
}

/**
 * Attaches hybrid post-FX to a Pixi stage presenting an offscreen Canvas2D texture:
 * additive luminance-threshold bloom on `bloomLayer` + chromatic aberration & soft vignette on `rootContainer`.
 * Quality `'off'` disables all filters and hides the bloom overlay so the raw texture is presented directly.
 */
export function createHybridPostFx(
  rootContainer: Container,
  bloomLayer: Container,
  options: HybridPostFxOptions = {},
): HybridPostFxPipeline {
  bloomLayer.blendMode = 'add';

  const maxOffset = options.chromaticMaxOffset ?? POST_FX_DEFAULTS.chromaticMaxOffset;
  const vignetteRadius = options.vignetteRadius ?? POST_FX_DEFAULTS.vignetteRadius;
  const vignetteStrength = options.vignetteStrength ?? POST_FX_DEFAULTS.vignetteStrength;

  let currentQuality: BloomQuality = options.quality ?? 'high';
  let threshold = clamp01(options.bloomThreshold ?? POST_FX_DEFAULTS.bloomThreshold);
  let chromatic = 0;
  let brightFilter: Filter | null = null;
  let postFilter: Filter | null = null;
  let shockwaveFilter: Filter | null = null;
  const shockwaves = new ShockwaveRingBuffer();
  let activeFilters: Filter[] = [];

  const applyQuality = (next: BloomQuality): void => {
    destroyFilters(activeFilters);
    activeFilters = [];
    brightFilter = null;
    postFilter = null;
    shockwaveFilter = null;
    currentQuality = next;

    const blurCfg = resolvePostFxBlurConfig(next);
    if (!blurCfg || typeof document === 'undefined') {
      if (!blurCfg) shockwaves.clear();
      bloomLayer.visible = false;
      bloomLayer.filters = [];
      rootContainer.filters = [];
      return;
    }

    const intensity = next === 'low' ? POST_FX_DEFAULTS.bloomIntensityLow : POST_FX_DEFAULTS.bloomIntensityHigh;
    const bright = createBrightPassFilter(threshold, intensity, blurCfg.resolution);
    const blur = new BlurFilter({
      strength: blurCfg.strength,
      quality: blurCfg.quality,
      resolution: blurCfg.resolution,
    });
    const wave = createArchitectShockwaveFilter(shockwaves);
    wave.enabled = shockwaves.count > 0;
    const chromVig = createChromaticVignetteFilter(chromatic, maxOffset, vignetteRadius, vignetteStrength);

    brightFilter = bright;
    shockwaveFilter = wave;
    postFilter = chromVig;
    activeFilters = [bright, blur, wave, chromVig];
    bloomLayer.visible = true;
    bloomLayer.filters = [bright, blur];
    rootContainer.filters = [wave, chromVig];
  };

  applyQuality(currentQuality);

  return {
    get quality(): BloomQuality {
      return currentQuality;
    },
    get bloomThreshold(): number {
      return threshold;
    },
    get chromaticIntensity(): number {
      return chromatic;
    },
    get activeShockwaveCount(): number {
      return shockwaves.count;
    },
    get shockwaveFilterEnabled(): boolean {
      return currentQuality !== 'off' && shockwaves.count > 0 && (shockwaveFilter ? shockwaveFilter.enabled : true);
    },
    setQuality(next: BloomQuality): void {
      if (next === currentQuality) return;
      applyQuality(next);
    },
    setBloomThreshold(nextThreshold: number): void {
      threshold = clamp01(nextThreshold);
      if (brightFilter) {
        brightFilter.resources.brightPassUniforms.uniforms.uThreshold = threshold;
      }
    },
    setChromaticIntensity(intensity01: number): void {
      chromatic = clamp01(intensity01);
      if (postFilter) {
        postFilter.resources.postFxUniforms.uniforms.uChromatic = chromatic;
      }
    },
    triggerShockwave(screenNormX: number, screenNormY: number, intensity = 1): void {
      if (currentQuality === 'off') return;
      shockwaves.trigger(screenNormX, screenNormY, intensity);
      if (shockwaveFilter) {
        shockwaveFilter.enabled = shockwaves.count > 0;
        shockwaveFilter.resources.shockwaveUniforms.update();
      }
    },
    stepPostFx(dtSec: number): void {
      if (currentQuality === 'off') {
        shockwaves.clear();
        return;
      }
      const remaining = shockwaves.step(dtSec);
      if (shockwaveFilter) {
        shockwaveFilter.enabled = remaining > 0;
        if (remaining > 0) shockwaveFilter.resources.shockwaveUniforms.update();
      }
    },
    dispose(): void {
      shockwaves.clear();
      destroyFilters(activeFilters);
      activeFilters = [];
      brightFilter = null;
      shockwaveFilter = null;
      postFilter = null;
      bloomLayer.filters = [];
      rootContainer.filters = [];
    },
  };
}
