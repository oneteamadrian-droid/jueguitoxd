/** Fragment shader of `deferredLightingFilter.ts`. Its readability limits come from `src/data/combatReadability.ts`. */
import { ENEMY_VISIBILITY, GLOW_GUARD, HERO_LIGHT_LIMITS } from '../../data/combatReadability';
import { glslFloat } from './hybridGlProgram';

export const MAX_DEFERRED_LIGHTS_HIGH = 16;

const LIMITS = `
#define HERO_DIFFUSE_MAX ${glslFloat(HERO_LIGHT_LIMITS.diffuseMax)}
#define HERO_SPECULAR_MAX ${glslFloat(HERO_LIGHT_LIMITS.specularMax)}
#define HERO_RIM_MAX ${glslFloat(HERO_LIGHT_LIMITS.rimMax)}
#define HERO_PEAK_MAX ${glslFloat(HERO_LIGHT_LIMITS.peakMax)}
#define ENEMY_LIGHT_MIN ${glslFloat(ENEMY_VISIBILITY.lightMin)}
#define ENEMY_CONTOUR_MIN ${glslFloat(ENEMY_VISIBILITY.contourMin)}
#define CONTOUR_PX ${glslFloat(ENEMY_VISIBILITY.contourPx)}
#define THREAT_LIGHT_MIN ${glslFloat(GLOW_GUARD.threatLightMin)}
`;

export const DEFERRED_LIGHTING_FRAG = `${LIMITS}
in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform sampler2D uNormalTex;
uniform sampler2D uCombatMask;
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

float peakOf(vec3 c) {
  return max(c.r, max(c.g, c.b));
}

// Eyes count half in the mask, and they are part of the body here.
float bodyOf(float channel) {
  return smoothstep(0.0, 0.5, channel);
}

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

  // 5. Nobody gets lost: the squad never burns out under a lamp and enemies never sink into the dark
  vec3 combat = texture(uCombatMask, normUv).rgb;
  float enemy = bodyOf(combat.g);
  float hero = bodyOf(combat.b);
  vec3 light = ambient + diffuseAccum;
  light = mix(light, light * min(1.0, HERO_DIFFUSE_MAX / max(peakOf(light), 0.001)), hero);
  light = mix(light, max(light, vec3(ENEMY_LIGHT_MIN)), enemy);
  specularAccum = mix(specularAccum, min(specularAccum, vec3(HERO_SPECULAR_MAX)), hero);
  rimAccum = mix(rimAccum, min(rimAccum, vec3(HERO_RIM_MAX)), hero);

  float lumBase = peakOf(baseColor);
  vec3 lit = baseColor * light + specularAccum * (0.28 + 0.72 * lumBase) + rimAccum * (0.35 + 0.65 * lumBase);
  // Soft shoulder: light armour and the pale Names keep their plates under their own lamp instead of burning to white
  float peak = peakOf(lit);
  if (peak > 0.55) lit *= (0.55 + 0.45 * (1.0 - exp(-(peak - 0.55) / 0.9))) / peak;
  lit = mix(lit, lit * min(1.0, HERO_PEAK_MAX / max(peakOf(lit), 0.001)), hero);

  if (enemy > 0.01) {
    vec2 reach = vec2(CONTOUR_PX) / max(uResolution, vec2(1.0));
    float inner = min(
      min(texture(uCombatMask, normUv + vec2(reach.x, 0.0)).g, texture(uCombatMask, normUv - vec2(reach.x, 0.0)).g),
      min(texture(uCombatMask, normUv + vec2(0.0, reach.y)).g, texture(uCombatMask, normUv - vec2(0.0, reach.y)).g)
    );
    float contour = enemy * (1.0 - bodyOf(inner));
    lit = max(lit, vec3(0.72, 0.78, 0.88) * (contour * ENEMY_CONTOUR_MIN));
  }
  // A threat keeps its own colour wherever it is
  lit = mix(lit, max(lit, baseColor * THREAT_LIGHT_MIN), combat.r);
  finalColor = vec4(clamp(lit, 0.0, 2.2) * albedo.a, albedo.a);
}
`;
