/**
 * What a fight leaves on the floor, prepared once and then only stamped: bodies by the way they were killed, severed
 * pieces and blood. Everything is painted lying down, seen from the angle of the game, head towards +x.
 * Reduced violence uses the `clean` body: same place, same uniform, nothing open.
 */
import { BLOOD_DARK_HEX, BLOOD_DEEP_HEX, BLOOD_MID_HEX, FIGURE_HEX } from '../../data/visualPalette';
import type { EnemyArchetype, EnemyEntity } from '../../core/types';
import type { BossBodyId } from '../../data/bossParts';
import { hashVisual32 } from '../depth/depth25DMetrics';
import { BOSS_PIECE_BOX, paintBossPiece } from './bosses/bossPieces';
import { bossPen } from './bosses/bossRig';
import { mixHex } from './figureColor';
import { getGrainPattern } from './figureGrain';
import { Pen } from './figureKit';

/** `clean` is the only one without a wound. `torn` is two halves; `husk` is a machine or an empty uniform. */
export const BODY_CUTS = ['clean', 'shot', 'back', 'arm', 'leg', 'head', 'open', 'torn', 'husk', 'wounded', 'bandaged'] as const;
export type BodyCut = (typeof BODY_CUTS)[number];
export const PIECE_KINDS = ['arm', 'leg', 'hand', 'helmet', 'boot', 'rifle', 'plate'] as const;
export type PieceKind = (typeof PIECE_KINDS)[number];
export const BLOOD_SHAPES = 6;

export const REMAINS_CLOTH_HEX = {
  sahri: FIGURE_HEX.sahriCloth,
  noise: FIGURE_HEX.noiseCoat,
  olive: FIGURE_HEX.noiseCoatOlive,
  foundry: FIGURE_HEX.noiseCoatBrown,
  citadel: FIGURE_HEX.noiseCoatBlue,
  pact: FIGURE_HEX.reyesCoat,
} as const;
export type RemainsCloth = keyof typeof REMAINS_CLOTH_HEX;

export interface RemainsSprite {
  readonly canvas: HTMLCanvasElement;
  /** World px, centred on the point where it is drawn. */
  readonly size: number;
}

type Ctx = CanvasRenderingContext2D;
export type Rand = () => number;

const BAKE_SCALE = 3;
const BODY_BOX = 112;
const PIECE_BOX = 48;
const BLOOD_BOX = 64;
const FLESH = '#6d2420';
const FLESH_DEEP = '#3a0d0b';
const GUT = '#7a3a34';
const BONE = '#b7ab94';
const { ink: INK, hollow: HOLLOW } = FIGURE_HEX;

export function seeded(seed: number): Rand {
  let step = 0;
  return () => (hashVisual32(++step, seed, 374761393) & 0xffffff) / 0x1000000;
}

/** A limb or anything round and long: contour, shade, middle tone and a line of light. */
export function tube(g: Ctx, pts: readonly number[], width: number, color: string, ink = 1.1): void {
  const path = (lift: number): void => {
    g.beginPath();
    g.moveTo(pts[0], pts[1] - lift);
    for (let i = 2; i < pts.length - 2; i += 2) {
      const last = i >= pts.length - 4;
      const endX = last ? pts[i + 2] : (pts[i] + pts[i + 2]) / 2;
      const endY = last ? pts[i + 3] : (pts[i + 1] + pts[i + 3]) / 2;
      g.quadraticCurveTo(pts[i], pts[i + 1] - lift, endX, endY - lift);
    }
    if (pts.length === 4) g.lineTo(pts[2], pts[3] - lift);
  };
  const line = (lift: number, w: number, c: string): void => {
    path(lift);
    g.lineWidth = w;
    g.strokeStyle = c;
    g.stroke();
  };
  g.lineCap = 'round';
  g.lineJoin = 'round';
  line(0, width + ink * 2, INK);
  line(0, width, mixHex(color, INK, 0.5));
  line(width * 0.1, width * 0.66, color);
  line(width * 0.22, width * 0.2, mixHex(color, '#ffffff', 0.2));
}

export function lump(g: Ctx, x: number, y: number, rx: number, ry: number, color: string, r: Rand, rough = 0.16): void {
  const n = 11;
  const at: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const k = 1 + (r() - 0.5) * 2 * rough;
    at.push([x + Math.cos(a) * rx * k, y + Math.sin(a) * ry * k]);
  }
  g.beginPath();
  g.moveTo((at[n - 1][0] + at[0][0]) / 2, (at[n - 1][1] + at[0][1]) / 2);
  for (let i = 0; i < n; i++) {
    const next = at[(i + 1) % n];
    g.quadraticCurveTo(at[i][0], at[i][1], (at[i][0] + next[0]) / 2, (at[i][1] + next[1]) / 2);
  }
  g.closePath();
  const light = g.createLinearGradient(x - rx * 0.4, y - ry, x + rx * 0.4, y + ry);
  light.addColorStop(0, mixHex(color, '#ffffff', 0.18));
  light.addColorStop(0.45, color);
  light.addColorStop(1, mixHex(color, INK, 0.62));
  g.fillStyle = light;
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = 1;
  g.stroke();
}

/** Torn end of a limb: ragged meat, a splinter of bone off the middle and strands that did not break. */
export function stump(g: Ctx, x: number, y: number, radius: number): void {
  const r = seeded(Math.round(radius * 10 + x * 7 + y * 3));
  for (let i = 0; i < 5; i++) {
    const a = r() * 6.28;
    tube(g, [x, y, x + Math.cos(a) * radius * 1.1, y + Math.sin(a) * radius * 1.1], 0.7 + r() * 0.8, i % 2 ? FLESH : FLESH_DEEP, 0.3);
  }
  lump(g, x, y, radius * 0.96, radius * 0.86, mixHex(FLESH, BLOOD_DARK_HEX, 0.45), r, 0.34);
  lump(g, x + radius * 0.16, y + radius * 0.1, radius * 0.5, radius * 0.42, FLESH_DEEP, r, 0.3);
  const a = r() * 6.28;
  tube(g, [x, y, x + Math.cos(a) * radius * 0.62, y + Math.sin(a) * radius * 0.5], Math.max(0.8, radius * 0.24), mixHex(BONE, FLESH, 0.25), 0.3);
}

export function hand(g: Ctx, x: number, y: number, angle: number, skin: string): void {
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  for (const [spread, reach] of [[-0.5, 4.4], [-0.18, 5.6], [0.12, 5.5], [0.42, 4.6]]) {
    tube(g, [1, spread * 3, Math.cos(spread) * reach + 1.4, Math.sin(spread) * reach], 1.5, skin, 0.55);
  }
  tube(g, [0, 1, 2.2, 4], 1.5, skin, 0.55);
  lump(g, 0, 0, 2.7, 2.4, skin, () => 0.5, 0);
  g.restore();
}

export function pool(g: Ctx, x: number, y: number, reach: number, r: Rand): void {
  for (let i = 0; i < 11; i++) {
    const a = r() * 6.28;
    const d = r() * reach * 0.62;
    g.globalAlpha = 0.72;
    g.fillStyle = i % 3 === 0 ? BLOOD_MID_HEX : i % 3 === 1 ? BLOOD_DARK_HEX : BLOOD_DEEP_HEX;
    g.beginPath();
    g.ellipse(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.6, reach * (0.24 + r() * 0.3), reach * (0.15 + r() * 0.2), r() * 3, 0, 6.3);
    g.fill();
  }
  // The wet edge that catches a lamp.
  g.globalAlpha = 0.3;
  g.strokeStyle = GUT;
  g.lineWidth = 0.8;
  g.beginPath();
  g.ellipse(x - reach * 0.1, y - reach * 0.1, reach * 0.46, reach * 0.22, 0, 3.4, 5.3);
  g.stroke();
  g.globalAlpha = 1;
}

function helmet(g: Ctx, x: number, y: number, color: string): void {
  g.beginPath();
  g.arc(x, y, 6.1, -1.8, 1.8);
  g.closePath();
  const steel = mixHex(color, FIGURE_HEX.noiseSteelPale, 0.42);
  const light = g.createLinearGradient(x, y - 6, x, y + 6);
  light.addColorStop(0, mixHex(steel, '#ffffff', 0.18));
  light.addColorStop(1, mixHex(steel, INK, 0.6));
  g.fillStyle = light;
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = 1.1;
  g.stroke();
}

export function head(g: Ctx, x: number, y: number, color: string, skin: string, r: Rand, covered: boolean): void {
  lump(g, x, y, 5, 4.7, skin, r, 0.04);
  if (covered) helmet(g, x + 1.4, y, color);
  else {
    g.fillStyle = FIGURE_HEX.sahriHair;
    g.beginPath();
    g.arc(x + 1.8, y, 4.4, -1.7, 1.7);
    g.fill();
  }
  g.fillStyle = HOLLOW;
  for (const side of [-1.8, 1.8]) {
    g.beginPath();
    g.ellipse(x - 2.4, y + side, 0.8, 1.1, 0, 0, 6.3);
    g.fill();
  }
}

export function torso(g: Ctx, from: number, to: number, color: string): void {
  g.beginPath();
  g.roundRect(from, -8, to - from, 16, 5.5);
  const light = g.createLinearGradient(0, -9, 0, 9);
  light.addColorStop(0, mixHex(color, '#ffffff', 0.15));
  light.addColorStop(0.45, color);
  light.addColorStop(1, mixHex(color, INK, 0.6));
  g.fillStyle = light;
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = 1.1;
  g.stroke();
}

export function straps(g: Ctx): void {
  tube(g, [-9.5, -5.5, -9.5, 6], 2.4, FIGURE_HEX.leather, 0.6);
  tube(g, [-7, -6, 0, 0, 9, 5], 1.6, FIGURE_HEX.leather, 0.5);
  for (const y of [-3.5, 1]) {
    g.fillStyle = INK;
    g.fillRect(-7.6, y - 0.4, 5, 4.2);
    g.fillStyle = mixHex(FIGURE_HEX.leather, INK, 0.25);
    g.fillRect(-7, y, 3.8, 3);
  }
}

export function openWound(g: Ctx, x: number, r: Rand): void {
  g.fillStyle = FLESH_DEEP;
  g.beginPath();
  g.ellipse(x, 0, 7.6, 5, 0.1, 0, 6.3);
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = 0.9;
  g.stroke();
  for (let i = 0; i < 4; i++) tube(g, [x - 5 + i * 3.2, -4.6, x - 4 + i * 3.2, -1.6, x - 5 + i * 3.2, 0.9], 1.1, BONE, 0.35);
  tube(g, [x - 4, 2.6, x, 1.4, x + 3, 4, x + 6, 9 + r() * 3, x + 1, 13], 2.3, GUT, 0.6);
  tube(g, [x + 1, 3, x + 4, 7, x + 1, 11, x - 5, 13 + r() * 2], 2, FLESH, 0.55);
}

export function legs(g: Ctx, hipX: number, color: string, gone: boolean): void {
  const trousers = mixHex(color, INK, 0.36);
  const boot = mixHex(FIGURE_HEX.leather, INK, 0.62);
  if (gone) {
    tube(g, [hipX, 3, hipX - 7, 6], 6, trousers);
    stump(g, hipX - 9, 6.8, 2.9);
  } else {
    tube(g, [hipX, 3, hipX - 10, 8, hipX - 19, 5.6], 5.8, trousers);
    tube(g, [hipX - 19, 5.6, hipX - 24, 3.6], 6, boot);
  }
  tube(g, [hipX, -3, hipX - 11, -6.6, hipX - 20, -8.4], 5.8, trousers);
  tube(g, [hipX - 20, -8.4, hipX - 24.5, -11.4], 6, boot);
}

/** Empty uniform or machine: a caved in casing, wires and no flesh. */
function husk(g: Ctx, color: string, r: Rand): void {
  for (let i = 0; i < 7; i++) {
    const a = r() * 6.28;
    const reach = 13 + r() * 13;
    tube(g, [Math.cos(a) * 6, Math.sin(a) * 4, Math.cos(a + 0.5) * reach * 0.7, Math.sin(a + 0.5) * reach * 0.5, Math.cos(a) * reach, Math.sin(a) * reach * 0.7], 1.3 + r(), i % 2 ? FIGURE_HEX.noiseRustDark : FIGURE_HEX.noiseSteelDark, 0.5);
  }
  lump(g, -9, 2, 13, 7.5, mixHex(color, INK, 0.2), r, 0.24);
  lump(g, 5, -1, 11, 8, color, r, 0.2);
  g.fillStyle = HOLLOW;
  g.beginPath();
  g.ellipse(4, -0.6, 6, 4, 0.2, 0, 6.3);
  g.fill();
  for (let i = 0; i < 4; i++) tube(g, [0 + i * 2.6, -4.4, 0.8 + i * 2.6, 2.6], 1, FIGURE_HEX.noiseSteel, 0.4);
  lump(g, 18, 5, 5.6, 4.6, FIGURE_HEX.noiseSteel, r, 0.12);
}

/** Still alive: on one side, knees up, one hand holding the belly. The other arm is drawn live (`drawReachingArm`). */
function wounded(g: Ctx, color: string, skin: string, bandaged: boolean, r: Rand): void {
  const trousers = mixHex(color, INK, 0.36);
  const boot = mixHex(FIGURE_HEX.leather, INK, 0.62);
  pool(g, -7, 7, 19, r);
  tube(g, [-9, -3, -19, -9, -22, 0], 5.8, trousers);
  tube(g, [-22, 0, -26, 2.6], 6, boot);
  tube(g, [-9, 3, -20, 4, -25, 11], 5.8, trousers);
  tube(g, [-25, 11, -30, 12.6], 6, boot);
  torso(g, -12, 11, color);
  straps(g);
  if (bandaged) {
    for (const x of [-4.6, -1.4, 1.8]) tube(g, [x, -7, x + 1, 7], 3, FIGURE_HEX.bandage, 0.5);
    g.fillStyle = BLOOD_MID_HEX;
    g.beginPath();
    g.ellipse(-1, 1.6, 2.4, 1.8, 0, 0, 6.3);
    g.fill();
  } else lump(g, -1, 1.6, 5.4, 4, BLOOD_MID_HEX, r, 0.3);
  tube(g, [7, 6, 5, 12, -1, 4], 4.5, color);
  hand(g, -2, 3, -2.7, skin);
  head(g, 16.4, 0, color, skin, r, false);
}

function paintBody(g: Ctx, cloth: RemainsCloth, cut: BodyCut, r: Rand): void {
  const color = REMAINS_CLOTH_HEX[cloth];
  const skin = mixHex(cloth === 'pact' ? FIGURE_HEX.skinWarm : FIGURE_HEX.sahriSkin, FIGURE_HEX.bloodOld, 0.42);
  if (cut === 'husk') return husk(g, color, r);
  if (cut === 'torn') {
    pool(g, -4, 2, 25, r);
    g.save();
    g.translate(-9, 7);
    g.rotate(0.5);
    legs(g, -4, color, false);
    torso(g, -9, 1, mixHex(color, INK, 0.2));
    stump(g, 1.5, 0, 5.4);
    g.restore();
    for (let i = 0; i < 4; i++) tube(g, [-6 + i, 4 - i * 2, 2, 7 - i * 3 + r() * 3, 9, i * 2 - 3], 2, i % 2 ? GUT : FLESH, 0.55);
    g.save();
    g.translate(10, -4);
    g.rotate(-0.35);
    tube(g, [6, -6, -1, -13, 5, -19], 4.5, color);
    hand(g, 6, -20, -0.7, skin);
    torso(g, -5, 11, color);
    stump(g, -5, 0, 5.2);
    tube(g, [7, 5, 12, 12, 5, 16], 4.5, color);
    head(g, 16, 0, color, skin, r, false);
    g.restore();
    return;
  }
  if (cut === 'wounded' || cut === 'bandaged') return wounded(g, color, skin, cut === 'bandaged', r);
  if (cut !== 'clean') pool(g, cut === 'leg' ? -14 : cut === 'head' ? 13 : 0, 3, cut === 'open' ? 22 : 17, r);
  legs(g, -9, color, cut === 'leg');
  if (cut === 'arm') {
    tube(g, [8, -6, 6, -9], 4.8, color);
    stump(g, 5.5, -11, 2.6);
  } else {
    tube(g, cut === 'back' ? [7, -6, 14, -13, 22, -11] : [8, -6, 2, -14, 11, -18], 4.5, color);
    if (cut === 'back') hand(g, 23, -11, 0.1, skin);
    else hand(g, 12, -19, -0.5, skin);
  }
  torso(g, -12, 11, color);
  if (cut === 'back') {
    // Face down: the pack is what is seen.
    lump(g, -1, -0.5, 7.4, 6, mixHex(FIGURE_HEX.leather, INK, 0.28), r, 0.1);
    tube(g, [-5, -5, 4, -5], 2.8, FIGURE_HEX.teoCloth, 0.7);
  } else straps(g);
  if (cut === 'open') openWound(g, 0, r);
  else if (cut !== 'clean' && cut !== 'back') {
    for (let i = 0; i < 3; i++) {
      g.fillStyle = i ? FLESH_DEEP : BLOOD_DARK_HEX;
      g.beginPath();
      g.ellipse(1 + r() * 6, -3 + r() * 6, i ? 1.3 : 4.4, i ? 1.1 : 3, r(), 0, 6.3);
      g.fill();
    }
  }
  tube(g, [7, 6, 13, 11, 8, 17], 4.5, color);
  hand(g, 7, 18.5, 1.9, skin);
  if (cut === 'head') stump(g, 12.4, 0, 3.4);
  else head(g, 16.4, 0, color, skin, r, cut !== 'open');
}

function paintPiece(g: Ctx, cloth: RemainsCloth, kind: PieceKind, r: Rand): void {
  const color = REMAINS_CLOTH_HEX[cloth];
  const skin = mixHex(cloth === 'pact' ? FIGURE_HEX.skinWarm : FIGURE_HEX.sahriSkin, FIGURE_HEX.bloodOld, 0.42);
  const boot = mixHex(FIGURE_HEX.leather, INK, 0.62);
  if (kind === 'arm') {
    tube(g, [-9, 0, -1, 2.6, 7, -1.4], 4.4, color);
    hand(g, 9.4, -2.4, -0.3, skin);
    stump(g, -9.6, 0, 2.5);
  } else if (kind === 'leg') {
    tube(g, [-10, 0, -1, 2.6, 8, -1], 5.8, mixHex(color, INK, 0.36));
    tube(g, [8, -1, 11.6, -5.4], 6, boot);
    stump(g, -10.6, 0, 3.1);
  } else if (kind === 'hand') {
    hand(g, 1, 0, 0, skin);
    stump(g, -2.4, 0.4, 1.8);
  } else if (kind === 'helmet') {
    lump(g, 0, 0, 6.8, 5.4, mixHex(color, FIGURE_HEX.noiseSteelPale, 0.42), r, 0.03);
    g.fillStyle = HOLLOW;
    g.beginPath();
    g.ellipse(0.6, 1.6, 4.6, 2.7, 0, 0, 6.3);
    g.fill();
  } else if (kind === 'boot') {
    tube(g, [-3.6, 0, 1, 0, 4.4, 2.2], 5.6, boot);
    stump(g, -4.4, -0.2, 2.6);
  } else if (kind === 'rifle') {
    tube(g, [-12, 2.4, -6, 0.6], 4, FIGURE_HEX.leather, 0.8);
    tube(g, [-6, 0.4, 5, 0], 3, FIGURE_HEX.gunmetal, 0.8);
    tube(g, [5, 0, 14, -0.2], 1.5, FIGURE_HEX.noiseSteel, 0.7);
    tube(g, [-1, 1, -0.2, 4.8], 2, FIGURE_HEX.noiseSteelDark, 0.7);
  } else {
    lump(g, 0, 0, 9, 6, FIGURE_HEX.noiseSteel, r, 0.28);
    tube(g, [-5, -2, 5, 2], 1, FIGURE_HEX.noiseRustDark, 0.3);
  }
}

/** A blow throws blood along +x: a heavy end, streaks and drops. */
function paintBlood(g: Ctx, shape: number, r: Rand): void {
  g.fillStyle = [BLOOD_MID_HEX, BLOOD_DARK_HEX, BLOOD_DEEP_HEX][shape % 3];
  for (let i = 0; i < 6; i++) {
    g.beginPath();
    g.ellipse(-9 + r() * 12, (r() - 0.5) * 8, 4 + r() * 6, 2.6 + r() * 3.4, (r() - 0.5) * 0.9, 0, 6.3);
    g.fill();
  }
  for (let i = 0; i < 7; i++) {
    const y = (r() - 0.5) * 15;
    const reach = 7 + r() * 17;
    g.beginPath();
    g.moveTo(-3, y * 0.3 - 1.5);
    g.quadraticCurveTo(reach * 0.5, y * 0.7 - 0.7, reach, y);
    g.quadraticCurveTo(reach * 0.5, y * 0.7 + 1, -3, y * 0.3 + 1.6);
    g.fill();
  }
  for (let i = 0; i < 12; i++) {
    g.beginPath();
    g.ellipse(4 + r() * 24, (r() - 0.5) * 24, 0.6 + r() * 1.7, 0.5 + r() * 0.9, (r() - 0.5) * 0.8, 0, 6.3);
    g.fill();
  }
}

const sprites = new Map<string, RemainsSprite | null>();

function bake(key: string, box: number, paint: (g: Ctx, r: Rand) => void, seed: number, dirty: boolean): RemainsSprite | null {
  const known = sprites.get(key);
  if (known !== undefined) return known;
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = box * BAKE_SCALE;
  const g = canvas.getContext('2d');
  if (!g) return null;
  g.setTransform(BAKE_SCALE, 0, 0, BAKE_SCALE, canvas.width / 2, canvas.height / 2);
  paint(g, seeded(seed));
  // Mud and soot over what is already painted, so nothing on the floor looks new.
  const grain = dirty ? getGrainPattern(g, 'cloth') : null;
  if (grain) {
    g.globalCompositeOperation = 'source-atop';
    g.globalAlpha = 0.8;
    g.fillStyle = grain;
    g.fillRect(-box / 2, -box / 2, box, box);
  }
  const sprite = { canvas, size: box };
  sprites.set(key, sprite);
  return sprite;
}

/** Which uniform an enemy leaves on the floor. */
export function remainsClothOf(archetype: EnemyArchetype | undefined, faction?: EnemyEntity['faction']): RemainsCloth {
  switch (archetype) {
    case 'mortar': case 'censor': case 'bulwark': case 'aegis_warden': case 'cinder_mortar': case 'vertido': return 'foundry';
    case 'blinker': case 'arc_weaver': case 'chrono_bulwark': case 'rift_weaver': case 'zurdo': return 'citadel';
    case 'harrier': case 'phase_stalker': case 'null_sentinel': case 'volatile_husk': case 'quieto': return 'noise';
    case 'comensal': return 'pact';
    case 'camillero': return 'sahri';
    default: return faction === 'levantado' ? 'pact' : 'sahri';
  }
}

export function getBodySprite(cloth: RemainsCloth, cut: BodyCut): RemainsSprite | null {
  const seed = 11 + BODY_CUTS.indexOf(cut) * 7;
  return bake(`body|${cloth}|${cut}`, BODY_BOX, (g, r) => paintBody(g, cloth, cut, r), seed, true);
}

export function getPieceSprite(cloth: RemainsCloth, kind: PieceKind): RemainsSprite | null {
  const seed = 97 + PIECE_KINDS.indexOf(kind) * 5;
  return bake(`piece|${cloth}|${kind}`, PIECE_BOX, (g, r) => paintPiece(g, cloth, kind, r), seed, true);
}

/** Piece `index` of a boss, painted like the boss it came from. */
export function getBossPieceSprite(boss: BossBodyId, index: number): RemainsSprite | null {
  return bake(`boss|${boss}|${index}`, BOSS_PIECE_BOX, (g) => {
    const pen = new Pen(g, bossPen(FIGURE_HEX.noiseSteel));
    pen.figure(() => paintBossPiece(pen, boss, index));
  }, 401 + index, true);
}

export function getBloodSprite(shape: number): RemainsSprite | null {
  const n = Math.abs(shape | 0) % BLOOD_SHAPES;
  return bake(`blood|${n}`, BLOOD_BOX, (g, r) => paintBlood(g, n, r), 211 + n * 13, false);
}

/** The arm that asks. Same place as the shoulder of the `wounded` body; `lift` 0 lies on the floor, 1 is stretched. */
export function drawReachingArm(ctx: Ctx, cloth: RemainsCloth, angle: number, lift: number): void {
  const skin = mixHex(cloth === 'pact' ? FIGURE_HEX.skinWarm : FIGURE_HEX.sahriSkin, FIGURE_HEX.bloodOld, 0.42);
  const reach = 13 + lift * 5;
  const x = 8 + Math.cos(angle) * reach;
  const y = -6 + Math.sin(angle) * reach;
  tube(ctx, [8, -6, 8 + Math.cos(angle - 0.4) * reach * 0.55, -6 + Math.sin(angle - 0.4) * reach * 0.55, x, y], 4.5, REMAINS_CLOTH_HEX[cloth]);
  hand(ctx, x, y, angle, skin);
}

export interface VisibleRect { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number }

/** The part of the world this canvas shows, with room for a body on the edge; null when it cannot be known. */
export function visibleRect(ctx: Ctx, margin = 90): VisibleRect | null {
  const m = ctx.getTransform?.();
  if (!m || !(m.a > 0) || !(m.d > 0) || !ctx.canvas) return null;
  return { x0: -m.e / m.a - margin, y0: -m.f / m.d - margin, x1: (ctx.canvas.width - m.e) / m.a + margin, y1: (ctx.canvas.height - m.f) / m.d + margin };
}

export const isInside = (r: VisibleRect | null, x: number, y: number): boolean => !r || (x > r.x0 && x < r.x1 && y > r.y0 && y < r.y1);

/** Stamps a sprite with the scale and rotation already set in the context. */
export function stampSprite(ctx: Ctx, sprite: RemainsSprite, scale = 1): void {
  const s = sprite.size * scale;
  ctx.drawImage(sprite.canvas, -s / 2, -s / 2, s, s);
}
