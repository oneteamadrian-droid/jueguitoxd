/**
 * Persistent Physical Combat Floor Scars Helper (zero per-frame allocs, zero Math.random).
 * Layers charred soot rings, fracture cracks, metallic debris glints, and a cooling-ember /
 * hot-plasma core (`#fb923c` / `#7dd3fc`) during the first 2.0s of a scar's lifetime.
 */
import type { FloorDecal } from '../../core/types';

export const SCAR_COOLING_DURATION_SEC = 2.0;

const decalBirthClock = new WeakMap<FloorDecal, number>();

export function getScarCoolingHeat01(decal: FloorDecal, pulseClock: number): number {
  if (!Number.isFinite(pulseClock) || pulseClock <= 0) return 0;
  let born = decalBirthClock.get(decal);
  if (born === undefined || pulseClock < born) {
    born = pulseClock;
    decalBirthClock.set(decal, born);
  }
  const age = pulseClock - born;
  if (age >= SCAR_COOLING_DURATION_SEC) return 0;
  const linear = 1 - Math.max(0, age) / SCAR_COOLING_DURATION_SEC;
  return linear * linear;
}

function isCoolPlasmaColor(color: string): boolean {
  const c = color.toLowerCase();
  return c.includes('38bdf8') || c.includes('0284c7') || c.includes('7dd3fc') || c.includes('67e8f9') || c.includes('06b6d4');
}

export function drawPhysicalFloorDecal(
  ctx: CanvasRenderingContext2D,
  d: FloorDecal,
  pulseClock: number,
  isTechBiome: boolean,
): void {
  const heat = getScarCoolingHeat01(d, pulseClock);
  const plasma = isCoolPlasmaColor(d.color);
  const emberColor = plasma ? '#7dd3fc' : '#fb923c';
  const r = d.radius;

  ctx.save();
  ctx.translate(d.x, d.y);
  ctx.rotate(d.rotation);

  if (d.kind === 'scorch') {
    // Layered charred soot bloom (no shadowBlur)
    ctx.globalAlpha = Math.min(0.62, d.alpha * 0.92);
    ctx.fillStyle = 'rgba(2, 4, 8, 0.56)';
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.18, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = Math.min(0.86, d.alpha * 1.25);
    ctx.fillStyle = 'rgba(4, 5, 9, 0.82)';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.78, 0, Math.PI * 2);
    ctx.fill();

    // Inner radiating fracture lines etched into steel
    ctx.strokeStyle = isTechBiome ? 'rgba(148, 178, 210, 0.14)' : 'rgba(6, 6, 9, 0.68)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let k = 0; k < 5; k++) {
      const a = k * 1.256 + (d.rotation * 0.37);
      ctx.moveTo(Math.cos(a) * r * 0.18, Math.sin(a) * r * 0.18);
      ctx.lineTo(Math.cos(a + 0.14) * r * 0.56, Math.sin(a + 0.14) * r * 0.56);
      ctx.lineTo(Math.cos(a - 0.08) * r * 0.96, Math.sin(a - 0.08) * r * 0.96);
    }
    ctx.stroke();

    // Deterministic metallic debris & shell glints around blast rim
    ctx.fillStyle = 'rgba(196, 214, 232, 0.38)';
    ctx.globalAlpha = Math.min(0.75, d.alpha * 1.1);
    ctx.fillRect(r * 0.64, -r * 0.28, 2.4, 1.4);
    ctx.fillRect(-r * 0.58, r * 0.42, 2.8, 1.4);
    ctx.fillRect(r * 0.14, r * 0.72, 2.0, 1.2);

    // Cooling-ember / hot-plasma core fading smoothly over 2.0s
    if (heat > 0.01) {
      const rg = ctx.createRadialGradient(0, 0, 1, 0, 0, r * 0.68);
      rg.addColorStop(0, plasma ? '#e0f2fe' : '#fef08a');
      rg.addColorStop(0.35, emberColor);
      rg.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.globalAlpha = heat * 0.82;
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.68, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (d.kind === 'slash') {
    // Deep steel gouge groove + thin specular catch-light edge
    ctx.globalAlpha = Math.min(0.88, d.alpha * 1.25);
    ctx.strokeStyle = '#03050a';
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.moveTo(-r, -2.5);
    ctx.lineTo(r, 2.5);
    ctx.stroke();

    ctx.strokeStyle = heat > 0.02 ? emberColor : isTechBiome ? 'rgba(186, 212, 236, 0.34)' : d.color;
    ctx.globalAlpha = heat > 0.02 ? Math.min(0.9, 0.35 + heat * 0.55) : Math.min(0.65, d.alpha);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-r * 0.9, -1.2);
    ctx.lineTo(r * 0.9, 3.6);
    ctx.stroke();
  } else if (d.kind === 'crack') {
    ctx.globalAlpha = Math.min(0.85, d.alpha * 1.2);
    ctx.strokeStyle = '#03050a';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-r * 0.84, -r * 0.36);
    ctx.lineTo(0, 0);
    ctx.lineTo(r * 0.82, r * 0.28);
    ctx.moveTo(0, 0);
    ctx.lineTo(-r * 0.28, r * 0.74);
    ctx.stroke();

    ctx.strokeStyle = isTechBiome ? 'rgba(176, 206, 236, 0.20)' : d.color;
    ctx.lineWidth = 1.0;
    ctx.translate(0, 1.2);
    ctx.stroke();
  } else {
    // Physical oil / ichor / debris splatter with crisp glint specks
    ctx.globalAlpha = Math.min(0.76, d.alpha * 1.05);
    ctx.fillStyle = isTechBiome ? '#0b0f17' : d.color;
    ctx.beginPath();
    ctx.moveTo(r * 0.74, 0);
    ctx.lineTo(0, r * 0.46);
    ctx.lineTo(-r * 0.66, r * 0.22);
    ctx.lineTo(-r * 0.42, -r * 0.54);
    ctx.lineTo(r * 0.34, -r * 0.38);
    ctx.closePath();
    ctx.fill();

    ctx.globalAlpha = Math.min(0.55, d.alpha * 0.9);
    ctx.fillStyle = d.color;
    ctx.beginPath();
    ctx.arc(-r * 0.08, -r * 0.04, r * 0.32, 0, Math.PI * 2);
    ctx.fill();

    if (heat > 0.02) {
      ctx.globalAlpha = heat * 0.6;
      ctx.fillStyle = emberColor;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.26, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(202, 224, 244, 0.34)';
    ctx.fillRect(r * 0.48, r * 0.2, 2.2, 1.2);
  }

  ctx.restore();
}
