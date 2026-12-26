import type { CharacterAppearance, WeaponId } from '../core/types';
import type { RpgClassId } from '../data/classes';
import { drawHeldWeaponSprite } from './weaponSprites';

const INK = '#060609';

export interface CharacterRenderParams {
  appearance: CharacterAppearance;
  aimAngle: number;
  activeWeapon: WeaponId;
  clock: number;
  classId?: RpgClassId;
  hitFlash?: boolean;
  dashing?: boolean;
  hyperReflex?: boolean;
  showWeapon?: boolean;
  recoilKick?: number;
}

function shadeHex(hex: string, factor: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const r = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(0, 2), 16) * factor)));
  const g = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(2, 4), 16) * factor)));
  const b = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(4, 6), 16) * factor)));
  return `rgb(${r}, ${g}, ${b})`;
}

function drawPoly(ctx: CanvasRenderingContext2D, pts: readonly [number, number][], stroke = true): void {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  ctx.fill();
  if (stroke) ctx.stroke();
}

/**
 * Every motion here is a multiple of 6.2 rad/s once its symmetry is counted, so the baked loop has no seam.
 * Shared high-detail customizable hero sprite renderer used both in-arena
 * (CanvasRenderer.drawPlayer) and in the live zoomed Hero Customizer preview.
 */
export function drawCharacterSprite(
  ctx: CanvasRenderingContext2D,
  params: CharacterRenderParams,
): void {
  const {
    appearance,
    aimAngle,
    activeWeapon,
    clock,
    hitFlash = false,
    dashing = false,
    hyperReflex = false,
    showWeapon = true,
    recoilKick = 0,
  } = params;

  const armorBase = hitFlash ? '#ffffff' : dashing ? appearance.visorColor : appearance.armorColor;
  const armorDark = hitFlash ? '#e5dfd2' : shadeHex(appearance.armorColor, 0.54);
  const armorLight = hitFlash ? '#ffffff' : shadeHex(appearance.armorColor, 1.3);
  const visorGlow = hyperReflex ? '#e5dfd2' : appearance.visorColor;
  const aimX = Math.cos(aimAngle);
  const aimY = Math.sin(aimAngle);
  const sway = Math.sin(clock * 6.2) * 2.4;

  // 1. BACK GEAR (behind torso)
  ctx.save();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.7;

  if (appearance.backGear === 'jetpack') {
    // Twin armored thruster pods + pulsing plasma vents
    ctx.fillStyle = '#2d313a';
    ctx.fillRect(-16, -6, 7, 17);
    ctx.strokeRect(-16, -6, 7, 17);
    ctx.fillRect(9, -6, 7, 17);
    ctx.strokeRect(9, -6, 7, 17);

    const flameLen = (dashing ? 11 : 5) + Math.sin(clock * 31) * 2;
    ctx.fillStyle = visorGlow;
    ctx.beginPath();
    ctx.moveTo(-15, 11);
    ctx.lineTo(-10, 11);
    ctx.lineTo(-12.5, 11 + flameLen);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(10, 11);
    ctx.lineTo(15, 11);
    ctx.lineTo(12.5, 11 + flameLen);
    ctx.closePath();
    ctx.fill();
  } else if (appearance.backGear === 'cape') {
    // Flowing tactical split cloak
    ctx.fillStyle = hitFlash ? '#ffffff' : armorDark;
    ctx.beginPath();
    ctx.moveTo(-13, -3);
    ctx.lineTo(13, -3);
    ctx.lineTo(17 + sway * 0.7, 19);
    ctx.lineTo(3 + sway * 0.4, 15);
    ctx.lineTo(-3 + sway * 0.4, 15);
    ctx.lineTo(-17 + sway * 0.7, 19);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = visorGlow;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-14 + sway * 0.6, 17);
    ctx.lineTo(-4 + sway * 0.4, 13.5);
    ctx.moveTo(14 + sway * 0.6, 17);
    ctx.lineTo(4 + sway * 0.4, 13.5);
    ctx.stroke();
  } else if (appearance.backGear === 'katana') {
    // Crossed cyber-katanas behind back with heavy ink casing
    ctx.strokeStyle = INK;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-17, -16);
    ctx.lineTo(15, 14);
    ctx.moveTo(17, -16);
    ctx.lineTo(-15, 14);
    ctx.stroke();

    ctx.strokeStyle = '#d4d0c5';
    ctx.lineWidth = 2.6;
    ctx.stroke();

    ctx.strokeStyle = visorGlow;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-19, -18);
    ctx.lineTo(-13, -12);
    ctx.moveTo(19, -18);
    ctx.lineTo(13, -12);
    ctx.stroke();
  } else if (appearance.backGear === 'halo_ring') {
    // Floating rotating geometric orbital ring
    const ringSpin = clock * (6.2 / 3);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.arc(0, -4, 19.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = visorGlow;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#e5dfd2';
    for (let i = 0; i < 3; i++) {
      const ang = ringSpin + (i * Math.PI * 2) / 3;
      const rx = Math.cos(ang) * 19.5;
      const ry = -4 + Math.sin(ang) * 19.5;
      ctx.beginPath();
      ctx.arc(rx, ry, 2.7, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Dorsal energy core fin
    ctx.fillStyle = '#1b1d24';
    ctx.fillRect(-10, -8, 20, 14);
    ctx.strokeRect(-10, -8, 20, 14);
    ctx.fillStyle = visorGlow;
    ctx.fillRect(-3, -5, 6, 8);
  }
  ctx.restore();

  // 2. LOWER BOOTS / LEGS
  ctx.fillStyle = armorDark;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.6;
  ctx.fillRect(-9, 12, 6, 6);
  ctx.strokeRect(-9, 12, 6, 6);
  ctx.fillRect(3, 12, 6, 6);
  ctx.strokeRect(3, 12, 6, 6);

  // 3. ARMORED TORSO & CHEST PLATE (Comic ink heavy contour + hard shadow cut)
  ctx.fillStyle = armorBase;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.9;
  ctx.beginPath();
  ctx.moveTo(-13, -4);
  ctx.lineTo(13, -4);
  ctx.lineTo(11, 14);
  ctx.lineTo(-11, 14);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Layered chest harness + hard ink shadow plane
  ctx.fillStyle = armorDark;
  ctx.beginPath();
  ctx.moveTo(-9, -2);
  ctx.lineTo(9, -2);
  ctx.lineTo(6, 9);
  ctx.lineTo(-6, 9);
  ctx.closePath();
  ctx.fill();
  if (!hitFlash) {
    ctx.fillStyle = 'rgba(6, 6, 9, 0.34)';
    ctx.fillRect(-12, 5, 11, 8);
  }

  ctx.fillStyle = visorGlow;
  ctx.fillRect(-2.5, 1, 5, 5);

  // Waist tactical belt
  ctx.fillStyle = '#15171d';
  ctx.fillRect(-11, 9.5, 22, 3.5);
  ctx.fillStyle = armorLight;
  ctx.fillRect(-3, 9.5, 6, 3.5);

  // 4. SHOULDERS / MANTLE STYLE
  ctx.save();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.7;
  if (appearance.shoulderStyle === 'heavy') {
    ctx.fillStyle = armorLight;
    drawPoly(ctx, [[-19, -5], [-10, -7], [-9, 5], [-18, 3]]);
    drawPoly(ctx, [[19, -5], [10, -7], [9, 5], [18, 3]]);
    ctx.fillStyle = visorGlow;
    ctx.fillRect(-17, -2, 5, 2.2);
    ctx.fillRect(12, -2, 5, 2.2);
  } else if (appearance.shoulderStyle === 'spiked') {
    ctx.fillStyle = armorLight;
    drawPoly(ctx, [[-10, -5], [-22, -10], [-15, 4]]);
    drawPoly(ctx, [[10, -5], [22, -10], [15, 4]]);
  } else if (appearance.shoulderStyle === 'scarf') {
    ctx.fillStyle = hitFlash ? '#ffffff' : visorGlow;
    drawPoly(ctx, [[-14, -4], [14, -4], [10, 4], [-10, 4]]);
    drawPoly(ctx, [[-11, 2], [-18 + sway, 13], [-12 + sway * 0.8, 15], [-7, 3]]);
  } else {
    ctx.fillStyle = armorLight;
    ctx.fillRect(-15, -4, 5, 7);
    ctx.strokeRect(-15, -4, 5, 7);
    ctx.fillRect(10, -4, 5, 7);
    ctx.strokeRect(10, -4, 5, 7);
  }
  ctx.restore();

  // 5. HELMET / HEAD SILHOUETTE (5 distinct styles)
  ctx.save();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.9;

  if (appearance.helmet === 'spartan') {
    ctx.fillStyle = armorLight;
    drawPoly(ctx, [[-8, -22], [8, -22], [13, -15], [12, -3], [6, 0], [-6, 0], [-12, -3], [-13, -15]]);
    ctx.fillStyle = armorDark;
    ctx.fillRect(-10, -18, 20, 4);
    ctx.fillStyle = visorGlow;
    drawPoly(ctx, [
      [-10 + aimX * 1.8, -14 + aimY * 1.2],
      [10 + aimX * 1.8, -14 + aimY * 1.2],
      [8 + aimX * 1.8, -6.5 + aimY * 1.2],
      [-8 + aimX * 1.8, -6.5 + aimY * 1.2],
    ]);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-6 + aimX * 1.8, -12.5 + aimY * 1.2, 6, 2);
  } else if (appearance.helmet === 'reaper') {
    ctx.fillStyle = armorDark;
    drawPoly(ctx, [[0, -24], [14, -12], [11, 0], [-11, 0], [-14, -12]]);
    ctx.fillStyle = '#07090f';
    drawPoly(ctx, [[0, -18], [9, -11], [7, -3], [-7, -3], [-9, -11]], false);
    ctx.fillStyle = visorGlow;
    ctx.fillRect(-5.5 + aimX * 2.2, -10.5 + aimY * 1.5, 4, 2.8);
    ctx.fillRect(1.5 + aimX * 2.2, -10.5 + aimY * 1.5, 4, 2.8);
  } else if (appearance.helmet === 'cyber') {
    ctx.fillStyle = armorLight;
    drawPoly(ctx, [[-11, -20], [11, -20], [13, -10], [9, -1], [-9, -1], [-13, -10]]);
    ctx.fillStyle = armorDark;
    ctx.fillRect(-14, -24, 3.5, 11);
    ctx.strokeRect(-14, -24, 3.5, 11);
    ctx.fillRect(10.5, -24, 3.5, 11);
    ctx.strokeRect(10.5, -24, 3.5, 11);
    ctx.fillStyle = '#07090f';
    ctx.fillRect(-10, -13, 20, 6);
    ctx.fillStyle = visorGlow;
    ctx.fillRect(-9 + aimX * 1.6, -11 + aimY * 1.0, 18, 2.5);
    ctx.fillStyle = '#ffffff';
    const scanX = Math.sin(clock * 6.2) * 4.5 + aimX * 2;
    ctx.fillRect(scanX - 2, -11.5 + aimY * 1.0, 4, 3.5);
  } else if (appearance.helmet === 'knight') {
    ctx.fillStyle = armorLight;
    drawPoly(ctx, [[0, -25], [4, -20], [12, -17], [11, -1], [-11, -1], [-12, -17], [-4, -20]]);
    ctx.fillStyle = '#07090f';
    ctx.fillRect(-8, -13, 16, 4.5);
    ctx.fillRect(-2.5, -13, 5, 11);
    ctx.fillStyle = visorGlow;
    ctx.fillRect(-7 + aimX * 1.5, -12 + aimY * 0.9, 14, 2.4);
    ctx.fillRect(-1.2 + aimX * 1.5, -10.5 + aimY * 0.9, 2.4, 7.5);
  } else {
    ctx.fillStyle = armorBase;
    drawPoly(ctx, [[-11, -19], [11, -19], [12, -6], [6, 0], [-6, 0], [-12, -6]]);
    ctx.fillStyle = visorGlow;
    drawPoly(ctx, [[-8, -18], [-16, -26], [-4, -19]]);
    drawPoly(ctx, [[8, -18], [16, -26], [4, -19]]);
    ctx.fillStyle = '#07090f';
    ctx.fillRect(-9, -13, 18, 5.5);
    ctx.fillStyle = visorGlow;
    ctx.fillRect(-6.5 + aimX * 2, -11.5 + aimY * 1.2, 4.5, 2.5);
    ctx.fillRect(2 + aimX * 2, -11.5 + aimY * 1.2, 4.5, 2.5);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(-5, -5, 10, 3.5);
  }
  ctx.restore();

  // 5B. CLASS SILHOUETTE INSIGNIA (visually distinguishes all 5 RPG classes)
  if (params.classId) {
    drawClassInsignia(ctx, params.classId, clock, sway, hitFlash);
  }

  // 6. HELD WEAPON ORIENTED TOWARD AIM ANGLE (delegated to weaponSprites.ts)
  if (showWeapon) {
    ctx.save();
    ctx.rotate(aimAngle);
    drawHeldWeaponSprite(ctx, activeWeapon, visorGlow, clock, recoilKick);
    ctx.restore();
  }
}

function drawClassInsignia(
  ctx: CanvasRenderingContext2D,
  classId: RpgClassId,
  clock: number,
  sway: number,
  hitFlash: boolean,
): void {
  ctx.save();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.4;

  if (classId === 'iron_vanguard') {
    // Heavy riveted steel pauldrons + amber forge chevron crest
    ctx.fillStyle = hitFlash ? '#ffffff' : '#64748b';
    drawPoly(ctx, [[-21, -7], [-11, -9], [-10, 6], [-20, 4]]);
    drawPoly(ctx, [[21, -7], [11, -9], [10, 6], [20, 4]]);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(-18.5, -4, 5, 2.2);
    ctx.fillRect(13.5, -4, 5, 2.2);
    drawPoly(ctx, [[-4, -24], [0, -29], [4, -24], [0, -21]]);
  } else if (classId === 'sigil_acolyte') {
    // Floating rotating violet/gold runic crown halo behind head
    ctx.save();
    ctx.translate(0, -14);
    ctx.rotate(clock * (6.2 / 4));
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 17, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#a855f7';
    ctx.lineWidth = 1.9;
    ctx.stroke();
    ctx.fillStyle = '#38bdf8';
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 17, Math.sin(a) * 17, 2.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  } else if (classId === 'abyss_stalker') {
    // Flowing crimson tactical scarf + sharp assassin visor gleam
    ctx.fillStyle = hitFlash ? '#ffffff' : '#e11d48';
    drawPoly(ctx, [[-12, -3], [12, -3], [9, 2], [-9, 2]]);
    drawPoly(ctx, [[-9, 0], [-21 + sway * 1.1, 10], [-16 + sway, 15], [-6, 2]]);
    ctx.fillStyle = '#fda4af';
    ctx.fillRect(-7, -11, 14, 1.8);
  } else if (classId === 'plague_alchemist') {
    // Twin dorsal glowing green reagent vials + brass breather canister
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(-17, -11, 6, 13);
    ctx.strokeRect(-17, -11, 6, 13);
    ctx.fillRect(11, -11, 6, 13);
    ctx.strokeRect(11, -11, 6, 13);
    ctx.fillStyle = '#4ade80';
    const lvl = 7 + Math.sin(clock * 6.2) * 1.5;
    ctx.fillRect(-15.5, 1 - lvl, 3, lvl);
    ctx.fillRect(12.5, 1 - lvl, 3, lvl);
    ctx.fillStyle = '#a3e635';
    ctx.beginPath();
    ctx.arc(0, -5, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    // Chrono Warden: spinning cyan/brass astrolabe ring & floating clock needles
    ctx.save();
    ctx.translate(0, -4);
    ctx.rotate(-clock * 3.1);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.ellipse(0, 0, 21, 9, 0.35, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(20, 4, 2.6, 0, Math.PI * 2);
    ctx.arc(-20, -4, 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}
