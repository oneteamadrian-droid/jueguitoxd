/**
 * Zero-per-frame-cost offscreen surface pattern cache for brutalist concrete grain
 * and comic ink diagonal hatching. Patterns are synthesized once per key/context
 * using a deterministic integer hash (never mutates SeededRng or calls Math.random).
 */

const patternCacheByCtx = new WeakMap<CanvasRenderingContext2D, Map<string, CanvasPattern | null>>();

function getCtxCache(ctx: CanvasRenderingContext2D): Map<string, CanvasPattern | null> {
  let cache = patternCacheByCtx.get(ctx);
  if (!cache) {
    cache = new Map<string, CanvasPattern | null>();
    patternCacheByCtx.set(ctx, cache);
  }
  return cache;
}

function hashSeed(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h || 1;
}

function nextUnit(state: { s: number }): number {
  let x = state.s >>> 0;
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  state.s = x >>> 0;
  return (state.s & 0xffff) / 0x10000;
}

function createOffscreenTile(width: number, height: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const tile = document.createElement('canvas');
  tile.width = width;
  tile.height = height;
  return tile;
}

/**
 * Generates and caches a 128x128 seamless brutalist concrete mineral texture:
 * fine mineral dust specks, dark aggregate pitting, and subtle dry trowel scars.
 */
export function getConcreteGrainPattern(
  ctx: CanvasRenderingContext2D,
  biomeKey: string,
  lightSpeck = 'rgba(229, 223, 210, 0.055)',
  darkSpeck = 'rgba(6, 6, 9, 0.24)',
): CanvasPattern | null {
  const cache = getCtxCache(ctx);
  const key = `concrete:${biomeKey}:${lightSpeck}:${darkSpeck}`;
  if (cache.has(key)) return cache.get(key) ?? null;

  const size = 128;
  const tile = createOffscreenTile(size, size);
  if (!tile) {
    cache.set(key, null);
    return null;
  }
  const tctx = tile.getContext('2d');
  if (!tctx) {
    cache.set(key, null);
    return null;
  }

  const rng = { s: hashSeed(key) };

  // Fine mineral grain & dark micro-pits
  for (let i = 0; i < 420; i++) {
    const x = Math.floor(nextUnit(rng) * size);
    const y = Math.floor(nextUnit(rng) * size);
    const w = nextUnit(rng) > 0.78 ? 2 : 1;
    const h = nextUnit(rng) > 0.82 ? 2 : 1;
    tctx.fillStyle = i % 3 === 0 ? lightSpeck : darkSpeck;
    tctx.fillRect(x, y, w, h);
  }

  // Brutalist formwork pits & hairline dry aggregate streaks
  tctx.fillStyle = darkSpeck;
  for (let i = 0; i < 24; i++) {
    const px = Math.floor(nextUnit(rng) * size);
    const py = Math.floor(nextUnit(rng) * size);
    const pw = 2 + Math.floor(nextUnit(rng) * 3);
    tctx.fillRect(px, py, pw, 2);
  }

  tctx.strokeStyle = lightSpeck;
  tctx.lineWidth = 1;
  for (let i = 0; i < 14; i++) {
    const sx = Math.floor(nextUnit(rng) * size);
    const sy = Math.floor(nextUnit(rng) * size);
    const len = 6 + Math.floor(nextUnit(rng) * 16);
    tctx.beginPath();
    tctx.moveTo(sx, sy + 0.5);
    tctx.lineTo(sx + len, sy + 0.5);
    tctx.stroke();
  }

  const pattern = ctx.createPattern(tile, 'repeat');
  cache.set(key, pattern);
  return pattern;
}

/**
 * Generates and caches a crisp seamless 45-degree comic ink hatching pattern
 * used for monolithic wall shadows, obstacle faces, and danger telegraphs.
 */
export function getComicHatchPattern(
  ctx: CanvasRenderingContext2D,
  inkColor = '#060609',
  spacing = 8,
  lineWidth = 1.6,
  cross = false,
): CanvasPattern | null {
  const cache = getCtxCache(ctx);
  const step = Math.max(4, Math.round(spacing));
  const key = `hatch:${inkColor}:${step}:${lineWidth}:${cross ? 1 : 0}`;
  if (cache.has(key)) return cache.get(key) ?? null;

  const size = step * 3;
  const tile = createOffscreenTile(size, size);
  if (!tile) {
    cache.set(key, null);
    return null;
  }
  const tctx = tile.getContext('2d');
  if (!tctx) {
    cache.set(key, null);
    return null;
  }

  tctx.strokeStyle = inkColor;
  tctx.lineWidth = lineWidth;
  tctx.lineCap = 'square';

  // Primary 45-degree ink hatching (bottom-left to top-right)
  tctx.beginPath();
  for (let offset = -size; offset <= size * 2; offset += step) {
    tctx.moveTo(offset, size);
    tctx.lineTo(offset + size, 0);
  }
  if (cross) {
    // Secondary cross-hatch for deep shadow cores
    for (let offset = -size; offset <= size * 2; offset += step * 2) {
      tctx.moveTo(offset, 0);
      tctx.lineTo(offset + size, size);
    }
  }
  tctx.stroke();

  const pattern = ctx.createPattern(tile, 'repeat');
  cache.set(key, pattern);
  return pattern;
}
