/** CSS colours as numbers. Only the forms that the drawing code writes: hex, `rgb()` and `rgba()`. */
export interface PenColor { readonly r: number; readonly g: number; readonly b: number; readonly a: number }

const TRANSPARENT: PenColor = { r: 0, g: 0, b: 0, a: 0 };
const known = new Map<string, PenColor>();
/** Alphas that pulse write a new string per step, so the list is emptied from time to time. */
const MAX_KNOWN = 4096;

function parseHex(hex: string): PenColor | null {
  const wide = hex.length <= 4 ? [...hex].map((c) => c + c).join('') : hex;
  const value = Number.parseInt(wide, 16);
  if (Number.isNaN(value) || (wide.length !== 6 && wide.length !== 8)) return null;
  const rgb = wide.length === 8 ? value >>> 8 : value;
  return { r: (rgb >> 16) & 255, g: (rgb >> 8) & 255, b: rgb & 255, a: wide.length === 8 ? (value & 255) / 255 : 1 };
}

function parse(css: string): PenColor | null {
  const text = css.trim().toLowerCase();
  if (text.startsWith('#')) return parseHex(text.slice(1));
  const inside = /^rgba?\(([^)]+)\)$/.exec(text)?.[1];
  if (!inside) return null;
  const parts = inside.split(/[\s,/]+/).filter(Boolean);
  const [r, g, b] = parts.map(Number);
  const last = parts[3];
  const a = last === undefined ? 1 : last.endsWith('%') ? Number(last.slice(0, -1)) / 100 : Number(last);
  return [r, g, b, a].every(Number.isFinite) ? { r, g, b, a: Math.max(0, Math.min(1, a)) } : null;
}

/** A colour that cannot be read draws nothing, and says so once. */
export function parsePenColor(css: string): PenColor {
  const cached = known.get(css);
  if (cached) return cached;
  const color = parse(css);
  if (!color) console.warn(`[renderer] Color sin leer en la gráfica: ${css}`);
  if (known.size >= MAX_KNOWN) known.clear();
  known.set(css, color ?? TRANSPARENT);
  return color ?? TRANSPARENT;
}
