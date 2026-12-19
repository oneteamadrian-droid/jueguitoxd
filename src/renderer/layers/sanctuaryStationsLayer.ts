import type { World } from '../../core/World';
import { getPalette } from '../../data/visualPalette';
import {
  drawArchitectShrinePedestal,
  drawArchitectTerminalChassis,
} from './architectPropsPrimitives';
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
  const pal = getPalette(world.room.biomeId);

  ctx.save();
  ctx.translate(g.x + shakeX, g.y);

  drawArchitectTerminalChassis(ctx, 0, 0, world.room.biomeId, pulseClock, {
    active: !g.exploded,
    near,
    width: 48,
    height: 32,
    heightPx: 14,
    stripColor: g.exploded ? undefined : pal.pickup,
  });

  if (g.exploded) {
    ctx.font = '700 11px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#64748b';
    ctx.fillText('DESTRUIDA', 0, -24);
    ctx.restore();
    return;
  }

  if (near) {
    drawCrosshairBrackets(ctx, 0, -8, 38, pal.pickup, 1.4);
  }

  for (let i = 0; i < GASHAPON_CAPSULES.length; i++) {
    const c = GASHAPON_CAPSULES[i];
    ctx.fillStyle = c.c;
    ctx.beginPath();
    ctx.arc(c.x, c.y - 16, 4.2, 0, Math.PI * 2);
    ctx.fill();
  }

  const inActiveChallenge = world.room.challengeObelisk?.state === 'active';
  if (!inActiveChallenge || near) {
    ctx.font = '700 11px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = near ? '#fff7d6' : pal.pickup;
    const label = near
      ? `[E] GASHAPON · ${g.cost} AU (${g.usesLeft})`
      : `GASHAPON · ${g.cost} AU`;
    ctx.fillText(label, 0, -48);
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
  const pal = getPalette(world.room.biomeId);

  ctx.save();
  drawArchitectShrinePedestal(ctx, altar.x, altar.y, world.room.biomeId, pulseClock, {
    active: !altar.used,
    near,
    width: 56,
    height: 30,
    heightPx: 14,
    coreColor: pal.danger,
  });

  if (!altar.used) {
    if (near) {
      drawCrosshairBrackets(ctx, altar.x, altar.y - 18, 44, pal.danger, 1.4);
    }
    if (!inActiveChallenge || near) {
      ctx.font = '700 11px "JetBrains Mono", ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = near ? '#ffffff' : pal.danger;
      const prompt = near ? '[E] PACTO DE SACRIFICIO' : 'ALTAR DE SACRIFICIO';
      ctx.fillText(prompt, altar.x, altar.y - 54);
    }
  } else if (!inActiveChallenge) {
    ctx.font = '700 10.5px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#64748b';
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
  const pal = getPalette(world.room.biomeId);
  const pulse = 0.65 + 0.35 * Math.sin(pulseClock * 6);
  const sigilColor =
    ob.state === 'completed' ? '#5eead4' : ob.state === 'active' ? pal.danger : pal.pickup;

  ctx.save();
  ctx.translate(ob.x, ob.y);

  // Functional sigil beneath Challenge Obelisk (accelerates during active combat waves)
  ctx.save();
  ctx.globalAlpha = ob.state === 'completed' ? 0.2 : ob.state === 'active' ? 0.72 : near ? 0.78 : 0.4;
  drawRitualSigil(
    ctx,
    0,
    8,
    ob.state === 'active' ? 60 : 50,
    ob.state === 'completed' ? 0 : pulseClock * (ob.state === 'active' ? 1.55 : 0.5),
    sigilColor,
    ob.state === 'active' ? 2.2 : 1.5,
  );
  ctx.restore();

  drawArchitectShrinePedestal(ctx, 0, 0, world.room.biomeId, pulseClock, {
    active: ob.state !== 'completed',
    near,
    width: 44,
    height: 28,
    heightPx: 14,
    coreColor: sigilColor,
  });

  // High-luminance vertical core slit above extruded plinth (zero black INK outline)
  ctx.fillStyle = sigilColor;
  ctx.globalAlpha = ob.state === 'completed' ? 0.45 : 0.78 + pulse * 0.22;
  ctx.fillRect(-3, -44, 6, 30);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(-1, -40, 2, 22);
  ctx.globalAlpha = 1;

  ctx.font = '700 11px "JetBrains Mono", ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = sigilColor;
  const label =
    ob.state === 'completed'
      ? 'DESAFÍO COMPLETADO'
      : ob.state === 'active'
        ? `OLEADA ${ob.currentWave}/${ob.totalWaves}`
        : near
          ? '[E] INICIAR DESAFÍO (3 OLEADAS)'
          : 'OBELISCO DE DESAFÍO';
  ctx.fillText(label, 0, -58);

  ctx.restore();
}
