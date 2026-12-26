import type { WeaponId } from '../core/types';
import { WEAPON_META_MAP, WEAPON_RARITY_META } from '../data/weapons';

const INK = '#060609';

function drawPolygon(
  ctx: CanvasRenderingContext2D,
  pts: readonly [number, number][],
  fill: string,
  lineWidth = 2.5,
): void {
  ctx.fillStyle = fill;
  ctx.strokeStyle = INK;
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

/** Weapons with a moving part: the others are a single picture. */
export function isAnimatedWeapon(weaponId: WeaponId): boolean {
  return weaponId === 'plasma' || weaponId === 'tesla_staff' || weaponId === 'sawblade';
}

/**
 * Renders distinct high-contrast comic-ink weapon silhouettes for all 32 weapons
 * in hero hands (centered at hero origin, oriented along +X aim axis).
 */
export function drawHeldWeaponSprite(
  ctx: CanvasRenderingContext2D,
  weaponId: WeaponId,
  visorGlow: string,
  clock: number,
  recoilKick = 0,
): void {
  const meta = WEAPON_META_MAP[weaponId];
  const accent = meta?.color ?? visorGlow;
  const rarityGlow = WEAPON_RARITY_META[meta?.rarity ?? 'common'].color;

  ctx.save();
  const kickOffset = Math.max(-4, Math.min(12, recoilKick));
  if (Math.abs(kickOffset) > 0.05) ctx.translate(-kickOffset, 0);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.6;

  if (weaponId === 'sniper' || weaponId === 'railgun') {
    const long = weaponId === 'railgun' ? 32 : 28;
    ctx.fillStyle = weaponId === 'railgun' ? '#252932' : '#4c515c';
    ctx.fillRect(6, -4, long, 8);
    ctx.strokeRect(6, -4, long, 8);
    ctx.fillStyle = accent;
    ctx.fillRect(14, -1.8, long - 12, 3.6);
    if (weaponId === 'railgun') {
      ctx.fillStyle = '#fde047';
      ctx.fillRect(10, -6.5, 6, 2.5);
      ctx.fillRect(10, 4, 6, 2.5);
    }
  } else if (weaponId === 'shotgun' || weaponId === 'sacrificial_chalice') {
    ctx.fillStyle = weaponId === 'sacrificial_chalice' ? '#3d1520' : '#383c45';
    ctx.fillRect(5, -5.5, 20, 11);
    ctx.strokeRect(5, -5.5, 20, 11);
    ctx.fillStyle = weaponId === 'sacrificial_chalice' ? '#e11d48' : '#8b8f99';
    ctx.fillRect(18, -4.5, 8, 4);
    ctx.fillRect(18, 0.5, 8, 4);
  } else if (weaponId === 'plasma' || weaponId === 'tesla_staff') {
    ctx.fillStyle = weaponId === 'tesla_staff' ? '#1f2937' : '#4a1d2c';
    ctx.fillRect(5, -2.6, 23, 5.2);
    ctx.strokeRect(5, -2.6, 23, 5.2);
    const pulse = Math.sin(clock * 14) * 1.2;
    drawPolygon(ctx, [[31 + pulse, 0], [26, -5.5], [21, 0], [26, 5.5]], accent, 2.2);
  } else if (weaponId === 'rocket' || weaponId === 'acid_lobber' || weaponId === 'clockwork_bomb') {
    ctx.fillStyle = weaponId === 'clockwork_bomb' ? '#574223' : weaponId === 'acid_lobber' ? '#2c3c22' : '#2d3139';
    ctx.fillRect(4, -6.5, 22, 13);
    ctx.strokeRect(4, -6.5, 22, 13);
    ctx.fillStyle = accent;
    ctx.fillRect(20, -4.5, 7, 9);
  } else if (weaponId === 'stinger' || weaponId === 'hive_launcher') {
    drawPolygon(ctx, [[6, -5], [26, -2.5], [30, 0], [26, 2.5], [6, 5]], '#292230');
    ctx.fillStyle = accent;
    ctx.fillRect(14, -2, 11, 4);
  } else if (weaponId === 'sawblade') {
    ctx.fillStyle = '#334155';
    ctx.fillRect(6, -3.5, 16, 7);
    ctx.strokeRect(6, -3.5, 16, 7);
    ctx.translate(23, 0);
    ctx.rotate(clock * 14);
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.arc(0, 0, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (weaponId === 'flamethrower') {
    ctx.fillStyle = '#3b241c';
    ctx.fillRect(6, -5, 20, 10);
    ctx.strokeRect(6, -5, 20, 10);
    ctx.fillStyle = '#f97316';
    ctx.fillRect(24, -3.5, 6, 7);
    ctx.fillStyle = '#fde047';
    ctx.fillRect(10, -2, 8, 4);
  } else if (weaponId === 'cryo_bow') {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.arc(10, 0, 14, -1.15, 1.15);
    ctx.stroke();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.fillStyle = '#e0f2fe';
    ctx.fillRect(10, -1.4, 19, 2.8);
  } else if (weaponId === 'chakram' || weaponId === 'void_harvester') {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(19, 0, 8.5, -2.2, 2.2);
    ctx.stroke();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2.6;
    ctx.stroke();
  } else if (weaponId === 'beam_laser' || weaponId === 'prism_matrix') {
    ctx.fillStyle = '#1e222b';
    ctx.fillRect(6, -5, 20, 10);
    ctx.strokeRect(6, -5, 20, 10);
    drawPolygon(ctx, [[26, -6], [32, 0], [26, 6]], accent, 2.0);
  } else if (weaponId === 'singularity' || weaponId === 'brimstone_eye') {
    ctx.fillStyle = '#191420';
    ctx.fillRect(6, -4.5, 15, 9);
    ctx.strokeRect(6, -4.5, 15, 9);
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(24, 0, 6.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#060609';
    ctx.beginPath();
    ctx.arc(24, 0, 2.6, 0, Math.PI * 2);
    ctx.fill();
  } else if (weaponId === 'turret_pod') {
    ctx.fillStyle = '#1f2c27';
    ctx.fillRect(7, -6, 17, 12);
    ctx.strokeRect(7, -6, 17, 12);
    ctx.fillStyle = '#10b981';
    ctx.fillRect(12, -3, 8, 6);
  } else if (weaponId === 'blood_siphon') {
    drawPolygon(ctx, [[6, -3.5], [24, -2.5], [31, 0], [24, 2.5], [6, 3.5]], '#7f1d1d');
    ctx.fillStyle = '#fb7185';
    ctx.fillRect(11, -1.5, 11, 3);
  } else if (weaponId === 'reaper_scythe') {
    ctx.fillStyle = '#27272a';
    ctx.fillRect(5, -2, 24, 4);
    ctx.strokeRect(5, -2, 24, 4);
    drawPolygon(ctx, [[25, -1], [31, -12], [22, -14], [19, -3]], accent);
  } else if (weaponId === 'rust_cleaver') {
    ctx.fillStyle = '#44403c';
    ctx.fillRect(6, -2, 18, 4);
    ctx.strokeRect(6, -2, 18, 4);
    drawPolygon(ctx, [[18, -9], [28, -7], [28, 7], [18, 3]], '#c26c38');
  } else if (weaponId === 'voltaic_katana' || weaponId === 'astral_lance') {
    const len = weaponId === 'astral_lance' ? 32 : 27;
    drawPolygon(ctx, [[6, -2], [6 + len, -3.2], [10 + len, 0], [6 + len, 2.5], [6, 2]], accent);
  } else if (weaponId === 'furnace_hammer') {
    ctx.fillStyle = '#44403c';
    ctx.fillRect(6, -2, 17, 4);
    ctx.strokeRect(6, -2, 17, 4);
    ctx.fillStyle = '#fb923c';
    ctx.fillRect(19, -9, 9, 18);
    ctx.strokeRect(19, -9, 9, 18);
  } else if (weaponId === 'cryo_halberd') {
    ctx.fillStyle = '#334155';
    ctx.fillRect(5, -1.8, 25, 3.6);
    ctx.strokeRect(5, -1.8, 25, 3.6);
    drawPolygon(ctx, [[24, -8], [33, 0], [24, 8], [20, 0]], '#7dd3fc');
  } else if (weaponId === 'plague_claws') {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.5;
    for (const dy of [-4.5, 0, 4.5]) {
      ctx.beginPath();
      ctx.moveTo(8, dy);
      ctx.lineTo(25, dy * 1.1);
      ctx.stroke();
    }
    ctx.strokeStyle = '#a3e635';
    ctx.lineWidth = 1.6;
    for (const dy of [-4.5, 0, 4.5]) {
      ctx.beginPath();
      ctx.moveTo(9, dy);
      ctx.lineTo(24, dy * 1.1);
      ctx.stroke();
    }
  } else if (weaponId === 'abyssal_whip') {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.moveTo(6, 0);
    ctx.quadraticCurveTo(18, -7, 30, 3);
    ctx.stroke();
    ctx.strokeStyle = '#d92638';
    ctx.lineWidth = 2.2;
    ctx.stroke();
  } else {
    // flick, gauss_repeater & fallback sleek carbine
    ctx.fillStyle = '#2e323b';
    ctx.fillRect(7, -3.8, 21, 7.6);
    ctx.strokeRect(7, -3.8, 21, 7.6);
    ctx.fillStyle = accent;
    ctx.fillRect(14, -2, 11, 3.2);
  }

  // Subtle rarity jewel rivet on receiver
  ctx.fillStyle = rarityGlow;
  ctx.fillRect(9, -1.5, 3, 3);
  ctx.restore();
}

/**
 * Draws a centered, floating weapon silhouette above a room weapon pedestal.
 */
export function drawPedestalWeaponSprite(
  ctx: CanvasRenderingContext2D,
  weaponId: WeaponId,
  unlocked: boolean,
  clock: number,
): void {
  ctx.save();
  if (!unlocked) ctx.globalAlpha = 0.65;
  ctx.translate(-14, 0);
  drawHeldWeaponSprite(ctx, weaponId, WEAPON_META_MAP[weaponId]?.color ?? '#e5dfd2', clock, 0);
  ctx.restore();
}
