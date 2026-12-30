/** A weapon as it is right now: its own body, the parts of the bench, what the forge added and what it has killed. */
import type { WeaponId } from '../../core/types';
import { NOTCH_RULES, type HeroKit } from '../../data/heroKit';
import { FIGURE_HEX, PROP_HEX } from '../../data/visualPalette';
import { Pen, type PenStyle } from './figureKit';
import { GUN_ART, type WeaponArt } from './weaponArtGuns';
import { MELEE_ART } from './weaponArtMelee';
import { block, BORE, GLOW, ring, row, STUFF as S, tube } from './weaponKit';

export interface WeaponState {
  readonly mounts?: Pick<HeroKit, 'muzzle' | 'under' | 'magazine'>;
  /** Levels from the forge, 0 to 3. */
  readonly forge?: number;
  /** Notches cut on it. */
  readonly notches?: number;
}

const ART: Record<WeaponId, WeaponArt> = { ...GUN_ART, ...MELEE_ART };
const ANIMATED: ReadonlySet<WeaponId> = new Set<WeaponId>(['plasma', 'tesla_staff', 'sawblade']);

/** Weapons with a moving part: the others are a single picture. */
export function isAnimatedWeapon(weaponId: WeaponId): boolean {
  return ANIMATED.has(weaponId);
}

export function notchesOf(kills: number): number {
  return Math.min(NOTCH_RULES.maxNotches, Math.floor(kills / NOTCH_RULES.killsPerNotch));
}

export function weaponStateKey({ mounts, forge, notches }: WeaponState): string {
  return `${mounts ? `${mounts.muzzle}.${mounts.under}.${mounts.magazine}` : ''}.${forge ?? 0}.${notches ?? 0}`;
}

function paintUnder(pen: Pen, part: HeroKit['under'], [x, y]: readonly [number, number]): void {
  if (part === 'bipod') {
    pen.wire(FIGURE_HEX.gunmetal, 2, [x, y, x + 5, y + 12]);
    pen.wire(FIGURE_HEX.gunmetal, 2, [x, y, x - 5, y + 11]);
    block(pen, S.black, x - 2.4, y - 1.4, x + 2.4, y + 2, 0.6);
  } else if (part === 'grip') {
    pen.shape(S.wood, [x - 2.4, y, x + 2.6, y, x + 1.8, y + 9, x - 2.4, y + 9], { round: 1.2 });
    for (const dy of [3, 5.4]) pen.line(FIGURE_HEX.ink, 0.8, [x - 1.8, y + dy, x + 1.6, y + dy], 0.7);
  } else if (part === 'lamp') {
    tube(pen, S.brass, x - 5, x + 4, y + 3, 2.8);
    ring(pen, S.black, x + 3, y + 3, 4, 2.4);
    pen.dot(GLOW.flameCore, x + 5.8, y + 3, 1.1, 2.9);
  }
}

function paintMagazine(pen: Pen, part: HeroKit['magazine'], [x, y]: readonly [number, number]): void {
  if (part === 'drum') {
    pen.oval(S.dark, x, y + 6, 7.6, 7.6);
    pen.oval(S.steel, x, y + 6, 3.4, 3.4);
    for (let i = 0; i < 6; i++) pen.dot(BORE, x + Math.cos(i * 1.047) * 5.4, y + 6 + Math.sin(i * 1.047) * 5.4, 0.7);
  } else if (part === 'short') {
    block(pen, S.brass, x - 3, y, x + 3, y + 4.6, 0.6);
    for (const dx of [-1.4, 0.8]) pen.line(FIGURE_HEX.ink, 0.8, [x + dx, y + 0.8, x + dx, y + 4], 0.7);
  } else if (part === 'taped') {
    pen.shape(S.black, [x - 4.6, y - 1, x - 0.2, y - 1, x + 1, y + 10, x - 3.4, y + 10.6], { round: 0.8 });
    pen.shape(S.steel, [x + 0.4, y + 2, x + 4.8, y + 2, x + 6, y + 13, x + 1.6, y + 13.6], { round: 0.8 });
    pen.strap(FIGURE_HEX.bandage, 3, [x - 3.8, y + 6, x + 5.4, y + 6.4]);
  }
}

function paintMuzzle(pen: Pen, part: HeroKit['muzzle'], [x, y]: readonly [number, number]): void {
  if (part === 'bayonet') {
    block(pen, S.black, x - 6, y + 1.4, x - 0.6, y + 5.4, 0.6);
    pen.shape(S.pale, [x - 1.6, y + 2, x + 11, y + 1.6, x + 17, y + 4.4, x - 1.6, y + 5], { round: 0.3 });
    pen.line(S.pale.edge, 0.9, [x, y + 2.8, x + 12, y + 2.8]);
  } else if (part === 'quiet') {
    tube(pen, S.black, x - 3, x + 10, y, 3.9, true);
    for (const dx of [0.6, 4, 7.4]) pen.line(FIGURE_HEX.gunmetal, 1, [x + dx, y - 3, x + dx, y + 3]);
  } else if (part === 'brake') {
    pen.shape(S.steel, [x - 2, y - 2.8, x + 1, y - 5.4, x + 7, y - 5.4, x + 7, y + 5.4, x + 1, y + 5.4, x - 2, y + 2.8], { round: 0.8 });
    for (const dx of [2, 5]) pen.line(BORE, 1.4, [x + dx, y - 5, x + dx, y + 5]);
  }
}

/** Plates riveted on, one more with each level. The last one is brass and carries the stamp of the Forge. */
function paintForge(pen: Pen, level: number, art: WeaponArt, handle: boolean): void {
  const [x, y] = art.under;
  if (handle) {
    // A handle takes bands and wire, not plates.
    if (level >= 1) ring(pen, S.brass, x - 5, y - 3, 3.6, 2.6);
    if (level >= 2) ring(pen, S.pale, x - 9.4, y - 3, 3.6, 2.2);
    if (level >= 3) {
      ring(pen, S.brass, x - 13.6, y - 3, 3.8, 2.8);
      pen.wire(FIGURE_HEX.brass, 1, [x - 12, y - 6, x - 9.4, y, x - 7, y - 6]);
    }
    return;
  }
  if (level >= 1) {
    ring(pen, S.brass, x - 5, y - 4, 4.4, 2.8);
    pen.dot(FIGURE_HEX.ink, x - 3.6, y - 4, 0.8);
  }
  if (level >= 2) {
    pen.shape(S.pale, [0, -7.4, 12, -7.4, 13.6, -4.4, 1, -3.8], { round: 0.6 });
    row(pen, 2.6, 11, 2.8, -5.6, 0.7, FIGURE_HEX.brass);
  }
  if (level >= 3) {
    pen.shape(S.brass, [x - 13, y - 3.4, x - 6, y - 3.4, x - 5.4, y + 1.6, x - 12.4, y + 1.6], { round: 0.6 });
    pen.line(FIGURE_HEX.ink, 1, [x - 11, y - 1.6, x - 9.2, y + 0.2, x - 7.2, y - 2], 0.8);
  }
}

/** Fives, the way it is done on a wall. */
function paintNotches(pen: Pen, count: number, [x, y]: readonly [number, number]): void {
  for (let i = 0; i < count; i++) {
    const group = Math.floor(i / 5) * 6.4;
    const n = i % 5;
    const left = x - 5 + group;
    const cut = n === 4 ? [left - 1, y + 1.4, left + 4.8, y - 1.4] : [left + n * 1.3, y - 1.7, left + n * 1.3, y + 1.7];
    pen.line(FIGURE_HEX.ink, 1.5, cut, 0.7);
    pen.line(PROP_HEX.linen, 0.7, cut, 0.95);
  }
}

export function paintWeapon(pen: Pen, weaponId: WeaponId, state: WeaponState = {}, turn = 0): void {
  const art = ART[weaponId];
  const mounts = weaponId in MELEE_ART ? undefined : state.mounts;
  if (mounts) {
    paintUnder(pen, mounts.under, art.under);
    paintMagazine(pen, mounts.magazine, art.magazine);
  }
  art.paint(pen, turn);
  if (mounts) {
    // A launcher carries its round in the mouth: what tames the shot is a sleeve around the tube.
    if (art.sleeve !== undefined && mounts.muzzle !== 'bayonet') pen.at(art.sleeve, 0, 0, () => {
      pen.ctx.scale(0.8, 1.7);
      paintMuzzle(pen, mounts.muzzle, [0, 0]);
    });
    else paintMuzzle(pen, mounts.muzzle, art.muzzle);
  }
  paintForge(pen, state.forge ?? 0, art, weaponId in MELEE_ART);
  paintNotches(pen, state.notches ?? 0, art.butt);
}

const DISPLAY_PEN: PenStyle = { rim: FIGURE_HEX.heroRim, ink: FIGURE_HEX.ink, rimWidth: 1.2, rimShade: 0.5 };

/** Middle of the weapon along its length, to hang it centred. */
const DISPLAY_MIDDLE = 15;

/** World px per side, and px per world px, of a weapon baked on its own. */
export const WEAPON_PICTURE = { width: 88, height: 60, density: 3 } as const;
const pictures = new Map<WeaponId, HTMLCanvasElement>();

/** A weapon with nothing fitted, baked once: what lies on a pedestal. Null without a browser. */
export function weaponPicture(weaponId: WeaponId): HTMLCanvasElement | null {
  const known = pictures.get(weaponId);
  if (known) return known;
  if (typeof document === 'undefined') return null;
  const { width, height, density } = WEAPON_PICTURE;
  const canvas = document.createElement('canvas');
  canvas.width = width * density;
  canvas.height = height * density;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.scale(density, density);
  ctx.translate(width / 2, height / 2);
  paintWeaponAlone(ctx, weaponId);
  pictures.set(weaponId, canvas);
  return canvas;
}

/** The weapon alone, centred at the origin: a pedestal, the bench, a menu. The surface under it must be empty. */
export function paintWeaponAlone(ctx: CanvasRenderingContext2D, weaponId: WeaponId, state: WeaponState = {}): void {
  const pen = new Pen(ctx, DISPLAY_PEN);
  ctx.save();
  ctx.translate(-DISPLAY_MIDDLE, 0);
  pen.figure(() => paintWeapon(pen, weaponId, state));
  ctx.restore();
}
