import assert from 'node:assert/strict';
import test from 'node:test';
import { getGrainPattern, type GrainKind } from './figureGrain';

/**
 * The actor atlas paints on a CPU canvas and reads it back. A grain tile that lives on the GPU made every bake wait
 * about 20 ms for it, and the first seconds of each fight ran at 50 FPS on an integrated GPU.
 */
test('grain tiles stay on the CPU, like the surface that bakes the figures', () => {
  const asked: unknown[] = [];
  const scope = globalThis as unknown as Record<string, unknown>;
  const before = { document: scope.document, DOMMatrix: scope.DOMMatrix };
  const tileContext = {
    createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: () => undefined,
  };
  scope.document = {
    createElement: () => ({ width: 0, height: 0, getContext: (_kind: string, options?: unknown) => { asked.push(options); return tileContext; } }),
  };
  scope.DOMMatrix = class {};
  try {
    const bake = { createPattern: () => ({ setTransform: () => undefined }) } as unknown as CanvasRenderingContext2D;
    const kinds: GrainKind[] = ['metal', 'rust', 'cloth', 'tape'];
    for (const kind of kinds) assert.ok(getGrainPattern(bake, kind));
    assert.deepEqual(asked, kinds.map(() => ({ willReadFrequently: true })));
  } finally {
    Object.assign(scope, before);
  }
});
