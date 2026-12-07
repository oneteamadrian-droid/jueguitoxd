/**
 * Articulated Comic-Ink Sprites for the 3 New Tactical Archetypes (aegis_warden, rift_weaver, harrier)
 * + Readable Live Overlays for the 4 Active Elite Affixes (overcharge_aura, tether, suppressor, hunter).
 */
import type { EnemyEntity } from '../../core/types';
import type { World } from '../../core/World';
import { ACTIVE_AFFIX_CONSTANTS, isOverchargeFrontalShieldActive } from '../../systems/enemyAI/eliteActiveAffixes';
import { INK } from './drawUtils';
import { shadeHex } from './enemyArticulatedGear';
import { drawRitualSigil } from './sigilArt';

export function drawAegisWardenArticulated(
  ctx: CanvasRenderingContext2D,
  e: EnemyEntity,
  fill: string,
  clock: number,
  isHitFlash: boolean,
): void {
  const r = e.radius;
  const dark = isHitFlash ? '#ffffff' : shadeHex(fill, -48);
  const light = isHitFlash ? '#ffffff' : shadeHex(fill, 40);

  ctx.save();
  ctx.rotate(e.angle);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.6;

  // Heavy octagonal bastion chassis
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.moveTo(-r * 0.85, -r * 0.65);
  ctx.lineTo(r * 0.45, -r * 0.92);
  ctx.lineTo(r * 0.88, -r * 0.48);
  ctx.lineTo(r * 0.88, r * 0.48);
  ctx.lineTo(r * 0.45, r * 0.92);
  ctx.lineTo(-r * 0.85, r * 0.65);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Lit shoulder mantle + gold core emblem
  ctx.fillStyle = isHitFlash ? '#ffffff' : fill;
  ctx.fillRect(-r * 0.52, -r * 0.56, r * 0.95, r * 1.12);
  ctx.strokeRect(-r * 0.52, -r * 0.56, r * 0.95, r * 1.12);
  if (!isHitFlash) {
    ctx.fillStyle = light;
    ctx.fillRect(-r * 0.42, -r * 0.46, r * 0.48, r * 0.92);
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(r * 0.08, -4, r * 0.34, 8);
  }

  // Projected curved kinetic front phalanx barrier (visible when idle)
  if (e.attackState === 'idle') {
    const pulse = 0.72 + 0.25 * Math.sin(clock * 8 + e.id);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(0, 0, r + 9, -0.92, 0.92);
    ctx.stroke();
    ctx.strokeStyle = `rgba(56, 189, 248, ${pulse.toFixed(2)})`;
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.arc(0, 0, r + 9, -0.9, 0.9);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawRiftWeaverArticulated(
  ctx: CanvasRenderingContext2D,
  e: EnemyEntity,
  fill: string,
  lookAng: number,
  clock: number,
  isHitFlash: boolean,
): void {
  const r = e.radius;
  const dark = isHitFlash ? '#ffffff' : shadeHex(fill, -52);
  const spin = clock * 2.4 + e.id;

  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.4;

  // Hovering diamond prism robe
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.moveTo(0, -r * 1.15);
  ctx.lineTo(r * 0.85, 0);
  ctx.lineTo(0, r * 1.12);
  ctx.lineTo(-r * 0.85, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = isHitFlash ? '#ffffff' : fill;
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.72);
  ctx.lineTo(r * 0.56, 0);
  ctx.lineTo(0, r * 0.72);
  ctx.lineTo(-r * 0.56, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Twin orbiting rift focus shards
  for (let k = 0; k < 2; k++) {
    const a = spin + k * Math.PI;
    const ox = Math.cos(a) * (r + 7);
    const oy = Math.sin(a) * (r + 7);
    ctx.fillStyle = isHitFlash ? '#ffffff' : '#f43f5e';
    ctx.fillRect(ox - 3.5, oy - 3.5, 7, 7);
    ctx.strokeRect(ox - 3.5, oy - 3.5, 7, 7);
  }

  if (!isHitFlash) {
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(Math.cos(lookAng) * 3, Math.sin(lookAng) * 3, 4.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawHarrierArticulated(
  ctx: CanvasRenderingContext2D,
  e: EnemyEntity,
  fill: string,
  clock: number,
  isHitFlash: boolean,
): void {
  const r = e.radius;
  const dark = isHitFlash ? '#ffffff' : shadeHex(fill, -46);
  const wingFlex = Math.sin(clock * 18 + e.id) * 2.2;

  ctx.save();
  ctx.rotate(e.angle);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.4;

  // Swept interceptor wings
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.moveTo(r * 1.35, 0);
  ctx.lineTo(-r * 0.65, -r * 1.15 - wingFlex);
  ctx.lineTo(-r * 0.3, 0);
  ctx.lineTo(-r * 0.65, r * 1.15 + wingFlex);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Forward fuselage needle + glowing visor slit
  ctx.fillStyle = isHitFlash ? '#ffffff' : fill;
  ctx.beginPath();
  ctx.moveTo(r * 1.25, 0);
  ctx.lineTo(0, -r * 0.45);
  ctx.lineTo(-r * 0.9, 0);
  ctx.lineTo(0, r * 0.45);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (!isHitFlash) {
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(r * 0.18, -2.2, r * 0.62, 4.4);
  }
  ctx.restore();
}

/**
 * Renders live visual cues for all 4 active elite affixes:
 * - tether: visible golden link beams to buffed allies
 * - overcharge_aura: directional frontal reflective shield cone
 * - suppressor: charging cyan wave ring
 * - hunter: crimson ambush target marker
 */
export function drawActiveEliteAffixOverlay(
  ctx: CanvasRenderingContext2D,
  world: World,
  e: EnemyEntity,
  drawX: number,
  drawY: number,
  pulseClock: number,
): void {
  const st = e.activeAffixState;
  if (!e.activeAffix || !st || e.dying) return;

  ctx.save();
  if (e.activeAffix === 'tether' && st.linkedIds.length > 0) {
    const pulse = 0.62 + 0.3 * Math.sin(pulseClock * 12);
    for (let i = 0; i < st.linkedIds.length; i++) {
      const ally = world.enemies.find((cand) => cand.id === st.linkedIds[i] && !cand.dying);
      if (!ally) continue;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4.5;
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.moveTo(drawX, drawY);
      ctx.lineTo(ally.x, ally.y);
      ctx.stroke();

      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.2;
      ctx.globalAlpha = pulse;
      ctx.setLineDash([8, 5]);
      ctx.beginPath();
      ctx.moveTo(drawX, drawY);
      ctx.lineTo(ally.x, ally.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  } else if (e.activeAffix === 'overcharge_aura') {
    const active = isOverchargeFrontalShieldActive(e);
    const cone = ACTIVE_AFFIX_CONSTANTS.overchargeConeHalfRad;
    const start = st.facingAngle - cone;
    const end = st.facingAngle + cone;
    const sr = e.radius + 13;
    if (active) {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(drawX, drawY, sr, start, end);
      ctx.stroke();

      ctx.strokeStyle = '#c084fc';
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.arc(drawX, drawY, sr, start, end);
      ctx.stroke();

      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(drawX, drawY, sr + 3, start + 0.1, end - 0.1);
      ctx.stroke();
    } else if ((st.windupTimer ?? 0) > 0) {
      const p = 1 - Math.max(0, (st.windupTimer ?? 0) / ACTIVE_AFFIX_CONSTANTS.overchargeWindupSec);
      ctx.globalAlpha = 0.55 + p * 0.4;
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2.4 + p * 2.2;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.arc(drawX, drawY, sr + (1 - p) * 6, start, end);
      ctx.stroke();
      ctx.setLineDash([]);
    } else {
      ctx.globalAlpha = 0.35;
      ctx.strokeStyle = '#a855f7';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([4, 6]);
      ctx.beginPath();
      ctx.arc(drawX, drawY, sr, start, end);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  } else if (e.activeAffix === 'suppressor' && st.activeWindow > 0) {
    const p = 1 - Math.max(0, st.activeWindow / ACTIVE_AFFIX_CONSTANTS.suppressorWindupSec);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.4 + p * 2.2;
    ctx.globalAlpha = 0.45 + p * 0.45;
    ctx.beginPath();
    ctx.arc(drawX, drawY, e.radius + 14 + p * 54, 0, Math.PI * 2);
    ctx.stroke();
  } else if (e.activeAffix === 'hunter' && st.activeWindow > 0 && st.blinkTargetX !== undefined && st.blinkTargetY !== undefined) {
    drawRitualSigil(ctx, st.blinkTargetX, st.blinkTargetY, e.radius + 10, pulseClock * 3.5, '#f43f5e', 1);
  }
  ctx.restore();
}
