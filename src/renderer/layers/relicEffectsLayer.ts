import type { World } from '../../core/World';
import { triggerWaterLightningFlash } from '../../systems/atmosphereAndCamera';
import { isShallowWaterAt } from '../../systems/systemicInterconnect';
import { RELIC_MAP } from '../../data/relics';
import { getOrbitalOrbCount } from '../../systems/RelicSystem';
import { INK, lerp } from './drawUtils';

/**
 * Renders rotating Égida Orbital shields (guide ring, curved motion trails, and glowing orb cores)
 * around every living player carrying orbital_aegis.
 */
export function drawOrbitalOrbs(
  ctx: CanvasRenderingContext2D,
  world: World,
  alpha: number,
  pulseClock: number,
): void {
  const orbitRadius = RELIC_MAP.orbital_aegis.params.orbitRadius;
  const orbRadius = RELIC_MAP.orbital_aegis.params.orbRadius;

  for (let pi = 0; pi < world.players.length; pi++) {
    const p = world.players[pi];
    if (p.hp <= 0) continue;
    const count = getOrbitalOrbCount(p);
    if (count <= 0) continue;

    const px = lerp(p.prevX, p.x, alpha);
    const py = lerp(p.prevY, p.y, alpha);

    ctx.save();
    // Subtle cyan orbital track
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.24)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([6, 8]);
    ctx.beginPath();
    ctx.arc(px, py, orbitRadius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    const pulse = 1 + Math.sin(pulseClock * 8) * 0.08;
    for (let oi = 0; oi < count; oi++) {
      const angle = p.relicOrbAngle + (oi * Math.PI * 2) / count;
      const ox = px + Math.cos(angle) * orbitRadius;
      const oy = py + Math.sin(angle) * orbitRadius;

      // Motion arc trail behind orb
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.45)';
      ctx.lineWidth = 4.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(px, py, orbitRadius, angle - 0.48, angle);
      ctx.stroke();

      // Outer energy halo
      ctx.fillStyle = 'rgba(34, 211, 238, 0.34)';
      ctx.beginPath();
      ctx.arc(ox, oy, (orbRadius + 4.5) * pulse, 0, Math.PI * 2);
      ctx.fill();

      // High-contrast orb body + dark outline
      ctx.fillStyle = '#22d3ee';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(ox, oy, orbRadius * 0.88, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Blazing white core
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ox, oy, orbRadius * 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

/**
 * Renders jagged electric zigzag lightning arcs (Bobina Voltaica & Chispa de Midas)
 * with outer colored glow and crisp white core.
 */
export function drawChainArcs(
  ctx: CanvasRenderingContext2D,
  world: World,
  pulseClock: number,
): void {
  if (world.chainArcs.length === 0) return;

  const flickerPhase = Math.floor(pulseClock * 36);
  const isHumid = world.runtime.atmosphere?.weatherKind === 'humid_drizzle';
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (let i = 0; i < world.chainArcs.length; i++) {
    const arc = world.chainArcs[i];
    const ratio = Math.max(0, arc.life / arc.maxLife);
    if (isHumid && arc.life >= arc.maxLife - 0.03) {
      if (isShallowWaterAt(world, arc.x2, arc.y2)) triggerWaterLightningFlash(world, arc.x2, arc.y2);
      else if (isShallowWaterAt(world, arc.x1, arc.y1)) triggerWaterLightningFlash(world, arc.x1, arc.y1);
    }
    const dx = arc.x2 - arc.x1;
    const dy = arc.y2 - arc.y1;
    const dist = Math.hypot(dx, dy);
    if (dist < 4) continue;

    const nx = -dy / dist;
    const ny = dx / dist;
    const segments = Math.max(4, Math.min(7, Math.round(dist / 34)));
    const amp = Math.min(18, Math.max(7, dist * 0.08));

    const buildPath = (): void => {
      ctx.beginPath();
      ctx.moveTo(arc.x1, arc.y1);
      for (let s = 1; s < segments; s++) {
        const t = s / segments;
        const hash = Math.sin(s * 12.9898 + i * 78.233 + flickerPhase * 3.17);
        const sign = s % 2 === 0 ? 1 : -1;
        const jitter = sign * (0.55 + Math.abs(hash) * 0.55) * amp;
        ctx.lineTo(arc.x1 + dx * t + nx * jitter, arc.y1 + dy * t + ny * jitter);
      }
      ctx.lineTo(arc.x2, arc.y2);
    };

    // Outer electric aura (boosted contrast in humid mist/drizzle)
    buildPath();
    ctx.strokeStyle = isHumid ? '#38bdf8' : arc.color;
    ctx.globalAlpha = Math.min(0.85, ratio * (isHumid ? 0.72 : 0.52));
    ctx.lineWidth = arc.width * (isHumid ? 3.2 : 2.8) * ratio + 1.4;
    ctx.stroke();

    // Inner blazing bolt core
    buildPath();
    ctx.strokeStyle = '#ffffff';
    ctx.globalAlpha = Math.min(1, ratio * (isHumid ? 1.35 : 1.15));
    ctx.lineWidth = Math.max(1.2, arc.width * (isHumid ? 0.92 : 0.72) * ratio);
    ctx.stroke();
  }

  ctx.restore();
}
