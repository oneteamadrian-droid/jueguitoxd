/**
 * Class Active Skill [Q] & Status Visual Layer (Phase 4.5):
 * Renders heavy #060609 ink-cased geometric sigils, hexagonal Aegis domes,
 * blade echoes, mutagenic clouds, chronal stasis dials, orbital discs, and
 * enemy class status markers (Fracture, Mark, Burn, Bleed, Stun).
 */
import type { World } from '../../core/World';
import { isHiddenInDark } from '../../data/stalkRoom';
import { INK, lerp } from './drawUtils';

/** Draws active class skill zones (sigils, echoes, clouds, stasis domes) on the arena floor. */
export function drawClassSkillZones(
  ctx: CanvasRenderingContext2D,
  world: World,
  clock: number,
): void {
  for (let i = 0; i < world.classSkillZones.length; i++) {
    const z = world.classSkillZones[i];
    const progress = 1 - Math.max(0, Math.min(1, z.timer / Math.max(0.05, z.maxTimer)));

    ctx.save();
    ctx.translate(z.x, z.y);

    if (z.kind === 'convergence_seal' || z.kind === 'pyre_seal') {
      const spin = clock * (z.kind === 'pyre_seal' ? -3.4 : 2.8);
      // Translucent rune fill
      ctx.fillStyle = z.kind === 'pyre_seal' ? 'rgba(249, 115, 22, 0.16)' : 'rgba(168, 85, 247, 0.15)';
      ctx.beginPath();
      ctx.arc(0, 0, z.radius, 0, Math.PI * 2);
      ctx.fill();

      // Heavy comic ink outer perimeter + glowing core ring
      ctx.strokeStyle = INK;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(0, 0, z.radius, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = z.color;
      ctx.lineWidth = 2.6;
      ctx.stroke();

      // Detonation countdown progress arc
      ctx.strokeStyle = z.secondaryColor;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, z.radius - 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress);
      ctx.stroke();

      // Rotating nested hexagram sigil geometry
      ctx.save();
      ctx.rotate(spin);
      const rIn = z.radius * (0.48 + progress * 0.44);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4.2;
      drawStarPoly(ctx, rIn, 3, 0);
      drawStarPoly(ctx, rIn, 3, Math.PI);
      ctx.strokeStyle = z.color;
      ctx.lineWidth = 1.9;
      drawStarPoly(ctx, rIn, 3, 0);
      drawStarPoly(ctx, rIn, 3, Math.PI);
      ctx.restore();
    } else if (z.kind === 'blade_echo') {
      const pulse = 0.72 + progress * 0.4;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      ctx.arc(0, 0, z.radius * pulse, -0.9, 1.35);
      ctx.stroke();
      ctx.strokeStyle = z.color;
      ctx.lineWidth = 3.2;
      ctx.stroke();

      ctx.strokeStyle = z.secondaryColor;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-z.radius * 0.6, -z.radius * 0.45);
      ctx.lineTo(z.radius * 0.65, z.radius * 0.48);
      ctx.moveTo(-z.radius * 0.48, z.radius * 0.52);
      ctx.lineTo(z.radius * 0.55, -z.radius * 0.42);
      ctx.stroke();
    } else if (z.kind === 'alchemist_cloud') {
      const fade = Math.min(1, z.timer / 0.5);
      ctx.globalAlpha = 0.86 * fade;
      ctx.fillStyle = 'rgba(74, 222, 128, 0.16)';
      ctx.beginPath();
      ctx.arc(0, 0, z.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = INK;
      ctx.lineWidth = 5.2;
      ctx.setLineDash([12, 7]);
      ctx.beginPath();
      ctx.arc(0, 0, z.radius, clock * 0.6, clock * 0.6 + Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = z.color;
      ctx.lineWidth = 2.4;
      ctx.stroke();
      ctx.setLineDash([]);

      // Mutagenic bubbles
      for (let b = 0; b < 5; b++) {
        const ang = clock * 0.9 + b * 1.25;
        const dist = z.radius * (0.3 + ((b * 0.17) % 0.52));
        const bx = Math.cos(ang) * dist;
        const by = Math.sin(ang) * dist;
        const br = 4.5 + Math.sin(clock * 5 + b) * 1.8;
        ctx.fillStyle = b % 2 === 0 ? z.color : z.secondaryColor;
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    } else if (z.kind === 'stasis_dome') {
      const fade = Math.min(1, z.timer / 0.4);
      ctx.globalAlpha = 0.9 * fade;
      ctx.fillStyle = 'rgba(34, 211, 238, 0.13)';
      ctx.beginPath();
      ctx.arc(0, 0, z.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = INK;
      ctx.lineWidth = 5.5;
      ctx.beginPath();
      ctx.arc(0, 0, z.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = z.color;
      ctx.lineWidth = 2.4;
      ctx.stroke();

      // Clockwork 12-tick bezel & rotating hands
      ctx.strokeStyle = z.secondaryColor;
      ctx.lineWidth = 2;
      for (let t = 0; t < 12; t++) {
        const a = (t * Math.PI * 2) / 12;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * (z.radius - 10), Math.sin(a) * (z.radius - 10));
        ctx.lineTo(Math.cos(a) * (z.radius - 3), Math.sin(a) * (z.radius - 3));
        ctx.stroke();
      }
      const hand1 = -Math.PI / 2 + clock * 2.4;
      const hand2 = -Math.PI / 2 - clock * 0.85;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(hand1) * (z.radius * 0.56), Math.sin(hand1) * (z.radius * 0.56));
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(hand2) * (z.radius * 0.36), Math.sin(hand2) * (z.radius * 0.36));
      ctx.stroke();
      ctx.strokeStyle = z.secondaryColor;
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }

    ctx.restore();
  }
}

/** Draws active player class overlays: Vanguard hexagonal Aegis, shield pips, Stalker predator buff, Chrono orbitals. */
export function drawClassPlayerOverlays(
  ctx: CanvasRenderingContext2D,
  world: World,
  alpha: number,
  clock: number,
): void {
  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    if (p.hp <= 0) continue;
    const x = lerp(p.prevX, p.x, alpha);
    const y = lerp(p.prevY, p.y, alpha);

    // 1. Vanguard Égida Sísmica hexagonal barrier
    if ((p.aegisReflectTimer ?? 0) > 0) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(clock * 1.4);
      ctx.fillStyle = 'rgba(245, 158, 11, 0.16)';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 6.5;
      drawHexagon(ctx, 68);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.8;
      drawHexagon(ctx, 68);
      ctx.stroke();
      ctx.restore();
    }

    // 2. Iron Shield Charges (orbiting armored hex pips)
    const shields = p.classShieldCharges ?? 0;
    if (shields > 0) {
      ctx.save();
      ctx.translate(x, y);
      for (let s = 0; s < shields; s++) {
        const a = clock * 2.5 + s * Math.PI;
        const sx = Math.cos(a) * (p.radius + 13);
        const sy = Math.sin(a) * (p.radius + 13);
        ctx.fillStyle = '#fbbf24';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(sx, sy, 4.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    // 3. Stalker Predator Step ready chevrons
    if ((p.predatorBuffTimer ?? 0) > 0) {
      ctx.save();
      ctx.translate(x, y);
      ctx.strokeStyle = '#f43f5e';
      ctx.lineWidth = 2.2;
      const r = p.radius + 9 + Math.sin(clock * 14) * 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, r, p.aimAngle - 0.55, p.aimAngle + 0.55);
      ctx.stroke();
      ctx.restore();
    }

    // 4. Chrono Warden spinning orbital discs
    if ((p.classOrbitalTimer ?? 0) > 0) {
      ctx.save();
      ctx.translate(x, y);
      for (let k = 0; k < 3; k++) {
        const a = (p.classOrbitalAngle ?? 0) + (k * Math.PI * 2) / 3;
        const ox = Math.cos(a) * 58;
        const oy = Math.sin(a) * 58;
        ctx.fillStyle = '#22d3ee';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(ox, oy, 7.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(ox, oy, 3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }
}

/** Draws crisp class status indicators on enemies (Fracture, Mark, Burn, Bleed, Stun). */
export function drawEnemyClassStatuses(
  ctx: CanvasRenderingContext2D,
  world: World,
  alpha: number,
  clock: number,
): void {
  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    if (e.dying || isHiddenInDark(e)) continue;
    const hasStatus =
      (e.fractureTimer ?? 0) > 0 ||
      (e.markTimer ?? 0) > 0 ||
      (e.burnTimer ?? 0) > 0 ||
      (e.bleedTimer ?? 0) > 0 ||
      (e.stunTimer ?? 0) > 0;
    if (!hasStatus) continue;

    const ex = lerp(e.prevX, e.x, alpha);
    const ey = lerp(e.prevY, e.y, alpha);

    ctx.save();
    ctx.translate(ex, ey);

    if ((e.markTimer ?? 0) > 0) {
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-5, -e.radius - 14);
      ctx.lineTo(0, -e.radius - 9);
      ctx.lineTo(5, -e.radius - 14);
      ctx.stroke();
    }

    if ((e.fractureTimer ?? 0) > 0) {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(-7, -e.radius - 10);
      ctx.lineTo(0, -e.radius - 16);
      ctx.lineTo(7, -e.radius - 10);
      ctx.stroke();
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 1.8;
      ctx.stroke();
    }

    if ((e.burnTimer ?? 0) > 0) {
      const fy = -e.radius * 0.4 + Math.sin(clock * 15 + e.id) * 3;
      ctx.fillStyle = '#f97316';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(e.radius * 0.65, fy, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    if ((e.bleedTimer ?? 0) > 0) {
      const by = e.radius * 0.35 + ((clock * 18 + e.id) % 8);
      ctx.fillStyle = '#e11d48';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(-e.radius * 0.65, by, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    if ((e.stunTimer ?? 0) > 0) {
      for (let s = 0; s < 2; s++) {
        const a = clock * 6 + s * Math.PI;
        ctx.fillStyle = '#fde047';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 10, -e.radius - 12 + Math.sin(a) * 3, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    ctx.restore();
  }
}

function drawStarPoly(ctx: CanvasRenderingContext2D, r: number, sides: number, offset: number): void {
  ctx.beginPath();
  for (let i = 0; i < sides; i++) {
    const a = offset + (i * Math.PI * 2) / sides;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.stroke();
}

function drawHexagon(ctx: CanvasRenderingContext2D, r: number): void {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}
