/**
 * PixiJS v8 GPU Shockwave Distortion Filter & Zero-Allocation Ring Buffer.
 * Supports up to 4 concurrent expanding rings with subtle chromatic fringe on the wave crest,
 * rate-limiting so frantic fights stay crisp, and automatic idle bypass when active count === 0.
 */
import { defaultFilterVert, Filter, GlProgram, UniformGroup } from 'pixi.js';

export const MAX_SHOCKWAVES = 4;

export const SHOCKWAVE_DEFAULTS = {
  durationSec: 0.42,
  maxRadius: 0.44,
  thickness: 0.055,
  amplitude: 0.018,
  minTriggerIntervalSec: 0.075,
} as const;

interface ShockwaveSlot {
  active: boolean;
  centerX: number;
  centerY: number;
  elapsedSec: number;
  durationSec: number;
  maxRadius: number;
  intensity: number;
  order: number;
}

export interface ShockwaveTriggerOptions {
  readonly bypassRateLimit?: boolean;
  readonly durationSec?: number;
  readonly maxRadius?: number;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return value < min ? min : value > max ? max : value;
}

function easeOutCubic(t: number): number {
  const inv = 1 - t;
  return 1 - inv * inv * inv;
}

/**
 * Fixed-capacity FIFO ring buffer storing up to `MAX_SHOCKWAVES` concurrent shockwave pulses.
 * All slot objects and packed Float32Arrays are allocated once at construction (zero per-frame allocs).
 */
export class ShockwaveRingBuffer {
  private readonly slots: ShockwaveSlot[] = [];
  private readonly packedWaves = new Float32Array(MAX_SHOCKWAVES * 4);
  private readonly packedParams = new Float32Array(MAX_SHOCKWAVES * 4);
  private activeCount = 0;
  private clockSec = 0;
  private lastTriggerSec = -10;
  private nextOrder = 1;

  constructor() {
    for (let i = 0; i < MAX_SHOCKWAVES; i += 1) {
      this.slots.push({
        active: false,
        centerX: 0.5,
        centerY: 0.5,
        elapsedSec: 0,
        durationSec: SHOCKWAVE_DEFAULTS.durationSec,
        maxRadius: SHOCKWAVE_DEFAULTS.maxRadius,
        intensity: 0,
        order: 0,
      });
    }
  }

  public get count(): number {
    return this.activeCount;
  }

  public get isIdle(): boolean {
    return this.activeCount === 0;
  }

  public getPackedWaves(): Float32Array {
    return this.packedWaves;
  }

  public getPackedParams(): Float32Array {
    return this.packedParams;
  }

  public clear(): void {
    for (let i = 0; i < MAX_SHOCKWAVES; i += 1) {
      this.slots[i].active = false;
      this.slots[i].elapsedSec = 0;
      this.slots[i].intensity = 0;
      this.slots[i].order = 0;
    }
    this.packedWaves.fill(0);
    this.packedParams.fill(0);
    this.activeCount = 0;
    this.lastTriggerSec = -10;
  }

  public trigger(
    normX = 0.5,
    normY = 0.5,
    intensity = 1,
    opts?: ShockwaveTriggerOptions,
  ): boolean {
    if (!opts?.bypassRateLimit && this.clockSec - this.lastTriggerSec < SHOCKWAVE_DEFAULTS.minTriggerIntervalSec) {
      return false;
    }
    const clampedIntensity = clamp(intensity, 0.05, 1.6);
    const durationSec = clamp(opts?.durationSec ?? SHOCKWAVE_DEFAULTS.durationSec, 0.12, 1.5);
    const maxRadius = clamp(opts?.maxRadius ?? SHOCKWAVE_DEFAULTS.maxRadius, 0.08, 1.2);

    // Pick first inactive slot; otherwise evict oldest (smallest order)
    let targetIdx = -1;
    let oldestOrder = Number.POSITIVE_INFINITY;
    for (let i = 0; i < MAX_SHOCKWAVES; i += 1) {
      const s = this.slots[i];
      if (!s.active) {
        targetIdx = i;
        break;
      }
      if (s.order < oldestOrder) {
        oldestOrder = s.order;
        targetIdx = i;
      }
    }
    if (targetIdx < 0) targetIdx = 0;

    const slot = this.slots[targetIdx];
    slot.active = true;
    slot.centerX = clamp(normX, 0, 1);
    slot.centerY = clamp(normY, 0, 1);
    slot.elapsedSec = 0;
    slot.durationSec = durationSec;
    slot.maxRadius = maxRadius;
    slot.intensity = clampedIntensity;
    slot.order = this.nextOrder++;
    this.lastTriggerSec = this.clockSec;
    this.packUniforms();
    return true;
  }

  public step(dtSec: number): number {
    const dt = Number.isFinite(dtSec) && dtSec > 0 ? Math.min(0.1, dtSec) : 0;
    this.clockSec += dt;
    for (let i = 0; i < MAX_SHOCKWAVES; i += 1) {
      const s = this.slots[i];
      if (!s.active) continue;
      s.elapsedSec += dt;
      if (s.elapsedSec >= s.durationSec) {
        s.active = false;
        s.intensity = 0;
      }
    }
    this.packUniforms();
    return this.activeCount;
  }

  private packUniforms(): void {
    let active = 0;
    for (let i = 0; i < MAX_SHOCKWAVES; i += 1) {
      const s = this.slots[i];
      const base = i * 4;
      if (!s.active) {
        this.packedWaves[base] = 0;
        this.packedWaves[base + 1] = 0;
        this.packedWaves[base + 2] = 0;
        this.packedWaves[base + 3] = 0;
        this.packedParams[base] = 0;
        this.packedParams[base + 1] = 0;
        this.packedParams[base + 2] = 0;
        this.packedParams[base + 3] = 0;
        continue;
      }
      const t = clamp(s.elapsedSec / Math.max(0.01, s.durationSec), 0, 1);
      const radius = easeOutCubic(t) * s.maxRadius;
      const decay = (1 - t) * (1 - t);
      const amp = SHOCKWAVE_DEFAULTS.amplitude * s.intensity * decay;
      const thickness = SHOCKWAVE_DEFAULTS.thickness * (0.7 + t * 0.65);

      this.packedWaves[base] = s.centerX;
      this.packedWaves[base + 1] = s.centerY;
      this.packedWaves[base + 2] = radius;
      this.packedWaves[base + 3] = amp;

      this.packedParams[base] = thickness;
      this.packedParams[base + 1] = 1 - t;
      this.packedParams[base + 2] = 0;
      this.packedParams[base + 3] = 0;
      active += 1;
    }
    this.activeCount = active;
  }
}

const SHOCKWAVE_FRAG = `
in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform vec4 uInputSize;
uniform vec4 uOutputFrame;
uniform float uActiveCount;
uniform float uAspect;
uniform vec4 uWaves[${MAX_SHOCKWAVES}];
uniform vec4 uWaveParams[${MAX_SHOCKWAVES}];

void main(void) {
  if (uActiveCount < 0.5) {
    finalColor = texture(uTexture, vTextureCoord);
    return;
  }

  vec2 maxUv = max(uOutputFrame.zw * uInputSize.zw, vec2(0.0001));
  vec2 normUv = vTextureCoord / maxUv;
  vec2 totalOffset = vec2(0.0);
  float fringeStrength = 0.0;

  for (int i = 0; i < ${MAX_SHOCKWAVES}; i++) {
    vec4 w = uWaves[i];
    vec4 p = uWaveParams[i];
    float amp = w.w;
    if (amp <= 0.00005) continue;

    vec2 delta = normUv - w.xy;
    vec2 scaled = vec2(delta.x * uAspect, delta.y);
    float dist = length(scaled);
    float thickness = max(0.005, p.x);
    float diff = dist - w.z;

    if (abs(diff) < thickness) {
      float normDiff = diff / thickness;
      float ring = cos(normDiff * 1.5707963);
      float crest = ring * ring * (1.0 - abs(normDiff));
      vec2 dir = dist > 0.0001 ? normalize(delta) : vec2(0.0);
      totalOffset -= dir * (normDiff * crest * amp);
      fringeStrength += crest * amp;
    }
  }

  vec2 sampleUv = clamp((normUv + totalOffset) * maxUv, vec2(0.0), maxUv);
  if (fringeStrength > 0.0004) {
    vec2 fringe = normalize(totalOffset + vec2(0.00001)) * min(0.006, fringeStrength * 0.32) * maxUv;
    float r = texture(uTexture, clamp(sampleUv + fringe, vec2(0.0), maxUv)).r;
    vec4 base = texture(uTexture, sampleUv);
    float b = texture(uTexture, clamp(sampleUv - fringe, vec2(0.0), maxUv)).b;
    finalColor = vec4(r, base.g, b, base.a);
  } else {
    finalColor = texture(uTexture, sampleUv);
  }
}
`;

export interface ShockwaveFilterHandle {
  readonly filter: Filter;
  sync(buffer: ShockwaveRingBuffer, aspectRatio: number): void;
  dispose(): void;
}

export function createShockwaveFilter(): ShockwaveFilterHandle {
  const wavesData = new Float32Array(MAX_SHOCKWAVES * 4);
  const paramsData = new Float32Array(MAX_SHOCKWAVES * 4);
  const uniforms = new UniformGroup({
    uActiveCount: { value: 0, type: 'f32' },
    uAspect: { value: 16 / 9, type: 'f32' },
    uWaves: { value: wavesData, type: 'vec4<f32>', size: MAX_SHOCKWAVES },
    uWaveParams: { value: paramsData, type: 'vec4<f32>', size: MAX_SHOCKWAVES },
  });
  const filter = new Filter({
    glProgram: GlProgram.from({
      vertex: defaultFilterVert,
      fragment: SHOCKWAVE_FRAG,
      name: 'hybrid-shockwave',
    }),
    resources: { shockwaveUniforms: uniforms },
    resolution: 1,
  });
  filter.enabled = false;

  return {
    filter,
    sync(buffer: ShockwaveRingBuffer, aspectRatio: number): void {
      const active = buffer.count;
      if (active === 0) {
        uniforms.uniforms.uActiveCount = 0;
        filter.enabled = false;
        return;
      }
      wavesData.set(buffer.getPackedWaves());
      paramsData.set(buffer.getPackedParams());
      uniforms.uniforms.uActiveCount = active;
      uniforms.uniforms.uAspect = Number.isFinite(aspectRatio) && aspectRatio > 0.1 ? aspectRatio : 16 / 9;
      filter.enabled = true;
    },
    dispose(): void {
      filter.destroy();
    },
  };
}
