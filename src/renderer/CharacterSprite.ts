import type { CharacterAppearance, WeaponId } from '../core/types';

const INK = '#060609';

export interface CharacterRenderParams {
  appearance: CharacterAppearance;
  aimAngle: number;
  activeWeapon: WeaponId;
  clock: number;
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

/**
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

    const flameLen = (dashing ? 11 : 5) + Math.sin(clock * 28) * 2;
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
    const ringSpin = clock * 2.2;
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
    // Wide beveled Spartan MK-V pauldrons
    ctx.fillStyle = armorLight;
    ctx.beginPath();
    ctx.moveTo(-19, -5);
    ctx.lineTo(-10, -7);
    ctx.lineTo(-9, 5);
    ctx.lineTo(-18, 3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(19, -5);
    ctx.lineTo(10, -7);
    ctx.lineTo(9, 5);
    ctx.lineTo(18, 3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Accent strip on pauldrons
    ctx.fillStyle = visorGlow;
    ctx.fillRect(-17, -2, 5, 2.2);
    ctx.fillRect(12, -2, 5, 2.2);
  } else if (appearance.shoulderStyle === 'spiked') {
    // Razor gothic shoulder spikes
    ctx.fillStyle = armorLight;
    ctx.beginPath();
    ctx.moveTo(-10, -5);
    ctx.lineTo(-22, -10);
    ctx.lineTo(-15, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(10, -5);
    ctx.lineTo(22, -10);
    ctx.lineTo(15, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (appearance.shoulderStyle === 'scarf') {
    // Flowing tactical collar scarf
    ctx.fillStyle = hitFlash ? '#ffffff' : visorGlow;
    ctx.beginPath();
    ctx.moveTo(-14, -4);
    ctx.lineTo(14, -4);
    ctx.lineTo(10, 4);
    ctx.lineTo(-10, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Trailing ribbon
    ctx.beginPath();
    ctx.moveTo(-11, 2);
    ctx.lineTo(-18 + sway, 13);
    ctx.lineTo(-12 + sway * 0.8, 15);
    ctx.lineTo(-7, 3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    // Sleek stealth trim pads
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
    // Iconic Halo CE MK-V armored helmet with polarized wide visor
    ctx.fillStyle = armorLight;
    ctx.beginPath();
    ctx.moveTo(-8, -22);
    ctx.lineTo(8, -22);
    ctx.lineTo(13, -15);
    ctx.lineTo(12, -3);
    ctx.lineTo(6, 0);
    ctx.lineTo(-6, 0);
    ctx.lineTo(-12, -3);
    ctx.lineTo(-13, -15);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Armored brow ridge
    ctx.fillStyle = armorDark;
    ctx.fillRect(-10, -18, 20, 4);

    // Wide polarized visor
    ctx.fillStyle = visorGlow;
    ctx.beginPath();
    ctx.moveTo(-10 + aimX * 1.8, -14 + aimY * 1.2);
    ctx.lineTo(10 + aimX * 1.8, -14 + aimY * 1.2);
    ctx.lineTo(8 + aimX * 1.8, -6.5 + aimY * 1.2);
    ctx.lineTo(-8 + aimX * 1.8, -6.5 + aimY * 1.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Specular glint on visor
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-6 + aimX * 1.8, -12.5 + aimY * 1.2, 6, 2);
  } else if (appearance.helmet === 'reaper') {
    // Sharp pointed spectral hood + twin piercing eyes
    ctx.fillStyle = armorDark;
    ctx.beginPath();
    ctx.moveTo(0, -24);
    ctx.lineTo(14, -12);
    ctx.lineTo(11, 0);
    ctx.lineTo(-11, 0);
    ctx.lineTo(-14, -12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Hood shadow cavity
    ctx.fillStyle = '#07090f';
    ctx.beginPath();
    ctx.moveTo(0, -18);
    ctx.lineTo(9, -11);
    ctx.lineTo(7, -3);
    ctx.lineTo(-7, -3);
    ctx.lineTo(-9, -11);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = visorGlow;
    ctx.fillRect(-5.5 + aimX * 2.2, -10.5 + aimY * 1.5, 4, 2.8);
    ctx.fillRect(1.5 + aimX * 2.2, -10.5 + aimY * 1.5, 4, 2.8);
  } else if (appearance.helmet === 'cyber') {
    // Swept mecha helm with twin antennae + glowing laser scanner slit
    ctx.fillStyle = armorLight;
    ctx.beginPath();
    ctx.moveTo(-11, -20);
    ctx.lineTo(11, -20);
    ctx.lineTo(13, -10);
    ctx.lineTo(9, -1);
    ctx.lineTo(-9, -1);
    ctx.lineTo(-13, -10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Twin antenna fins
    ctx.fillStyle = armorDark;
    ctx.fillRect(-14, -24, 3.5, 11);
    ctx.strokeRect(-14, -24, 3.5, 11);
    ctx.fillRect(10.5, -24, 3.5, 11);
    ctx.strokeRect(10.5, -24, 3.5, 11);

    // Full horizontal dark slit + sweeping scanner eye
    ctx.fillStyle = '#07090f';
    ctx.fillRect(-10, -13, 20, 6);
    ctx.fillStyle = visorGlow;
    ctx.fillRect(-9 + aimX * 1.6, -11 + aimY * 1.0, 18, 2.5);
    ctx.fillStyle = '#ffffff';
    const scanX = Math.sin(clock * 5) * 4.5 + aimX * 2;
    ctx.fillRect(scanX - 2, -11.5 + aimY * 1.0, 4, 3.5);
  } else if (appearance.helmet === 'knight') {
    // Gothic crested greathelm + T-visor
    ctx.fillStyle = armorLight;
    ctx.beginPath();
    ctx.moveTo(0, -25);
    ctx.lineTo(4, -20);
    ctx.lineTo(12, -17);
    ctx.lineTo(11, -1);
    ctx.lineTo(-11, -1);
    ctx.lineTo(-12, -17);
    ctx.lineTo(-4, -20);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Glowing T-visor
    ctx.fillStyle = '#07090f';
    ctx.fillRect(-8, -13, 16, 4.5);
    ctx.fillRect(-2.5, -13, 5, 11);
    ctx.fillStyle = visorGlow;
    ctx.fillRect(-7 + aimX * 1.5, -12 + aimY * 0.9, 14, 2.4);
    ctx.fillRect(-1.2 + aimX * 1.5, -10.5 + aimY * 0.9, 2.4, 7.5);
  } else {
    // Oni tactical respirator mask + swept horns
    ctx.fillStyle = armorBase;
    ctx.beginPath();
    ctx.moveTo(-11, -19);
    ctx.lineTo(11, -19);
    ctx.lineTo(12, -6);
    ctx.lineTo(6, 0);
    ctx.lineTo(-6, 0);
    ctx.lineTo(-12, -6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Swept Oni horns
    ctx.fillStyle = visorGlow;
    ctx.beginPath();
    ctx.moveTo(-8, -18);
    ctx.lineTo(-16, -26);
    ctx.lineTo(-4, -19);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(8, -18);
    ctx.lineTo(16, -26);
    ctx.lineTo(4, -19);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Eyes + jaw respirator
    ctx.fillStyle = '#07090f';
    ctx.fillRect(-9, -13, 18, 5.5);
    ctx.fillStyle = visorGlow;
    ctx.fillRect(-6.5 + aimX * 2, -11.5 + aimY * 1.2, 4.5, 2.5);
    ctx.fillRect(2 + aimX * 2, -11.5 + aimY * 1.2, 4.5, 2.5);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(-5, -5, 10, 3.5);
  }
  ctx.restore();

  // 6. HELD WEAPON ORIENTED TOWARD AIM ANGLE (with snappy recoil kickback)
  if (showWeapon) {
    ctx.save();
    ctx.rotate(aimAngle);
    const kickOffset = Math.max(-4, Math.min(12, recoilKick));
    if (Math.abs(kickOffset) > 0.05) {
      ctx.translate(-kickOffset, 0);
    }
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.8;

    if (activeWeapon === 'sniper') {
      ctx.fillStyle = '#4c515c';
      ctx.fillRect(6, -3.5, 28, 7);
      ctx.strokeRect(6, -3.5, 28, 7);
      ctx.fillStyle = visorGlow;
      ctx.fillRect(14, -1.6, 14, 3.2);
    } else if (activeWeapon === 'shotgun') {
      ctx.fillStyle = '#383c45';
      ctx.fillRect(5, -5.5, 20, 11);
      ctx.strokeRect(5, -5.5, 20, 11);
      ctx.fillStyle = '#8b8f99';
      ctx.fillRect(18, -4.5, 7, 4);
      ctx.fillRect(18, 0.5, 7, 4);
    } else if (activeWeapon === 'plasma') {
      ctx.fillStyle = '#4a1d2c';
      ctx.fillRect(6, -4.5, 20, 9);
      ctx.strokeRect(6, -4.5, 20, 9);
      ctx.fillStyle = '#e5dfd2';
      ctx.beginPath();
      ctx.moveTo(30, 0);
      ctx.lineTo(25, -4.5);
      ctx.lineTo(21, 0);
      ctx.lineTo(25, 4.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (activeWeapon === 'rocket') {
      ctx.fillStyle = '#2d3139';
      ctx.fillRect(4, -6.5, 22, 13);
      ctx.strokeRect(4, -6.5, 22, 13);
      ctx.fillStyle = '#d92638';
      ctx.fillRect(20, -4.5, 6, 9);
    } else {
      // Industrial Pulse Carbine
      ctx.fillStyle = '#2e323b';
      ctx.fillRect(7, -3.8, 20, 7.6);
      ctx.strokeRect(7, -3.8, 20, 7.6);
      ctx.fillStyle = '#e5dfd2';
      ctx.fillRect(15, -2.2, 10, 3);
    }
    ctx.restore();
  }
}
