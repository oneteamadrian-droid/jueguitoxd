/**
 * What every body of the Noise is made of: empty uniforms, dull steel and rust, one slit of light, and the tape they
 * were recorded on hanging out of them. Reuse it for the garrisons of the next acts with other materials.
 */
import { FIGURE_HEX } from '../../data/visualPalette';
import { slipBands } from './figureCuts';
import { material, type Material, type Pen, type PenStyle, type Pts } from './figureKit';
import type { Motion } from './figurePose';

export const NOISE_PEN: PenStyle = { rim: FIGURE_HEX.noiseRim, ink: FIGURE_HEX.ink, rimWidth: 1.4, inkWidth: 1.2 };
export const NOISE_GLOW = [FIGURE_HEX.noiseSlit];

export const NOISE: Readonly<Record<
  'steel' | 'pale' | 'dark' | 'rust' | 'rustDark' | 'coat' | 'olive' | 'brown' | 'blue' | 'bone' | 'paper' | 'hollow', Material
>> = {
  steel: material(FIGURE_HEX.noiseSteel, 'metal', 1),
  pale: material(FIGURE_HEX.noiseSteelPale, 'metal', 1),
  dark: material(FIGURE_HEX.noiseSteelDark, 'metal', 0.9),
  rust: material(FIGURE_HEX.noiseRust, 'rust', 0.9),
  rustDark: material(FIGURE_HEX.noiseRustDark, 'rust', 0.9),
  coat: material(FIGURE_HEX.noiseCoat, 'cloth', 0.85),
  olive: material(FIGURE_HEX.noiseCoatOlive, 'cloth', 0.85),
  brown: material(FIGURE_HEX.noiseCoatBrown, 'cloth', 0.85),
  blue: material(FIGURE_HEX.noiseCoatBlue, 'cloth', 0.85),
  bone: material(FIGURE_HEX.noiseBone, 'cloth', 0.85),
  paper: material(FIGURE_HEX.noisePaper, null, 0.7),
  hollow: material(FIGURE_HEX.hollow, null, 0.2),
};

/** The only light of the Noise. It opens while it charges. */
export function slit(pen: Pen, m: Motion, x: number, y: number, width: number, height = 1.5, rot = 0): void {
  if (m.fall > 0.55) return;
  const open = 1 + m.wind * 0.8 + m.strike * 0.8 - m.hurt * 0.2;
  pen.at(x, y, rot, () => {
    pen.flat(FIGURE_HEX.hollow, [-width / 2 - 1.4, -height * open - 0.5, width / 2 + 1.4, -height * open - 0.5, width / 2 + 1, height * open + 0.5, -width / 2 - 1, height * open + 0.5]);
    pen.flat(FIGURE_HEX.noiseSlit, [-width / 2, (-height * open) / 2, width / 2, (-height * open) / 2, width / 2, (height * open) / 2, -width / 2, (height * open) / 2]);
  });
}

export function lens(pen: Pen, m: Motion, x: number, y: number, r: number): void {
  pen.oval(NOISE.dark, x, y, r + 1.8, r + 1.8);
  pen.dot(FIGURE_HEX.hollow, x, y, r);
  if (m.fall > 0.55) return;
  const open = 0.5 + m.wind * 0.32 + m.strike * 0.3;
  pen.dot(FIGURE_HEX.noiseSlit, x, y, r * open);
  pen.dot('#ffffff', x - r * 0.25, y - r * 0.28, r * 0.17, r * 0.17, 0.85);
}

/** Inside of an empty sleeve, collar or helmet. */
export function hollow(pen: Pen, pts: Pts): void {
  pen.shape(NOISE.hollow, pts, { round: 2, edge: false });
}

/** Loose recording tape. `sway` moves its end. */
export function tape(pen: Pen, x: number, y: number, length: number, sway: number, curl = 3): void {
  const pts: number[] = [];
  for (let i = 0; i <= 5; i++) {
    const k = i / 5;
    pts.push(x - k * length * 0.55 + Math.sin(k * 7 + sway) * curl * k, y + k * length * 0.8 + sway * k * 1.4);
  }
  pen.wire(FIGURE_HEX.noiseRust, 1.5, pts);
  pen.line(FIGURE_HEX.noiseBone, 0.5, pts, 0.6);
}

/** The recording slips: on one frame of the idle, on a hit and, worse, when it is nearly worn out. */
export function stutter(pen: Pen, m: Motion, height: number, seed: number): void {
  if (!pen.painting) return;
  const force = m.twitch * 2.6 + m.recoil * 4 + (m.hurt > 0 ? 1.6 : 0);
  if (force === 0) return;
  const at = -height * (0.28 + ((seed * 37) % 40) / 100);
  slipBands(pen.ctx, [
    { top: at - 5, bottom: at, shift: force },
    { top: at + 3, bottom: at + 5.5, shift: -force * 0.8 },
  ]);
}

/** Falls like a cut recording: bands of the body that lose each other. */
export function unspool(pen: Pen, t: number, height: number, bands = 7, spread = 12): void {
  if (!pen.painting || t <= 0) return;
  const h = height / bands;
  slipBands(pen.ctx, Array.from({ length: bands }, (_, i) => ({
    top: -(i + 1) * h,
    bottom: -i * h,
    shift: (i % 2 ? -1 : 1) * t * spread * (0.4 + ((i * 5) % 4) * 0.22),
  })));
}
