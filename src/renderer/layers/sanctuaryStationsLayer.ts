import type { World } from '../../core/World';
import { drawContactShadow, INK } from './drawUtils';
import { drawCrosshairBrackets, drawRitualSigil } from './sigilArt';

const GASHAPON_CAPSULES = [
  { x: -11, y: -15, c: '#c9973e' },
  { x: 0, y: -14, c: '#d92638' },
  { x: 11, y: -16, c: '#dad5c7' },
  { x: -5, y: -25, c: '#c26c38' },
  { x: 7, y: -26, c: '#2ea893' },
] as const;

export function drawGashaponMachine(
  ctx: CanvasRenderingContext2D,
  world: World,
  pulseClock: number,
): void {
  const g = world.room.gashapon;
  if (!g) return;
  const shakeX = g.shakeTimer > 0 ? Math.sin(pulseClock * 65) * 4 : 0;
  const near = world.isNearGashapon();

  ctx.save();
  ctx.translate(g.x + shakeX, g.y);

  drawContactShadow(ctx, 0, 22, 34, 12, 0.72);

  if (g.exploded) {
    ctx.fillStyle = '#202229';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.8;
    ctx.fillRect(-24, -8, 48, 28);
    ctx.strokeRect(-24, -8, 48, 28);
    ctx.font = '700 11px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#8b877d';
    ctx.fillText('DESTRUIDA', 0, -20);
    ctx.restore();
    return;
  }

  if (near) {
    drawCrosshairBrackets(ctx, 0, -8, 38, '#c9973e', 1.9);
  }

  // Brutalist riveted crimson-iron dispenser base
  ctx.fillStyle = '#6f1722';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.fillRect(-24, -6, 48, 30);
  ctx.strokeRect(-24, -6, 48, 30);

  // Brass coin slot + crank plate
  ctx.fillStyle = '#c9973e';
  ctx.fillRect(-10, 2, 20, 12);
  ctx.strokeRect(-10, 2, 20, 12);
  ctx.fillStyle = INK;
  ctx.fillRect(-2, 5, 4, 6);

  // Armored glass capsule chamber
  ctx.fillStyle = 'rgba(229, 223, 210, 0.12)';
  ctx.strokeStyle = '#dad5c7';
  ctx.lineWidth = 2.4;
  ctx.fillRect(-22, -40, 44, 34);
  ctx.strokeRect(-22, -40, 44, 34);

  for (let i = 0; i < GASHAPON_CAPSULES.length; i++) {
    const c = GASHAPON_CAPSULES[i];
    ctx.fillStyle = c.c;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(c.x, c.y, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Heavy top cap
  ctx.fillStyle = '#c9973e';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.6;
  ctx.fillRect(-25, -47, 50, 8);
  ctx.strokeRect(-25, -47, 50, 8);

  const inActiveChallenge = world.room.challengeObelisk?.state === 'active';
  if (!inActiveChallenge || near) {
    ctx.font = '700 11px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.fillStyle = near ? '#e5dfd2' : '#c9973e';
    const label = near
      ? `[E] GASHAPON · ${g.cost} AU (${g.usesLeft})`
      : `GASHAPON · ${g.cost} AU`;
    ctx.strokeText(label, 0, -58);
    ctx.fillText(label, 0, -58);
  }

  ctx.restore();
}

export function drawBonusAltar(
  ctx: CanvasRenderingContext2D,
  world: World,
  pulseClock: number,
): void {
  const altar = world.room.bonusAltar;
  if (!altar) return;
  const near = world.isNearBonusAltar();
  const inActiveChallenge = world.room.challengeObelisk?.state === 'active';
  const pulse = 0.7 + 0.3 * Math.sin(pulseClock * 4);
  const bob = Math.sin(pulseClock * 3.5) * 3.5;

  ctx.save();

  // Functional floor ritual sigil beneath Sacrifice Altar
  ctx.save();
  ctx.globalAlpha = altar.used ? 0.16 : near ? 0.85 : 0.45 + pulse * 0.18;
  drawRitualSigil(
    ctx,
    altar.x,
    altar.y + 8,
    56,
    altar.used ? 0 : pulseClock * 0.45,
    altar.used ? '#686d78' : '#d92638',
    2,
  );
  ctx.restore();

  drawContactShadow(ctx, altar.x, altar.y + 22, 40, 12, 0.72);

  // Brutalist obsidian stone pedestal
  ctx.fillStyle = '#1b1822';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.fillRect(altar.x - 32, altar.y - 10, 64, 34);
  ctx.strokeRect(altar.x - 32, altar.y - 10, 64, 34);

  ctx.fillStyle = '#2d2635';
  ctx.fillRect(altar.x - 28, altar.y - 18, 56, 14);
  ctx.strokeRect(altar.x - 28, altar.y - 18, 56, 14);

  if (!altar.used) {
    if (near) {
      drawCrosshairBrackets(ctx, altar.x, altar.y - 14, 44, '#e5dfd2', 1.9);
    }

    // Razor blood-crimson monolith crystal (no soft glow blob)
    ctx.fillStyle = '#be183b';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(altar.x, altar.y - 56 + bob);
    ctx.lineTo(altar.x + 12, altar.y - 35 + bob);
    ctx.lineTo(altar.x, altar.y - 18 + bob);
    ctx.lineTo(altar.x - 12, altar.y - 35 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#e5dfd2';
    ctx.fillRect(altar.x - 2.5, altar.y - 39 + bob, 5, 7);

    if (!inActiveChallenge || near) {
      ctx.font = '700 11px "JetBrains Mono", ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = near ? '#e5dfd2' : '#d92638';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4;
      const prompt = near ? '[E] PACTO DE SACRIFICIO' : 'ALTAR DE SACRIFICIO';
      ctx.strokeText(prompt, altar.x, altar.y - 68);
      ctx.fillText(prompt, altar.x, altar.y - 68);
    }
  } else if (!inActiveChallenge) {
    ctx.font = '700 10.5px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#7e7a72';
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
  const near = world.isNearChallengeObelisk();
  const pulse = 0.65 + 0.35 * Math.sin(pulseClock * 6);
  const sigilColor =
    ob.state === 'completed' ? '#2ea893' : ob.state === 'active' ? '#d92638' : '#c9973e';

  ctx.save();
  ctx.translate(ob.x, ob.y);

  // Functional sigil beneath Challenge Obelisk (accelerates during active combat waves)
  ctx.save();
  ctx.globalAlpha = ob.state === 'completed' ? 0.25 : ob.state === 'active' ? 0.78 : near ? 0.85 : 0.48;
  drawRitualSigil(
    ctx,
    0,
    8,
    ob.state === 'active' ? 62 : 52,
    ob.state === 'completed' ? 0 : pulseClock * (ob.state === 'active' ? 1.55 : 0.5),
    sigilColor,
    ob.state === 'active' ? 3 : 2,
  );
  ctx.restore();

  drawContactShadow(ctx, 0, 22, 30, 11, 0.72);

  if (near && ob.state === 'idle') {
    drawCrosshairBrackets(ctx, 0, -14, 38, '#e5dfd2', 1.9);
  }

  // Tall sharp gothic-iron obelisk
  ctx.fillStyle = ob.state === 'completed' ? '#252a32' : '#181920';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(0, -56);
  ctx.lineTo(18, -16);
  ctx.lineTo(22, 22);
  ctx.lineTo(-22, 22);
  ctx.lineTo(-18, -16);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Sharp vertical rune slit
  ctx.fillStyle =
    ob.state === 'completed'
      ? '#2ea893'
      : ob.state === 'active'
        ? `rgba(217, 38, 56, ${0.72 + pulse * 0.28})`
        : '#d92638';
  ctx.fillRect(-3.5, -36, 7, 40);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.4;
  ctx.strokeRect(-3.5, -36, 7, 40);

  ctx.font = '700 11px "JetBrains Mono", ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;
  ctx.fillStyle = ob.state === 'completed' ? '#2ea893' : near ? '#e5dfd2' : '#c9973e';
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
