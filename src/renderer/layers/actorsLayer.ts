import { PET_CONFIGS } from '../../core/config';
import type { PetEntity, PlayerEntity } from '../../core/types';
import type { World } from '../../core/World';
import { drawCharacterSprite } from '../CharacterSprite';
import { drawContactShadow, INK, lerp } from './drawUtils';

export function drawPet(ctx: CanvasRenderingContext2D, pet: PetEntity, alpha: number): void {
  const px = lerp(pet.prevX, pet.x, alpha);
  const py = lerp(pet.prevY, pet.y, alpha);
  const bob = Math.abs(Math.sin(pet.bobPhase)) * 3;
  const meta = PET_CONFIGS[pet.kind];

  ctx.save();
  ctx.translate(px, py);

  const shadowScale = 1 - bob * 0.04;
  drawContactShadow(ctx, 0, 10, 11 * shadowScale, 4.6 * shadowScale, 0.56);

  ctx.translate(0, -bob);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.5;

  if (pet.kind === 'hound') {
    // Steel Hound (angular wolf mask)
    ctx.fillStyle = meta.bodyColor;
    ctx.beginPath();
    ctx.moveTo(-10, -11);
    ctx.lineTo(-3, -6);
    ctx.lineTo(3, -6);
    ctx.lineTo(10, -11);
    ctx.lineTo(11, 5);
    ctx.lineTo(0, 11);
    ctx.lineTo(-11, 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (pet.kind === 'owl') {
    // Tactical Recon Drone
    ctx.fillStyle = meta.bodyColor;
    ctx.beginPath();
    ctx.moveTo(0, -11);
    ctx.lineTo(13, 0);
    ctx.lineTo(0, 9);
    ctx.lineTo(-13, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    // Cryo Core Prism
    ctx.fillStyle = meta.bodyColor;
    ctx.beginPath();
    ctx.moveTo(0, -12);
    ctx.lineTo(11, -3);
    ctx.lineTo(8, 10);
    ctx.lineTo(-8, 10);
    ctx.lineTo(-11, -3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  ctx.fillStyle = '#09090d';
  ctx.fillRect(-6, -2, 12, 4);
  ctx.fillStyle = '#fef08a';
  ctx.fillRect(-4.5, -1, 3, 2);
  ctx.fillRect(1.5, -1, 3, 2);
  ctx.restore();
}

/** Name + mini health bar floating above a squad member (the local hero also gets a "you" chevron). */
function drawNameTag(ctx: CanvasRenderingContext2D, p: PlayerEntity, color: string, isLocal: boolean): void {
  const y = -p.radius - 30;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = '800 11px ui-sans-serif, system-ui, sans-serif';
  ctx.lineWidth = 3.4;
  ctx.strokeStyle = 'rgba(6, 6, 10, 0.92)';
  ctx.strokeText(p.name, 0, y);
  ctx.fillStyle = color;
  ctx.fillText(p.name, 0, y);

  const barW = 34;
  const ratio = Math.max(0, Math.min(1, p.hp / Math.max(1, p.maxHp)));
  ctx.fillStyle = 'rgba(6, 6, 10, 0.78)';
  ctx.fillRect(-barW / 2 - 1, y + 4, barW + 2, 6);
  ctx.fillStyle = ratio > 0.5 ? '#34d399' : ratio > 0.25 ? '#fbbf24' : '#f43f5e';
  ctx.fillRect(-barW / 2, y + 5, barW * ratio, 4);

  if (isLocal) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, y - 10);
    ctx.lineTo(-5, y - 17);
    ctx.lineTo(5, y - 17);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/** A fallen hero lies on the floor with a progress ring that fills while a teammate stands close. */
function drawDownedHero(
  ctx: CanvasRenderingContext2D,
  p: PlayerEntity,
  color: string,
  x: number,
  y: number,
  pulseClock: number,
): void {
  const pulse = 0.5 + 0.5 * Math.sin(pulseClock * 5);
  ctx.save();
  ctx.translate(x, y);
  drawContactShadow(ctx, 0, 5, p.radius * 1.24, p.radius * 0.56, 0.62);

  ctx.fillStyle = '#334155';
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.ellipse(0, 0, p.radius * 0.95, p.radius * 0.6, 0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // revive range hint + progress
  ctx.strokeStyle = `rgba(251, 191, 36, ${(0.25 + pulse * 0.3).toFixed(3)})`;
  ctx.lineWidth = 1.6;
  ctx.setLineDash([5, 5]);
  ctx.beginPath();
  ctx.arc(0, 0, 74, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  if (p.reviveProgress > 0) {
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, p.radius + 12, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p.reviveProgress);
    ctx.stroke();
  }

  ctx.textAlign = 'center';
  ctx.font = '800 11px ui-sans-serif, system-ui, sans-serif';
  ctx.lineWidth = 3.4;
  ctx.strokeStyle = 'rgba(6, 6, 10, 0.92)';
  ctx.strokeText(p.name, 0, -p.radius - 18);
  ctx.fillStyle = '#fbbf24';
  ctx.fillText(p.name, 0, -p.radius - 18);
  ctx.font = '700 9px ui-sans-serif, system-ui, sans-serif';
  ctx.strokeText('REANIMAR', 0, -p.radius - 7);
  ctx.fillStyle = '#e2e8f0';
  ctx.fillText('REANIMAR', 0, -p.radius - 7);
  ctx.restore();
}

function drawOnePlayer(
  ctx: CanvasRenderingContext2D,
  world: World,
  p: PlayerEntity,
  alpha: number,
  squad: boolean,
  pulseClock: number,
): void {
  const isLocal = p.slot === world.localSlot;
  const appearance = isLocal ? world.appearance : p.appearance;
  const drawX = lerp(p.prevX, p.x, alpha);
  const drawY = lerp(p.prevY, p.y, alpha);

  if (p.hp <= 0) {
    if (squad) drawDownedHero(ctx, p, appearance.visorColor, drawX, drawY, pulseClock);
    return;
  }

  const walkBob = Math.abs(Math.sin(p.walkDistance * 0.085)) * 2.8;
  const invulnBlink = p.invulnTimer > 0 && Math.floor(pulseClock * 20) % 2 === 0;

  ctx.save();
  ctx.translate(drawX, drawY);
  if (invulnBlink) ctx.globalAlpha = 0.55;

  // Ground contact shadow anchoring hero cleanly to floor
  const shadowScale = 1 - walkBob * 0.03;
  drawContactShadow(ctx, 0, p.radius * 0.96, p.radius * 1.12 * shadowScale, p.radius * 0.45 * shadowScale, 0.66);

  // Squad marker ring under the feet (each hero keeps their own colour)
  if (squad) {
    ctx.strokeStyle = appearance.visorColor;
    ctx.globalAlpha = (invulnBlink ? 0.55 : 1) * (isLocal ? 0.9 : 0.6);
    ctx.lineWidth = isLocal ? 2.2 : 1.6;
    ctx.beginPath();
    ctx.ellipse(0, p.radius * 0.94, p.radius * 1.35, p.radius * 0.56, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = invulnBlink ? 0.55 : 1;
  } else {
    // Subtle tactical rim under solo hero for instant <100ms focal anchoring
    ctx.strokeStyle = appearance.visorColor;
    ctx.globalAlpha = (invulnBlink ? 0.55 : 1) * 0.28;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(0, p.radius * 0.95, p.radius * 1.24, p.radius * 0.48, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = invulnBlink ? 0.55 : 1;
  }

  // Hiper-Reflejo / Status aura
  if (p.hyperReflexTimer > 0) {
    ctx.strokeStyle = appearance.visorColor;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, p.radius + 9 + Math.sin(pulseClock * 24) * 2, 0, Math.PI * 2);
    ctx.stroke();
  } else if (p.freezeTimer > 0 || p.poisonTimer > 0) {
    ctx.strokeStyle = p.freezeTimer > 0 ? '#38bdf8' : '#a3e635';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, 0, p.radius + 7, 0, Math.PI * 2);
    ctx.stroke();
  }

  const bodyKickX = -Math.cos(p.aimAngle) * p.recoilKick * 0.3;
  const bodyKickY = -Math.sin(p.aimAngle) * p.recoilKick * 0.3;

  ctx.save();
  ctx.translate(bodyKickX, -walkBob + bodyKickY);
  ctx.scale(p.squashX, p.squashY);
  drawCharacterSprite(ctx, {
    appearance,
    aimAngle: p.aimAngle,
    activeWeapon: p.activeWeapon,
    clock: pulseClock,
    hitFlash: p.hitFlashTimer > 0,
    dashing: p.dashTimer > 0,
    hyperReflex: p.hyperReflexTimer > 0,
    showWeapon: true,
    recoilKick: p.recoilKick,
  });
  ctx.restore();

  if (squad) drawNameTag(ctx, p, appearance.visorColor, isLocal);
  ctx.restore();
}

/**
 * Customizable high-detail tactical hero sprite driven by world.appearance.
 */
export function drawPlayer(
  ctx: CanvasRenderingContext2D,
  world: World,
  alpha: number,
  pulseClock: number,
): void {
  const squad = world.players.length > 1;
  // Draw teammates first so the local hero is always on top.
  let me: PlayerEntity | null = null;
  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    if (p.slot === world.localSlot) {
      if (me === null) me = p;
    } else {
      drawOnePlayer(ctx, world, p, alpha, squad, pulseClock);
    }
  }
  drawOnePlayer(ctx, world, me ?? world.player, alpha, squad, pulseClock);
}
