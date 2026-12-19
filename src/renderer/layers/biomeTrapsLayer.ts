import type { BiomeTrapEntity } from '../../core/types';
import type { World } from '../../core/World';
import { getPalette } from '../../data/visualPalette';
import { drawArchitectAbyssGrate } from './architectAbyssFloor';
import { drawRitualSigil } from './sigilArt';

/**
 * Renders organic, biome-authentic floor traps: bubbling irregular acid pools,
 * jagged magma vents (without pentagrams), crystalline ice patches, iron spikes, and void rifts.
 */
export function drawOrganicBiomeTraps(
  ctx: CanvasRenderingContext2D,
  world: World,
  pulseClock: number,
): void {
  const pal = getPalette(world.room.biomeId);

  for (let i = 0; i < world.biomeTraps.length; i++) {
    const trap: BiomeTrapEntity = world.biomeTraps[i];
    ctx.save();
    ctx.translate(trap.x, trap.y);

    if (trap.kind === 'spikes') {
      const cycle = trap.cycleTimer % 3.6;
      const warning = cycle >= 1.55 && cycle < 2.2;
      const sz = trap.radius * 0.78;
      drawArchitectAbyssGrate(ctx, -sz, -sz, sz * 2, sz * 2, world.room.biomeId, pulseClock, trap.active);
      for (let sx = -1; sx <= 1; sx++) {
        for (let sy = -1; sy <= 1; sy++) {
          const px = sx * (trap.radius * 0.46);
          const py = sy * (trap.radius * 0.46);
          if (trap.active) {
            ctx.fillStyle = pal.danger;
            ctx.beginPath();
            ctx.moveTo(px, py - 10);
            ctx.lineTo(px + 5, py + 4);
            ctx.lineTo(px - 5, py + 4);
            ctx.closePath();
            ctx.fill();
          } else {
            ctx.fillStyle = warning ? pal.pickup : '#182538';
            ctx.fillRect(px - 2.5, py - 2.5, 5, 5);
          }
        }
      }
    } else if (trap.kind === 'lava_vent') {
      const sz = trap.radius * 0.88;
      drawArchitectAbyssGrate(ctx, -sz, -sz * 0.78, sz * 2, sz * 1.56, world.room.biomeId, pulseClock, trap.active);
      const cycle = trap.cycleTimer % 3.6;
      const warning = cycle >= 1.55 && cycle < 2.2;
      if (warning || trap.active) {
        ctx.strokeStyle = trap.active ? pal.danger : pal.pickup;
        ctx.lineWidth = trap.active ? 2 : 1.2;
        ctx.strokeRect(-sz + 2, -sz * 0.78 + 2, sz * 2 - 4, sz * 1.56 - 4);
      }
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
