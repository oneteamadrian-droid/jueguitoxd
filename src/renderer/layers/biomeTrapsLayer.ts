import type { BiomeTrapEntity } from '../../core/types';
import type { World } from '../../core/World';
import { drawRitualSigil } from './sigilArt';

/**
 * Renders grounded, dark-metallic & biome-authentic floor traps:
 * recessed steel spike plates with angled blades & diegetic status slits,
 * jagged magma vents, crystalline ice patches, bubbling acid pools, and void rifts.
 */
export function drawOrganicBiomeTraps(
  ctx: CanvasRenderingContext2D,
  world: World,
  pulseClock: number,
): void {
  for (let i = 0; i < world.biomeTraps.length; i++) {
    const trap: BiomeTrapEntity = world.biomeTraps[i];
    ctx.save();
    ctx.translate(trap.x, trap.y);

    if (trap.kind === 'spikes') {
      const cycle = trap.cycleTimer % 3.6;
      const warning = cycle >= 1.55 && cycle < 2.2;
      const sz = trap.radius * 0.82;
      // Recessed dark steel floor housing + subtle bevel (zero flat red sticker box)
      ctx.fillStyle = '#070a11';
      ctx.fillRect(-sz - 2, -sz - 2, sz * 2 + 4, sz * 2 + 4);
      ctx.fillStyle = '#111723';
      ctx.fillRect(-sz, -sz, sz * 2, sz * 2);
      ctx.strokeStyle = 'rgba(5, 8, 14, 0.75)';
      ctx.lineWidth = 1.1;
      ctx.strokeRect(-sz, -sz, sz * 2, sz * 2);
      ctx.fillStyle = 'rgba(148, 163, 184, 0.34)';
      ctx.fillRect(-sz + 1, -sz + 1, sz * 2 - 2, 1.2);

      // Thin diegetic status slits along top/bottom housing edges
      const slitColor = trap.active ? '#ff6b6b' : warning ? '#fbbf24' : '#334155';
      ctx.fillStyle = slitColor;
      ctx.globalAlpha = trap.active ? 0.92 : warning ? 0.82 : 0.45;
      ctx.fillRect(-sz * 0.55, -sz + 2.5, sz * 1.1, 1.8);
      ctx.fillRect(-sz * 0.55, sz - 4.3, sz * 1.1, 1.8);
      ctx.globalAlpha = 1;

      for (let sx = -1; sx <= 1; sx++) {
        for (let sy = -1; sy <= 1; sy++) {
          const px = sx * (trap.radius * 0.46);
          const py = sy * (trap.radius * 0.46);
          // Shadowed spike aperture slot
          ctx.fillStyle = '#030509';
          ctx.beginPath();
          ctx.ellipse(px, py + 1.5, 4.4, 2.8, 0, 0, Math.PI * 2);
          ctx.fill();

          if (trap.active) {
            // Angled dark-forged metallic blade with bright specular ridge
            ctx.fillStyle = '#64748b';
            ctx.beginPath();
            ctx.moveTo(px, py - 11);
            ctx.lineTo(px + 4.4, py + 2.5);
            ctx.lineTo(px - 4.4, py + 2.5);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = '#cbd5e1';
            ctx.beginPath();
            ctx.moveTo(px, py - 11);
            ctx.lineTo(px + 1.2, py + 2.5);
            ctx.lineTo(px - 3.8, py + 2.5);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = '#ff6b6b';
            ctx.fillRect(px - 0.8, py - 11, 1.6, 3.2);
          } else if (warning) {
            // Blade tip emerging slightly from slot during warning
            ctx.fillStyle = '#94a3b8';
            ctx.beginPath();
            ctx.moveTo(px, py - 3.5);
            ctx.lineTo(px + 2.4, py + 1.5);
            ctx.lineTo(px - 2.4, py + 1.5);
            ctx.closePath();
            ctx.fill();
          }
        }
      }
    } else if (trap.kind === 'lava_vent') {
      // Jagged volcanic basalt grate & magma cracks (foundry look, no pentagram)
      const cycle = trap.cycleTimer % 3.6;
      const warning = cycle >= 1.55 && cycle < 2.2;
      ctx.beginPath();
      for (let s = 0; s < 8; s++) {
        const a = (s * Math.PI) / 4 + 0.18;
        const rad = trap.radius * (s % 2 === 0 ? 1.02 : 0.86);
        if (s === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
        else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
      }
      ctx.closePath();
      ctx.fillStyle = trap.active
        ? 'rgba(234, 88, 12, 0.58)'
        : warning
          ? 'rgba(217, 119, 6, 0.34)'
          : 'rgba(18, 12, 10, 0.82)';
      ctx.fill();
      ctx.strokeStyle = trap.active ? '#fef08a' : warning ? '#f59e0b' : '#7f1d1d';
      ctx.lineWidth = 2.4;
      ctx.stroke();
      ctx.strokeStyle = trap.active ? '#fef08a' : warning ? '#fb923c' : '#991b1b';
      ctx.lineWidth = trap.active ? 2.8 : 1.8;
      ctx.beginPath();
      for (let c = 0; c < 4; c++) {
        const a = (c * Math.PI) / 2 + 0.4;
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a + 0.18) * trap.radius * 0.42, Math.sin(a + 0.18) * trap.radius * 0.42);
        ctx.lineTo(Math.cos(a) * trap.radius * 0.78, Math.sin(a) * trap.radius * 0.78);
      }
      ctx.stroke();
    } else if (trap.kind === 'ice_patch') {
      ctx.fillStyle = 'rgba(56, 189, 248, 0.19)';
      ctx.strokeStyle = 'rgba(224, 242, 254, 0.62)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let s = 0; s < 7; s++) {
        const a = (s * Math.PI * 2) / 7 + 0.25;
        const rad = trap.radius * (s % 2 === 0 ? 1.04 : 0.86);
        if (s === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
        else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(240, 249, 255, 0.35)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-trap.radius * 0.45, -trap.radius * 0.22);
      ctx.lineTo(trap.radius * 0.25, -trap.radius * 0.44);
      ctx.stroke();
    } else if (trap.kind === 'acid_pool') {
      ctx.beginPath();
      for (let s = 0; s < 10; s++) {
        const a = (s / 10) * Math.PI * 2;
        const wobble = 0.84 + 0.18 * Math.sin(s * 2.3 + i * 1.7 + pulseClock * 1.5);
        const rx = Math.cos(a) * trap.radius * wobble;
        const ry = Math.sin(a) * trap.radius * wobble;
        if (s === 0) ctx.moveTo(rx, ry);
        else ctx.lineTo(rx, ry);
      }
      ctx.closePath();
      ctx.fillStyle = 'rgba(132, 204, 22, 0.26)';
      ctx.fill();
      ctx.strokeStyle = '#bef264';
      ctx.lineWidth = 2;
      ctx.stroke();
      for (let b = 0; b < 3; b++) {
        const phase = (pulseClock * 0.9 + b * 0.37 + i) % 1;
        const bx = Math.cos(b * 2.2 + i) * trap.radius * 0.42;
        const by = Math.sin(b * 2.2 + i) * trap.radius * 0.36;
        ctx.strokeStyle = `rgba(217, 249, 157, ${(1 - phase) * 0.75})`;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(bx, by, 2 + phase * 6, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else {
      const cycle = trap.cycleTimer % 3.6;
      const warning = cycle >= 1.55 && cycle < 2.2;
      ctx.fillStyle = trap.active
        ? 'rgba(190, 24, 71, 0.48)'
        : warning
          ? 'rgba(190, 24, 71, 0.2)'
          : 'rgba(10, 6, 14, 0.78)';
      ctx.strokeStyle = trap.active ? '#e5dfd2' : '#be1847';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(0, -trap.radius);
      ctx.lineTo(trap.radius * 0.85, 0);
      ctx.lineTo(0, trap.radius);
      ctx.lineTo(-trap.radius * 0.85, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      if (warning || trap.active) {
        drawRitualSigil(ctx, 0, 0, trap.radius * 0.62, Math.PI * 0.25, '#e5dfd2', 1);
      }
    }
    ctx.restore();
  }
}
