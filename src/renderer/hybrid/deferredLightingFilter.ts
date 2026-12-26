/**
 * Per-Pixel 2D Deferred PBR-Lite Lighting Filter (PixiJS v8 GLSL, zero per-frame allocs).
 * Computes diffuse `dot(N, L)`, sharpened metallic Blinn-Phong specular (`pow(max(dot(N, H), 0.0), 28.0) * 1.25`),
 * and per-pixel Fresnel edge rim-lighting (`pow(1.0 - clamp(N.z, 0.0, 1.0), 2.4)`) driven by the hero's
 * proximity aura, aim-aligned spotlight cone, and up to 16 live dynamic point lights (`8` on `'low'`).
 */
import { Filter, Texture, UniformGroup, type TextureSource } from 'pixi.js';
import { createHybridGlProgram } from './hybridGlProgram';
import type { BiomeId } from '../../core/types';
import type { World } from '../../core/World';
import type { BloomQuality } from '../../data/visualPalette';
import type { Camera } from '../../engine/Camera';
import type { PointerState } from '../../engine/InputManager';
import { worldToScreenWithCamera, type CameraAimProjection } from '../../systems/atmosphereAndCamera';
import {
  collectElementalLights,
  createElementalLightPool,
  emitCombatBurstLights,
  resolveSynergySurge,
} from '../layers/combatDynamicLights';
import { HERO_CONE_RANGE_PX } from '../layers/dramaticLightingLayer';
import { lerp } from '../layers/drawUtils';
import { resolveRoomLightingMood, type RoomLightingMood } from '../layers/roomAtmosphere';
import type { DynamicLightsSnapshot } from '../rendererContract';

export const MAX_DEFERRED_LIGHTS_HIGH = 16;
export const MAX_DEFERRED_LIGHTS_LOW = 8;

export const BIOME_DEFERRED_AMBIENT: Record<BiomeId, readonly [number, number, number]> = {
  tech: [12 / 255, 19 / 255, 34 / 255],   // #0c1322
  lava: [26 / 255, 10 / 255, 8 / 255],    // #1a0a08
  ice: [11 / 255, 24 / 255, 41 / 255],    // #0b1829
  toxic: [11 / 255, 24 / 255, 14 / 255],  // #0b180e
  void: [18 / 255, 9 / 255, 32 / 255],    // #120920
};

export const BIOME_HERO_CONE_RGB: Record<BiomeId, readonly [number, number, number]> = {
  tech: [0.62, 0.86, 1.0],
  lava: [1.0, 0.84, 0.66],
  ice: [0.76, 0.94, 1.0],
  toxic: [0.82, 0.96, 0.72],
  void: [0.88, 0.78, 1.0],
};

export const BIOME_SPECULAR_STRENGTH: Record<BiomeId, number> = {
  tech: 0.85,
  ice: 0.85,
  void: 0.65,
  lava: 0.55,
  toxic: 0.55,
};

export function resolveDeferredLightCap(quality: BloomQuality): number {
  if (quality === 'off') return 0;
  return quality === 'low' ? MAX_DEFERRED_LIGHTS_LOW : MAX_DEFERRED_LIGHTS_HIGH;
}

export interface DeferredAmbientLiftParams {
  readonly mood: RoomLightingMood;
  readonly localPlayerHp: number;
  readonly isHub?: boolean;
  readonly corruptionClarityTimer?: number;
}

/** Computes ambient visibility lift — raises cleanly at `<= 2 HP`, clarity buff, and in Hub. */
export function computeDeferredAmbientLift(params: DeferredAmbientLiftParams): number {
  let lift = params.mood === 'bright_atrium' ? 0.34 : params.mood === 'balanced' ? 0.24 : 0.16;
  if (params.isHub) lift += 0.36;
  if (params.localPlayerHp > 0 && params.localPlayerHp <= 2) lift += 0.18;
  if ((params.corruptionClarityTimer ?? 0) > 0) lift += 0.14;
  return lift < 0.08 ? 0.08 : lift > 0.82 ? 0.82 : lift;
}

const elementalPool = createElementalLightPool();
const rgbScratch = new Float32Array(3);

function parseColorRgbIntoScratch(color: string): void {
  rgbScratch[0] = 1;
  rgbScratch[1] = 0.92;
  rgbScratch[2] = 0.8;
  if (!color || color.length < 4) return;
  if (color.charCodeAt(0) === 35) {
    if (color.length === 7) {
      const hex = Number.parseInt(color.slice(1), 16);
      if (Number.isFinite(hex)) {
        rgbScratch[0] = ((hex >> 16) & 255) / 255;
        rgbScratch[1] = ((hex >> 8) & 255) / 255;
        rgbScratch[2] = (hex & 255) / 255;
      }
    } else if (color.length === 4) {
      const r = Number.parseInt(color[1], 16);
      const g = Number.parseInt(color[2], 16);
      const b = Number.parseInt(color[3], 16);
      if (Number.isFinite(r + g + b)) {
        rgbScratch[0] = (r * 17) / 255;
        rgbScratch[1] = (g * 17) / 255;
        rgbScratch[2] = (b * 17) / 255;
      }
    }
  }
}

export interface DeferredLightPackInput {
  readonly lightsSnapshot: DynamicLightsSnapshot;
  readonly world?: World;
  readonly camera: Camera;
  readonly viewportWidth: number;
  readonly viewportHeight: number;
  readonly quality: BloomQuality;
  readonly timeSec: number;
  readonly parryPulseSec?: number;
  readonly cameraProjection?: CameraAimProjection | null;
}

function clampFinite(v: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(v)) return fallback;
  return v < min ? min : v > max ? max : v;
}

/**
 * Packs up to `16` (`'high'`) / `8` (`'low'`) prioritized dynamic point lights + live combat bursts
 * into pre-allocated `Float32Array(16 * 4)` uniform buffers with zero per-frame allocations.
 */
export function packDeferredLights(
  input: DeferredLightPackInput,
  posRadOut: Float32Array,
  colorZOut: Float32Array,
): number {
  posRadOut.fill(0);
  colorZOut.fill(0);
  const cap = Math.min(MAX_DEFERRED_LIGHTS_HIGH, resolveDeferredLightCap(input.quality));
  if (cap <= 0) return 0;

  const vw = Math.max(1, input.viewportWidth);
  const vh = Math.max(1, input.viewportHeight);
  const proj = input.cameraProjection ?? input.camera.getAimProjection();
  const zoom = Math.max(0.5, proj.zoom);
  const invH = 1 / vh;
  let written = 0;

  const pushLight = (
    worldX: number,
    worldY: number,
    radiusWorld: number,
    color: string,
    intensity: number,
    heightZ: number,
  ): void => {
    if (written >= cap) return;
    if (!Number.isFinite(worldX) || !Number.isFinite(worldY) || !Number.isFinite(radiusWorld) || radiusWorld <= 2) return;
    const screen = worldToScreenWithCamera(worldX, worldY, vw, vh, proj);
    const uvX = screen.x / vw;
    const uvY = screen.y / vh;
    const radUv = clampFinite((radiusWorld * zoom) * invH, 0.02, 1.8, 0.12);
    if (uvX < -radUv - 0.15 || uvX > 1 + radUv + 0.15 || uvY < -radUv - 0.15 || uvY > 1 + radUv + 0.15) return;

    parseColorRgbIntoScratch(color);
    const base = written * 4;
    posRadOut[base] = clampFinite(uvX, -1.5, 2.5, 0.5);
    posRadOut[base + 1] = clampFinite(uvY, -1.5, 2.5, 0.5);
    posRadOut[base + 2] = radUv;
    posRadOut[base + 3] = clampFinite(intensity, 0.02, 2.4, 0.4);
    colorZOut[base] = rgbScratch[0];
    colorZOut[base + 1] = rgbScratch[1];
    colorZOut[base + 2] = rgbScratch[2];
    colorZOut[base + 3] = clampFinite(heightZ, 0.04, 0.5, 0.14);
    written += 1;
  };

  // 1. Live combat burst lights (parry pulse, slashes, beams, dash bursts) first for punchy impact response
  const world = input.world;
  if (world) emitCombatBurstLights(world, input.parryPulseSec ?? 0, pushLight);

  // 2. Prioritized DynamicLightsSnapshot entries (shots, explosions, braziers, portals, bosses)
  const lights = input.lightsSnapshot.lights;
  const pushSnapshotLights = (projectiles: boolean, others: boolean): void => {
    for (let i = 0; i < lights.length && written < cap; i++) {
      const l = lights[i];
      if (l.category === 'player' || !(l.category === 'heavy_projectile' ? projectiles : others)) continue;
      const isFlicker = l.category === 'brazier' || l.category === 'portal' || l.category === 'thermal_zone';
      const flicker = isFlicker ? 1 + Math.sin(input.timeSec * 7.2 + l.x * 0.037 + i * 1.7) * 0.06 : 1;
      const zH = l.category === 'explosion' || l.category === 'flash' ? 0.19 : l.category === 'boss' ? 0.22 : 0.13;
      const intensity = Math.min(1.85, (0.55 + l.alpha * 3.4) * flicker);
      pushLight(l.x, l.y, l.radius * 1.38 * flicker, l.color, intensity, zH);
    }
  };

  // 3. Elemental status lights: only projectile glows may yield their budget, never explosions or braziers
  const elementalCount = world ? collectElementalLights(world, input.quality, elementalPool) : 0;
  if (elementalCount === 0) {
    pushSnapshotLights(true, true);
    return written;
  }
  pushSnapshotLights(false, true);
  for (let i = 0; i < elementalCount; i++) {
    const el = elementalPool.slots[i];
    pushLight(el.x, el.y, el.radius, el.color, el.intensity, 0.12);
  }
  pushSnapshotLights(true, false);
  return written;
}

const DEFERRED_LIGHTING_FRAG = `
in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform sampler2D uNormalTex;
uniform vec4 uInputSize;
uniform vec4 uOutputFrame;
uniform vec2 uResolution;
uniform vec3 uAmbientTint;
uniform float uAmbientLift;
uniform vec2 uHeroUv;
uniform vec2 uHeroAimDir;
uniform vec4 uConeSpec;
uniform vec3 uHeroConeColor;
uniform int uLightCount;
uniform vec4 uLightPosRad[${MAX_DEFERRED_LIGHTS_HIGH}];
uniform vec4 uLightColorZ[${MAX_DEFERRED_LIGHTS_HIGH}];
uniform float uSpecularStrength;
uniform float uSynergySurge;

void main(void) {
  vec4 albedo = texture(uTexture, vTextureCoord);
  if (albedo.a <= 0.004) {
    finalColor = vec4(0.0);
    return;
  }

  vec2 maxUv = max(uOutputFrame.zw * uInputSize.zw, vec2(0.0001));
  vec2 normUv = clamp(vTextureCoord / maxUv, 0.0, 1.0);
  vec3 baseColor = albedo.rgb / max(albedo.a, 0.001);

  vec3 rawN = texture(uNormalTex, normUv).rgb * 2.0 - 1.0;
  vec3 N = normalize(vec3(rawN.xy, max(0.08, rawN.z)));
  vec3 V = vec3(0.0, 0.0, 1.0);
  float aspect = uResolution.x / max(1.0, uResolution.y);

  // Subtle north-top architectural rim so shadowed bevels stay legible
  float skyRim = max(dot(N, normalize(vec3(-0.18, -0.42, 0.89))), 0.0);
  vec3 ambient = mix(uAmbientTint, vec3(0.72, 0.78, 0.88), clamp(uAmbientLift, 0.0, 0.9)) * (0.82 + 0.28 * skyRim);

  vec3 diffuseAccum = vec3(0.0);
  vec3 specularAccum = vec3(0.0);
  vec3 rimAccum = vec3(0.0);
  float fresnel = pow(1.0 - clamp(N.z, 0.0, 1.0), 2.4);

  // 1. Hero proximity combat aura (keeps hero & parry ring crisp regardless of aim)
  vec2 heroDelta = vec2((uHeroUv.x - normUv.x) * aspect, uHeroUv.y - normUv.y);
  float heroDist = length(heroDelta);
  float auraAtten = clamp(1.0 - heroDist / 0.24, 0.0, 1.0);
  auraAtten = auraAtten * auraAtten;
  if (auraAtten > 0.001) {
    vec3 Lh = normalize(vec3(heroDelta, 0.19));
    float ndlh = 0.35 + 0.65 * max(dot(N, Lh), 0.0);
    vec3 Hh = normalize(Lh + V);
    float spech = pow(max(dot(N, Hh), 0.0), 28.0) * 1.25 * uSpecularStrength;
    diffuseAccum += vec3(0.94, 0.96, 1.0) * (ndlh * auraAtten * 0.92);
    specularAccum += uHeroConeColor * (spech * auraAtten * 0.56);
    rimAccum += uHeroConeColor * (fresnel * auraAtten * 0.42);
  }

  // 2. Hero aim-aligned tactical spotlight cone (per-pixel diffuse + metallic specular + Fresnel rim)
  if (uConeSpec.w > 0.005 && heroDist < uConeSpec.x) {
    vec2 fromHero = -heroDelta;
    vec2 dir2 = fromHero / max(heroDist, 0.0001);
    float coneDot = dot(dir2, normalize(uHeroAimDir));
    float coneMask = smoothstep(uConeSpec.y, uConeSpec.z, coneDot);
    if (coneMask > 0.001) {
      float distAtten = clamp(1.0 - heroDist / max(0.02, uConeSpec.x), 0.0, 1.0);
      distAtten = distAtten * (0.35 + 0.65 * distAtten);
      vec3 Lc = normalize(vec3(heroDelta, 0.15));
      float ndlc = max(dot(N, Lc), 0.0);
      vec3 Hc = normalize(Lc + V);
      float specc = pow(max(dot(N, Hc), 0.0), 28.0) * 1.25 * uSpecularStrength;
      float w = coneMask * distAtten * uConeSpec.w;
      diffuseAccum += uHeroConeColor * ((0.18 + 0.82 * ndlc) * w * 1.18);
      specularAccum += uHeroConeColor * (specc * w * 0.96);
      rimAccum += uHeroConeColor * (fresnel * w * (0.42 + 0.58 * ndlc) * 0.78);
    }
  }

  // 3. Up to 16 dynamic point lights (shots, slashes, parries, explosions, braziers, portals, bosses)
  for (int i = 0; i < ${MAX_DEFERRED_LIGHTS_HIGH}; i++) {
    if (i >= uLightCount) break;
    vec4 pr = uLightPosRad[i];
    vec4 cz = uLightColorZ[i];
    vec2 d = vec2((pr.x - normUv.x) * aspect, pr.y - normUv.y);
    float dist = length(d);
    if (dist >= pr.z) continue;
    float atten = clamp(1.0 - dist / max(0.005, pr.z), 0.0, 1.0);
    atten = atten * atten;
    vec3 L = normalize(vec3(d, max(0.04, cz.w)));
    float ndl = max(dot(N, L), 0.0);
    vec3 H = normalize(L + V);
    float spec = pow(max(dot(N, H), 0.0), 28.0) * 1.25 * uSpecularStrength;
    diffuseAccum += cz.rgb * ((0.15 + 0.85 * ndl) * atten * pr.w * 1.12);
    specularAccum += cz.rgb * (spec * atten * pr.w * 0.92);
    rimAccum += cz.rgb * (fresnel * atten * pr.w * (0.35 + 0.65 * ndl) * 0.88);
  }

  // 4. Synergy Peak surge: bounded Fresnel rim boost + specular catch-light contrast (no-op at 0.0)
  float surge = clamp(uSynergySurge, 0.0, 1.0);
  rimAccum *= 1.0 + 0.35 * surge;
  specularAccum *= 1.0 + 0.25 * surge;

  float lumBase = max(baseColor.r, max(baseColor.g, baseColor.b));
  vec3 lit = baseColor * (ambient + diffuseAccum) + specularAccum * (0.28 + 0.72 * lumBase) + rimAccum * (0.35 + 0.65 * lumBase);
  // Soft shoulder: light armour and the pale Names keep their plates under their own lamp instead of burning to white
  float peak = max(lit.r, max(lit.g, lit.b));
  if (peak > 0.55) lit *= (0.55 + 0.45 * (1.0 - exp(-(peak - 0.55) / 0.9))) / peak;
  finalColor = vec4(clamp(lit, 0.0, 2.2) * albedo.a, albedo.a);
}
`;

export interface DeferredLightingUpdateInput {
  readonly world: World;
  readonly camera: Camera;
  readonly pointer: PointerState;
  readonly lightsSnapshot: DynamicLightsSnapshot;
  readonly viewportWidth: number;
  readonly viewportHeight: number;
  readonly quality: BloomQuality;
  readonly alpha: number;
  readonly timeSec: number;
  readonly isHub: boolean;
  readonly parryPulseSec?: number;
  readonly corruptionClarityTimer?: number;
  readonly cameraProjection?: CameraAimProjection | null;
}

export interface DeferredLightingFilterHandle {
  readonly filter: Filter | null;
  readonly lightPosRadBuffer: Float32Array;
  readonly lightColorZBuffer: Float32Array;
  setNormalSource(source: TextureSource): void;
  update(input: DeferredLightingUpdateInput): number;
  dispose(): void;
}

export function createDeferredLightingFilter(initialNormalSource?: TextureSource): DeferredLightingFilterHandle {
  const resolutionVec = new Float32Array([1280, 720]);
  const ambientVec = new Float32Array(BIOME_DEFERRED_AMBIENT.tech);
  const heroUvVec = new Float32Array([0.5, 0.5]);
  const heroAimVec = new Float32Array([1, 0]);
  const coneSpecVec = new Float32Array([0.55, Math.cos(0.54), Math.cos(0.22), 1.0]);
  const heroConeColVec = new Float32Array(BIOME_HERO_CONE_RGB.tech);
  const lightPosRadBuffer = new Float32Array(MAX_DEFERRED_LIGHTS_HIGH * 4);
  const lightColorZBuffer = new Float32Array(MAX_DEFERRED_LIGHTS_HIGH * 4);

  const uniforms = new UniformGroup({
    uResolution: { value: resolutionVec, type: 'vec2<f32>' },
    uAmbientTint: { value: ambientVec, type: 'vec3<f32>' },
    uAmbientLift: { value: 0.24, type: 'f32' },
    uHeroUv: { value: heroUvVec, type: 'vec2<f32>' },
    uHeroAimDir: { value: heroAimVec, type: 'vec2<f32>' },
    uConeSpec: { value: coneSpecVec, type: 'vec4<f32>' },
    uHeroConeColor: { value: heroConeColVec, type: 'vec3<f32>' },
    uLightCount: { value: 0, type: 'i32' },
    uLightPosRad: { value: lightPosRadBuffer, type: 'vec4<f32>', size: MAX_DEFERRED_LIGHTS_HIGH },
    uLightColorZ: { value: lightColorZBuffer, type: 'vec4<f32>', size: MAX_DEFERRED_LIGHTS_HIGH },
    uSpecularStrength: { value: BIOME_SPECULAR_STRENGTH.tech, type: 'f32' },
    uSynergySurge: { value: 0, type: 'f32' },
  });

  const filter: Filter | null =
    typeof document !== 'undefined'
      ? new Filter({
          glProgram: createHybridGlProgram('hybrid-deferred-2d-lighting', DEFERRED_LIGHTING_FRAG),
          resources: {
            deferredUniforms: uniforms,
            uNormalTex: initialNormalSource ?? Texture.WHITE.source,
          },
          resolution: 1,
        })
      : null;

  return {
    filter,
    lightPosRadBuffer,
    lightColorZBuffer,
    setNormalSource(source: TextureSource): void {
      if (filter) filter.resources.uNormalTex = source;
    },
    update(input: DeferredLightingUpdateInput): number {
      const vw = Math.max(1, input.viewportWidth);
      const vh = Math.max(1, input.viewportHeight);
      const biomeId: BiomeId = input.isHub ? 'tech' : input.world.room.biomeId;
      const amb = BIOME_DEFERRED_AMBIENT[biomeId] ?? BIOME_DEFERRED_AMBIENT.tech;
      const coneCol = BIOME_HERO_CONE_RGB[biomeId] ?? BIOME_HERO_CONE_RGB.tech;
      const mood: RoomLightingMood = input.isHub ? 'balanced' : resolveRoomLightingMood(input.world.room);
      const me = input.world.getLocalPlayer();
      const heroX = lerp(me.prevX, me.x, input.alpha);
      const heroY = lerp(me.prevY, me.y, input.alpha);
      const proj = input.cameraProjection ?? input.camera.getAimProjection();
      const heroScreen = worldToScreenWithCamera(heroX, heroY, vw, vh, proj);
      const aimAngle = input.pointer.inside
        ? Math.atan2(input.pointer.worldY - heroY, input.pointer.worldX - heroX)
        : me.aimAngle;

      resolutionVec[0] = vw;
      resolutionVec[1] = vh;
      ambientVec[0] = amb[0];
      ambientVec[1] = amb[1];
      ambientVec[2] = amb[2];
      heroConeColVec[0] = coneCol[0];
      heroConeColVec[1] = coneCol[1];
      heroConeColVec[2] = coneCol[2];
      heroUvVec[0] = clampFinite(heroScreen.x / vw, -0.5, 1.5, 0.5);
      heroUvVec[1] = clampFinite(heroScreen.y / vh, -0.5, 1.5, 0.5);
      heroAimVec[0] = Math.cos(aimAngle);
      heroAimVec[1] = Math.sin(aimAngle);

      const coneActive = me.hp > 0 && (!input.isHub || input.pointer.inside);
      const rangeUv = clampFinite((HERO_CONE_RANGE_PX * Math.max(0.5, proj.zoom)) / vh, 0.25, 1.5, 0.62);
      coneSpecVec[0] = rangeUv;
      coneSpecVec[1] = Math.cos(0.54); // ~62° outer cone
      coneSpecVec[2] = Math.cos(0.22); // ~25° inner crisp beam
      coneSpecVec[3] = coneActive ? (input.isHub ? 0.58 : me.hp <= 2 ? 1.24 : 1.12) : 0;

      const count = packDeferredLights(
        {
          lightsSnapshot: input.lightsSnapshot,
          world: input.world,
          camera: input.camera,
          viewportWidth: vw,
          viewportHeight: vh,
          quality: input.quality,
          timeSec: input.timeSec,
          parryPulseSec: input.parryPulseSec,
          cameraProjection: proj,
        },
        lightPosRadBuffer,
        lightColorZBuffer,
      );

      uniforms.uniforms.uAmbientLift = computeDeferredAmbientLift({
        mood,
        localPlayerHp: me.hp,
        isHub: input.isHub,
        corruptionClarityTimer: input.corruptionClarityTimer,
      });
      uniforms.uniforms.uSpecularStrength = BIOME_SPECULAR_STRENGTH[biomeId] ?? 0.7;
      uniforms.uniforms.uSynergySurge = resolveSynergySurge(input.world, input.world.localSlot, me.hp);
      uniforms.uniforms.uLightCount = count;
      return count;
    },
    dispose(): void {
      filter?.destroy();
    },
  };
}
