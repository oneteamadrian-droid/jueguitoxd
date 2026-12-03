import type { World } from '../../core/World';
import { INK } from './drawUtils';

const GASHAPON_CAPSULES = [
  { x: -11, y: -15, c: '#fbbf24' },
  { x: 0, y: -14, c: '#f43f5e' },
  { x: 11, y: -16, c: '#38bdf8' },
  { x: -5, y: -25, c: '#a855f7' },
  { x: 7, y: -26, c: '#10b981' },
] as const;

export function drawGashaponMachine(
  ctx: CanvasRenderingContext2D,
  world: World,
  pulseClock: number,
): void {
  const g = world.room.gashapon;
  if (!g) return;
  const shakeX = g.shakeTimer > 0 ? Math.sin(pulseClock * 65) * 4 : 0;

  ctx.save();
  ctx.translate(g.x + shakeX, g.y);

  // Shadow
  ctx.fillStyle = 'rgba(0,0,0,0.48)';
  ctx.fillRect(-30, 14, 60, 16);

  if (g.exploded) {
    ctx.fillStyle = '#27272a';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.fillRect(-24, -8, 48, 28);
    ctx.strokeRect(-24, -8, 48, 28);
    ctx.font = '800 11px ui-sans-serif, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText('EXPLOTADA', 0, -20);
    ctx.restore();
    return;
  }

  // Angular crimson-amber arcade cabinet base
  ctx.fillStyle = '#9f1239';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.8;
  ctx.fillRect(-24, -6, 48, 30);
  ctx.strokeRect(-24, -6, 48, 30);

  // Coin slot + crank
  ctx.fillStyle = '#fbbf24';
  ctx.fillRect(-10, 2, 20, 12);
  ctx.strokeRect(-10, 2, 20, 12);
  ctx.fillStyle = INK;
  ctx.fillRect(-2, 5, 4, 6);

  // Upper glass capsule chamber
  ctx.fillStyle = 'rgba(56, 189, 248, 0.24)';
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 2.4;
  ctx.fillRect(-22, -40, 44, 34);
  ctx.strokeRect(-22, -40, 44, 34);

  // Capsules inside
  for (let i = 0; i < GASHAPON_CAPSULES.length; i++) {
    const c = GASHAPON_CAPSULES[i];
    ctx.fillStyle = c.c;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(c.x, c.y, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Top crown cap
  ctx.fillStyle = '#fbbf24';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.4;
  ctx.fillRect(-25, -47, 50, 8);
  ctx.strokeRect(-25, -47, 50, 8);

  const near = world.isNearGashapon();
  ctx.font = '900 12px ui-sans-serif, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.strokeStyle = 'rgba(6, 6, 10, 0.94)';
  ctx.lineWidth = 4;
  ctx.fillStyle = near ? '#fde047' : '#fcd34d';
  const label = near
    ? `[E] GASHAPON · ${g.cost} ORO (${g.usesLeft})`
    : `GASHAPON · ${g.cost} ORO`;
  ctx.strokeText(label, 0, -58);
  ctx.fillText(label, 0, -58);

  ctx.restore();
}

export function drawBonusAltar(
  ctx: CanvasRenderingContext2D,
  world: World,
  pulseClock: number,
): void {
  const altar = world.room.bonusAltar;
  if (!altar) return;
  const pulse = 0.7 + 0.3 * Math.sin(pulseClock * 4);
  const bob = Math.sin(pulseClock * 3.5) * 4;

  ctx.save();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
  ctx.fillRect(altar.x - 36, altar.y + 14, 72, 14);

  // Brutalist obsidian pedestal
  ctx.fillStyle = '#271e36';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.8;
  ctx.fillRect(altar.x - 32, altar.y - 10, 64, 34);
  ctx.strokeRect(altar.x - 32, altar.y - 10, 64, 34);

  ctx.fillStyle = '#3f2e57';
  ctx.fillRect(altar.x - 28, altar.y - 18, 56, 14);
  ctx.strokeRect(altar.x - 28, altar.y - 18, 56, 14);

  if (!altar.used) {
    ctx.fillStyle = `rgba(244, 63, 94, ${0.22 * pulse})`;
    ctx.beginPath();
    ctx.arc(altar.x, altar.y - 36 + bob, 26, 0, Math.PI * 2);
    ctx.fill();

    // Razor crimson crystal
    ctx.fillStyle = '#e11d48';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(altar.x, altar.y - 56 + bob);
    ctx.lineTo(altar.x + 12, altar.y - 35 + bob);
    ctx.lineTo(altar.x, altar.y - 18 + bob);
    ctx.lineTo(altar.x - 12, altar.y - 35 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fef08a';
    ctx.fillRect(altar.x - 3, altar.y - 38 + bob, 6, 6);

    const near = world.isNearBonusAltar();
    ctx.font = '900 12px ui-sans-serif, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = near ? '#fde047' : '#fda4af';
    ctx.strokeStyle = 'rgba(8, 6, 12, 0.94)';
    ctx.lineWidth = 4;
    const prompt = near ? '[E] PACTO DE SACRIFICIO (VIDA / MALDICIÓN)' : 'ALTAR DE SACRIFICIO';
    ctx.strokeText(prompt, altar.x, altar.y - 68);
    ctx.fillText(prompt, altar.x, altar.y - 68);
  } else {
    ctx.font = '800 11px ui-sans-serif, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText('PACTO SELLADO', altar.x, altar.y - 28);
  }

  ctx.restore();
}

export function drawChallengeObelisk(
  ctx: CanvasRenderingContext2D,
  world: World,
  pulseClock: number,
): void {
  const ob = world.room.challengeObelisk;
  if (!ob) return;
  const pulse = 0.65 + 0.35 * Math.sin(pulseClock * 6);

  ctx.save();
  ctx.translate(ob.x, ob.y);

  ctx.fillStyle = 'rgba(0,0,0,0.48)';
  ctx.fillRect(-26, 16, 52, 12);

  // Tall sharp spiked crimson obelisk
  ctx.fillStyle = ob.state === 'completed' ? '#334155' : '#1e1b2e';
  ctx.strokeStyle = ob.state === 'active' ? '#f43f5e' : INK;
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(0, -56);
  ctx.lineTo(18, -16);
  ctx.lineTo(22, 22);
  ctx.lineTo(-22, 22);
  ctx.lineTo(-18, -16);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Glowing rune slit down center
  ctx.fillStyle =
    ob.state === 'completed'
      ? '#10b981'
      : ob.state === 'active'
        ? `rgba(244, 63, 94, ${0.7 + pulse * 0.3})`
        : '#f43f5e';
  ctx.fillRect(-3.5, -36, 7, 40);

  const near = world.isNearChallengeObelisk();
  ctx.font = '900 12px ui-sans-serif, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.strokeStyle = 'rgba(8, 6, 12, 0.94)';
  ctx.lineWidth = 4;
  ctx.fillStyle = ob.state === 'completed' ? '#34d399' : near ? '#fde047' : '#fda4af';
  const label =
    ob.state === 'completed'
      ? 'DESAFÍO COMPLETADO'
      : ob.state === 'active'
        ? `OLEADA ${ob.currentWave}/${ob.totalWaves}`
        : near
          ? '[E] INICIAR DESAFÍO (3 OLEADAS)'
          : 'OBELISCO DE DESAFÍO';
  ctx.strokeText(label, 0, -68);
  ctx.fillText(label, 0, -68);

  ctx.restore();
}
