import {
  BlurFilter,
  Container,
  Filter,
  UniformGroup,
} from 'pixi.js';
import { createHybridGlProgram } from './hybridGlProgram';
import type { BiomeId } from '../../core/types';
import type { BloomQuality } from '../../data/visualPalette';
import {
  CINEMATIC_ATMOSPHERE_DEFAULTS,
  createCinematicAtmosphereFilter,
  type CinematicAtmosphereFilterHandle,
} from './cinematicAtmosphereFilter';
import {
  createShockwaveFilter,
  ShockwaveRingBuffer,
  type ShockwaveFilterHandle,
} from './shockwaveFilter';

export type { BloomQuality };

export interface PostFxBlurConfig {
  readonly strength: number;
  readonly quality: number;
  readonly resolution: number;
}

/** Shared post-FX tuning; blur presets mirror `src/renderer/visualStyle/bloomPipeline.ts`. */
export const POST_FX_DEFAULTS = {
  bloomThreshold: 0.62,
  bloomIntensityHigh: 0.85,
  bloomIntensityLow: 0.65,
  blurHigh: { strength: 8, quality: 3, resolution: 1 } as PostFxBlurConfig,
  blurLow: { strength: 5, quality: 1, resolution: 0.5 } as PostFxBlurConfig,
  emissiveCoreHigh: { strength: 5, quality: 3, resolution: 1 } as PostFxBlurConfig,
  emissiveWideHigh: { strength: 22, quality: 3, resolution: 0.5 } as PostFxBlurConfig,
  emissiveCoreLow: { strength: 6, quality: 1, resolution: 0.5 } as PostFxBlurConfig,
  chromaticMaxOffset: CINEMATIC_ATMOSPHERE_DEFAULTS.chromaticMaxOffset,
  vignetteRadius: CINEMATIC_ATMOSPHERE_DEFAULTS.vignetteRadius,
  vignetteStrength: CINEMATIC_ATMOSPHERE_DEFAULTS.vignetteStrength,
} as const;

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

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

/**
 * Steam-first auto-quality resolver:
 * `'off'` on reduced-motion, `'low'` on mobile/touch, `'high'` on desktop.
 */
export function resolveDefaultBloomQuality(env?: {
  isMobile?: boolean;
  reducedMotion?: boolean;
}): BloomQuality {
  let reducedMotion = env?.reducedMotion;
  if (reducedMotion === undefined && typeof window !== 'undefined') {
    try {
      reducedMotion = Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    } catch {
      reducedMotion = false;
    }
  }
  if (reducedMotion) return 'off';

  let isMobile = env?.isMobile;
  if (isMobile === undefined && typeof window !== 'undefined') {
    try {
      isMobile =
        window.innerWidth <= 920 || Boolean(window.matchMedia?.('(pointer: coarse)').matches);
    } catch {
      isMobile = false;
    }
  }
  if (isMobile) return 'low';
  return 'high';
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
  readonly initialBiomeId?: BiomeId;
  readonly bloomWideLayer?: Container;
  readonly dedicatedEmissive?: boolean;
}

export interface HybridPostFxFrameUpdate {
  readonly dtSec: number;
  readonly timeSec: number;
  readonly biomeId: BiomeId;
  readonly hitFlash01: number;
  readonly lowHpRatio: number;
  readonly degradeTier: number;
  readonly aspectRatio: number;
}

export interface HybridPostFxPipeline {
  readonly quality: BloomQuality;
  readonly bloomThreshold: number;
  readonly chromaticIntensity: number;
  readonly shockwaves: ShockwaveRingBuffer;
  setQuality(quality: BloomQuality): void;
  setBloomThreshold(threshold: number): void;
  setChromaticIntensity(intensity01: number): void;
  triggerShockwave(normX?: number, normY?: number, intensity?: number, bypassRateLimit?: boolean): boolean;
  updateFrame(frame: HybridPostFxFrameUpdate): void;
  dispose(): void;
}

function createBrightPassFilter(threshold: number, intensity: number, resolution: number): Filter {
  const uniforms = new UniformGroup({
    uThreshold: { value: threshold, type: 'f32' },
    uIntensity: { value: intensity, type: 'f32' },
  });
  return new Filter({
    glProgram: createHybridGlProgram('hybrid-bright-pass', BRIGHT_PASS_FRAG),
    resources: { brightPassUniforms: uniforms },
    resolution,
  });
}

/**
 * Attaches hybrid GPU post-FX to a Pixi stage presenting an offscreen Canvas2D texture:
 * - Selective luminance-threshold bloom (`0.62`) + blur on `bloomLayer` (`blendMode = 'add'`)
 * - Shockwave distortion ring buffer + single-pass cinematic atmosphere shader on `rootContainer`
 * Quality `'off'` disables all filters, clears shockwaves, and hides `bloomLayer` cleanly.
 */
export function createHybridPostFx(
  rootContainer: Container,
  bloomLayer: Container,
  options: HybridPostFxOptions = {},
): HybridPostFxPipeline {
  // A filter paints its own output, so the additive blend has to sit on the last blur: the sprite's is ignored, and
  // the black of the emissive buffer would cover the scene.
  bloomLayer.blendMode = 'add';
  const bloomWideLayer = options.bloomWideLayer ?? null;
  const dedicatedEmissive = Boolean(options.dedicatedEmissive);
  if (bloomWideLayer) bloomWideLayer.blendMode = 'add';

  const maxOffset = options.chromaticMaxOffset ?? POST_FX_DEFAULTS.chromaticMaxOffset;
  const vignetteRadius = options.vignetteRadius ?? POST_FX_DEFAULTS.vignetteRadius;
  const vignetteStrength = options.vignetteStrength ?? POST_FX_DEFAULTS.vignetteStrength;
  const shockwaves = new ShockwaveRingBuffer();

  let currentQuality: BloomQuality = options.quality ?? resolveDefaultBloomQuality();
  let threshold = clamp01(options.bloomThreshold ?? POST_FX_DEFAULTS.bloomThreshold);
  let chromatic = 0;
  let brightFilter: Filter | null = null;
  let shockwaveHandle: ShockwaveFilterHandle | null = null;
  let atmosphereHandle: CinematicAtmosphereFilterHandle | null = null;
  let activeFilters: Filter[] = [];

  const applyQuality = (next: BloomQuality): void => {
    destroyFilters(activeFilters);
    activeFilters = [];
    brightFilter = null;
    shockwaveHandle = null;
    atmosphereHandle = null;
    currentQuality = next;

    const blurCfg = resolvePostFxBlurConfig(next);
    if (!blurCfg || typeof document === 'undefined') {
      shockwaves.clear();
      bloomLayer.visible = false;
      bloomLayer.filters = [];
      if (bloomWideLayer) {
        bloomWideLayer.visible = false;
        bloomWideLayer.filters = [];
      }
      rootContainer.filters = [];
      return;
    }

    const sw = createShockwaveFilter();
    const atmo = createCinematicAtmosphereFilter({
      quality: next,
      chromaticMaxOffset: maxOffset,
      vignetteRadius,
      vignetteStrength,
      initialBiomeId: options.initialBiomeId,
    });
    atmo.setChromatic(chromatic);

    if (dedicatedEmissive) {
      const coreCfg = next === 'low' ? POST_FX_DEFAULTS.emissiveCoreLow : POST_FX_DEFAULTS.emissiveCoreHigh;
      const coreBlur = new BlurFilter({
        strength: coreCfg.strength,
        quality: coreCfg.quality,
        resolution: coreCfg.resolution,
        blendMode: 'add',
      });
      bloomLayer.visible = true;
      bloomLayer.alpha = next === 'low' ? 0.85 : 1.0;
      bloomLayer.filters = [coreBlur];

      const created: Filter[] = [coreBlur, sw.filter, atmo.filter];
      if (bloomWideLayer) {
        if (next === 'high') {
          const wideCfg = POST_FX_DEFAULTS.emissiveWideHigh;
          const wideBlur = new BlurFilter({
            strength: wideCfg.strength,
            quality: wideCfg.quality,
            resolution: wideCfg.resolution,
            blendMode: 'add',
          });
          bloomWideLayer.visible = true;
          bloomWideLayer.alpha = 0.62;
          bloomWideLayer.filters = [wideBlur];
          created.push(wideBlur);
        } else {
          bloomWideLayer.visible = false;
          bloomWideLayer.filters = [];
        }
      }
      shockwaveHandle = sw;
      atmosphereHandle = atmo;
      activeFilters = created;
      rootContainer.filters = [sw.filter, atmo.filter];
      return;
    }

    const intensity = next === 'low' ? POST_FX_DEFAULTS.bloomIntensityLow : POST_FX_DEFAULTS.bloomIntensityHigh;
    const bright = createBrightPassFilter(threshold, intensity, blurCfg.resolution);
    const blur = new BlurFilter({
      strength: blurCfg.strength,
      quality: blurCfg.quality,
      resolution: blurCfg.resolution,
      blendMode: 'add',
    });

    brightFilter = bright;
    shockwaveHandle = sw;
    atmosphereHandle = atmo;
    activeFilters = [bright, blur, sw.filter, atmo.filter];
    bloomLayer.visible = true;
    bloomLayer.filters = [bright, blur];
    if (bloomWideLayer) {
      bloomWideLayer.visible = false;
      bloomWideLayer.filters = [];
    }
    rootContainer.filters = [sw.filter, atmo.filter];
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
    shockwaves,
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
      atmosphereHandle?.setChromatic(chromatic);
    },
    triggerShockwave(normX = 0.5, normY = 0.5, intensity = 1, bypassRateLimit = false): boolean {
      if (currentQuality === 'off') return false;
      return shockwaves.trigger(normX, normY, intensity, { bypassRateLimit });
    },
    updateFrame(frame: HybridPostFxFrameUpdate): void {
      chromatic = clamp01(frame.hitFlash01);
      if (currentQuality === 'off') {
        if (!shockwaves.isIdle) shockwaves.clear();
        return;
      }
      shockwaves.step(frame.dtSec);
      shockwaveHandle?.sync(shockwaves, frame.aspectRatio);
      atmosphereHandle?.update({
        dtSec: frame.dtSec,
        timeSec: frame.timeSec,
        biomeId: frame.biomeId,
        quality: currentQuality,
        chromatic01: chromatic,
        lowHpRatio01: frame.lowHpRatio,
        degradeTier: frame.degradeTier,
      });
    },
    dispose(): void {
      shockwaves.clear();
      destroyFilters(activeFilters);
      activeFilters = [];
      brightFilter = null;
      shockwaveHandle = null;
      atmosphereHandle = null;
      bloomLayer.filters = [];
      if (bloomWideLayer) {
        bloomWideLayer.visible = false;
        bloomWideLayer.filters = [];
      }
      rootContainer.filters = [];
    },
  };
}
