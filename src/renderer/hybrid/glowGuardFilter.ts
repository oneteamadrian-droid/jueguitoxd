/**
 * Last filter of the glow layers (god rays and both blooms): takes the glow away where the combat mask has somebody,
 * which is the same picture as drawing threats and silhouettes above it.
 */
import { Filter, Texture, type TextureSource } from 'pixi.js';
import { GLOW_GUARD } from '../../data/combatReadability';
import { createHybridGlProgram, glslFloat } from './hybridGlProgram';

export const GLOW_GUARD_FRAG = `
in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform sampler2D uCombatMask;
uniform vec4 uInputSize;
uniform vec4 uOutputFrame;

void main(void) {
  vec2 maxUv = max(uOutputFrame.zw * uInputSize.zw, vec2(0.0001));
  vec3 combat = texture(uCombatMask, clamp(vTextureCoord / maxUv, 0.0, 1.0)).rgb;
  float actor = max(combat.g, combat.b) * ${glslFloat(GLOW_GUARD.actor)};
  float threat = combat.r * ${glslFloat(GLOW_GUARD.threat)};
  finalColor = texture(uTexture, vTextureCoord) * (1.0 - clamp(max(actor, threat), 0.0, 1.0));
}
`;

export interface GlowGuardHandle {
  /** Null without a DOM: nothing is drawn there. */
  readonly filter: Filter | null;
  setCombatMask(source: TextureSource): void;
  dispose(): void;
}

export function createGlowGuardFilter(): GlowGuardHandle {
  const filter = typeof document === 'undefined' ? null : new Filter({
    glProgram: createHybridGlProgram('hybrid-glow-guard', GLOW_GUARD_FRAG),
    resources: { uCombatMask: Texture.EMPTY.source },
    resolution: 1,
    blendMode: 'add',
  });
  return {
    filter,
    setCombatMask(source) {
      if (filter) filter.resources.uCombatMask = source;
    },
    dispose() {
      filter?.destroy();
    },
  };
}
