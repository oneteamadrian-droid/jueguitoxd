/**
 * GPU GLSL Radial Shockwave / Blueprint Grid-Warp Post-FX Filter (PixiJS v8).
 * Uses a fixed-size ring buffer backed by pre-allocated `Float32Array` uniforms (zero per-frame allocs).
 * Cleanly disabled (`filter.enabled = false`) when idle or when `bloomQuality === 'off'`.
 */
import { defaultFilterVert, Filter, GlProgram, UniformGroup } from 'pixi.js';

export const MAX_SHOCKWAVES = 4;
export const SHOCKWAVE_DURATION_SEC = 0.38;
export const SHOCKWAVE_MAX_UV_OFFSET = 0.018;

const clamp01 = (v: number): number => (!Number.isFinite(v) ? 0.5 : v < 0 ? 0 : v > 1 ? 1 : v);

/**
 * Fixed-size ring buffer of radial shockwaves storing packed `(uvX, uvY, radiusNorm, strength)`
 * tuples directly inside a pre-allocated `Float32Array` ready for GPU uniform upload.
 */
export class ShockwaveRingBuffer {
  public readonly uniformData = new Float32Array(MAX_SHOCKWAVES * 4);
  private readonly ageSec = new Float32Array(MAX_SHOCKWAVES);
  private readonly baseIntensity = new Float32Array(MAX_SHOCKWAVES);
  private readonly activeSlot = new Uint8Array(MAX_SHOCKWAVES);
  private writeCursor = 0;
  private activeCount = 0;

  /** Number of currently active shockwaves (`0..MAX_SHOCKWAVES`). */
  public get count(): number {
    return this.activeCount;
  }

  /** Triggers a radial shockwave at normalized screen UVs (`0..1`), overwriting oldest slot when full. */
  public trigger(screenNormX: number, screenNormY: number, intensity = 1.0): void {
    let slot = -1;
    for (let i = 0; i < MAX_SHOCKWAVES; i += 1) {
      if (this.activeSlot[i] === 0) {
        slot = i;
        break;
      }
    }
    if (slot === -1) {
      slot = this.writeCursor;
      this.writeCursor = (this.writeCursor + 1) % MAX_SHOCKWAVES;
    } else {
      this.writeCursor = (slot + 1) % MAX_SHOCKWAVES;
    }

    const clampedIntensity = Number.isFinite(intensity)
      ? Math.max(0.1, Math.min(1.5, intensity))
      : 1.0;

    if (this.activeSlot[slot] === 0) this.activeCount += 1;
    this.activeSlot[slot] = 1;
    this.ageSec[slot] = 0;
    this.baseIntensity[slot] = clampedIntensity;

    const base = slot * 4;
    this.uniformData[base] = clamp01(screenNormX);
    this.uniformData[base + 1] = clamp01(screenNormY);
    this.uniformData[base + 2] = 0.02;
    this.uniformData[base + 3] = clampedIntensity;
  }

  /** Advances active shockwaves by `dtSec` with cubic decay and returns the remaining active count. */
  public step(dtSec: number): number {
    const dt = Number.isFinite(dtSec) && dtSec > 0 ? dtSec : 0;
    let remaining = 0;
    for (let i = 0; i < MAX_SHOCKWAVES; i += 1) {
      if (this.activeSlot[i] === 0) continue;
      const nextAge = this.ageSec[i] + dt;
      const base = i * 4;
      if (nextAge >= SHOCKWAVE_DURATION_SEC) {
        this.activeSlot[i] = 0;
        this.ageSec[i] = 0;
        this.baseIntensity[i] = 0;
        this.uniformData[base + 2] = 0;
        this.uniformData[base + 3] = 0;
        continue;
      }
      this.ageSec[i] = nextAge;
      const t = nextAge / SHOCKWAVE_DURATION_SEC;
      const inv = 1 - t;
      this.uniformData[base + 2] = 0.02 + (1 - Math.pow(inv, 2.2)) * 0.52;
      this.uniformData[base + 3] = this.baseIntensity[i] * inv * inv * inv;
      remaining += 1;
    }
    this.activeCount = remaining;
    return remaining;
  }

  /** Clears all active shockwaves and zeroes uniform slots. */
  public clear(): void {
    this.activeSlot.fill(0);
    this.ageSec.fill(0);
    this.baseIntensity.fill(0);
    this.uniformData.fill(0);
    this.writeCursor = 0;
    this.activeCount = 0;
  }
}

const ARCHITECT_SHOCKWAVE_FRAG = `
in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform vec4 uInputSize;
uniform vec4 uOutputFrame;
uniform vec4 uWaves[${MAX_SHOCKWAVES}];
uniform float uMaxDistortion;

void main(void) {
  vec2 maxUv = max(uOutputFrame.zw * uInputSize.zw, vec2(0.0001));
  vec2 normUv = vTextureCoord / maxUv;
  float aspect = max(uOutputFrame.z / max(uOutputFrame.w, 1.0), 0.1);

  vec2 totalOffset = vec2(0.0);
  float ringGlow = 0.0;

  for (int i = 0; i < ${MAX_SHOCKWAVES}; i++) {
    vec4 w = uWaves[i];
    if (w.w <= 0.0005) continue;

    vec2 delta = normUv - w.xy;
    vec2 scaled = vec2(delta.x * aspect, delta.y);
    float dist = length(scaled);
    float band = abs(dist - w.z);
    float width = 0.045;

    if (band < width && dist > 0.0005) {
      float falloff = 1.0 - (band / width);
      float pulse = sin(falloff * 3.14159265) * falloff;
      vec2 dir = scaled / dist;
      vec2 uvDir = vec2(dir.x / aspect, dir.y);
      totalOffset += uvDir * pulse * w.w * uMaxDistortion * 0.68;
      ringGlow += pulse * pulse * w.w * 0.24;
    }
  }

  float offsetLen = length(totalOffset);
  if (offsetLen > uMaxDistortion) {
    totalOffset = totalOffset * (uMaxDistortion / offsetLen);
  }

  vec2 sampleUv = clamp((normUv + totalOffset) * maxUv, vec2(0.0), maxUv);
  vec2 chromaShift = totalOffset * 0.35 * maxUv;
  vec2 uvR = clamp(sampleUv + chromaShift, vec2(0.0), maxUv);
  vec2 uvB = clamp(sampleUv - chromaShift, vec2(0.0), maxUv);

  vec4 base = texture(uTexture, sampleUv);
  vec3 rgb = vec3(texture(uTexture, uvR).r, base.g, texture(uTexture, uvB).b);
  rgb += vec3(0.76, 0.88, 1.0) * ringGlow;
  finalColor = vec4(rgb, base.a);
}
`;

/** Creates a PixiJS v8 custom shockwave/grid-warp `Filter` bound to `ringBuffer.uniformData`. */
export function createArchitectShockwaveFilter(ringBuffer: ShockwaveRingBuffer): Filter {
  const uniforms = new UniformGroup({
    uWaves: { value: ringBuffer.uniformData, type: 'vec4<f32>', size: MAX_SHOCKWAVES },
    uMaxDistortion: { value: SHOCKWAVE_MAX_UV_OFFSET, type: 'f32' },
  });
  const filter = new Filter({
    glProgram: GlProgram.from({
      vertex: defaultFilterVert,
      fragment: ARCHITECT_SHOCKWAVE_FRAG,
      name: 'hybrid-architect-shockwave',
    }),
    resources: { shockwaveUniforms: uniforms },
    resolution: 1,
  });
  filter.enabled = false;
  return filter;
}
