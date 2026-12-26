import type { EnemyEntity } from '../../core/types';
import type { BodyPart } from '../atlas/bakedBody';
import { INK } from './drawUtils';
import { shadeHex } from './enemyArticulatedGear';

export { drawElitePhysicalGear, shadeHex } from './enemyArticulatedGear';

/**
 * Artillero de Asedio (`mortar`):
 * Heavy tripod siege walker with armored side skirts, elevated dorsal mortar cannon
 * that recoils and vents embers on firing, brass elevation gears, and recessed rangefinder eye.
 */
export function drawMortarArticulated(
  ctx: CanvasRenderingContext2D,
  e: EnemyEntity,
  fill: string,
  lookAng: number,
  clock: number,
  isHitFlash: boolean,
): void {
  const r = e.radius;
  const speed = Math.hypot(e.vx, e.vy);
  const stride = Math.sin(clock * 9 + e.id) * Math.min(1, speed / 70) * 4.5;
  const dark = isHitFlash ? '#ffffff' : shadeHex(fill, -48);
  const light = isHitFlash ? '#ffffff' : shadeHex(fill, 34);
  const steel = isHitFlash ? '#ffffff' : '#353a47';
  const brass = isHitFlash ? '#ffffff' : '#c9973e';
  const windup = e.attackState === 'windup' ? 1 - Math.max(0, e.attackTimer / Math.max(0.01, e.telegraphDuration)) : 0;
  const recoil = e.attackState === 'recovery' ? 4.5 * Math.max(0, e.attackTimer / 0.5) : 0;

  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.6;

  // Articulated tripod/biped siege legs
  for (const side of [-1, 1]) {
    const ly = r * 0.54 + (side < 0 ? stride : -stride);
    ctx.fillStyle = steel;
    ctx.beginPath();
    ctx.moveTo(side * (r * 0.42), r * 0.15);
    ctx.lineTo(side * (r * 1.12), ly);
    ctx.lineTo(side * (r * 0.92), ly + 8);
    ctx.lineTo(side * (r * 0.34), r * 0.46);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Heavy lower armored hull & side skirts
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.moveTo(-r * 0.96, -r * 0.12);
  ctx.lineTo(r * 0.96, -r * 0.12);
  ctx.lineTo(r * 1.06, r * 0.62);
  ctx.lineTo(-r * 1.06, r * 0.62);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Mid carapace dome (3 planes: base, highlight bevel, rivets)
  ctx.fillStyle = isHitFlash ? '#ffffff' : fill;
  ctx.beginPath();
  ctx.moveTo(-r * 0.82, -r * 0.62);
  ctx.lineTo(r * 0.82, -r * 0.62);
  ctx.lineTo(r * 0.94, r * 0.22);
  ctx.lineTo(-r * 0.94, r * 0.22);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (!isHitFlash) {
    ctx.fillStyle = light;
    ctx.fillRect(-r * 0.7, -r * 0.54, r * 1.4, r * 0.22);
    // Brass side elevation gears & rivets
    ctx.fillStyle = brass;
    ctx.fillRect(-r * 0.92, -r * 0.22, 5, 10);
    ctx.fillRect(r * 0.92 - 5, -r * 0.22, 5, 10);
  }

  // Recessed optic rangefinder slit
  if (!isHitFlash) {
    const lx = Math.cos(lookAng) * 4;
    ctx.fillStyle = INK;
    ctx.fillRect(-r * 0.56, r * 0.22, r * 1.12, 7.5);
    ctx.fillStyle = windup > 0 ? '#fde047' : '#f97316';
    ctx.fillRect(-4 + lx, r * 0.22 + 2, 8, 3.8);
  }

  // Elevated dorsal mortar cannon tube angled upward + recoil kick
  ctx.save();
  ctx.translate(0, -r * 0.36 + recoil * 0.6);
  ctx.rotate(Math.cos(lookAng) * 0.32);
  ctx.fillStyle = steel;
  ctx.fillRect(-7.5, -r * 0.95 + recoil, 15, r * 0.88);
  ctx.strokeRect(-7.5, -r * 0.95 + recoil, 15, r * 0.88);
  // Brass muzzle collar
  ctx.fillStyle = brass;
  ctx.fillRect(-9, -r * 0.98 + recoil, 18, 5.5);
  ctx.strokeRect(-9, -r * 0.98 + recoil, 18, 5.5);
  // Glowing chamber core during telegraph
  if (!isHitFlash) {
    ctx.fillStyle = windup > 0 ? '#fef08a' : '#18181b';
    ctx.fillRect(-5, -r * 0.95 + recoil, 10, 3.5);
  }
  ctx.restore();
}

/**
 * Tirador Inquisidor (`sniper`):
 * Tall narrow inquisitor with fluttering asymmetric cape, high gothic collar,
 * glowing crimson monocular targeting lens, and a long articulated rail rifle aimed at the player.
 */
export function drawSniperArticulated(
  ctx: CanvasRenderingContext2D,
  e: EnemyEntity,
  fill: string,
  lookAng: number,
  clock: number,
  isHitFlash: boolean,
  part?: BodyPart,
): void {
  const r = e.radius;
  const facingLeft = Math.cos(lookAng) < 0;
  const capeSway = Math.sin(clock * 8 + e.id) * 4;
  const dark = isHitFlash ? '#ffffff' : shadeHex(fill, -50);
  const light = isHitFlash ? '#ffffff' : shadeHex(fill, 38);
  const cloth = isHitFlash ? '#ffffff' : '#1b1d26';
  const windup = e.attackState === 'windup';

  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.6;

  if (part !== 'weapon') {
    // Asymmetric fluttering inquisitor side-cape
    const capeSide = facingLeft ? 1 : -1;
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.55);
    ctx.lineTo(capeSide * (r * 1.05), -r * 0.18);
    ctx.lineTo(capeSide * (r * 1.18) + capeSway * 0.5, r * 0.96);
    ctx.lineTo(capeSide * (r * 0.15) + capeSway, r * 0.84);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Tall armored greatcoat torso
    ctx.fillStyle = cloth;
    ctx.beginPath();
    ctx.moveTo(-r * 0.52, -r * 0.42);
    ctx.lineTo(r * 0.52, -r * 0.42);
    ctx.lineTo(r * 0.64, r * 0.88);
    ctx.lineTo(-r * 0.64, r * 0.88);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Chest cuirass plate + brass shoulder buckle
    ctx.fillStyle = isHitFlash ? '#ffffff' : fill;
    ctx.beginPath();
    ctx.moveTo(-r * 0.56, -r * 0.46);
    ctx.lineTo(r * 0.56, -r * 0.46);
    ctx.lineTo(r * 0.42, r * 0.25);
    ctx.lineTo(-r * 0.42, r * 0.25);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (!isHitFlash) {
      ctx.fillStyle = light;
      ctx.fillRect(-r * 0.44, -r * 0.4, r * 0.88, 4.5);
    }

    // Tall gothic helm & glowing crimson monocular optic
    ctx.fillStyle = isHitFlash ? '#ffffff' : '#252936';
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.24);
    ctx.lineTo(r * 0.52, -r * 0.72);
    ctx.lineTo(r * 0.42, -r * 0.34);
    ctx.lineTo(-r * 0.42, -r * 0.34);
    ctx.lineTo(-r * 0.52, -r * 0.72);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (!isHitFlash) {
      const lensX = Math.cos(lookAng) * 3.8;
      const lensY = Math.sin(lookAng) * 2;
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.arc(lensX, -r * 0.62 + lensY, 5.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = windup ? '#fef08a' : '#ef4444';
      ctx.beginPath();
      ctx.arc(lensX, -r * 0.62 + lensY, windup ? 3.8 : 2.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (part === 'body') return;

  // Long articulated inquisitor rail-rifle aimed straight at the player
  ctx.save();
  ctx.rotate(lookAng);
  const recoil = e.attackState === 'recovery' ? -5 : windup ? -2.5 : 0;
  ctx.translate(recoil, 4);
  ctx.fillStyle = isHitFlash ? '#ffffff' : '#1e222d';
  ctx.fillRect(-6, -3.5, r * 1.95, 7);
  ctx.strokeRect(-6, -3.5, r * 1.95, 7);
  if (!isHitFlash) {
    ctx.fillStyle = '#c9973e';
    ctx.fillRect(r * 0.45, -4.5, 7, 9);
    ctx.fillStyle = windup ? '#fde047' : '#ef4444';
    ctx.fillRect(r * 1.65, -2, 6, 4);
  }
  ctx.restore();
}

/**
 * Incensario Inquisitorial (`censor`):
 * Robed iron-mitred priest swinging a chained brass fire-censer orb that trails embers.
 */
export function drawCensorArticulated(
  ctx: CanvasRenderingContext2D,
  e: EnemyEntity,
  fill: string,
  lookAng: number,
  clock: number,
  isHitFlash: boolean,
): void {
  const r = e.radius;
  const dark = isHitFlash ? '#ffffff' : shadeHex(fill, -52);
  const light = isHitFlash ? '#ffffff' : shadeHex(fill, 34);
  const swing = Math.sin(clock * (e.attackState === 'windup' ? 18 : 6.5) + e.id) * 0.48;

  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.6;

  // Heavy pleated priestly mantle
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.moveTo(-r * 0.56, -r * 0.35);
  ctx.lineTo(r * 0.56, -r * 0.35);
  ctx.lineTo(r * 0.95, r * 0.95);
  ctx.lineTo(0, r * 0.8);
  ctx.lineTo(-r * 0.95, r * 0.95);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Stole & brass tabard strip
  ctx.fillStyle = isHitFlash ? '#ffffff' : fill;
  ctx.fillRect(-r * 0.28, -r * 0.32, r * 0.56, r * 1.12);
  ctx.strokeRect(-r * 0.28, -r * 0.32, r * 0.56, r * 1.12);

  // Tall pointed iron mitre & masked visor
  ctx.fillStyle = isHitFlash ? '#ffffff' : '#2a2420';
  ctx.beginPath();
  ctx.moveTo(0, -r * 1.32);
  ctx.lineTo(r * 0.54, -r * 0.54);
  ctx.lineTo(r * 0.42, -r * 0.22);
  ctx.lineTo(-r * 0.42, -r * 0.22);
  ctx.lineTo(-r * 0.54, -r * 0.54);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (!isHitFlash) {
    ctx.fillStyle = light;
    ctx.fillRect(-2, -r * 1.12, 4, r * 0.56);
    ctx.fillStyle = '#f97316';
    ctx.fillRect(-5, -r * 0.46, 3.5, 2.6);
    ctx.fillRect(1.5, -r * 0.46, 3.5, 2.6);
  }

  // Swinging iron chain + perforated glowing brass censer orb
  const censerAng = lookAng + swing;
  const cx = Math.cos(censerAng) * (r * 1.38);
  const cy = Math.sin(censerAng) * (r * 1.38);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(Math.cos(lookAng) * r * 0.4, Math.sin(lookAng) * r * 0.4);
  ctx.lineTo(cx, cy);
  ctx.stroke();
  if (!isHitFlash) {
    ctx.strokeStyle = '#9ca3af';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }

  ctx.fillStyle = isHitFlash ? '#ffffff' : '#c9973e';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(cx, cy, 6.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  if (!isHitFlash) {
    ctx.fillStyle = e.attackState === 'windup' ? '#fef08a' : '#f97316';
    ctx.beginPath();
    ctx.arc(cx, cy, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

/**
 * Lancero de Hierro (`lancer`):
 * Aggressive cyber-knight with swept horned visor helm, articulated stride legs,
 * forearm iron buckler, and a long pneumatic shock-lance that retracts & thrusts on lunge.
 */
export function drawLancerArticulated(
  ctx: CanvasRenderingContext2D,
  e: EnemyEntity,
  fill: string,
  lookAng: number,
  clock: number,
  isHitFlash: boolean,
  part?: BodyPart,
): void {
  const r = e.radius;
  const stride = Math.sin(clock * 14 + e.id) * 5;
  const dark = isHitFlash ? '#ffffff' : shadeHex(fill, -48);
  const light = isHitFlash ? '#ffffff' : shadeHex(fill, 40);
  const windup = e.attackState === 'windup';
  const active = e.attackState === 'active';

  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.6;

  if (part !== 'weapon') {
    // Striding armored legs
    ctx.fillStyle = isHitFlash ? '#ffffff' : '#222633';
    ctx.fillRect(-r * 0.46, r * 0.35 + stride * 0.6, 7, r * 0.65);
    ctx.strokeRect(-r * 0.46, r * 0.35 + stride * 0.6, 7, r * 0.65);
    ctx.fillRect(r * 0.46 - 7, r * 0.35 - stride * 0.6, 7, r * 0.65);
    ctx.strokeRect(r * 0.46 - 7, r * 0.35 - stride * 0.6, 7, r * 0.65);

    // Angular knight breastplate
    ctx.fillStyle = isHitFlash ? '#ffffff' : fill;
    ctx.beginPath();
    ctx.moveTo(-r * 0.72, -r * 0.48);
    ctx.lineTo(r * 0.72, -r * 0.48);
    ctx.lineTo(r * 0.56, r * 0.56);
    ctx.lineTo(-r * 0.56, r * 0.56);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (!isHitFlash) {
      ctx.fillStyle = dark;
      ctx.fillRect(-r * 0.54, r * 0.08, r * 1.08, r * 0.44);
      ctx.fillStyle = light;
      ctx.fillRect(-r * 0.62, -r * 0.42, r * 1.24, 4.5);
    }

    // Swept steel helm with crimson visor slit
    ctx.fillStyle = isHitFlash ? '#ffffff' : '#2e3342';
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.18);
    ctx.lineTo(r * 0.58, -r * 0.68);
    ctx.lineTo(r * 0.44, -r * 0.28);
    ctx.lineTo(-r * 0.44, -r * 0.28);
    ctx.lineTo(-r * 0.58, -r * 0.68);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (!isHitFlash) {
      ctx.fillStyle = INK;
      ctx.fillRect(-r * 0.38, -r * 0.64, r * 0.76, 5);
      ctx.fillStyle = windup || active ? '#fef08a' : '#e11d48';
      ctx.fillRect(-r * 0.28, -r * 0.62, r * 0.56, 2.5);
    }
  }
  if (part === 'body') return;

  // Telescoping pneumatic shock-lance oriented along lookAng
  ctx.save();
  ctx.rotate(lookAng);
  const thrust = active ? 13 : windup ? -7 : 0;
  ctx.translate(thrust, 5);
  // Hand guard cone
  ctx.fillStyle = isHitFlash ? '#ffffff' : '#4b5563';
  ctx.beginPath();
  ctx.moveTo(r * 0.45, -7);
  ctx.lineTo(r * 0.95, 0);
  ctx.lineTo(r * 0.45, 7);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Tapered shock-lance spearhead
  ctx.fillStyle = isHitFlash ? '#ffffff' : active ? '#fda4af' : '#e5dfd2';
  ctx.beginPath();
  ctx.moveTo(r * 2.25, 0);
  ctx.lineTo(r * 0.65, -4.5);
  ctx.lineTo(r * 0.65, 4.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  if (!isHitFlash) {
    ctx.fillStyle = '#e11d48';
    ctx.fillRect(r * 0.85, -1.6, r * 0.8, 3.2);
  }
  ctx.restore();
}
