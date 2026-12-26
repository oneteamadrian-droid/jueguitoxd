import { defaultFilterVert, GlProgram } from 'pixi.js';

/** A number of `src/data/` as a GLSL float literal: `1` alone would be an int. */
export function glslFloat(value: number): string {
  return Number.isInteger(value) ? value.toFixed(1) : String(value);
}

/**
 * Builds the GL program of a hybrid fragment filter.
 *
 * Pixi compiles vertex shaders in `highp` and fragments in `mediump`. A filter that reads `uInputSize` or
 * `uOutputFrame` in the fragment then declares the same uniform with two precisions, and GLSL ES makes that a link
 * error: the filter paints nothing. `highp` on both sides fixes it, and keeps clocks and UVs exact on phones.
 */
export function createHybridGlProgram(name: string, fragment: string): GlProgram {
  return GlProgram.from({ vertex: defaultFilterVert, fragment, name, preferredFragmentPrecision: 'highp' });
}
