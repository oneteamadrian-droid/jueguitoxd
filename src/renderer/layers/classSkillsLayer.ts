/**
 * What the trades show on people: plates, cogs and openings on the player, and the state of each enemy.
 * Marks on the floor and tools are in `tradeToolsLayer.ts`.
 */
import type { World } from '../../core/World';
import { isHiddenInDark } from '../../data/stalkRoom';
import { FIGURE_HEX, PROP_HEX, TRADE_HEX } from '../../data/visualPalette';
import { INK, lerp } from './drawUtils';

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

    // Zapa: the ground lifted by the blow, while it stops bullets
    if ((p.aegisReflectTimer ?? 0) > 0) {
      ctx.save();
      ctx.translate(x, y);
      for (let k = 0; k < 22; k++) {
        const a = (k * Math.PI * 2) / 22 + (k % 4) * 0.07;
        const far = 60 + ((k * 37) % 17);
        const size = 4 + ((k * 13) % 7);
        ctx.fillStyle = k % 4 === 0 ? TRADE_HEX.iron_vanguard : PROP_HEX.sand;
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * (far - size), Math.sin(a) * (far - size));
        ctx.lineTo(Math.cos(a - 0.1) * far, Math.sin(a - 0.1) * far);
        ctx.lineTo(Math.cos(a) * (far + size * 1.7), Math.sin(a) * (far + size * 1.7));
        ctx.lineTo(Math.cos(a + 0.08) * (far + 2), Math.sin(a + 0.08) * (far + 2));
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    // Plates that still hold: loose sheets around the body
    const shields = p.classShieldCharges ?? 0;
    for (let s = 0; s < shields; s++) {
      const a = clock * 1.6 + s * Math.PI;
      ctx.save();
      ctx.translate(x + Math.cos(a) * (p.radius + 14), y + Math.sin(a) * (p.radius + 14));
      ctx.rotate(a);
      ctx.fillStyle = FIGURE_HEX.noiseSteelPale;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.rect(-2.6, -7, 5.2, 14);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = TRADE_HEX.iron_vanguard;
      ctx.fillRect(-1.6, -6, 3.2, 3.4);
      ctx.restore();
    }

    // Rastreo: the opening is still there
    if ((p.predatorBuffTimer ?? 0) > 0) {
      ctx.save();
      ctx.translate(x, y);
      ctx.strokeStyle = TRADE_HEX.abyss_stalker;
      ctx.lineWidth = 2.2;
      const r = p.radius + 9 + Math.sin(clock * 14) * 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, r, p.aimAngle - 0.55, p.aimAngle + 0.55);
      ctx.stroke();
      ctx.restore();
    }

    // Relojería: three cogs that go round with you
    if ((p.classOrbitalTimer ?? 0) > 0) {
      ctx.fillStyle = FIGURE_HEX.brass;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      for (let k = 0; k < 3; k++) {
        const a = (p.classOrbitalAngle ?? 0) + (k * Math.PI * 2) / 3;
        ctx.save();
        ctx.translate(x + Math.cos(a) * 58, y + Math.sin(a) * 58);
        drawCog(ctx, 10, clock * 9);
        ctx.restore();
      }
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
      ctx.strokeStyle = TRADE_HEX.sigil_acolyte;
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
      ctx.strokeStyle = TRADE_HEX.iron_vanguard;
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

/** Toothed wheel, seen from above. */
function drawCog(ctx: CanvasRenderingContext2D, r: number, turn: number): void {
  ctx.save();
  ctx.rotate(turn);
  ctx.beginPath();
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8;
    const far = i % 2 ? r * 0.74 : r;
    ctx.lineTo(Math.cos(a - 0.12) * far, Math.sin(a - 0.12) * far);
    ctx.lineTo(Math.cos(a + 0.12) * far, Math.sin(a + 0.12) * far);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}
