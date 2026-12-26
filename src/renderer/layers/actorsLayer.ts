import { PET_CONFIGS } from '../../core/config';
import type { PetEntity, PlayerEntity } from '../../core/types';
import type { World } from '../../core/World';
import { getHeroVisualTraits } from '../../data/relics';
import { drawHeroBody } from '../atlas/heroBody';
import { queueLiveActor } from '../atlas/actorFrameQueue';
import { drawContactShadow, INK, lerp } from './drawUtils';
import { computePlayerVisualZ, drawAnchoredShadow } from '../depth/depth25DMetrics';
import { drawHeroTransformBack, drawHeroTransformFront } from './heroTransformLayer';
import { drawCrosshairBrackets, drawRitualSigil } from './sigilArt';

export function drawPet(ctx: CanvasRenderingContext2D, pet: PetEntity, alpha: number): void {
  const px = lerp(pet.prevX, pet.x, alpha);
  const py = lerp(pet.prevY, pet.y, alpha);
  const bob = Math.abs(Math.sin(pet.bobPhase)) * 3;
  const meta = PET_CONFIGS[pet.kind];

  ctx.save();
  ctx.translate(px, py);

  const shadowScale = 1 - bob * 0.04;
  drawContactShadow(ctx, 0, 10, 11.5 * shadowScale, 4.6 * shadowScale, 0.7);

  ctx.translate(0, -bob);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;

  if (pet.kind === 'hound') {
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

  ctx.fillStyle = INK;
  ctx.fillRect(-6, -2, 12, 4);
  ctx.fillStyle = '#e5dfd2';
  ctx.fillRect(-4.5, -1, 3, 2);
  ctx.fillRect(1.5, -1, 3, 2);
  ctx.restore();
}

/** Name + mini health bar floating above a squad member. */
function drawNameTag(ctx: CanvasRenderingContext2D, p: PlayerEntity, color: string, isLocal: boolean): void {
  const y = -p.radius - 30;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = '700 10.5px "JetBrains Mono", ui-monospace, monospace';
  ctx.lineWidth = 3.8;
  ctx.strokeStyle = INK;
  ctx.strokeText(p.name, 0, y);
  ctx.fillStyle = color;
  ctx.fillText(p.name, 0, y);

  const barW = 34;
  const ratio = Math.max(0, Math.min(1, p.hp / Math.max(1, p.maxHp)));
  ctx.fillStyle = INK;
  ctx.fillRect(-barW / 2 - 1, y + 4, barW + 2, 6);
  ctx.fillStyle = ratio > 0.5 ? '#2ea893' : ratio > 0.25 ? '#c9973e' : '#d92638';
  ctx.fillRect(-barW / 2, y + 5, barW * ratio, 4);

  if (isLocal) {
    ctx.fillStyle = '#e5dfd2';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, y - 10);
    ctx.lineTo(-5, y - 17);
    ctx.lineTo(5, y - 17);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

/** A fallen hero lies on the floor with a sigil revive ring. */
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
  drawContactShadow(ctx, 0, 5, p.radius * 1.24, p.radius * 0.56, 0.72);
  queueLiveActor(x, y, p.radius * 1.65);

  ctx.fillStyle = '#252830';
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.ellipse(0, 0, p.radius * 0.95, p.radius * 0.6, 0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = `rgba(201, 151, 62, ${(0.28 + pulse * 0.34).toFixed(3)})`;
  ctx.lineWidth = 1.6;
  ctx.setLineDash([5, 5]);
  ctx.beginPath();
  ctx.arc(0, 0, 74, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  if (p.reviveProgress > 0) {
    ctx.strokeStyle = '#2ea893';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, p.radius + 12, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p.reviveProgress);
    ctx.stroke();
  }

  ctx.textAlign = 'center';
  ctx.font = '700 10.5px "JetBrains Mono", ui-monospace, monospace';
  ctx.lineWidth = 3.8;
  ctx.strokeStyle = INK;
  ctx.strokeText(p.name, 0, -p.radius - 18);
  ctx.fillStyle = '#c9973e';
  ctx.fillText(p.name, 0, -p.radius - 18);
  ctx.font = '700 9px "JetBrains Mono", ui-monospace, monospace';
  ctx.strokeText('REANIMAR', 0, -p.radius - 7);
  ctx.fillStyle = '#e5dfd2';
  ctx.fillText('REANIMAR', 0, -p.radius - 7);
  ctx.restore();
}

export function drawSinglePlayer(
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

  const visualZ = computePlayerVisualZ(p);
  const invulnBlink = p.invulnTimer > 0 && Math.floor(pulseClock * 20) % 2 === 0;

  ctx.save();
  ctx.translate(drawX, drawY);
  if (invulnBlink) ctx.globalAlpha = 0.55;

  // Grounded 2.5D contact shadow shrinking smoothly with visual Z (dash hop / stride)
  drawAnchoredShadow(ctx, 0, p.radius * 0.96, p.radius * 1.18, p.radius * 0.46, visualZ, 0.78);

  // Squad ring or solo crisp tactical anchor brackets
  if (squad) {
    ctx.strokeStyle = appearance.visorColor;
    ctx.globalAlpha = (invulnBlink ? 0.55 : 1) * (isLocal ? 0.9 : 0.62);
    ctx.lineWidth = isLocal ? 2.2 : 1.6;
    ctx.beginPath();
    ctx.ellipse(0, p.radius * 0.94, p.radius * 1.35, p.radius * 0.56, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = invulnBlink ? 0.55 : 1;
  } else {
    ctx.save();
    ctx.globalAlpha = (invulnBlink ? 0.55 : 1) * 0.34;
    drawCrosshairBrackets(ctx, 0, 2, p.radius + 7, '#e5dfd2', 1.3);
    ctx.restore();
  }

  // Diegetic closing anti-static reticle under player's feet as pressureLevel rises
  const lockOn = p.lockOnProgress ?? p.pressureLevel ?? 0;
  if (lockOn >= 0.2) {
    const isDanger = lockOn >= 0.75;
    const retColor = isDanger ? '#d92638' : '#fbbf24';
    const closingR = p.radius + 30 - Math.min(1, lockOn) * 18;
    ctx.save();
    ctx.globalAlpha = Math.min(0.95, 0.35 + lockOn * 0.6);
    drawCrosshairBrackets(ctx, 0, 4, closingR, retColor, isDanger ? 2.4 : 1.8);
    if (lockOn >= 0.45) {
      ctx.strokeStyle = isDanger ? '#fbbf24' : '#d92638';
      ctx.lineWidth = isDanger ? 2.0 : 1.4;
      ctx.beginPath();
      ctx.arc(0, 4, closingR + 4, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * Math.min(1, lockOn));
      ctx.stroke();
    }
    ctx.restore();
  }

  // Diegetic Strict Parry indicator beside player (active 0.16s window / 0.78s miss CD / ready pip)
  const parryWin = p.parryWindowTimer ?? 0;
  const parryCd = p.parryCooldown ?? 0;
  const heat = p.triggerHeat ?? 0;
  if (parryWin > 0) {
    ctx.save();
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(0, 0, p.radius + 11, p.aimAngle - 0.95, p.aimAngle + 0.95);
    ctx.stroke();
    ctx.restore();
  } else if (parryCd > 0) {
    const ratio = Math.max(0, Math.min(1, 1 - parryCd / 0.78));
    ctx.save();
    ctx.strokeStyle = 'rgba(217, 38, 56, 0.75)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(p.radius + 12, -p.radius + 4, 5.5, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * ratio);
    ctx.stroke();
    ctx.restore();
  } else if (world.livingEnemyCount() > 0) {
    ctx.save();
    ctx.fillStyle = '#fde047';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(p.radius + 12, -p.radius - 1);
    ctx.lineTo(p.radius + 16, -p.radius + 4);
    ctx.lineTo(p.radius + 12, -p.radius + 9);
    ctx.lineTo(p.radius + 8, -p.radius + 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  if (heat > 0.3) {
    ctx.save();
    ctx.strokeStyle = heat > 0.75 ? '#f43f5e' : '#fb923c';
    ctx.lineWidth = 2.0;
    ctx.globalAlpha = Math.min(0.85, 0.3 + heat * 0.55);
    ctx.beginPath();
    ctx.arc(0, 4, p.radius + 14, Math.PI * 0.25, Math.PI * 0.25 + Math.PI * 0.5 * heat);
    ctx.stroke();
    ctx.restore();
  }

  // Functional Hyper-Reflex sigil aura or crisp elemental status ring
  if (p.hyperReflexTimer > 0) {
    ctx.save();
    ctx.globalAlpha = 0.72;
    drawRitualSigil(ctx, 0, 0, p.radius + 13, pulseClock * 2.2, appearance.visorColor, 1);
    ctx.restore();
  } else if (p.freezeTimer > 0 || p.poisonTimer > 0) {
    ctx.strokeStyle = p.freezeTimer > 0 ? '#2ea893' : '#b8cc2e';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, 0, p.radius + 7, 0, Math.PI * 2);
    ctx.stroke();
  }

  const bodyKickX = -Math.cos(p.aimAngle) * p.recoilKick * 0.3;
  const bodyKickY = -Math.sin(p.aimAngle) * p.recoilKick * 0.3;
  const heroTraits = getHeroVisualTraits(p.relics);

  ctx.save();
  ctx.translate(bodyKickX, -visualZ + bodyKickY);
  ctx.scale(p.squashX, p.squashY);
  drawHeroTransformBack(ctx, p, heroTraits, pulseClock);
  const place = { x: drawX + bodyKickX, y: drawY - visualZ + bodyKickY, scaleX: p.squashX, scaleY: p.squashY };
  drawHeroBody(ctx, {
    appearance,
    aimAngle: p.aimAngle,
    activeWeapon: p.activeWeapon,
    clock: pulseClock,
    classId: p.classId ?? world.rpgProfile.selectedClassId,
    hitFlash: p.hitFlashTimer > 0,
    dashing: p.dashTimer > 0,
    hyperReflex: p.hyperReflexTimer > 0,
    showWeapon: true,
    recoilKick: p.recoilKick,
  }, p, p.radius, place);
  drawHeroTransformFront(ctx, p, heroTraits, pulseClock);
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
  let me: PlayerEntity | null = null;
  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    if (p.slot === world.localSlot) {
      if (me === null) me = p;
    } else {
      drawSinglePlayer(ctx, world, p, alpha, squad, pulseClock);
    }
  }
  drawSinglePlayer(ctx, world, me ?? world.player, alpha, squad, pulseClock);
}
