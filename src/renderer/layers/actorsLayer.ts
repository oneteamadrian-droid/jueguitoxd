import { PET_CONFIGS } from '../../core/config';
import type { PetEntity, PlayerEntity } from '../../core/types';
import type { World } from '../../core/World';
import { getHeroVisualTraits } from '../../data/relics';
import { PLAYER_THREAT_HEX } from '../../data/visualPalette';
import { getStandUp, isSeatedInDescent } from '../../systems/descentState';
import { ANTI_STATIC_CONFIG } from '../../systems/enemyAI/antiStaticPressure';
import { compactAround } from '../atlas/compactActor';
import { drawFigure, figureTopPx } from '../atlas/figureBodies';
import { drawHeroBody, resolveHeroPose } from '../atlas/heroBody';
import type { PoseState } from '../figures/figurePose';
import { heroFigure, heroLookKey } from '../figures/heroFigure';
import type { HeroLook } from '../figures/heroGear';
import { seatedHeroFigure } from '../figures/seatedFigures';
import { notchesOf } from '../figures/weaponArt';
import { drawContactShadow, INK, lerp } from './drawUtils';
import { computePlayerVisualZ, drawAnchoredShadow } from '../depth/depth25DMetrics';
import { drawHeroTransformBack, drawHeroTransformFront } from './heroTransformLayer';
import { drawRitualSigil } from './sigilArt';

/** Where the shadow of a pet touches the floor, below its centre. */
const PET_FOOT_Y = 10;

export function drawPet(ctx: CanvasRenderingContext2D, pet: PetEntity, alpha: number): void {
  const px = lerp(pet.prevX, pet.x, alpha);
  const py = lerp(pet.prevY, pet.y, alpha);
  const bob = Math.abs(Math.sin(pet.bobPhase)) * 3;
  const meta = PET_CONFIGS[pet.kind];

  ctx.save();
  ctx.translate(px, py);

  const shadowScale = 1 - bob * 0.04;
  drawContactShadow(ctx, 0, PET_FOOT_Y, 11.5 * shadowScale, 4.6 * shadowScale, 0.7);

  ctx.translate(0, -bob);
  compactAround(ctx, 0, PET_FOOT_Y);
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
function drawNameTag(ctx: CanvasRenderingContext2D, p: PlayerEntity, color: string, isLocal: boolean, topPx: number): void {
  const y = -topPx - 13;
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

/** A fallen hero lies on the floor where the last blow left it. */
function drawFallenHero(ctx: CanvasRenderingContext2D, p: PlayerEntity, look: HeroLook, x: number, y: number, state: PoseState): void {
  ctx.save();
  ctx.translate(x, y);
  drawContactShadow(ctx, 2, p.radius * 0.9, p.radius * 1.9, p.radius * 0.6, 0.72);
  // The aim is still alive in the menus: a body on the floor does not turn with it.
  const facing = Math.cos(p.aimAngle) < 0 ? Math.PI : 0;
  drawHeroBody(ctx, look, { actor: p, state, facing, radius: p.radius, x, y, scaleX: 1, scaleY: 1 }, false);
  ctx.restore();
}

/** Revive ring and call sign of a squad member that is down. */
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

/** `pose` forces one, for the debug lineup. */
export function drawSinglePlayer(
  ctx: CanvasRenderingContext2D,
  world: World,
  p: PlayerEntity,
  alpha: number,
  squad: boolean,
  pulseClock: number,
  pose?: PoseState,
): void {
  const isLocal = p.slot === world.localSlot;
  const appearance = isLocal ? world.appearance : p.appearance;
  const drawX = lerp(p.prevX, p.x, alpha);
  const drawY = lerp(p.prevY, p.y, alpha);

  const look: HeroLook = {
    appearance,
    classId: p.classId ?? world.rpgProfile.selectedClassId,
    weapon: p.activeWeapon,
    dashing: p.dashTimer > 0,
    forge: p.weaponLevels[p.activeWeapon],
    notches: notchesOf(p.weaponKills?.[p.activeWeapon] ?? 0),
  };

  if (p.hp <= 0) {
    drawFallenHero(ctx, p, look, drawX, drawY, pose ?? resolveHeroPose(p, pulseClock));
    if (squad) drawDownedHero(ctx, p, appearance.visorColor, drawX, drawY, pulseClock);
    return;
  }

  if (isSeatedInDescent(world, p.slot) && getStandUp(world, p.slot) < 0.55) {
    ctx.save();
    ctx.translate(drawX, drawY);
    drawAnchoredShadow(ctx, 9, p.radius * 0.96, 34, 9, 0, 0.78);
    drawFigure(ctx, {
      figure: seatedHeroFigure(look), look, lookKey: heroLookKey(look, true), actor: p, state: { pose: 'idle', clock: pulseClock },
      facing: 0, radius: p.radius, x: drawX, y: drawY, scaleX: 1, scaleY: 1, flash: 0,
    });
    if (squad) drawNameTag(ctx, p, appearance.visorColor, isLocal, 46);
    ctx.restore();
    return;
  }

  const visualZ = computePlayerVisualZ(p);
  const invulnBlink = p.invulnTimer > 0 && Math.floor(pulseClock * 20) % 2 === 0;

  ctx.save();
  ctx.translate(drawX, drawY);
  if (invulnBlink) ctx.globalAlpha = 0.55;

  // Grounded 2.5D contact shadow shrinking smoothly with visual Z (dash hop / stride)
  drawAnchoredShadow(ctx, 0, p.radius * 0.96, p.radius * 1.18, p.radius * 0.46, visualZ, 0.78);

  // Squad ring: alone, the hero needs no marker
  if (squad) {
    ctx.strokeStyle = appearance.visorColor;
    ctx.globalAlpha = (invulnBlink ? 0.55 : 1) * (isLocal ? 0.9 : 0.62);
    ctx.lineWidth = isLocal ? 2.2 : 1.6;
    ctx.beginPath();
    ctx.ellipse(0, p.radius * 0.94, p.radius * 1.35, p.radius * 0.56, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = invulnBlink ? 0.55 : 1;
  }

  // Standing still draws fire: one ring closes on the hero until the strike shows its own mark
  const lockOn = p.lockOnProgress ?? p.pressureLevel ?? 0;
  if (lockOn >= ANTI_STATIC_CONFIG.level1Threshold && lockOn < ANTI_STATIC_CONFIG.level2Threshold) {
    ctx.save();
    ctx.globalAlpha = 0.2 + lockOn * 0.6;
    ctx.strokeStyle = PLAYER_THREAT_HEX;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 4, p.radius + 32 - lockOn * 22, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Parry window: the arc is there exactly while it works. Its cooldown is in `heroGaugeLayer`
  const parryWin = p.parryWindowTimer ?? 0;
  const heat = p.triggerHeat ?? 0;
  if (parryWin > 0) {
    ctx.save();
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(0, 0, p.radius + 11, p.aimAngle - 0.95, p.aimAngle + 0.95);
    ctx.stroke();
    ctx.restore();
  }
  if (heat > 0.3) {
    ctx.save();
    ctx.strokeStyle = '#fb923c';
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
  const place = {
    actor: p,
    state: pose ?? resolveHeroPose(p, pulseClock),
    facing: p.aimAngle,
    radius: p.radius,
    x: drawX + bodyKickX,
    y: drawY - visualZ + bodyKickY,
    scaleX: p.squashX,
    scaleY: p.squashY,
    kick: Math.max(-4, Math.min(12, p.recoilKick)),
  };
  drawHeroBody(ctx, look, place, p.hitFlashTimer > 0);
  drawHeroTransformFront(ctx, p, heroTraits);
  ctx.restore();

  if (squad) drawNameTag(ctx, p, appearance.visorColor, isLocal, figureTopPx(heroFigure(look), p.radius));
  ctx.restore();
}
