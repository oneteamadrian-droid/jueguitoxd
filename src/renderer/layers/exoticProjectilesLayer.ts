import type { ProjectileEntity } from '../../core/types';
import type { World } from '../../core/World';
import { WEAPON_META_MAP } from '../../core/config';
import { INK, lerp } from './drawUtils';

/**
 * Renders exotic Soul Knight / Isaac-inspired projectiles:
 * - sawblade: spinning carbide disc with teeth
 * - chakram: rotating sigil boomerang ring with return halo
 * - singularity_orb: abyssal black hole vortex pulling nearby debris
 * - cryo_arrow: icy lance / dart
 * - acid_flask: parabolic plague jar or brass clockwork mine
 * - flame: sharp ember diamond
 * - blood_bolt: jagged crimson arterial shard
 * Returns true if the projectile was drawn here.
 */
const BOLT_EDGE = 'rgba(4, 6, 12, 0.45)';

export function drawExoticProjectile(
  ctx: CanvasRenderingContext2D,
  proj: ProjectileEntity,
  px: number,
  py: number,
  clock: number,
): boolean {
  const r = proj.radius;
  const ang = Math.atan2(proj.vy, proj.vx);

  if (proj.kind === 'sawblade') {
    ctx.translate(px, py);
    ctx.rotate(clock * 18);
    ctx.fillStyle = proj.relicTint ?? '#cbd5e1';
    ctx.strokeStyle = BOLT_EDGE;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const outer = r * 1.32;
      const inner = r * 0.78;
      if (i === 0) ctx.moveTo(Math.cos(a) * outer, Math.sin(a) * outer);
      else ctx.lineTo(Math.cos(a) * outer, Math.sin(a) * outer);
      ctx.lineTo(Math.cos(a + 0.32) * inner, Math.sin(a + 0.32) * inner);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#d92638';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.35, 0, Math.PI * 2);
    ctx.fill();
    return true;
  }

  if (proj.kind === 'chakram') {
    ctx.translate(px, py);
    ctx.rotate(clock * (proj.splashRadius === 1 ? 22 : 14));
    const col = proj.relicTint ?? proj.color;
    if (proj.splashRadius === 1) {
      ctx.strokeStyle = '#f5f1e6';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.35, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.strokeStyle = BOLT_EDGE;
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 1.65);
    ctx.stroke();
    ctx.strokeStyle = col;
    ctx.lineWidth = 2.6;
    ctx.stroke();
    ctx.fillStyle = '#f5f1e6';
    ctx.fillRect(-2, -r - 2, 4, 4);
    return true;
  }

  if (proj.kind === 'singularity_orb') {
    ctx.translate(px, py);
    ctx.strokeStyle = '#a855f7';
    ctx.lineWidth = 2;
    ctx.globalAlpha = 0.5;
    ctx.beginPath();
    ctx.arc(0, 0, r * (1.7 + Math.sin(clock * 10) * 0.25), 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;

    ctx.fillStyle = INK;
    ctx.strokeStyle = '#e879f9';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.95, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    for (let i = 0; i < 3; i++) {
      const a = clock * 7 + (i * Math.PI * 2) / 3;
      ctx.fillStyle = '#f5f1e6';
      ctx.fillRect(Math.cos(a) * r * 1.45 - 1.5, Math.sin(a) * r * 1.45 - 1.5, 3, 3);
    }
    return true;
  }

  if (proj.kind === 'cryo_arrow') {
    ctx.translate(px, py);
    ctx.rotate(ang);
    ctx.fillStyle = proj.relicTint ?? '#7dd3fc';
    ctx.strokeStyle = BOLT_EDGE;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(r * 2.4, 0);
    ctx.lineTo(-r * 0.4, -r * 0.85);
    ctx.lineTo(-r * 1.4, 0);
    ctx.lineTo(-r * 0.4, r * 0.85);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f5f1e6';
    ctx.fillRect(-r * 0.6, -1.2, r * 2.2, 2.4);
    return true;
  }

  if (proj.kind === 'acid_flask') {
    const arcLift = Math.sin((1 - Math.max(0, proj.life / Math.max(0.05, proj.maxLife))) * Math.PI) * 18;
    ctx.fillStyle = 'rgba(6, 6, 9, 0.45)';
    ctx.beginPath();
    ctx.ellipse(px, py + 6, r * 0.9, r * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.translate(px, py - arcLift);
    ctx.rotate(clock * 8);
    ctx.fillStyle = proj.color;
    ctx.strokeStyle = BOLT_EDGE;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f5f1e6';
    ctx.fillRect(-2.5, -r - 2, 5, 4);
    return true;
  }

  if (proj.kind === 'flame') {
    ctx.translate(px, py);
    ctx.rotate(ang);
    ctx.fillStyle = proj.relicTint ?? '#f97316';
    ctx.strokeStyle = BOLT_EDGE;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(r * 1.6, 0);
    ctx.lineTo(0, -r * 0.95);
    ctx.lineTo(-r * 1.1, 0);
    ctx.lineTo(0, r * 0.95);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.42, 0, Math.PI * 2);
    ctx.fill();
    return true;
  }

  if (proj.kind === 'blood_bolt') {
    ctx.translate(px, py);
    ctx.rotate(ang);
    ctx.fillStyle = '#e11d48';
    ctx.strokeStyle = BOLT_EDGE;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(r * 2.0, 0);
    ctx.lineTo(-r * 0.8, -r * 0.9);
    ctx.lineTo(-r * 1.3, 0);
    ctx.lineTo(-r * 0.8, r * 0.9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fda4af';
    ctx.fillRect(-r * 0.3, -1.3, r * 1.5, 2.6);
    return true;
  }

  return false;
}

/**
 * Draws autonomous Centinela turrets with rotating barrel and remaining duration bar.
 */
export function drawTurretPods(ctx: CanvasRenderingContext2D, world: World): void {
  for (let i = 0; i < world.turrets.length; i++) {
    const t = world.turrets[i];
    const ratio = Math.max(0, Math.min(1, t.life / Math.max(0.1, t.maxLife)));
    ctx.save();
    ctx.translate(t.x, t.y);

    // Contact shadow + base tripod
    ctx.fillStyle = 'rgba(6, 6, 9, 0.55)';
    ctx.beginPath();
    ctx.ellipse(0, 9, 14, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#1f2937';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Rotating turret barrel
    ctx.save();
    ctx.rotate(t.aimAngle);
    ctx.fillStyle = t.color;
    ctx.fillRect(0, -3.5, 16, 7);
    ctx.strokeRect(0, -3.5, 16, 7);
    ctx.restore();

    ctx.fillStyle = '#f5f1e6';
    ctx.beginPath();
    ctx.arc(0, 0, 3.6, 0, Math.PI * 2);
    ctx.fill();

    // Overdrive indicator ring (+25% fire rate from Red de Despliegue)
    if ((t.overdriveTimer ?? 0) > 0) {
      ctx.save();
      ctx.strokeStyle = '#34d399';
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 15, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Duration bar
    ctx.fillStyle = INK;
    ctx.fillRect(-13, -18, 26, 4.5);
    ctx.fillStyle = (t.overdriveTimer ?? 0) > 0 ? '#34d399' : t.color;
    ctx.fillRect(-12, -17, 24 * ratio, 2.5);
    ctx.restore();
  }
}

/**
 * Draws discrete charge ring beside the player while charging Cryo Bow / Railgun / Ojo de Azufre,
 * plus a subtle diegetic trigger-heat arc beside the player visible ONLY at >= 70% trigger heat.
 */
export function drawWeaponChargeIndicator(
  ctx: CanvasRenderingContext2D,
  world: World,
  alpha: number,
): void {
  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    if (p.hp <= 0) continue;
    const charge = p.weaponCharging ? p.weaponCharge : 0;
    const beamHeat = p.beamHeat;
    const triggerHeat = p.triggerHeat ?? 0;
    const showChargeOrBeam = charge > 0.02 || beamHeat > 0.05;
    const showDiegeticHeatArc = triggerHeat >= 0.7;
    if (!showChargeOrBeam && !showDiegeticHeatArc) continue;

    const px = lerp(p.prevX, p.x, alpha);
    const py = lerp(p.prevY, p.y, alpha);

    ctx.save();
    ctx.translate(px, py);

    if (showChargeOrBeam) {
      const meta = WEAPON_META_MAP[p.activeWeapon];
      const pct = charge > 0.02 ? charge : beamHeat;
      const color = pct >= 0.65 ? '#fde047' : meta?.color ?? '#38bdf8';

      ctx.strokeStyle = INK;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, 0, p.radius + 14, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * pct);
      ctx.stroke();

      ctx.strokeStyle = color;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, 0, p.radius + 14, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * pct);
      ctx.stroke();
    }

    if (showDiegeticHeatArc) {
      const norm = Math.max(0, Math.min(1, (triggerHeat - 0.7) / 0.3));
      const arcR = p.radius + 10.5;
      const baseAngle = -0.62;
      const fullSpan = 1.24;
      const fillSpan = fullSpan * (0.28 + norm * 0.72);
      const heatColor = triggerHeat >= 0.9 ? '#ef4444' : triggerHeat >= 0.8 ? '#f97316' : '#f59e0b';

      // Subtle dark backing track beside player (right flank) so telegraphs stay supreme
      ctx.globalAlpha = 0.42 + norm * 0.38;
      ctx.lineCap = 'round';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4.6;
      ctx.beginPath();
      ctx.arc(0, 0, arcR, baseAngle, baseAngle + fullSpan);
      ctx.stroke();

      ctx.strokeStyle = heatColor;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, arcR, baseAngle, baseAngle + fillSpan);
      ctx.stroke();
      ctx.lineCap = 'butt';
    }

    ctx.restore();
  }
}
