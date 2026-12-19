import type { BiomeTrapEntity } from '../../core/types';
import type { World } from '../../core/World';
import { INK } from './drawUtils';
import { drawRitualSigil } from './sigilArt';
import { getComicHatchPattern } from './surfaceCache';

/**
 * Renders organic, biome-authentic floor traps: bubbling irregular acid pools,
 * jagged magma vents (without pentagrams), crystalline ice patches, iron spikes, and void rifts.
 */
export function drawOrganicBiomeTraps(
  ctx: CanvasRenderingContext2D,
  world: World,
  pulseClock: number,
): void {
  const hatch = getComicHatchPattern(ctx, '#060609', 7, 1.4);

  for (let i = 0; i < world.biomeTraps.length; i++) {
    const trap: BiomeTrapEntity = world.biomeTraps[i];
    ctx.save();
    ctx.translate(trap.x, trap.y);

    if (trap.kind === 'spikes') {
      const cycle = trap.cycleTimer % 3.6;
      const warning = cycle >= 1.55 && cycle < 2.2;
      const sz = trap.radius * 0.78;
      ctx.fillStyle = '#121318';
      ctx.strokeStyle = trap.active ? '#d92638' : warning ? '#c9973e' : '#3a3d46';
      ctx.lineWidth = 2.4;
      ctx.fillRect(-sz, -sz, sz * 2, sz * 2);
      if (hatch) {
        ctx.fillStyle = hatch;
        ctx.fillRect(-sz, -sz, sz * 2, sz * 2);
      }
      ctx.strokeRect(-sz, -sz, sz * 2, sz * 2);
      for (let sx = -1; sx <= 1; sx++) {
        for (let sy = -1; sy <= 1; sy++) {
          const px = sx * (trap.radius * 0.46);
          const py = sy * (trap.radius * 0.46);
          if (trap.active) {
            ctx.fillStyle = '#e5dfd2';
            ctx.strokeStyle = INK;
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(px, py - 10);
            ctx.lineTo(px + 6, py + 5);
            ctx.lineTo(px - 6, py + 5);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          } else {
            ctx.fillStyle = warning ? '#c9973e' : '#252830';
            ctx.fillRect(px - 3, py - 3, 6, 6);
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
