/** Traps on the floor. The object says what it is; the ring says where it reaches, and only while it can hurt. */
import type { World } from '../../core/World';
import { PLAYER_THREAT_HEX, PROP_GLOW_HEX, PROP_HEX } from '../../data/visualPalette';
import { TRAP_CENTRE_PX, TRAPS, type TrapPhase } from '../figures/props/trapProps';
import { drawRegionProp } from './regionPropDraw';

export function drawBiomeTraps(ctx: CanvasRenderingContext2D, world: World, pulseClock = 0): void {
  for (const trap of world.biomeTraps) {
    const still = trap.kind === 'ice_patch' || trap.kind === 'acid_pool';
    const cycle = trap.cycleTimer % 3.6;
    const phase: TrapPhase = still ? 'rest' : trap.active ? 'live' : cycle >= 1.55 && cycle < 2.2 ? 'warn' : 'rest';
    drawRegionProp(ctx, TRAPS[trap.kind], { phase }, phase, trap.x, trap.y + TRAP_CENTRE_PX);
    ctx.save();
    if (trap.kind === 'acid_pool') {
      ctx.strokeStyle = PROP_GLOW_HEX.ready;
      ctx.lineWidth = 1.2;
      for (let b = 0; b < 3; b++) {
        const grown = (pulseClock * 0.7 + b * 0.37 + trap.id * 0.13) % 1;
        ctx.globalAlpha = (1 - grown) * 0.6;
        ctx.beginPath();
        ctx.arc(trap.x + Math.cos(b * 2.2 + trap.id) * 24, trap.y + Math.sin(b * 2.2 + trap.id) * 16, 2 + grown * 6, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (phase !== 'rest') {
      ctx.beginPath();
      ctx.arc(trap.x, trap.y, trap.radius, 0, Math.PI * 2);
      ctx.strokeStyle = PROP_HEX.linen;
      ctx.globalAlpha = 0.5;
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.strokeStyle = PLAYER_THREAT_HEX;
      ctx.globalAlpha = phase === 'live' ? 0.95 : 0.55 + 0.25 * Math.sin(pulseClock * 14);
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.restore();
  }
}
