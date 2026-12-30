/** Smoke of shots and explosions: a ragged puff of soot, baked once per colour of the fire that lit it. */
import { FIGURE_HEX } from '../../data/visualPalette';
import { hashUnitFloat } from '../depth/depth25DMetrics';
import { mixHex } from '../figures/figureColor';

const SIDE = 96;
const LUMPS = 26;
const puffs = new Map<string, HTMLCanvasElement>();

function getPuff(tint: string, stain: number): HTMLCanvasElement | null {
  const key = `${tint}:${stain}`;
  const known = puffs.get(key);
  if (known) return known;
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = SIDE;
  canvas.height = SIDE;
  const g = canvas.getContext('2d');
  if (!g) return null;
  const soot = mixHex(FIGURE_HEX.noiseSteelDark, tint, 0.08 + stain * 0.7);
  const lit = mixHex(FIGURE_HEX.noiseSteelPale, tint, 0.24 + stain * 0.7);
  for (let i = 0; i < LUMPS; i++) {
    const a = hashUnitFloat(7, i * 3) * Math.PI * 2;
    const far = hashUnitFloat(7, i * 3 + 1) * SIDE * 0.29;
    const r = SIDE * (0.1 + hashUnitFloat(7, i * 3 + 2) * 0.1);
    const x = SIDE / 2 + Math.cos(a) * far;
    const y = SIDE / 2 + Math.sin(a) * far * 0.85;
    // The lumps on top catch the light; those below are soot.
    const color = y < SIDE * 0.44 ? lit : soot;
    const lump = g.createRadialGradient(x, y, 0, x, y, r);
    lump.addColorStop(0, `${color}8c`);
    lump.addColorStop(1, `${color}00`);
    g.fillStyle = lump;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  puffs.set(key, canvas);
  return canvas;
}

/** Draws one puff with the alpha that is already set. `turn` keeps two of them from looking alike; `stain` (0 to 1) is how much of it is colour and not soot. */
export function drawSmokePuff(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, tint: string, turn: number, stain = 0): void {
  const puff = getPuff(tint, stain);
  if (!puff) return;
  const size = radius * 2.7;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  ctx.drawImage(puff, -size / 2, -size / 2, size, size);
  ctx.restore();
}
