import type { EnemyEntity } from '../../core/types';
import type { BodyPart } from '../atlas/bakedBody';
import { INK } from './drawUtils';
import { shadeHex } from './enemyArticulatedGear';
import { drawBlinkerArticulated, drawBulwarkArticulated } from './enemyArticulatedHeavy';
import {
  drawCensorArticulated,
  drawLancerArticulated,
  drawMortarArticulated,
  drawSniperArticulated,
} from './enemyArticulatedSpecials';
import {
  drawAegisWardenArticulated,
  drawHarrierArticulated,
  drawRiftWeaverArticulated,
} from './enemyArticulatedTactical';
import { drawNewVerbArchetypeSprite } from './enemyVerbSprites';

/**
 * Acechador de Hoja (`feinter`):
 * Hooded grimdark cultist-assassin with oscillating ragged cloak, multi-plane dark armor hood,
 * metallic faceplate with glowing crimson eye-slit, and twin articulated curved blades that
 * retract during feint/windup and extend forward toward the player.
 */
function drawFeinterArticulated(
  ctx: CanvasRenderingContext2D,
  e: EnemyEntity,
  fill: string,
  lookAng: number,
  clock: number,
  isHitFlash: boolean,
  part?: BodyPart,
): void {
  const r = e.radius;
  const sway = Math.sin(clock * 11 + e.id) * 3.8;
  const dark = isHitFlash ? '#ffffff' : shadeHex(fill, -54);
  const light = isHitFlash ? '#ffffff' : shadeHex(fill, 38);
  const bladeExtend = e.attackState === 'windup' ? -4.5 : e.feintFlash > 0.25 ? 6.5 : 1.5;

  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.6;

  if (!part || part === 'body') {
    // Oscillating tattered hooded cloak base
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.moveTo(-r * 0.7, -r * 0.35);
    ctx.lineTo(r * 0.7, -r * 0.35);
    ctx.lineTo(r * 0.92 + sway * 0.4, r * 0.94);
    ctx.lineTo(r * 0.35 + sway * 0.7, r * 0.7);
    ctx.lineTo(sway, r * 1.02);
    ctx.lineTo(-r * 0.38 + sway * 0.6, r * 0.72);
    ctx.lineTo(-r * 0.92 + sway * 0.4, r * 0.94);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Layered shoulder mantle + bright lit bevel
    ctx.fillStyle = isHitFlash ? '#ffffff' : fill;
    ctx.beginPath();
    ctx.moveTo(-r * 0.85, -r * 0.25);
    ctx.lineTo(0, -r * 0.68);
    ctx.lineTo(r * 0.85, -r * 0.25);
    ctx.lineTo(r * 0.65, r * 0.34);
    ctx.lineTo(0, r * 0.5);
    ctx.lineTo(-r * 0.65, r * 0.34);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (!isHitFlash) {
      ctx.fillStyle = light;
      ctx.beginPath();
      ctx.moveTo(-r * 0.74, -r * 0.24);
      ctx.lineTo(0, -r * 0.6);
      ctx.lineTo(r * 0.74, -r * 0.24);
      ctx.lineTo(0, -r * 0.34);
      ctx.closePath();
      ctx.fill();
    }
  }

  if (!part || part === 'weapon') {
    // Twin articulated curved assassin blades oriented toward target
    ctx.save();
    ctx.rotate(lookAng);
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(bladeExtend, side * (r * 0.64));
      ctx.rotate(side * (e.attackState === 'windup' ? -0.35 : 0.16));
      ctx.fillStyle = isHitFlash ? '#ffffff' : '#dad5c7';
      ctx.beginPath();
      ctx.moveTo(-2, -2.2 * side);
      ctx.lineTo(r * 1.08, -4.5 * side);
      ctx.lineTo(r * 1.32, 0.8 * side);
      ctx.lineTo(r * 0.52, 2.8 * side);
      ctx.lineTo(-2, 2.2 * side);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      if (!isHitFlash) {
        ctx.fillStyle = '#d92638';
        ctx.fillRect(2, -1, r * 0.55, 2);
      }
      ctx.restore();
    }
    ctx.restore();
  }

  if (part && part !== 'head') return;

  // Pointed cultist cowl & dark steel slit-mask
  ctx.fillStyle = isHitFlash ? '#ffffff' : '#1b1d26';
  ctx.beginPath();
  ctx.moveTo(0, -r * 1.18);
  ctx.lineTo(r * 0.62, -r * 0.42);
  ctx.lineTo(r * 0.44, -r * 0.04);
  ctx.lineTo(-r * 0.44, -r * 0.04);
  ctx.lineTo(-r * 0.62, -r * 0.42);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (!isHitFlash) {
    const ex = Math.cos(lookAng) * 3.4;
    const ey = Math.sin(lookAng) * 2.2;
    ctx.fillStyle = '#3f4454';
    ctx.fillRect(-r * 0.38, -r * 0.54, r * 0.76, r * 0.38);
    ctx.fillStyle = INK;
    ctx.fillRect(-r * 0.34, -r * 0.44, r * 0.68, 4.5);
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(-r * 0.24 + ex * 0.45, -r * 0.42 + ey * 0.35, r * 0.48, 2.4);
  }
}

/**
 * Sabueso Cibernético (`zigzag`):
 * Agile forward-leaning cyber-stalker hound with 4 alternating articulated runner legs,
 * segmented armored spine plates with dorsal blades, and glowing predatory visor-jaws.
 */
function drawZigZagArticulated(
  ctx: CanvasRenderingContext2D,
  e: EnemyEntity,
  fill: string,
  clock: number,
  isHitFlash: boolean,
): void {
  const r = e.radius;
  const dark = isHitFlash ? '#ffffff' : shadeHex(fill, -52);
  const light = isHitFlash ? '#ffffff' : shadeHex(fill, 42);
  const runPhase = clock * 24 + e.id * 1.7;

  ctx.save();
  ctx.rotate(e.angle);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.4;

  // 4 articulated scissor-joint cyber legs alternating rapidly
  const legDefs = [
    { bx: r * 0.35, side: -1, ph: 0 },
    { bx: r * 0.35, side: 1, ph: Math.PI },
    { bx: -r * 0.42, side: -1, ph: Math.PI },
    { bx: -r * 0.42, side: 1, ph: 0 },
  ];
  ctx.fillStyle = isHitFlash ? '#ffffff' : '#262b36';
  for (let i = 0; i < legDefs.length; i++) {
    const leg = legDefs[i];
    const swing = Math.sin(runPhase + leg.ph) * 6.5;
    ctx.beginPath();
    ctx.moveTo(leg.bx, leg.side * r * 0.25);
    ctx.lineTo(leg.bx + swing * 0.45, leg.side * (r * 0.85));
    ctx.lineTo(leg.bx + swing + 5, leg.side * (r * 1.15));
    ctx.lineTo(leg.bx + swing - 2, leg.side * (r * 0.92));
    ctx.lineTo(leg.bx - 3, leg.side * r * 0.32);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Segmented armored spine chassis (tail -> mid -> shoulders)
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.moveTo(-r * 1.15, 0);
  ctx.lineTo(-r * 0.45, -r * 0.56);
  ctx.lineTo(r * 0.45, -r * 0.62);
  ctx.lineTo(r * 0.82, 0);
  ctx.lineTo(r * 0.45, r * 0.62);
  ctx.lineTo(-r * 0.45, r * 0.56);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Overlapping lit dorsal spine plates + metallic ridge spikes
  ctx.fillStyle = isHitFlash ? '#ffffff' : fill;
  for (let s = 0; s < 3; s++) {
    const sx = -r * 0.62 + s * (r * 0.44);
    ctx.beginPath();
    ctx.moveTo(sx + r * 0.34, 0);
    ctx.lineTo(sx - 2, -r * 0.42);
    ctx.lineTo(sx - 6, 0);
    ctx.lineTo(sx - 2, r * 0.42);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  if (!isHitFlash) {
    ctx.fillStyle = light;
    ctx.fillRect(-r * 0.48, -2.5, r * 0.96, 5);
  }

  // Forward-leaning wolf/hound armored snout & glowing visor-jaws
  const jawSnap = Math.abs(Math.sin(runPhase * 0.5)) * 2.5;
  ctx.fillStyle = isHitFlash ? '#ffffff' : '#1b1f29';
  ctx.beginPath();
  ctx.moveTo(r * 1.32, 0);
  ctx.lineTo(r * 0.52, -r * 0.48 - jawSnap * 0.3);
  ctx.lineTo(r * 0.34, 0);
  ctx.lineTo(r * 0.52, r * 0.48 + jawSnap * 0.3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (!isHitFlash) {
    ctx.fillStyle = '#34d399';
    ctx.fillRect(r * 0.56, -r * 0.28, r * 0.46, 2.8);
    ctx.fillRect(r * 0.56, r * 0.28 - 2.8, r * 0.46, 2.8);
    ctx.fillStyle = '#f5f1e6';
    ctx.fillRect(r * 0.95, -1.6, 5, 3.2);
  }
  ctx.restore();
}

/**
 * Garrapata Ósea / Drone Chatarra (`swarmer`):
 * Compact arachnid scrap-bone creature with 4 animated scuttling legs,
 * cracked riveted carapace dome, and pulsing central cyclops optic.
 */
function drawSwarmerArticulated(
  ctx: CanvasRenderingContext2D,
  e: EnemyEntity,
  fill: string,
  lookAng: number,
  clock: number,
  isHitFlash: boolean,
): void {
  const r = e.radius;
  const dark = isHitFlash ? '#ffffff' : shadeHex(fill, -46);
  const light = isHitFlash ? '#ffffff' : shadeHex(fill, 44);
  const scuttle = clock * 26 + e.id * 2.1;

  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.2;

  // 4 fast-scuttling articulated spider/scrap legs
  for (const side of [-1, 1]) {
    for (const pair of [-1, 1]) {
      const lift = Math.sin(scuttle + (side > 0 ? 0 : Math.PI) + (pair > 0 ? 1.4 : 0)) * 4.5;
      const kx = side * (r * 1.15);
      const ky = pair * (r * 0.45) + lift * 0.6;
      const fx = side * (r * 1.56);
      const fy = pair * (r * 0.85) + lift;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4.4;
      ctx.beginPath();
      ctx.moveTo(side * r * 0.4, pair * r * 0.24);
      ctx.lineTo(kx, ky);
      ctx.lineTo(fx, fy);
      ctx.stroke();
      if (!isHitFlash) {
        ctx.strokeStyle = '#525866';
        ctx.lineWidth = 1.8;
        ctx.stroke();
      }
    }
  }

  // Cracked riveted dome carapace (base + hard shadow + lit top bevel)
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.6;
  ctx.fillStyle = isHitFlash ? '#ffffff' : fill;
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.96);
  ctx.lineTo(r * 0.92, -r * 0.34);
  ctx.lineTo(r * 0.82, r * 0.68);
  ctx.lineTo(0, r * 0.95);
  ctx.lineTo(-r * 0.82, r * 0.68);
  ctx.lineTo(-r * 0.92, -r * 0.34);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (!isHitFlash) {
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.moveTo(-r * 0.84, r * 0.24);
    ctx.lineTo(r * 0.84, r * 0.24);
    ctx.lineTo(r * 0.78, r * 0.66);
    ctx.lineTo(0, r * 0.9);
    ctx.lineTo(-r * 0.78, r * 0.66);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = light;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.88);
    ctx.lineTo(r * 0.65, -r * 0.34);
    ctx.lineTo(-r * 0.65, -r * 0.34);
    ctx.closePath();
    ctx.fill();

    // Carapace crack & metal rivets
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-r * 0.5, -r * 0.45);
    ctx.lineTo(-r * 0.12, -r * 0.14);
    ctx.lineTo(r * 0.24, -r * 0.38);
    ctx.stroke();
    ctx.fillStyle = '#dad5c7';
    ctx.fillRect(-r * 0.62, 0, 2.4, 2.4);
    ctx.fillRect(r * 0.62 - 2.4, 0, 2.4, 2.4);

    // Pulsing central cyclops optic
    const ex = Math.cos(lookAng) * 2.8;
    const ey = Math.sin(lookAng) * 2.2;
    const eyePulse = 0.85 + Math.sin(clock * 13 + e.id) * 0.2;
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(ex, ey, r * 0.42, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(ex, ey, r * 0.28 * eyePulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fef2f2';
    ctx.fillRect(ex - 1.2, ey - 1.2, 2.4, 2.4);
  }
}


/**
 * Unified articulated comic-ink renderer for every normal enemy archetype, without elite gear.
 * Zero flat single-color polygons; multi-plane shading + thick #060609 ink + animated moving parts.
 */
export function drawArticulatedBody(
  ctx: CanvasRenderingContext2D,
  e: EnemyEntity,
  fill: string,
  toPlayerX: number,
  toPlayerY: number,
  pulseClock: number,
  isHitFlash = false,
  part?: BodyPart,
): void {
  const lookAng = Math.atan2(toPlayerY, toPlayerX);

  if (drawNewVerbArchetypeSprite(ctx, e, fill, lookAng, pulseClock, isHitFlash, part)) return;

  if (e.archetype === 'feinter') {
    drawFeinterArticulated(ctx, e, fill, lookAng, pulseClock, isHitFlash, part);
  } else if (e.archetype === 'zigzag') {
    drawZigZagArticulated(ctx, e, fill, pulseClock, isHitFlash);
  } else if (e.archetype === 'swarmer') {
    drawSwarmerArticulated(ctx, e, fill, lookAng, pulseClock, isHitFlash);
  } else if (e.archetype === 'bulwark') {
    drawBulwarkArticulated(ctx, e, fill, lookAng, pulseClock, isHitFlash, part);
  } else if (e.archetype === 'blinker') {
    drawBlinkerArticulated(ctx, e, fill, lookAng, pulseClock, isHitFlash);
  } else if (e.archetype === 'mortar') {
    drawMortarArticulated(ctx, e, fill, lookAng, pulseClock, isHitFlash);
  } else if (e.archetype === 'sniper') {
    drawSniperArticulated(ctx, e, fill, lookAng, pulseClock, isHitFlash, part);
  } else if (e.archetype === 'censor') {
    drawCensorArticulated(ctx, e, fill, lookAng, pulseClock, isHitFlash);
  } else if (e.archetype === 'aegis_warden') {
    drawAegisWardenArticulated(ctx, e, fill, pulseClock, isHitFlash);
  } else if (e.archetype === 'rift_weaver') {
    drawRiftWeaverArticulated(ctx, e, fill, lookAng, pulseClock, isHitFlash);
  } else if (e.archetype === 'harrier') {
    drawHarrierArticulated(ctx, e, fill, pulseClock, isHitFlash);
  } else {
    drawLancerArticulated(ctx, e, fill, lookAng, pulseClock, isHitFlash, part);
  }
}
