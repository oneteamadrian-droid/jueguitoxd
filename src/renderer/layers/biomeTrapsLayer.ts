import type { BiomeTrapEntity } from '../../core/types';
import type { World } from '../../core/World';
import { drawRitualSigil } from './sigilArt';

const RECESS_EDGE = 'rgba(6, 8, 14, 0.62)';
const STEEL_BEVEL = 'rgba(176, 206, 236, 0.16)';

/**
 * Renders grounded, dark-world floor traps: recessed dark-steel spike grates with beveled slots,
 * volcanic basalt vents, crystalline ice patches, bubbling acid pools, and restrained void rifts.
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
      const sz = trap.radius * 0.78;

      // Recessed dark steel plate with soft outer shadow bevel
      ctx.fillStyle = 'rgba(4, 6, 10, 0.52)';
      ctx.fillRect(-sz - 2, -sz - 2, sz * 2 + 4, sz * 2 + 4);
      ctx.fillStyle = '#11151d';
      ctx.fillRect(-sz, -sz, sz * 2, sz * 2);

      // Inner recessed mechanical housing
      ctx.fillStyle = '#090c12';
      ctx.fillRect(-sz + 3, -sz + 3, sz * 2 - 6, sz * 2 - 6);

      // Subtle machined top-left bevel & dark shaded rim
      ctx.fillStyle = STEEL_BEVEL;
      ctx.fillRect(-sz + 1, -sz + 1, sz * 2 - 2, 1.2);
      ctx.strokeStyle = RECESS_EDGE;
      ctx.lineWidth = 1;
      ctx.strokeRect(-sz, -sz, sz * 2, sz * 2);

      // Restrained diegetic corner status pips (no bright red rectangle box)
      if (trap.active || warning) {
        const pipAlpha = trap.active ? 0.62 : 0.42 + 0.18 * Math.sin(pulseClock * 16);
        ctx.fillStyle = trap.active ? `rgba(225, 29, 72, ${pipAlpha.toFixed(2)})` : `rgba(245, 158, 11, ${pipAlpha.toFixed(2)})`;
        const pOff = sz - 4.5;
        ctx.fillRect(-pOff, -pOff, 2.5, 2.5);
        ctx.fillRect(pOff - 2.5, -pOff, 2.5, 2.5);
        ctx.fillRect(-pOff, pOff - 2.5, 2.5, 2.5);
        ctx.fillRect(pOff - 2.5, pOff - 2.5, 2.5, 2.5);
      }

      // 3x3 beveled metallic slots + shaded steel spikes with razor glint
      const spacing = trap.radius * 0.46;
      for (let sx = -1; sx <= 1; sx++) {
        for (let sy = -1; sy <= 1; sy++) {
          const px = sx * spacing;
          const py = sy * spacing;
          // Recessed dark aperture cavity
          ctx.fillStyle = '#030508';
          ctx.fillRect(px - 4.2, py - 3.6, 8.4, 7.2);
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
          ctx.lineWidth = 0.8;
          ctx.strokeRect(px - 4.2, py - 3.6, 8.4, 7.2);

          if (trap.active) {
            // Soft cast shadow at spike base
            ctx.fillStyle = 'rgba(2, 4, 8, 0.58)';
            ctx.beginPath();
            ctx.ellipse(px + 1.5, py + 2.2, 4.4, 2.2, 0, 0, Math.PI * 2);
            ctx.fill();

            // Shaded dark-steel left bevel
            ctx.fillStyle = '#334155';
            ctx.beginPath();
            ctx.moveTo(px, py - 9.5);
            ctx.lineTo(px, py + 3.2);
            ctx.lineTo(px - 3.8, py + 2.4);
            ctx.closePath();
            ctx.fill();

            // Lit forged-steel right bevel
            ctx.fillStyle = '#7b8aa0';
            ctx.beginPath();
            ctx.moveTo(px, py - 9.5);
            ctx.lineTo(px + 3.8, py + 2.4);
            ctx.lineTo(px, py + 3.2);
            ctx.closePath();
            ctx.fill();

            // Crisp specular steel glint along tip ridge
            ctx.strokeStyle = 'rgba(226, 232, 240, 0.78)';
            ctx.lineWidth = 0.9;
            ctx.beginPath();
            ctx.moveTo(px, py - 9.5);
            ctx.lineTo(px + 0.6, py - 2.5);
            ctx.stroke();
          } else if (warning) {
            // Partially emerging steel tips catching dim glint
            ctx.fillStyle = '#526075';
            ctx.beginPath();
            ctx.moveTo(px, py - 3.2);
            ctx.lineTo(px + 2.4, py + 1.4);
            ctx.lineTo(px - 2.4, py + 1.4);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = 'rgba(226, 232, 240, 0.55)';
            ctx.fillRect(px - 0.6, py - 3.2, 1.2, 2);
          } else {
            // Retracted dark steel pin head inside slot
            ctx.fillStyle = '#242b38';
            ctx.fillRect(px - 1.8, py - 1.4, 3.6, 2.8);
          }
        }
      }
    } else if (trap.kind === 'lava_vent') {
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
        ? 'rgba(234, 88, 12, 0.44)'
        : warning
          ? 'rgba(217, 119, 6, 0.24)'
          : 'rgba(14, 10, 9, 0.8)';
      ctx.fill();
      ctx.strokeStyle = trap.active ? 'rgba(254, 240, 138, 0.72)' : warning ? 'rgba(245, 158, 11, 0.55)' : 'rgba(127, 29, 29, 0.55)';
      ctx.lineWidth = 1.3;
      ctx.stroke();
      ctx.strokeStyle = trap.active ? '#fef08a' : warning ? '#fb923c' : '#991b1b';
      ctx.lineWidth = trap.active ? 2.0 : 1.3;
      ctx.beginPath();
      for (let c = 0; c < 4; c++) {
        const a = (c * Math.PI) / 2 + 0.4;
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a + 0.18) * trap.radius * 0.42, Math.sin(a + 0.18) * trap.radius * 0.42);
        ctx.lineTo(Math.cos(a) * trap.radius * 0.78, Math.sin(a) * trap.radius * 0.78);
      }
      ctx.stroke();
    } else if (trap.kind === 'ice_patch') {
      ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
      ctx.strokeStyle = 'rgba(224, 242, 254, 0.42)';
      ctx.lineWidth = 1.2;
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
      ctx.strokeStyle = 'rgba(240, 249, 255, 0.3)';
      ctx.lineWidth = 1.2;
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
      ctx.fillStyle = 'rgba(132, 204, 22, 0.22)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(190, 242, 100, 0.55)';
      ctx.lineWidth = 1.3;
      ctx.stroke();
      for (let b = 0; b < 3; b++) {
        const phase = (pulseClock * 0.9 + b * 0.37 + i) % 1;
        const bx = Math.cos(b * 2.2 + i) * trap.radius * 0.42;
        const by = Math.sin(b * 2.2 + i) * trap.radius * 0.36;
        ctx.strokeStyle = `rgba(217, 249, 157, ${(1 - phase) * 0.65})`;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.arc(bx, by, 2 + phase * 6, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else {
      const cycle = trap.cycleTimer % 3.6;
      const warning = cycle >= 1.55 && cycle < 2.2;
      ctx.fillStyle = trap.active
        ? 'rgba(190, 24, 71, 0.34)'
        : warning
          ? 'rgba(190, 24, 71, 0.16)'
          : 'rgba(10, 6, 14, 0.74)';
      ctx.strokeStyle = trap.active ? 'rgba(244, 63, 94, 0.78)' : 'rgba(190, 24, 71, 0.55)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(0, -trap.radius);
      ctx.lineTo(trap.radius * 0.85, 0);
      ctx.lineTo(0, trap.radius);
      ctx.lineTo(-trap.radius * 0.85, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      if (warning || trap.active) {
        drawRitualSigil(ctx, 0, 0, trap.radius * 0.62, Math.PI * 0.25, '#fda4af', 1);
      }
    }
    ctx.restore();
  }
}
